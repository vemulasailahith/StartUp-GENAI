import re
from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CURRENCY_PATTERN = re.compile(r"^[A-Z]{3}$")


class ProjectStatus(str, Enum):
    """Lifecycle statuses for startup projects."""

    DRAFT = "draft"
    ANALYZING = "analyzing"
    VALIDATED = "validated"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    ARCHIVED = "archived"


class ProjectSortField(str, Enum):
    """Allowlisted fields for sorting project lists."""

    UPDATED_AT = "updated_at"
    CREATED_AT = "created_at"
    TITLE = "title"
    INITIAL_BUDGET = "initial_budget"


class SortOrder(str, Enum):
    """Sort direction options."""

    ASC = "asc"
    DESC = "desc"


def _strip_text(value: object) -> object:
    if isinstance(value, str):
        return value.strip()
    return value


def _normalize_currency(value: object) -> object:
    if isinstance(value, str):
        normalized = value.strip().upper()
        if not CURRENCY_PATTERN.match(normalized):
            raise ValueError("Currency must be a 3-letter uppercase code (e.g. USD).")
        return normalized
    return value


class ProjectCreateRequest(BaseModel):
    """Payload for creating a new startup project.

    Ownership (`user_id`), status (`draft`), and timestamps are always set server-side.
    """

    model_config = ConfigDict(extra="ignore")

    title: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=10, max_length=5000)
    industry: str = Field(min_length=2, max_length=80)
    target_location: str = Field(min_length=2, max_length=120)
    target_customers: str = Field(min_length=2, max_length=500)
    initial_budget: float = Field(ge=0, allow_inf_nan=False)
    currency: str = Field(default="USD", min_length=3, max_length=3)

    @field_validator(
        "title",
        "description",
        "industry",
        "target_location",
        "target_customers",
        mode="before",
    )
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _strip_text(value)

    @field_validator("currency", mode="before")
    @classmethod
    def normalize_currency_field(cls, value: object) -> object:
        return _normalize_currency(value)


class ProjectUpdateRequest(BaseModel):
    """Partial update payload for an existing startup project."""

    model_config = ConfigDict(extra="ignore")

    title: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, min_length=10, max_length=5000)
    industry: str | None = Field(default=None, min_length=2, max_length=80)
    target_location: str | None = Field(default=None, min_length=2, max_length=120)
    target_customers: str | None = Field(default=None, min_length=2, max_length=500)
    initial_budget: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    status: ProjectStatus | None = Field(default=None)

    @field_validator(
        "title",
        "description",
        "industry",
        "target_location",
        "target_customers",
        mode="before",
    )
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _strip_text(value)

    @field_validator("currency", mode="before")
    @classmethod
    def normalize_currency_field(cls, value: object) -> object:
        return _normalize_currency(value)

    @model_validator(mode="after")
    def require_at_least_one_non_null_field(self) -> "ProjectUpdateRequest":
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided for update.")
        for field_name in self.model_fields_set:
            if getattr(self, field_name) is None:
                raise ValueError(f"Field '{field_name}' cannot be null.")
        return self


class ProjectResponse(BaseModel):
    """Public startup project representation excluding internal MongoDB fields."""

    id: str
    user_id: str
    title: str
    description: str
    industry: str
    target_location: str
    target_customers: str
    initial_budget: float
    currency: str
    status: str
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ProjectListResponse(BaseModel):
    """Paginated list of startup projects owned by the authenticated user."""

    items: list[ProjectResponse]
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    limit: int = Field(ge=1)
    pages: int = Field(ge=0)
