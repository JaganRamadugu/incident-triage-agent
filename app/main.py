from app.agents.workflow import incident_graph
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from uuid import uuid4

from app.schemas.incident import Incident
from app.database import (
    init_db,
    save_incident,
    get_incident,
    list_incidents,
    update_incident_status,
    save_investigation_report,
    list_investigation_reports,
    get_latest_investigation_report,
)

from typing import Literal
from pydantic import BaseModel


app = FastAPI(
    title="Autonomous Incident Triage Agent",
    description="AI-powered production incident investigation",
    version="0.2.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup():
    init_db()


@app.get("/")
def home():
    return {
        "message": "Incident Triage Agent is running"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy"
    }


@app.post("/webhook/incidents")
async def receive_incident(incident: Incident):

    incident_id = str(uuid4())

    save_incident(incident_id, incident)

    return {
        "incident_id": incident_id,
        "status": "received",
        "service": incident.service,
        "error_type": incident.error_type,
        "message": "Incident successfully received and stored"
    }


@app.get("/incidents")
def get_all_incidents():

    return {
        "incidents": list_incidents()
    }


@app.get("/incidents/{incident_id}")
def get_incident_details(incident_id: str):

    incident = get_incident(incident_id)

    if not incident:
        raise HTTPException(
            status_code=404,
            detail="Incident not found"
        )

    return incident


class StatusUpdate(BaseModel):
    status: Literal["received", "investigating", "resolved"]


@app.patch("/incidents/{incident_id}/status")
def change_incident_status(
    incident_id: str,
    update: StatusUpdate
):

    updated = update_incident_status(
        incident_id,
        update.status
    )

    if not updated:
        raise HTTPException(
            status_code=404,
            detail="Incident not found"
        )

    return {
        "incident_id": incident_id,
        "status": update.status,
        "message": "Incident status updated"
    }

# connectiong langGraph with server

@app.post("/incidents/{incident_id}/investigate")
def investigate_incident(incident_id: str):

    incident = get_incident(incident_id)

    if not incident:
        raise HTTPException(
            status_code=404,
            detail="Incident not found"
        )

    initial_state = {
        "incident_id": incident_id,
        "incident": incident,
        "priority": "",
        "signals": [],
        "investigation_steps": [],
        "analysis_summary": None,
        "diagnosis": None,
        "github_commits": [],
        "github_error": None,
    }

    try:
        result = incident_graph.invoke(initial_state)
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Investigation failed: {error}"
        )

    investigation_payload = {
        "priority": result["priority"],
        "signals": result["signals"],
        "steps": result["investigation_steps"],
        "summary": result["analysis_summary"],
        "ai_diagnosis": result["diagnosis"],
        "github_evidence": result.get("github_commits", []),
        "github_error": result.get("github_error"),
    }

    saved_report = save_investigation_report(
        incident_id=incident_id,
        report_data=investigation_payload,
    )

    update_incident_status(
        incident_id,
        "investigating"
    )

    return {
        "incident_id": incident_id,
        "report_id": saved_report["report_id"],
        "created_at": saved_report["created_at"],
        "status": "investigating",
        "investigation": investigation_payload,
    }


@app.get("/incidents/{incident_id}/reports")
def get_incident_reports(incident_id: str):
    incident = get_incident(incident_id)
    if not incident:
        raise HTTPException(
            status_code=404,
            detail="Incident not found"
        )

    reports = list_investigation_reports(incident_id)
    return {
        "incident_id": incident_id,
        "reports": reports,
    }


@app.get("/incidents/{incident_id}/reports/latest")
def get_latest_incident_report(incident_id: str):
    incident = get_incident(incident_id)
    if not incident:
        raise HTTPException(
            status_code=404,
            detail="Incident not found"
        )

    report = get_latest_investigation_report(incident_id)
    if not report:
        raise HTTPException(
            status_code=404,
            detail="No investigation reports found for this incident"
        )

    return report