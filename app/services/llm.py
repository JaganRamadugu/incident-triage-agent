from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv
import json

load_dotenv()

llm = ChatGoogleGenerativeAI(
    model="gemini-3.5-flash-lite",
    temperature=0.1,
    max_retries=2
)

from app.schemas.diagnosis import IncidentDiagnosis


diagnosis_llm = llm.with_structured_output(
    IncidentDiagnosis
)


def diagnose_incident(incident, signals, github_commits=None):
    github_evidence = json.dumps(
    github_commits or [],
    indent=2
    )

    prompt = f"""
    You are a production incident investigation assistant.

    Analyze the following incident carefully.

    INCIDENT DETAILS:
    {incident}

    DETECTED SIGNALS:
    {signals}

    TASK:
    1. Identify possible technical root causes.
    2. Explain the reasoning behind each cause.
    3. Provide confidence scores between 0 and 1.
    4. Recommend practical investigation checks.
    5. Identify evidence actually present in the incident.

    IMPORTANT RULES:
    - Do not invent logs, metrics, commits or evidence.
    - Distinguish hypotheses from confirmed facts.
    - Multiple possible causes are acceptable.
    - If evidence is insufficient, explicitly say so.
    - Do not claim a root cause is confirmed without proof.

        GITHUB COMMIT EVIDENCE:
    {github_evidence}

    GITHUB ANALYSIS INSTRUCTIONS:
    - Examine commit messages and actual changed files.
    - Compare code changes with the incident symptoms.
    - Identify potentially related changes.
    - Explain why a change may or may not be relevant.
    - Do not assume a commit caused the incident merely because
    it occurred earlier.
    - If the available diffs do not explain the error,
    explicitly state that.
    - Treat commit history as evidence, not proof of causation.
    """

    result = diagnosis_llm.invoke(prompt)

    return result.model_dump()