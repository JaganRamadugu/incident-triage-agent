from app.agents.state import IncidentState
from app.services.llm import diagnose_incident
from app.services.github import (
    get_recent_commits,
    get_commit_details,
)

def github_investigation_node(state: IncidentState):
    """
    Collect recent commits and their code changes.
    """

    incident = state["incident"]
    repository = incident.get("repository")

    if not repository:
        return {
            "github_commits": [],
            "github_error": "No GitHub repository configured."
        }

    try:
        recent_commits = get_recent_commits(
            repository=repository,
            limit=5
        )

        detailed_commits = []

        for commit in recent_commits:
            details = get_commit_details(
                repository=repository,
                sha=commit["sha"]
            )
            detailed_commits.append(details)

        return {
            "github_commits": detailed_commits,
            "github_error": None
        }

    except Exception as error:
        return {
            "github_commits": [],
            "github_error": str(error)
        }

def analyze_incident(state):

    incident = state["incident"]

    severity = incident["severity"].lower()

    if severity == "critical":
        priority = "P1"

    elif severity == "high":
        priority = "P2"

    elif severity == "medium":
        priority = "P3"

    else:
        priority = "P4"

    return {
        "priority": priority
    }


def extract_signals(state):

    incident = state["incident"]

    error_text = (
        incident["error_message"] + " " +
        (incident.get("stack_trace") or "")
    ).lower()

    signals = []

    if "timeout" in error_text:
        signals.append("TIMEOUT_DETECTED")

    if "database" in error_text or "postgres" in error_text:
        signals.append("DATABASE_RELATED")

    if "connection refused" in error_text:
        signals.append("CONNECTION_REFUSED")

    if "memory" in error_text:
        signals.append("MEMORY_RELATED")

    if "permission" in error_text:
        signals.append("PERMISSION_RELATED")

    if "traceback" in error_text:
        signals.append("PYTHON_TRACEBACK")

    if not signals:
        signals.append("UNKNOWN_ERROR_PATTERN")

    return {
        "signals": signals
    }


def create_investigation_plan(state):

    signals = state["signals"]

    steps = []

    if "DATABASE_RELATED" in signals:
        steps.append(
            "Inspect database connectivity and configuration"
        )

    if "TIMEOUT_DETECTED" in signals:
        steps.append(
            "Inspect request latency and timeout configuration"
        )

    if "CONNECTION_REFUSED" in signals:
        steps.append(
            "Check whether the dependent service is reachable"
        )

    if "MEMORY_RELATED" in signals:
        steps.append(
            "Inspect application memory usage and resource limits"
        )

    if "PERMISSION_RELATED" in signals:
        steps.append(
            "Inspect application permissions and credentials configuration"
        )

    steps.append(
        "Review recent Git commits for potentially related changes"
    )

    steps.append(
        "Compare the incident against relevant application documentation"
    )

    return {
        "investigation_steps": steps,
        "analysis_summary": (
            f"Incident classified as {state['priority']}. "
            f"Detected signals: {', '.join(signals)}."
        )
    }

def gemini_reasoning_node(state: IncidentState):
    incident = state["incident"]
    signals = state["signals"]
    github_commits = state.get("github_commits", [])

    diagnosis = diagnose_incident(
        incident=incident,
        signals=signals,
        github_commits=github_commits
    )

    return {"diagnosis": diagnosis}