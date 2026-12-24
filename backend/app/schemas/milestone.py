from datetime import UTC, datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class MilestoneStatus(str, Enum):
    """Lifecycle statuses for startup project milestones."""

    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    BLOCKED = "blocked"


class MilestonePriority(str, Enum):
    """Priority levels for startup project milestones."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


def _strip_text(value: object) -> object:
    if isinstance(value, str):
        return value.strip()
    return value


def _normalize_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


class MilestoneCreateRequest(BaseModel):
    """Payload to create a milestone for an owned startup project."""

    model_config = ConfigDict(extra="ignore")

    title: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=2000)
    status: MilestoneStatus = Field(default=MilestoneStatus.PENDING)
    priority: MilestonePriority = Field(default=MilestonePriority.MEDIUM)
    due_date: datetime | None = None

    @field_validator("title", "description", mode="before")
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _strip_text(value)

    @field_validator("due_date", mode="after")
    @classmethod
    def normalize_due_date(cls, value: datetime | None) -> datetime | None:
        return _normalize_utc(value)


class MilestoneUpdateRequest(BaseModel):
    """Partial update payload for an existing milestone."""

    model_config = ConfigDict(extra="ignore")

    title: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    status: MilestoneStatus | None = None
    priority: MilestonePriority | None = None
    due_date: datetime | None = None

    @field_validator("title", "description", mode="before")
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _strip_text(value)

    @field_validator("due_date", mode="after")
    @classmethod
    def normalize_due_date(cls, value: datetime | None) -> datetime | None:
        return _normalize_utc(value)

    @model_validator(mode="after")
    def require_valid_updates(self) -> "MilestoneUpdateRequest":
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided for update.")
        for field_name in self.model_fields_set:
            if field_name == "due_date":
                continue
            if getattr(self, field_name) is None:
                raise ValueError(f"Field '{field_name}' cannot be null.")
        return self


class MilestoneProgressSummary(BaseModel):
    """Deterministic progress metrics calculated across all project milestones."""

    total: int = Field(ge=0)
    completed: int = Field(ge=0)
    in_progress: int = Field(ge=0)
    pending: int = Field(ge=0)
    blocked: int = Field(ge=0)
    completion_percent: float = Field(ge=0.0, le=100.0)


class MilestoneResponse(BaseModel):
    """Public milestone representation excluding internal MongoDB fields."""

    id: str
    project_id: str
    user_id: str
    title: str
    description: str
    status: str
    priority: str
    due_date: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class MilestoneListResponse(BaseModel):
    """Milestones for a project paired with project-wide completion progress."""

    project_id: str
    items: list[MilestoneResponse]
    progress: MilestoneProgressSummary
