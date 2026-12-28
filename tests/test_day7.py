from datetime import datetime, timezone
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
import pytest

from app import database
from app.agents import nodes
from app.main import app
from app.schemas.incident import Incident
from app.services import github, llm


@pytest.fixture()
def temp_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_incidents.db"
    monkeypatch.setattr(database, "DB_PATH", db_file)
    database.init_db()
    return db_file


@pytest.fixture()
def client(temp_db):
    with TestClient(app) as test_client:
        yield test_client


def _sample_incident(**overrides):
    data = {
        "service": "payment-service",
        "error_type": "DatabaseConnectionError",
        "error_message": "Connection timeout while connecting to PostgreSQL",
        "stack_trace": "File app/database.py, line 42, in get_connection",
        "severity": "critical",
        "timestamp": "2026-12-20T10:00:00Z",
        "repository": "acme/payment-service",
        "environment": "production",
    }
    data.update(overrides)
    return Incident(**data)


def _mock_diagnosis():
    return {
        "possible_root_causes": [
            {
                "cause": "Database connection pool timeout",
                "reasoning": "Matches timeout signal and database.py change.",
                "confidence": 0.65,
            }
        ],
        "recommended_checks": ["Check Postgres connection pool metrics"],
        "evidence": ["Timeout error message in PostgreSQL connection"],
        "overall_summary": "Likely DB connectivity or timeout configuration issue; verify with logs.",
    }


# ---------------------------------------------------------------------------
# 1. Database & Report Persistence Tests
# ---------------------------------------------------------------------------

def test_existing_incidents_remain_accessible_after_reinit(temp_db):
    incident = _sample_incident()
    database.save_incident("inc-1", incident)

    # Re-run init_db (simulating restart / schema migration)
    database.init_db()

    fetched = database.get_incident("inc-1")
    assert fetched is not None
    assert fetched["incident_id"] == "inc-1"
    assert fetched["service"] == "payment-service"
    assert fetched["status"] == "received"


def test_investigation_reports_saved_and_history_preserved(temp_db):
    database.save_incident("inc-2", _sample_incident())

    first = database.save_investigation_report(
        "inc-2",
        {
            "priority": "P1",
            "signals": ["TIMEOUT_DETECTED"],
            "steps": ["Step 1"],
            "summary": "First run",
            "ai_diagnosis": _mock_diagnosis(),
            "github_evidence": [],
            "github_error": None,
        },
    )
    second = database.save_investigation_report(
        "inc-2",
        {
            "priority": "P2",
            "signals": ["DATABASE_RELATED"],
            "steps": ["Step 1", "Step 2"],
            "summary": "Second run",
            "ai_diagnosis": _mock_diagnosis(),
            "github_evidence": [],
            "github_error": "Rate limit",
        },
    )

    history = database.list_investigation_reports("inc-2")
    assert len(history) == 2
    assert history[0]["report_id"] == second["report_id"]
    assert history[1]["report_id"] == first["report_id"]
    assert history[0]["github_error"] == "Rate limit"
    assert history[1]["summary"] == "First run"

    latest = database.get_latest_investigation_report("inc-2")
    assert latest is not None
    assert latest["report_id"] == second["report_id"]
    assert latest["report_data"]["priority"] == "P2"


# ---------------------------------------------------------------------------
# 2. Time-Aware Commit Filtering Tests
# ---------------------------------------------------------------------------

def test_future_commits_excluded_and_earlier_commits_retained():
    incident_ts = "2026-12-20T10:00:00Z"
    commits = [
        {"sha": "future", "date": "2026-12-20T10:00:01Z", "message": "After incident"},
        {"sha": "exact", "date": "2026-12-20T10:00:00Z", "message": "Exact match"},
        {"sha": "earlier", "date": "2026-12-20T09:30:00Z", "message": "Before incident"},
    ]

    filtered = github.filter_commits_before_incident(commits, incident_ts)
    shas = [c["sha"] for c in filtered]
    assert "future" not in shas
    assert "exact" in shas
    assert "earlier" in shas
    # Original date preserved
    earlier = next(c for c in filtered if c["sha"] == "earlier")
    assert earlier["date"] == "2026-12-20T09:30:00Z"


def test_timezone_aware_timestamp_comparison():
    # 15:30 IST (+05:30) == 10:00 UTC
    incident_ts = "2026-12-20T15:30:00+05:30"
    commits = [
        {"sha": "after_utc", "date": "2026-12-20T10:05:00Z"},
        {"sha": "before_utc", "date": "2026-12-20T09:55:00Z"},
        {"sha": "before_offset", "date": "2026-12-20T04:55:00-05:00"},  # 09:55 UTC
    ]

    filtered = github.filter_commits_before_incident(commits, incident_ts)
    shas = [c["sha"] for c in filtered]
    assert shas == ["before_utc", "before_offset"]


def test_missing_or_invalid_timestamps_handled_safely():
    commits = [
        {"sha": "no_date", "date": None},
        {"sha": "bad_date", "date": "not-a-timestamp"},
        {"sha": "good_date", "date": "2026-12-20T08:00:00Z"},
    ]

    # Invalid incident timestamp does not crash
    assert len(github.filter_commits_before_incident(commits, "invalid")) == 3
    assert len(github.filter_commits_before_incident(commits, None)) == 3

    # Missing/invalid commit dates retained gracefully alongside valid earlier commit
    filtered = github.filter_commits_before_incident(commits, "2026-12-20T10:00:00Z")
    assert len(filtered) == 3

    assert github.parse_iso_timestamp("") is None
    assert github.parse_iso_timestamp("2026-12-20T10:00:00") == datetime(
        2026, 12, 20, 10, 0, 0, tzinfo=timezone.utc
    )


# ---------------------------------------------------------------------------
# 3. File Relevance Classification & Ranking Tests
# ---------------------------------------------------------------------------

@pytest.mark.parametrize(
    "path,expected_level",
    [
        ("app/database.py", "high"),
        ("app/services/payment.py", "high"),
        ("app/routes/auth.py", "high"),
        ("Dockerfile", "high"),
        ("requirements.txt", "high"),
        ("app/middleware/timing.py", "medium"),
        ("app/config.py", "medium"),
        ("app/utils/formatters.py", "medium"),
        ("README.md", "low"),
        ("docs/setup.md", "low"),
        ("frontend/src/styles/app.css", "low"),
        ("docs/screenshot.png", "low"),
    ],
)
def test_file_relevance_classification(path, expected_level):
    level, reason = github.classify_file_relevance(path)
    assert level == expected_level
    assert isinstance(reason, str) and len(reason) > 0


def test_commit_ranking_produces_explainable_scores_and_retains_low_relevance():
    incident = _sample_incident().model_dump(mode="json")
    signals = ["DATABASE_RELATED", "TIMEOUT_DETECTED"]

    commits = [
        {
            "sha": "docs_commit",
            "message": "Update README documentation",
            "author": "Alice",
            "date": "2026-12-10T10:00:00Z",
            "changed_files": [{"filename": "README.md", "patch": "+Added usage notes"}],
        },
        {
            "sha": "db_commit",
            "message": "Adjust PostgreSQL connection timeout in payment service",
            "author": "Bob",
            "date": "2026-12-20T09:40:00Z",
            "changed_files": [
                {
                    "filename": "app/database.py",
                    "patch": "+connect_timeout = 1\n-connect_timeout = 30",
                }
            ],
        },
    ]

    ranked = github.correlate_and_rank_commits(commits, incident, signals)
    assert len(ranked) == 2
    assert ranked[0]["sha"] == "db_commit"
    assert ranked[0]["relevance_level"] == "high"
    assert ranked[0]["relevance_score"] > ranked[1]["relevance_score"]
    assert "score_breakdown" in ranked[0]
    assert "high-relevance file" in ranked[0]["relevance_explanation"].lower()
    assert ranked[0]["changed_files"][0]["file_relevance"] == "high"

    # Low relevance commit retained at bottom
    assert ranked[1]["sha"] == "docs_commit"
    assert ranked[1]["relevance_level"] == "low"


# ---------------------------------------------------------------------------
# 4. Graceful Degradation & Gemini Prompt Evidence Tests
# ---------------------------------------------------------------------------

def test_github_failure_does_not_crash_investigation_node(monkeypatch):
    def boom(*args, **kwargs):
        raise RuntimeError("GitHub API access denied or rate limit exceeded.")

    monkeypatch.setattr(nodes, "get_recent_commits", boom)

    state = {
        "incident_id": "inc-gh-fail",
        "incident": _sample_incident().model_dump(mode="json"),
        "signals": ["DATABASE_RELATED"],
    }
    output = nodes.github_investigation_node(state)
    assert output["github_commits"] == []
    assert "rate limit" in output["github_error"].lower()


def test_gemini_receives_ranked_evidence(monkeypatch):
    captured = {}

    fake_result = MagicMock()
    fake_result.model_dump.return_value = _mock_diagnosis()

    def fake_invoke(prompt):
        captured["prompt"] = prompt
        return fake_result

    fake_llm = MagicMock()
    fake_llm.invoke.side_effect = fake_invoke
    monkeypatch.setattr(llm, "diagnosis_llm", fake_llm)

    ranked_commit = {
        "sha": "abc123",
        "date": "2026-12-20T09:50:00Z",
        "author": "Dev",
        "message": "Change DB timeout",
        "relevance_score": 85,
        "relevance_level": "high",
        "relevance_explanation": "1 high-relevance file(s) changed; Committed within 1 hour before incident",
        "changed_files": [
            {
                "filename": "app/database.py",
                "status": "modified",
                "additions": 1,
                "deletions": 1,
                "file_relevance": "high",
                "file_relevance_reason": "Database configuration or access logic",
                "patch": "+timeout=1",
            }
        ],
    }

    diagnosis = llm.diagnose_incident(
        incident=_sample_incident().model_dump(mode="json"),
        signals=["DATABASE_RELATED", "TIMEOUT_DETECTED"],
        github_commits=[ranked_commit],
        github_error=None,
    )

    assert diagnosis["possible_root_causes"]
    assert "relevance_score_heuristic_0_to_100" in captured["prompt"]
    assert "85" in captured["prompt"]
    assert "app/database.py" in captured["prompt"]
    assert "not probability" in captured["prompt"].lower() or "not probabilities" in captured["prompt"].lower()


# ---------------------------------------------------------------------------
# 5. FastAPI Endpoints End-to-End (Mocked GitHub & Gemini)
# ---------------------------------------------------------------------------

def test_api_endpoints_and_report_history(client, monkeypatch):
    # Unknown incident returns 404
    assert client.get("/incidents/does-not-exist/reports").status_code == 404
    assert client.get("/incidents/does-not-exist/reports/latest").status_code == 404

    # Create incident
    create_resp = client.post(
        "/webhook/incidents",
        json=_sample_incident().model_dump(mode="json"),
    )
    assert create_resp.status_code == 200
    incident_id = create_resp.json()["incident_id"]

    # Before investigation: /reports is empty list, /reports/latest is 404
    empty_reports = client.get(f"/incidents/{incident_id}/reports")
    assert empty_reports.status_code == 200
    assert empty_reports.json()["reports"] == []
    assert client.get(f"/incidents/{incident_id}/reports/latest").status_code == 404

    # Mock GitHub and Gemini
    monkeypatch.setattr(
        nodes,
        "get_recent_commits",
        lambda repository, limit=5, until=None: [
            {"sha": "future1", "date": "2026-12-21T00:00:00Z", "message": "Future commit"},
            {"sha": "valid1", "date": "2026-12-20T09:50:00Z", "message": "Update database timeout"},
        ],
    )
    monkeypatch.setattr(
        nodes,
        "get_commit_details",
        lambda repository, sha: {
            "sha": sha,
            "date": "2026-12-20T09:50:00Z",
            "author": "Bob",
            "message": "Update database timeout",
            "changed_files": [
                {
                    "filename": "app/database.py",
                    "status": "modified",
                    "additions": 2,
                    "deletions": 1,
                    "changes": 3,
                    "patch": "+timeout = 2",
                }
            ],
        },
    )
    monkeypatch.setattr(
        nodes,
        "diagnose_incident",
        lambda incident, signals, github_commits=None, github_error=None: _mock_diagnosis(),
    )

    # Run investigation twice
    inv1 = client.post(f"/incidents/{incident_id}/investigate")
    assert inv1.status_code == 200
    body1 = inv1.json()
    assert body1["report_id"]
    assert body1["investigation"]["priority"] == "P1"
    assert len(body1["investigation"]["github_evidence"]) == 1
    assert body1["investigation"]["github_evidence"][0]["sha"] == "valid1"
    assert body1["investigation"]["github_evidence"][0]["relevance_score"] >= 60

    inv2 = client.post(f"/incidents/{incident_id}/investigate")
    assert inv2.status_code == 200
    body2 = inv2.json()
    assert body2["report_id"] != body1["report_id"]

    # Both reports preserved
    history_resp = client.get(f"/incidents/{incident_id}/reports")
    assert history_resp.status_code == 200
    reports = history_resp.json()["reports"]
    assert len(reports) == 2
    assert reports[0]["report_id"] == body2["report_id"]

    # Latest report matches second investigation
    latest_resp = client.get(f"/incidents/{incident_id}/reports/latest")
    assert latest_resp.status_code == 200
    assert latest_resp.json()["report_id"] == body2["report_id"]

    # Existing status PATCH still works
    patch_resp = client.patch(
        f"/incidents/{incident_id}/status",
        json={"status": "resolved"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["status"] == "resolved"


def test_failed_investigation_does_not_save_report(client, monkeypatch):
    create_resp = client.post(
        "/webhook/incidents",
        json=_sample_incident().model_dump(mode="json"),
    )
    incident_id = create_resp.json()["incident_id"]

    def fail_invoke(state):
        raise RuntimeError("Simulated LLM outage")

    monkeypatch.setattr("app.main.incident_graph.invoke", fail_invoke)

    resp = client.post(f"/incidents/{incident_id}/investigate")
    assert resp.status_code == 500
    assert client.get(f"/incidents/{incident_id}/reports").json()["reports"] == []
    assert client.get(f"/incidents/{incident_id}/reports/latest").status_code == 404
