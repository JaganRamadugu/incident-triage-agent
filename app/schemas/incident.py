from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime, timezone


class Incident(BaseModel):

    service: str

    error_type: str

    error_message: str

    stack_trace: Optional[str] = None

    severity: str = "medium"

    timestamp: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc)
    )

    repository: Optional[str] = None

    environment: str = "production"