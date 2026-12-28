import hashlib
import json


def compute_payload_hash(payload: dict) -> str:
    """
    Compute a deterministic SHA-256 hash of a proposal payload so decisions
    can verify the proposal was not altered after creation.
    """
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _format_github_issue_proposal(incident: dict, report: dict) -> dict:
    service = incident.get("service") or "unknown-service"
    error_type = incident.get("error_type") or "UnknownError"
    severity = incident.get("severity") or "medium"
    environment = incident.get("environment") or "production"
    priority = report.get("priority") or "P4"
    repository = incident.get("repository") or None
    signals = report.get("signals") or []
    diagnosis = report.get("ai_diagnosis") or {}
    root_causes = diagnosis.get("possible_root_causes") or []
    recommended_checks = diagnosis.get("recommended_checks") or []
    commits = report.get("github_evidence") or []

    title = f"[{priority}] {service}: {error_type} ({environment})"

    lines = [
        f"## Incident Summary",
        f"- **Incident ID:** `{incident.get('incident_id')}`",
        f"- **Report ID:** `{report.get('report_id')}`",
        f"- **Service:** `{service}`",
        f"- **Environment:** `{environment}`",
        f"- **Severity / Priority:** `{severity}` / `{priority}`",
        f"- **Timestamp:** `{incident.get('timestamp')}`",
        f"- **Detected Signals:** {', '.join(f'`{s}`' for s in signals) if signals else 'None'}",
        "",
        "### Error Message",
        "```",
        str(incident.get("error_message") or ""),
        "```",
    ]

    if diagnosis.get("overall_summary"):
        lines.extend([
            "",
            "### AI Assessment (Unverified Hypothesis)",
            str(diagnosis["overall_summary"]),
        ])

    if root_causes:
        lines.extend(["", "### Possible Root Causes (Model Estimates)"])
        for rc in root_causes:
            pct = round(float(rc.get("confidence") or 0.0) * 100)
            lines.append(f"- **{rc.get('cause')}** (Model est.: {pct}%) — {rc.get('reasoning')}")

    if recommended_checks:
        lines.extend(["", "### Recommended Verification Checks"])
        for check in recommended_checks:
            lines.append(f"- [ ] {check}")

    if commits:
        lines.extend(["", "### Potentially Relevant Commits (Heuristic Ranking, Not Proof)"])
        for commit in commits[:3]:
            sha = (commit.get("sha") or "")[:8]
            score = commit.get("relevance_score")
            level = commit.get("relevance_level")
            msg = str(commit.get("message") or "").splitlines()[0]
            lines.append(f"- `{sha}` ({level}, score {score}/100): {msg}")

    labels = ["incident", f"severity:{severity.lower()}", f"priority:{priority.lower()}"]

    return {
        "repository": repository,
        "title": title,
        "body": "\n".join(lines),
        "labels": labels,
    }


def _format_slack_notification_proposal(incident: dict, report: dict) -> dict:
    service = incident.get("service") or "unknown-service"
    error_type = incident.get("error_type") or "UnknownError"
    severity = incident.get("severity") or "medium"
    environment = incident.get("environment") or "production"
    priority = report.get("priority") or "P4"
    signals = report.get("signals") or []
    diagnosis = report.get("ai_diagnosis") or {}
    summary = diagnosis.get("overall_summary") or report.get("summary") or "No summary available."
    recommended_checks = diagnosis.get("recommended_checks") or []

    lines = [
        f"*[{priority}] {service} — {error_type}* ({environment}, severity: `{severity}`)",
        f"Incident: `{incident.get('incident_id')}` | Report: `{report.get('report_id')}`",
        f"Signals: {', '.join(signals) if signals else 'None'}",
        f"AI Assessment (unverified): {summary}",
    ]
    if recommended_checks:
        lines.append(f"Next check: {recommended_checks[0]}")

    return {
        "channel": "#incident-triage",
        "severity": severity,
        "priority": priority,
        "title": f"[{priority}] {service}: {error_type}",
        "message": "\n".join(lines),
        "incident_id": incident.get("incident_id"),
        "report_id": report.get("report_id"),
    }


def build_action_proposal(action_type: str, incident: dict, report: dict) -> dict:
    """
    Prepare a structured external action proposal from a persisted incident
    and investigation report. Does NOT execute any external call.
    """
    if action_type == "github_issue":
        return _format_github_issue_proposal(incident, report)
    if action_type == "slack_notification":
        return _format_slack_notification_proposal(incident, report)
    raise ValueError(f"Unsupported action type: {action_type}")
