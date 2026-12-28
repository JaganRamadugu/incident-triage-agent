import json

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI

from app.schemas.diagnosis import IncidentDiagnosis

load_dotenv()

llm = ChatGoogleGenerativeAI(
    model="gemini-3.5-flash-lite",
    temperature=0.1,
    max_retries=2,
)

diagnosis_llm = llm.with_structured_output(IncidentDiagnosis)


def _format_ranked_commits_for_prompt(github_commits: list[dict] | None) -> str:
    """
    Build a compact JSON representation of ranked commits to avoid oversized prompts
    while preserving relevance metadata, changed file paths, and truncated diff snippets.
    """
    if not github_commits:
        return "[]"

    compact = []
    for commit in github_commits:
        files = []
        for f in (commit.get("changed_files") or [])[:10]:
            files.append({
                "filename": f.get("filename"),
                "status": f.get("status"),
                "additions": f.get("additions"),
                "deletions": f.get("deletions"),
                "file_relevance": f.get("file_relevance"),
                "file_relevance_reason": f.get("file_relevance_reason"),
                "patch_snippet": (f.get("patch") or "")[:1500],
            })

        compact.append({
            "sha": commit.get("sha"),
            "date": commit.get("date"),
            "author": commit.get("author"),
            "message": commit.get("message"),
            "relevance_score_heuristic_0_to_100": commit.get("relevance_score"),
            "relevance_level": commit.get("relevance_level"),
            "relevance_explanation": commit.get("relevance_explanation"),
            "changed_files": files,
        })

    return json.dumps(compact, indent=2)


def diagnose_incident(incident, signals, github_commits=None, github_error=None):
    github_evidence = _format_ranked_commits_for_prompt(github_commits)
    github_status_note = (
        f"GitHub retrieval error: {github_error}"
        if github_error
        else "GitHub commit evidence retrieved and ranked before the incident timestamp."
    )

    prompt = f"""
    You are a production incident investigation assistant.

    Analyze the following incident carefully using only the evidence provided.

    INCIDENT DETAILS:
    {json.dumps(incident, indent=2, default=str)}

    DETECTED SIGNALS:
    {json.dumps(signals or [], indent=2)}

    GITHUB STATUS:
    {github_status_note}

    RANKED GITHUB COMMIT EVIDENCE (ordered by heuristic relevance score, NOT probability):
    {github_evidence}

    TASK:
    1. Identify possible technical root causes.
    2. Explain the reasoning behind each cause.
    3. Provide model-estimated confidence values between 0 and 1 (these are estimates, not calibrated probabilities).
    4. Recommend practical investigation checks to verify or rule out each hypothesis.
    5. List only evidence actually present in the incident or ranked GitHub data.

    IMPORTANT RULES:
    - Never invent logs, metrics, code changes, commits, or evidence.
    - Compare incident symptoms directly against actual changed files and diff snippets.
    - Identify potentially relevant commits and explain why each commit is or is not relevant.
    - Treat heuristic relevance scores strictly as ranking hints, never as proof or probabilities.
    - Distinguish observed evidence from unverified hypotheses.
    - Never claim a commit caused the incident without direct supporting evidence.
    - Explicitly state when the available evidence is insufficient to explain the incident.
    - If GitHub evidence is unavailable or errored, proceed using the available incident details and note the gap.
    """

    result = diagnosis_llm.invoke(prompt)

    return result.model_dump()
