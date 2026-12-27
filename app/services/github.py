
import httpx
from urllib.parse import urlparse


GITHUB_API = "https://api.github.com"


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


def get_recent_commits(repository: str, limit: int = 10) -> list[dict]:
    """
    Fetch recent commits from a public GitHub repository.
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

    response = httpx.get(
        url,
        headers=headers,
        params={"per_page": limit},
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
