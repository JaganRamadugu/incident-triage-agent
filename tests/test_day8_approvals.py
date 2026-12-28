from fastapi.testclient import TestClient
import httpx
import pytest

from app import database
from app.main import app
from app.schemas.incident import Incident


@pytest.fixture()
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_approvals.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    database.init_db()
    return db_file


@pytest.fixture()
def client(temp_db):
    with TestClient(app) as test_client:
        yield test_client


def _seed_incident_and_report(service="payment-service"):
    incident = Incident(
        service=service,
        error_type="DatabaseConnectionError",
        error_message="Connection timeout while connecting to PostgreSQL",
        stack_trace="File app/database.py, line 42, in get_connection",
        severity="critical",
        timestamp="2026-12-20T10:00:00Z",
        repository="acme/payment-service",
        environment="production",
    )
    incident_id = f"inc-{service}"
    database.save_incident(incident_id, incident)
    report = database.save_investigation_report(
        incident_id,
        {
            "priority": "P1",
            "signals": ["DATABASE_RELATED", "TIMEOUT_DETECTED"],
            "steps": ["Inspect database connectivity"],
            "summary": "Incident classified as P1.",
            "ai_diagnosis": {
                "possible_root_causes": [
                    {
                        "cause": "Connection pool exhaustion",
                        "reasoning": "Timeout under load.",
                        "confidence": 0.6,
                    }
                ],
                "recommended_checks": ["Check active PG connections"],
                "evidence": ["Timeout error message"],
                "overall_summary": "Likely DB pool timeout; verify metrics.",
            },
            "github_evidence": [
                {
                    "sha": "abc1234567890",
                    "message": "Adjust DB timeout",
                    "author": "Dev",
                    "date": "2026-12-20T09:50:00Z",
                    "relevance_score": 82,
                    "relevance_level": "high",
                    "relevance_explanation": "High relevance DB change",
                    "changed_files": [],
                }
            ],
            "github_error": None,
        },
    )
    return incident_id, report["report_id"]


def test_create_and_retrieve_approvals(client):
    incident_id, report_id = _seed_incident_and_report()

    gh_resp = client.post(
        f"/incidents/{incident_id}/approvals",
        json={"report_id": report_id, "action_type": "github_issue"},
    )
    assert gh_resp.status_code == 201
    gh_approval = gh_resp.json()
    assert gh_approval["incident_id"] == incident_id
    assert gh_approval["report_id"] == report_id
    assert gh_approval["action_type"] == "github_issue"
    assert gh_approval["status"] == "pending"
    assert gh_approval["execution_status"] == "not_executed"
    assert gh_approval["payload_hash"]
    assert "payment-service" in gh_approval["proposed_payload"]["title"]

    slack_resp = client.post(
        f"/incidents/{incident_id}/approvals",
        json={"report_id": report_id, "action_type": "slack_notification"},
    )
    assert slack_resp.status_code == 201
    slack_approval = slack_resp.json()
    assert slack_approval["action_type"] == "slack_notification"
    assert slack_approval["proposed_payload"]["channel"] == "#incident-triage"

    list_resp = client.get(f"/incidents/{incident_id}/approvals")
    assert list_resp.status_code == 200
    approvals = list_resp.json()["approvals"]
    assert len(approvals) == 2

    single_resp = client.get(f"/approvals/{gh_approval['approval_id']}")
    assert single_resp.status_code == 200
    assert single_resp.json()["approval_id"] == gh_approval["approval_id"]


def test_approve_and_reject_decisions_without_external_execution(client, monkeypatch):
    def forbid_network(*args, **kwargs):
        raise AssertionError("External HTTP call must never happen during approval!")

    monkeypatch.setattr(httpx, "post", forbid_network)
    monkeypatch.setattr(httpx, "get", forbid_network)

    incident_id, report_id = _seed_incident_and_report()

    a1 = client.post(
        f"/incidents/{incident_id}/approvals",
        json={"report_id": report_id, "action_type": "github_issue"},
    ).json()
    a2 = client.post(
        f"/incidents/{incident_id}/approvals",
        json={"report_id": report_id, "action_type": "slack_notification"},
    ).json()

    approve_resp = client.patch(
        f"/approvals/{a1['approval_id']}/decision",
        json={
            "decision": "approve",
            "reviewer_comment": "Looks accurate; queue for issue creation.",
            "expected_payload_hash": a1["payload_hash"],
        },
    )
    assert approve_resp.status_code == 200
    approved = approve_resp.json()
    assert approved["status"] == "approved"
    assert approved["execution_status"] == "awaiting_integration"
    assert "awaiting integration" in approved["execution_result"].lower()
    assert approved["reviewer_comment"] == "Looks accurate; queue for issue creation."
    assert approved["reviewed_at"] is not None

    reject_resp = client.patch(
        f"/approvals/{a2['approval_id']}/decision",
        json={
            "decision": "reject",
            "reviewer_comment": "False alarm for Slack channel.",
            "expected_payload_hash": a2["payload_hash"],
        },
    )
    assert reject_resp.status_code == 200
    rejected = reject_resp.json()
    assert rejected["status"] == "rejected"
    assert rejected["execution_status"] == "not_executed"
    assert "blocked" in rejected["execution_result"].lower()


def test_duplicate_decisions_and_payload_mismatch_rejected(client):
    incident_id, report_id = _seed_incident_and_report()

    approval = client.post(
        f"/incidents/{incident_id}/approvals",
        json={"report_id": report_id, "action_type": "github_issue"},
    ).json()
    approval_id = approval["approval_id"]

    # Wrong payload hash rejected
    mismatch = client.patch(
        f"/approvals/{approval_id}/decision",
        json={"decision": "approve", "expected_payload_hash": "0" * 64},
    )
    assert mismatch.status_code == 409

    # First valid decision succeeds
    first = client.patch(
        f"/approvals/{approval_id}/decision",
        json={"decision": "approve"},
    )
    assert first.status_code == 200

    # Duplicate approve/reject decisions fail with 409
    dup_approve = client.patch(
        f"/approvals/{approval_id}/decision",
        json={"decision": "approve"},
    )
    dup_reject = client.patch(
        f"/approvals/{approval_id}/decision",
        json={"decision": "reject"},
    )
    assert dup_approve.status_code == 409
    assert dup_reject.status_code == 409


def test_invalid_relationships_and_unknown_ids(client):
    inc1, rep1 = _seed_incident_and_report("service-a")
    inc2, rep2 = _seed_incident_and_report("service-b")

    # Unknown incident
    assert (
        client.post(
            "/incidents/unknown-inc/approvals",
            json={"report_id": rep1, "action_type": "github_issue"},
        ).status_code
        == 404
    )
    assert client.get("/incidents/unknown-inc/approvals").status_code == 404

    # Unknown report
    assert (
        client.post(
            f"/incidents/{inc1}/approvals",
            json={"report_id": "unknown-rep", "action_type": "github_issue"},
        ).status_code
        == 404
    )

    # Report belongs to a different incident
    cross_resp = client.post(
        f"/incidents/{inc1}/approvals",
        json={"report_id": rep2, "action_type": "github_issue"},
    )
    assert cross_resp.status_code == 400

    # Unknown approval ID
    assert client.get("/approvals/unknown-approval").status_code == 404
    assert (
        client.patch(
            "/approvals/unknown-approval/decision",
            json={"decision": "approve"},
        ).status_code
        == 404
    )


def test_approval_persistence_after_reinit(client):
    incident_id, report_id = _seed_incident_and_report()
    approval = client.post(
        f"/incidents/{incident_id}/approvals",
        json={"report_id": report_id, "action_type": "slack_notification"},
    ).json()

    client.patch(
        f"/approvals/{approval['approval_id']}/decision",
        json={"decision": "approve", "reviewer_comment": "Persisted note"},
    )

    # Simulate DB restart / re-initialization
    database.init_db()

    fetched = database.get_approval_request(approval["approval_id"])
    assert fetched is not None
    assert fetched["status"] == "approved"
    assert fetched["reviewer_comment"] == "Persisted note"
    assert fetched["execution_status"] == "awaiting_integration"
