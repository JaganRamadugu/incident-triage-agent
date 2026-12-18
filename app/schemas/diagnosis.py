from pydantic import BaseModel, Field
from typing import List


class RootCause(BaseModel):

    cause: str = Field(
        description="A possible technical root cause"
    )

    reasoning: str = Field(
        description="Why this cause could explain the incident"
    )

    confidence: float = Field(
        ge=0.0,
        le=1.0,
        description="Confidence between 0 and 1"
    )


class IncidentDiagnosis(BaseModel):

    possible_root_causes: List[RootCause]

    recommended_checks: List[str]

    evidence: List[str]

    overall_summary: str