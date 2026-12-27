from typing import TypedDict, Optional


class IncidentState(TypedDict):

    incident_id: str

    incident: dict

    priority: str

    signals: list[str]

    investigation_steps: list[str]

    analysis_summary: Optional[str]

    diagnosis: Optional[dict]
    github_commits: Optional[list[dict]]
    github_error: Optional[str]