from typing import Literal, Optional

from pydantic import BaseModel, Field


ApprovalActionType = Literal["github_issue", "slack_notification"]
ApprovalStatus = Literal["pending", "approved", "rejected", "executed", "failed"]
ApprovalDecision = Literal["approve", "reject"]


class ApprovalCreateRequest(BaseModel):
    report_id: str = Field(..., min_length=1, description="Persisted investigation report ID")
    action_type: ApprovalActionType


class ApprovalDecisionRequest(BaseModel):
    decision: ApprovalDecision
    reviewer_comment: Optional[str] = Field(
        default=None,
        max_length=2000,
        description="Optional human reviewer note explaining the decision",
    )
    expected_payload_hash: Optional[str] = Field(
        default=None,
        description="Optional SHA-256 hash to guarantee the reviewed proposal was not modified",
    )
