from datetime import datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.analysis import (
    REPORT_TYPE_COMPETITOR_ANALYSIS,
    REPORT_TYPE_IDEA_ANALYSIS,
    REPORT_TYPE_IDEA_VALIDATION,
    REPORT_TYPE_MARKET_RESEARCH,
    REPORT_TYPE_SWOT_ANALYSIS,
)
from app.schemas.business_plan import REPORT_TYPE_BUSINESS_PLAN
from app.schemas.canvas import REPORT_TYPE_BUSINESS_MODEL_CANVAS
from app.schemas.finance import REPORT_TYPE_FINANCIAL_PLAN
from app.schemas.pitch_deck import REPORT_TYPE_PITCH_DECK


class ReportType(str, Enum):
    """Supported persisted report types in the reports collection."""

    IDEA_ANALYSIS = REPORT_TYPE_IDEA_ANALYSIS
    IDEA_VALIDATION = REPORT_TYPE_IDEA_VALIDATION
    SWOT_ANALYSIS = REPORT_TYPE_SWOT_ANALYSIS
    MARKET_RESEARCH = REPORT_TYPE_MARKET_RESEARCH
    COMPETITOR_ANALYSIS = REPORT_TYPE_COMPETITOR_ANALYSIS
    BUSINESS_MODEL_CANVAS = REPORT_TYPE_BUSINESS_MODEL_CANVAS
    FINANCIAL_PLAN = REPORT_TYPE_FINANCIAL_PLAN
    BUSINESS_PLAN = REPORT_TYPE_BUSINESS_PLAN
    PITCH_DECK = REPORT_TYPE_PITCH_DECK
    PROJECT_COMPARISON = "project_comparison"


class ReportSummaryResponse(BaseModel):
    """Lightweight metadata summary for saved project reports."""

    id: str
    project_id: str
    user_id: str
    report_type: str
    model_id: str = ""
    search_provider: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ReportListResponse(BaseModel):
    """Paginated list of saved report summaries for an owned project."""

    items: list[ReportSummaryResponse]
    total: int
    page: int
    limit: int
    total_pages: int


class ReportDetailResponse(BaseModel):
    """Complete saved report document returned without internal MongoDB fields."""

    id: str
    project_id: str
    user_id: str
    report_type: str
    model_id: str = ""
    search_provider: str | None = None
    search_query: str | None = None
    analysis: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime | None = None
    updated_at: datetime | None = None
