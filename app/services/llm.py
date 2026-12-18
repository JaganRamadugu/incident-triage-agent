from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv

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


def diagnose_incident(incident, signals):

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
    """

    result = diagnosis_llm.invoke(prompt)

    return result.model_dump()