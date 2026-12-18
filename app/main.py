from fastapi import FastAPI
from uuid import uuid4

from app.schemas.incident import Incident

app = FastAPI(
    title="Autonomous Incident Triage Agent",
    description="AI-powered production incident investigation",
    version="0.1.0"
)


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

    return {
        "incident_id": incident_id,
        "status": "received",
        "service": incident.service,
        "error_type": incident.error_type,
        "message": "Incident successfully received"
    }