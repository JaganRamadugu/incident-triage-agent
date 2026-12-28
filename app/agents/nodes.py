from app.agents.state import IncidentState
from app.services.llm import diagnose_incident
from app.services.github import (
    correlate_and_rank_commits,
    filter_commits_before_incident,
    get_commit_details,
    get_recent_commits,
)


def github_investigation_node(state: IncidentState):
    """
    Collect commits existing at or before the incident timestamp,
    enrich changed-file metadata, and rank them with transparent heuristics.
    Degrades gracefully if GitHub is unavailable or unconfigured.
    """

    incident = state["incident"]
    repository = incident.get("repository")
    signals = state.get("signals") or []
    incident_timestamp = incident.get("timestamp")

    if not repository:
        return {
            "github_commits": [],
            "github_error": "No GitHub repository configured."
        }

    try:
        recent_commits = get_recent_commits(
            repository=repository,
            limit=5,
            until=incident_timestamp,
        )

        # Enforce strict time-aware filtering locally as well
        eligible_commits = filter_commits_before_incident(
            commits=recent_commits,
            incident_timestamp=incident_timestamp,
        )

        detailed_commits = []

        for commit in eligible_commits:
            sha = commit.get("sha")
            if not sha:
                continue
            details = get_commit_details(
                repository=repository,
                sha=sha
            )
            if commit.get("url") and not details.get("url"):
                details["url"] = commit["url"]
            detailed_commits.append(details)

        # Re-verify after fetching commit details (preserves original dates)
        detailed_commits = filter_commits_before_incident(
            commits=detailed_commits,
            incident_timestamp=incident_timestamp,
        )

        ranked_commits = correlate_and_rank_commits(
            commits=detailed_commits,
            incident=incident,
            signals=signals,
        )

        return {
            "github_commits": ranked_commits,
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
    github_error = state.get("github_error")

    diagnosis = diagnose_incident(
        incident=incident,
        signals=signals,
        github_commits=github_commits,
        github_error=github_error,
    )

    return {"diagnosis": diagnosis}