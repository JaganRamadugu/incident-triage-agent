from datetime import datetime, timezone
import re
from urllib.parse import urlparse

import httpx


GITHUB_API = "https://api.github.com"

HIGH_RELEVANCE_PATTERNS = (
    ("database", "Database configuration or access logic"),
    ("db/", "Database module"),
    ("postgres", "PostgreSQL integration"),
    ("sqlite", "SQLite integration"),
    ("migration", "Database migration"),
    ("alembic", "Database migration"),
    (".sql", "SQL script or schema"),
    ("models", "Data model definition"),
    ("schema", "Data/API schema"),
    ("repository", "Data repository layer"),
    ("dao", "Data access object"),
    ("routes", "API route handler"),
    ("router", "API router"),
    ("api/", "API layer"),
    ("endpoint", "API endpoint handler"),
    ("handler", "Request handler"),
    ("controller", "API controller"),
    ("views", "API/view handler"),
    ("main.py", "Application entrypoint"),
    ("app.py", "Application entrypoint"),
    ("server.py", "Server entrypoint"),
    ("auth", "Authentication/authorization logic"),
    ("login", "Authentication flow"),
    ("oauth", "OAuth integration"),
    ("jwt", "JWT handling"),
    ("token", "Token/credential handling"),
    ("permission", "Permission control"),
    ("rbac", "Access control policy"),
    ("security", "Security configuration"),
    ("credential", "Credential handling"),
    ("services/", "Backend service module"),
    ("service.py", "Backend service module"),
    ("worker", "Background worker"),
    ("queue", "Queue/async processing"),
    ("payment", "Payment processing logic"),
    ("billing", "Billing logic"),
    ("checkout", "Checkout logic"),
    ("workflow", "Agent/business workflow"),
    ("requirements", "Dependency configuration"),
    ("pyproject.toml", "Dependency/project configuration"),
    ("poetry.lock", "Dependency lockfile"),
    ("pipfile", "Dependency configuration"),
    ("package.json", "Dependency configuration"),
    ("package-lock", "Dependency lockfile"),
    ("dockerfile", "Container infrastructure"),
    ("docker-compose", "Container orchestration"),
    ("compose.yaml", "Container orchestration"),
    ("compose.yml", "Container orchestration"),
    ("kubernetes", "Kubernetes infrastructure"),
    ("k8s", "Kubernetes infrastructure"),
    ("helm", "Helm infrastructure"),
    ("terraform", "Infrastructure as code"),
    (".tf", "Infrastructure as code"),
    ("nginx", "Reverse proxy configuration"),
    (".github/workflows", "CI/CD workflow configuration"),
)

MEDIUM_RELEVANCE_PATTERNS = (
    ("util", "Shared utility module"),
    ("helper", "Shared helper module"),
    ("common", "Shared module"),
    ("shared", "Shared module"),
    ("middleware", "Middleware layer"),
    ("config", "Application configuration"),
    ("settings", "Application settings"),
    (".env", "Environment configuration"),
    ("env", "Environment configuration"),
    ("logging", "Logging configuration"),
    ("logger", "Logging utility"),
    ("telemetry", "Telemetry/observability"),
    ("metrics", "Metrics instrumentation"),
)

LOW_RELEVANCE_PATTERNS = (
    ("readme", "Documentation file"),
    ("docs/", "Documentation directory"),
    ("changelog", "Changelog documentation"),
    ("license", "License file"),
    (".md", "Markdown documentation"),
    (".rst", "Documentation file"),
    (".txt", "Plain text documentation"),
    ("screenshot", "Screenshot asset"),
    (".png", "Image asset"),
    (".jpg", "Image asset"),
    (".jpeg", "Image asset"),
    (".gif", "Image asset"),
    (".svg", "Vector image asset"),
    (".webp", "Image asset"),
    (".css", "Frontend styling"),
    (".scss", "Frontend styling"),
    (".less", "Frontend styling"),
)

STOP_WORDS = {
    "the", "and", "for", "with", "from", "that", "this", "while", "after",
    "before", "into", "over", "under", "error", "failed", "failure", "line",
    "file", "none", "null", "true", "false", "exception", "detected", "related",
    "pattern", "unknown", "production", "staging", "development",
}


def parse_repository(repository: str) -> tuple[str, str]:
    """
    Accept either:
    - https://github.com/owner/repository
    - owner/repository
    """

    repository = repository.strip().rstrip("/")

    if repository.startswith(("https://", "http://")):
        parsed = urlparse(repository)

        if parsed.netloc.lower() != "github.com":
            raise ValueError("Only GitHub repository URLs are supported.")

        repository = parsed.path.strip("/")

    repository = repository.removesuffix(".git")
    parts = repository.split("/")

    if len(parts) != 2 or not all(parts):
        raise ValueError("Invalid repository. Expected owner/repository.")

    return parts[0], parts[1]


def parse_iso_timestamp(value) -> datetime | None:
    """
    Parse an ISO 8601 string or datetime into a timezone-aware UTC datetime.
    Returns None if value is missing or invalid.
    """
    if value is None:
        return None

    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)

    if not isinstance(value, str):
        return None

    raw = value.strip()
    if not raw:
        return None

    # Support trailing 'Z' across Python versions
    if raw.endswith(("Z", "z")):
        raw = raw[:-1] + "+00:00"

    try:
        parsed = datetime.fromisoformat(raw)
    except ValueError:
        return None

    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def filter_commits_before_incident(
    commits: list[dict],
    incident_timestamp,
) -> list[dict]:
    """
    Retain only commits that existed at or before the incident timestamp.
    - Excludes commits created strictly after the incident.
    - Handles missing/invalid timestamps gracefully without crashing.
    - Preserves original commit date strings.
    """
    incident_dt = parse_iso_timestamp(incident_timestamp)
    if incident_dt is None:
        return list(commits)

    filtered = []
    for commit in commits:
        commit_dt = parse_iso_timestamp(commit.get("date"))
        if commit_dt is None:
            # Cannot prove commit is after incident; retain with lower confidence
            filtered.append(commit)
        elif commit_dt <= incident_dt:
            filtered.append(commit)
        # Strictly future commits (commit_dt > incident_dt) are excluded.

    return filtered


def classify_file_relevance(filename: str | None) -> tuple[str, str]:
    """
    Classify a changed file path as ('high' | 'medium' | 'low', reason).
    These are heuristic starting rules, not absolute proof of causation.
    """
    if not filename:
        return "low", "Missing file path"

    normalized = filename.replace("\\", "/").lower()

    for pattern, reason in HIGH_RELEVANCE_PATTERNS:
        if pattern in normalized:
            return "high", reason

    for pattern, reason in LOW_RELEVANCE_PATTERNS:
        if pattern in normalized:
            return "low", reason

    for pattern, reason in MEDIUM_RELEVANCE_PATTERNS:
        if pattern in normalized:
            return "medium", reason

    return "medium", "Application source file"


def _extract_incident_keywords(incident: dict, signals: list[str] | None) -> set[str]:
    text_parts = [
        str(incident.get("service") or ""),
        str(incident.get("error_type") or ""),
        str(incident.get("error_message") or ""),
        str(incident.get("stack_trace") or ""),
    ]
    if signals:
        text_parts.extend(sig.replace("_", " ") for sig in signals)

    combined = " ".join(text_parts).lower()
    # Split CamelCase/snake_case/punctuation into tokens >= 3 chars
    raw_tokens = re.findall(r"[a-z0-9]+", combined)
    keywords = {
        tok
        for tok in raw_tokens
        if len(tok) >= 3 and tok not in STOP_WORDS and not tok.isdigit()
    }
    return keywords


def correlate_and_rank_commits(
    commits: list[dict],
    incident: dict,
    signals: list[str] | None = None,
) -> list[dict]:
    """
    Rank commits using a transparent heuristic score (0-100, NOT a probability):
    - Changed-file relevance (0-40 points)
    - Commit recency relative to incident timestamp (0-25 points)
    - Keyword overlap across message, file paths, and diff patches (0-35 points)

    Retains low-relevance commits at the bottom with explicit explanations.
    """
    incident_dt = parse_iso_timestamp(incident.get("timestamp"))
    keywords = _extract_incident_keywords(incident, signals)

    ranked = []
    for commit in commits:
        reasons = []
        changed_files = commit.get("changed_files") or []
        enriched_files = []

        high_count = 0
        medium_count = 0
        low_count = 0

        for file_item in changed_files:
            fname = file_item.get("filename")
            level, file_reason = classify_file_relevance(fname)
            if level == "high":
                high_count += 1
            elif level == "medium":
                medium_count += 1
            else:
                low_count += 1

            enriched_files.append({
                **file_item,
                "file_relevance": level,
                "file_relevance_reason": file_reason,
            })

        # 1. File relevance score (0-40)
        if high_count > 0:
            file_score = min(40, 30 + (high_count - 1) * 5)
            reasons.append(f"{high_count} high-relevance file(s) changed")
        elif medium_count > 0:
            file_score = 18
            reasons.append(f"{medium_count} medium-relevance file(s) changed")
        elif low_count > 0:
            file_score = 5
            reasons.append(f"Only low-relevance/documentation/asset file(s) changed ({low_count})")
        else:
            file_score = 5
            reasons.append("No changed file metadata available")

        # 2. Recency relative to incident timestamp (0-25)
        commit_dt = parse_iso_timestamp(commit.get("date"))
        if incident_dt is not None and commit_dt is not None:
            age_hours = (incident_dt - commit_dt).total_seconds() / 3600.0
            if age_hours < 0:
                # Defensive guard in case caller did not pre-filter
                recency_score = 0
                reasons.append("Commit timestamp is after incident timestamp")
            elif age_hours <= 1:
                recency_score = 25
                reasons.append("Committed within 1 hour before incident")
            elif age_hours <= 6:
                recency_score = 20
                reasons.append("Committed within 6 hours before incident")
            elif age_hours <= 24:
                recency_score = 15
                reasons.append("Committed within 24 hours before incident")
            elif age_hours <= 72:
                recency_score = 10
                reasons.append("Committed within 72 hours before incident")
            elif age_hours <= 168:
                recency_score = 5
                reasons.append("Committed within 7 days before incident")
            else:
                recency_score = 2
                reasons.append("Committed more than 7 days before incident")
        elif commit_dt is None:
            recency_score = 0
            reasons.append("Commit timestamp missing or invalid")
        else:
            recency_score = 2
            reasons.append("Incident timestamp missing or invalid; recency not scored")

        # 3. Keyword overlap (0-35)
        message_lower = str(commit.get("message") or "").lower()
        file_and_patch_text = " ".join(
            f"{f.get('filename') or ''} {f.get('patch') or ''}"
            for f in enriched_files
        ).lower()

        msg_matches = sorted(kw for kw in keywords if kw in message_lower)
        diff_matches = sorted(kw for kw in keywords if kw in file_and_patch_text and kw not in msg_matches)

        msg_score = min(20, len(msg_matches) * 10)
        diff_score = min(15, len(diff_matches) * 7)
        keyword_score = msg_score + diff_score

        if msg_matches:
            reasons.append(f"Commit message matches: {', '.join(msg_matches[:5])}")
        if diff_matches:
            reasons.append(f"Changed files/diffs match: {', '.join(diff_matches[:5])}")
        if not msg_matches and not diff_matches:
            reasons.append("No direct keyword overlap with incident symptoms")

        total_score = min(100, file_score + recency_score + keyword_score)

        if total_score >= 60:
            relevance_level = "high"
        elif total_score >= 30:
            relevance_level = "medium"
        else:
            relevance_level = "low"

        ranked.append({
            **commit,
            "changed_files": enriched_files,
            "relevance_score": total_score,
            "relevance_level": relevance_level,
            "score_breakdown": {
                "file_relevance": file_score,
                "recency": recency_score,
                "keyword_overlap": keyword_score,
            },
            "relevance_explanation": "; ".join(reasons),
        })

    ranked.sort(
        key=lambda item: (
            item["relevance_score"],
            parse_iso_timestamp(item.get("date")) or datetime.min.replace(tzinfo=timezone.utc),
        ),
        reverse=True,
    )
    return ranked


def get_recent_commits(
    repository: str,
    limit: int = 10,
    until: str | datetime | None = None,
) -> list[dict]:
    """
    Fetch recent commits from a public GitHub repository.
    If `until` is provided and parses cleanly, requests only commits up to that timestamp.
    """

    if not 1 <= limit <= 100:
        raise ValueError("Limit must be between 1 and 100.")

    owner, repo = parse_repository(repository)

    url = f"{GITHUB_API}/repos/{owner}/{repo}/commits"

    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "Incident-Triage-Agent",
        "X-GitHub-Api-Version": "2022-11-28",
    }

    params = {"per_page": limit}
    until_dt = parse_iso_timestamp(until)
    if until_dt is not None:
        params["until"] = until_dt.strftime("%Y-%m-%dT%H:%M:%SZ")

    response = httpx.get(
        url,
        headers=headers,
        params=params,
        timeout=20.0,
    )

    if response.status_code == 404:
        raise ValueError("Repository not found or not publicly accessible.")

    if response.status_code == 403:
        raise RuntimeError(
            "GitHub API access denied or rate limit exceeded."
        )

    response.raise_for_status()

    commits = response.json()

    results = []

    for item in commits:
        commit = item.get("commit", {})
        author = commit.get("author") or {}

        results.append({
            "sha": item.get("sha"),
            "message": commit.get("message"),
            "author": author.get("name"),
            "date": author.get("date"),
            "url": item.get("html_url"),
        })

    return results


def get_commit_details(repository: str, sha: str) -> dict:
    """
    Fetch details and changed files for a specific commit.
    """

    owner, repo = parse_repository(repository)

    url = f"{GITHUB_API}/repos/{owner}/{repo}/commits/{sha}"

    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "Incident-Triage-Agent",
        "X-GitHub-Api-Version": "2022-11-28",
    }

    response = httpx.get(
        url,
        headers=headers,
        timeout=20.0,
    )

    if response.status_code == 404:
        raise ValueError("Commit not found or repository inaccessible.")

    response.raise_for_status()

    data = response.json()

    changed_files = []

    for file in data.get("files", []):
        changed_files.append({
            "filename": file.get("filename"),
            "status": file.get("status"),
            "additions": file.get("additions"),
            "deletions": file.get("deletions"),
            "changes": file.get("changes"),
            "patch": (file.get("patch") or "")[:5000],
        })

    return {
        "sha": data.get("sha"),
        "message": data.get("commit", {}).get("message"),
        "author": data.get("commit", {}).get("author", {}).get("name"),
        "date": data.get("commit", {}).get("author", {}).get("date"),
        "changed_files": changed_files,
    }
