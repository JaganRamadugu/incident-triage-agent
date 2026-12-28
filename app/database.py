import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

# Database location
BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "data" / "incidents.db"


def get_connection():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row

    return conn


def init_db():
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS incidents (
                incident_id TEXT PRIMARY KEY,
                service TEXT NOT NULL,
                error_type TEXT NOT NULL,
                error_message TEXT NOT NULL,
                stack_trace TEXT,
                severity TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                repository TEXT,
                environment TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'received'
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS investigation_reports (
                report_id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL,
                priority TEXT NOT NULL,
                signals TEXT NOT NULL,
                investigation_steps TEXT NOT NULL,
                analysis_summary TEXT,
                ai_diagnosis TEXT,
                github_evidence TEXT NOT NULL,
                github_error TEXT,
                report_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (incident_id) REFERENCES incidents (incident_id)
            )
        """)

        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_investigation_reports_incident_created
            ON investigation_reports (incident_id, created_at DESC)
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS approval_requests (
                approval_id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL,
                report_id TEXT NOT NULL,
                action_type TEXT NOT NULL,
                proposed_payload TEXT NOT NULL,
                payload_hash TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                requested_at TEXT NOT NULL,
                reviewed_at TEXT,
                reviewer_comment TEXT,
                execution_status TEXT NOT NULL DEFAULT 'not_executed',
                execution_result TEXT,
                FOREIGN KEY (incident_id) REFERENCES incidents (incident_id),
                FOREIGN KEY (report_id) REFERENCES investigation_reports (report_id)
            )
        """)

        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_approval_requests_incident_requested
            ON approval_requests (incident_id, requested_at DESC)
        """)

        conn.commit()


def save_incident(incident_id: str, incident):

    data = incident.model_dump(mode="json")

    with get_connection() as conn:
        conn.execute("""
            INSERT INTO incidents (
                incident_id,
                service,
                error_type,
                error_message,
                stack_trace,
                severity,
                timestamp,
                repository,
                environment,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            incident_id,
            data["service"],
            data["error_type"],
            data["error_message"],
            data["stack_trace"],
            data["severity"],
            data["timestamp"],
            data["repository"],
            data["environment"],
            "received"
        ))

        conn.commit()


def get_incident(incident_id: str):

    with get_connection() as conn:
        incident = conn.execute(
            "SELECT * FROM incidents WHERE incident_id = ?",
            (incident_id,)
        ).fetchone()

    return dict(incident) if incident else None


def list_incidents():

    with get_connection() as conn:
        incidents = conn.execute(
            "SELECT * FROM incidents ORDER BY timestamp DESC"
        ).fetchall()

    return [dict(row) for row in incidents]


def update_incident_status(incident_id: str, status: str):

    with get_connection() as conn:
        cursor = conn.execute(
            """
            UPDATE incidents
            SET status = ?
            WHERE incident_id = ?
            """,
            (status, incident_id)
        )

        conn.commit()

        return cursor.rowcount > 0


def _deserialize_report_row(row) -> dict:
    data = dict(row)
    return {
        "report_id": data["report_id"],
        "incident_id": data["incident_id"],
        "priority": data["priority"],
        "signals": json.loads(data["signals"]) if data["signals"] else [],
        "steps": json.loads(data["investigation_steps"]) if data["investigation_steps"] else [],
        "summary": data["analysis_summary"],
        "ai_diagnosis": json.loads(data["ai_diagnosis"]) if data["ai_diagnosis"] else None,
        "github_evidence": json.loads(data["github_evidence"]) if data["github_evidence"] else [],
        "github_error": data["github_error"],
        "report_data": json.loads(data["report_json"]) if data["report_json"] else {},
        "created_at": data["created_at"],
    }


def save_investigation_report(incident_id: str, report_data: dict) -> dict:
    report_id = str(uuid4())
    created_at = datetime.now(timezone.utc).isoformat()

    priority = str(report_data.get("priority") or "")
    signals = report_data.get("signals") or []
    steps = report_data.get("steps") or []
    summary = report_data.get("summary")
    ai_diagnosis = report_data.get("ai_diagnosis")
    github_evidence = report_data.get("github_evidence") or []
    github_error = report_data.get("github_error")

    structured_payload = {
        "report_id": report_id,
        "incident_id": incident_id,
        "priority": priority,
        "signals": signals,
        "steps": steps,
        "summary": summary,
        "ai_diagnosis": ai_diagnosis,
        "github_evidence": github_evidence,
        "github_error": github_error,
        "created_at": created_at,
    }

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO investigation_reports (
                report_id,
                incident_id,
                priority,
                signals,
                investigation_steps,
                analysis_summary,
                ai_diagnosis,
                github_evidence,
                github_error,
                report_json,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                report_id,
                incident_id,
                priority,
                json.dumps(signals),
                json.dumps(steps),
                summary,
                json.dumps(ai_diagnosis) if ai_diagnosis is not None else None,
                json.dumps(github_evidence),
                github_error,
                json.dumps(structured_payload),
                created_at,
            ),
        )
        conn.commit()

    return {
        **structured_payload,
        "report_data": structured_payload,
    }


def list_investigation_reports(incident_id: str) -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM investigation_reports
            WHERE incident_id = ?
            ORDER BY created_at DESC, rowid DESC
            """,
            (incident_id,),
        ).fetchall()

    return [_deserialize_report_row(row) for row in rows]


def get_latest_investigation_report(incident_id: str) -> dict | None:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT * FROM investigation_reports
            WHERE incident_id = ?
            ORDER BY created_at DESC, rowid DESC
            LIMIT 1
            """,
            (incident_id,),
        ).fetchone()

    return _deserialize_report_row(row) if row else None