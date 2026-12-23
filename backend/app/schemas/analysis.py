from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

REPORT_TYPE_IDEA_ANALYSIS = "idea_analysis"
REPORT_TYPE_IDEA_VALIDATION = "idea_validation"
REPORT_TYPE_SWOT_ANALYSIS = "swot_analysis"


def _clean_text(value: object) -> object:
    if isinstance(value, str):
        return value.strip()
    return value


def _clean_string_list(value: object) -> object:
    if isinstance(value, list):
        cleaned = [
            item.strip()
            for item in value
            if isinstance(item, str) and item.strip()
        ]
        return cleaned
    return value


class IdeaAnalysisContent(BaseModel):
    """Structured AI-generated startup idea analysis."""

    executive_summary: str = Field(min_length=1, max_length=2000)
    problem_statement: str = Field(min_length=1, max_length=1500)
    proposed_solution: str = Field(min_length=1, max_length=1500)
    target_audience: str = Field(min_length=1, max_length=1000)
    value_proposition: str = Field(min_length=1, max_length=1000)
    strengths: list[str] = Field(min_length=1, max_length=10)
    risks_and_challenges: list[str] = Field(min_length=1, max_length=10)
    key_assumptions: list[str] = Field(min_length=1, max_length=10)
    recommended_next_steps: list[str] = Field(min_length=1, max_length=10)
    feasibility_score: int = Field(ge=0, le=100)

    @field_validator(
        "executive_summary",
        "problem_statement",
        "proposed_solution",
        "target_audience",
        "value_proposition",
        mode="before",
    )
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _clean_text(value)

    @field_validator(
        "strengths",
        "risks_and_challenges",
        "key_assumptions",
        "recommended_next_steps",
        mode="before",
    )
    @classmethod
    def strip_list_fields(cls, value: object) -> object:
        return _clean_string_list(value)


class IdeaAnalysisResponse(BaseModel):
    """Persisted idea analysis report returned by the API."""

    id: str
    project_id: str
    user_id: str
    report_type: Literal["idea_analysis"] = REPORT_TYPE_IDEA_ANALYSIS
    model_id: str
    analysis: IdeaAnalysisContent
    created_at: datetime | None = None
    updated_at: datetime | None = None


class IdeaValidationContent(BaseModel):
    """Structured AI-generated preliminary startup idea validation."""

    problem_solution_fit: str = Field(min_length=1, max_length=1500)
    strengths: list[str] = Field(min_length=1, max_length=10)
    weaknesses: list[str] = Field(min_length=1, max_length=10)
    market_opportunities: list[str] = Field(min_length=1, max_length=10)
    risks_and_challenges: list[str] = Field(min_length=1, max_length=10)
    feasibility_assessment: str = Field(min_length=1, max_length=1500)
    key_assumptions: list[str] = Field(min_length=1, max_length=10)
    actionable_recommendations: list[str] = Field(min_length=1, max_length=10)
    validation_score: int = Field(ge=0, le=100)
    score_limitations: str = Field(min_length=1, max_length=1000)

    @field_validator(
        "problem_solution_fit",
        "feasibility_assessment",
        "score_limitations",
        mode="before",
    )
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _clean_text(value)

    @field_validator(
        "strengths",
        "weaknesses",
        "market_opportunities",
        "risks_and_challenges",
        "key_assumptions",
        "actionable_recommendations",
        mode="before",
    )
    @classmethod
    def strip_list_fields(cls, value: object) -> object:
        return _clean_string_list(value)


class IdeaValidationResponse(BaseModel):
    """Persisted idea validation report returned by the API."""

    id: str
    project_id: str
    user_id: str
    report_type: Literal["idea_validation"] = REPORT_TYPE_IDEA_VALIDATION
    model_id: str
    analysis: IdeaValidationContent
    created_at: datetime | None = None
    updated_at: datetime | None = None


class SwotAnalysisContent(BaseModel):
    """Structured AI-generated SWOT analysis."""

    strengths: list[str] = Field(min_length=1, max_length=10)
    weaknesses: list[str] = Field(min_length=1, max_length=10)
    opportunities: list[str] = Field(min_length=1, max_length=10)
    threats: list[str] = Field(min_length=1, max_length=10)
    strategic_recommendations: list[str] = Field(min_length=1, max_length=10)

    @field_validator(
        "strengths",
        "weaknesses",
        "opportunities",
        "threats",
        "strategic_recommendations",
        mode="before",
    )
    @classmethod
    def strip_list_fields(cls, value: object) -> object:
        return _clean_string_list(value)


class SwotAnalysisResponse(BaseModel):
    """Persisted SWOT analysis report returned by the API."""

    id: str
    project_id: str
    user_id: str
    report_type: Literal["swot_analysis"] = REPORT_TYPE_SWOT_ANALYSIS
    model_id: str
    analysis: SwotAnalysisContent
    created_at: datetime | None = None
    updated_at: datetime | None = None
