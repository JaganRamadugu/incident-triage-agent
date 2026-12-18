import sqlite3
from pathlib import Path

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