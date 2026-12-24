from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.analysis import SourceReference

REPORT_TYPE_PROJECT_COMPARISON = "project_comparison"
MAX_COMPARISON_COMPETITORS_PER_PROJECT = 5
BUSINESS_MODEL_UNAVAILABLE = "Not found in retrieved sources"
PRICING_UNAVAILABLE = "Not publicly available"
COMPARISON_DISCLAIMER = (
    "This comparison separates saved project facts, point-in-time retrieved "
    "web sources, and AI-generated interpretations. External information is not "
    "guaranteed to be complete or current. Missing publication dates are marked "
    "explicitly and never substituted with retrieval timestamps."
)


def _clean_text(value: object) -> object:
    if isinstance(value, str):
        return value.strip()
    return value


def _clean_string_list(value: object) -> object:
    if isinstance(value, list):
        return [
            item.strip()
            for item in value
            if isinstance(item, str) and item.strip()
        ]
    return value


class ProjectComparisonRequest(BaseModel):
    """Request payload to compare 2–5 unique owned startup projects."""

    model_config = ConfigDict(extra="ignore")

    project_ids: list[str] = Field(min_length=2, max_length=5)
    include_external_competitors: bool = True
    force_refresh_research: bool = False
    force_refresh_comparison: bool = False

    @field_validator("project_ids", mode="before")
    @classmethod
    def validate_unique_project_ids(cls, value: object) -> object:
        if not isinstance(value, list):
            return value
        cleaned: list[str] = []
        seen: set[str] = set()
        for item in value:
            if not isinstance(item, str) or not item.strip():
                raise ValueError("Each project ID must be a non-empty string.")
            pid = item.strip()
            if pid in seen:
                raise ValueError("Duplicate project IDs are not allowed.")
            seen.add(pid)
            cleaned.append(pid)
        return cleaned


class ComparisonSourceReference(SourceReference):
    """Source reference explicitly distinguishing publication date availability."""

    date_status: Literal["available", "publication_date_unavailable"] = (
        "publication_date_unavailable"
    )


class ExternalCompetitorProfile(BaseModel):
    """Enriched external competitor backed strictly by retrieved source URLs."""

    name: str = Field(min_length=1, max_length=200)
    product_or_service: str = Field(min_length=1, max_length=600)
    target_customers: str = Field(min_length=1, max_length=500)
    main_features: list[str] = Field(default_factory=list, max_length=10)
    business_model: str = Field(default=BUSINESS_MODEL_UNAVAILABLE, max_length=300)
    pricing: str = Field(default=PRICING_UNAVAILABLE, max_length=300)
    strengths: list[str] = Field(default_factory=list, max_length=10)
    weaknesses: list[str] = Field(default_factory=list, max_length=10)
    differentiation_notes: str = Field(default="", max_length=600)
    source_urls: list[str] = Field(min_length=1, max_length=10)

    @field_validator(
        "name",
        "product_or_service",
        "target_customers",
        "business_model",
        "pricing",
        "differentiation_notes",
        mode="before",
    )
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _clean_text(value)

    @field_validator("business_model", mode="after")
    @classmethod
    def default_business_model(cls, value: str) -> str:
        return value or BUSINESS_MODEL_UNAVAILABLE

    @field_validator("pricing", mode="after")
    @classmethod
    def default_pricing(cls, value: str) -> str:
        return value or PRICING_UNAVAILABLE

    @field_validator(
        "main_features",
        "strengths",
        "weaknesses",
        "source_urls",
        mode="before",
    )
    @classmethod
    def strip_list_fields(cls, value: object) -> object:
        return _clean_string_list(value)


class EnrichedCompetitorAIOutput(BaseModel):
    """Structured AI output extracting enriched external competitors."""

    competitors: list[ExternalCompetitorProfile] = Field(
        default_factory=list,
        max_length=10,
    )
    retrieved_facts: list[str] = Field(default_factory=list, max_length=12)
    ai_analysis: list[str] = Field(default_factory=list, max_length=12)
    assumptions_and_unavailable: list[str] = Field(
        default_factory=list,
        max_length=12,
    )

    @field_validator(
        "retrieved_facts",
        "ai_analysis",
        "assumptions_and_unavailable",
        mode="before",
    )
    @classmethod
    def strip_list_fields(cls, value: object) -> object:
        return _clean_string_list(value)


class InternalProjectSnapshot(BaseModel):
    """Saved factual snapshot for a single project (no auto-generated data)."""

    project_id: str
    title: str
    description: str
    industry: str
    target_location: str
    target_customers: str
    initial_budget: float
    currency: str
    status: str
    problem_statement: str | None = None
    proposed_solution: str | None = None
    value_proposition: str | None = None
    feasibility_score: int | None = None
    validation_score: int | None = None
    problem_solution_fit: str | None = None
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    opportunities: list[str] = Field(default_factory=list)
    threats: list[str] = Field(default_factory=list)
    financial_summary: dict[str, Any] | None = None
    saved_reports_used: list[str] = Field(default_factory=list)
    missing_reports: list[str] = Field(default_factory=list)


class ProjectExternalCompetitorComparison(BaseModel):
    """Per-project external competitor comparison with 3-way provenance separation."""

    project_id: str
    project_title: str
    research_status: Literal[
        "saved_report_reused",
        "fresh_research",
        "no_results",
        "unavailable",
        "skipped",
    ]
    status_reason: str | None = None
    search_query: str | None = None
    retrieved_at: datetime | None = None
    competitors: list[ExternalCompetitorProfile] = Field(default_factory=list)
    retrieved_facts: list[str] = Field(default_factory=list)
    ai_analysis: list[str] = Field(default_factory=list)
    assumptions_and_unavailable: list[str] = Field(default_factory=list)
    sources: list[ComparisonSourceReference] = Field(default_factory=list)


class CrossProjectSynthesisAIOutput(BaseModel):
    """AI-generated cross-project interpretation separated from saved project facts."""

    executive_summary: str = Field(min_length=1, max_length=2500)
    similarities: list[str] = Field(min_length=1, max_length=10)
    key_differences: list[str] = Field(min_length=1, max_length=10)
    relative_strengths_by_project: dict[str, list[str]] = Field(default_factory=dict)
    potential_opportunities: list[str] = Field(min_length=1, max_length=10)
    assumptions_and_limitations: list[str] = Field(min_length=1, max_length=10)

    @field_validator("executive_summary", mode="before")
    @classmethod
    def strip_text(cls, value: object) -> object:
        return _clean_text(value)

    @field_validator(
        "similarities",
        "key_differences",
        "potential_opportunities",
        "assumptions_and_limitations",
        mode="before",
    )
    @classmethod
    def strip_lists(cls, value: object) -> object:
        return _clean_string_list(value)


class ProjectComparisonSettings(BaseModel):
    """Request options persisted alongside a saved comparison report."""

    include_external_competitors: bool = True
    force_refresh_research: bool = False
    force_refresh_comparison: bool = False


class ProjectComparisonResponse(BaseModel):
    """Full persisted comparison report across 2–5 startup projects."""

    id: str
    project_id: str
    user_id: str
    report_type: Literal["project_comparison"] = REPORT_TYPE_PROJECT_COMPARISON
    model_id: str
    compared_project_ids: list[str]
    settings: ProjectComparisonSettings
    internal_comparison: list[InternalProjectSnapshot]
    external_competitors: list[ProjectExternalCompetitorComparison]
    ai_synthesis: CrossProjectSynthesisAIOutput
    disclaimer: str = COMPARISON_DISCLAIMER
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ProjectComparisonSummaryResponse(BaseModel):
    """Lightweight summary returned when listing saved comparisons."""

    id: str
    project_id: str
    user_id: str
    report_type: Literal["project_comparison"] = REPORT_TYPE_PROJECT_COMPARISON
    compared_project_ids: list[str]
    include_external_competitors: bool
    model_id: str = ""
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ProjectComparisonListResponse(BaseModel):
    """Paginated list of saved project comparison summaries."""

    items: list[ProjectComparisonSummaryResponse]
    total: int
    page: int
    limit: int
    total_pages: int
