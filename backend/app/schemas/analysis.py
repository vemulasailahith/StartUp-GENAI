from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

REPORT_TYPE_IDEA_ANALYSIS = "idea_analysis"
REPORT_TYPE_IDEA_VALIDATION = "idea_validation"
REPORT_TYPE_SWOT_ANALYSIS = "swot_analysis"
REPORT_TYPE_MARKET_RESEARCH = "market_research"
REPORT_TYPE_COMPETITOR_ANALYSIS = "competitor_analysis"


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


class SourceReference(BaseModel):
    """Actual external web source retrieved from a search provider."""

    title: str = Field(min_length=1, max_length=500)
    url: str = Field(min_length=1, max_length=2000)
    snippet: str = Field(min_length=1, max_length=3000)
    retrieved_at: datetime
    published_date: str | None = Field(default=None, max_length=100)
    provider: Literal["tavily"] = "tavily"

    @field_validator("url", mode="after")
    @classmethod
    def validate_http_url(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned.lower().startswith(("https://", "http://")):
            raise ValueError("Source URL must use http:// or https://.")
        return cleaned


class CustomerPersona(BaseModel):
    """Structured customer persona grounded in project and research inputs."""

    name: str = Field(min_length=1, max_length=120)
    description: str = Field(min_length=1, max_length=600)
    pain_points: list[str] = Field(min_length=1, max_length=8)
    goals: list[str] = Field(min_length=1, max_length=8)

    @field_validator("name", "description", mode="before")
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _clean_text(value)

    @field_validator("pain_points", "goals", mode="before")
    @classmethod
    def strip_list_fields(cls, value: object) -> object:
        return _clean_string_list(value)


class MarketResearchAIOutput(BaseModel):
    """AI-generated synthesis separate from raw retrieved search results."""

    industry_overview: str = Field(min_length=1, max_length=2000)
    target_market_and_segments: list[str] = Field(min_length=1, max_length=10)
    customer_personas: list[CustomerPersona] = Field(min_length=1, max_length=5)
    market_trends: list[str] = Field(min_length=1, max_length=10)
    customer_needs: list[str] = Field(min_length=1, max_length=10)
    market_opportunities: list[str] = Field(min_length=1, max_length=10)
    preliminary_demand_assessment: str = Field(min_length=1, max_length=1500)
    market_entry_recommendations: list[str] = Field(min_length=1, max_length=10)
    retrieved_facts: list[str] = Field(min_length=1, max_length=12)
    ai_interpretations: list[str] = Field(min_length=1, max_length=12)
    assumptions_and_limitations: list[str] = Field(min_length=1, max_length=10)
    cited_source_urls: list[str] = Field(default_factory=list, max_length=20)

    @field_validator(
        "industry_overview",
        "preliminary_demand_assessment",
        mode="before",
    )
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _clean_text(value)

    @field_validator(
        "target_market_and_segments",
        "market_trends",
        "customer_needs",
        "market_opportunities",
        "market_entry_recommendations",
        "retrieved_facts",
        "ai_interpretations",
        "assumptions_and_limitations",
        "cited_source_urls",
        mode="before",
    )
    @classmethod
    def strip_list_fields(cls, value: object) -> object:
        return _clean_string_list(value)


class MarketResearchContent(MarketResearchAIOutput):
    """Market research report content storing retrieved sources separately."""

    sources: list[SourceReference] = Field(min_length=1)


class MarketResearchResponse(BaseModel):
    """Persisted market research report returned by the API."""

    id: str
    project_id: str
    user_id: str
    report_type: Literal["market_research"] = REPORT_TYPE_MARKET_RESEARCH
    model_id: str
    search_provider: str = "tavily"
    search_query: str
    analysis: MarketResearchContent
    created_at: datetime | None = None
    updated_at: datetime | None = None


class CompetitorProfile(BaseModel):
    """Structured competitor entry backed by verified retrieved source URLs."""

    name: str = Field(min_length=1, max_length=200)
    product_or_service: str = Field(min_length=1, max_length=600)
    target_customers: str = Field(min_length=1, max_length=500)
    main_features: list[str] = Field(min_length=1, max_length=10)
    strengths: list[str] = Field(min_length=1, max_length=10)
    weaknesses: list[str] = Field(min_length=1, max_length=10)
    source_urls: list[str] = Field(min_length=1, max_length=10)

    @field_validator("name", "product_or_service", "target_customers", mode="before")
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _clean_text(value)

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


class CompetitorAnalysisAIOutput(BaseModel):
    """AI-generated competitor synthesis separate from raw retrieved sources."""

    competitors: list[CompetitorProfile] = Field(min_length=1, max_length=10)
    competitive_comparison: str = Field(min_length=1, max_length=2000)
    differentiation_opportunities: list[str] = Field(min_length=1, max_length=10)
    recommendations: list[str] = Field(min_length=1, max_length=10)
    retrieved_facts: list[str] = Field(min_length=1, max_length=12)
    ai_interpretations: list[str] = Field(min_length=1, max_length=12)
    assumptions_and_limitations: list[str] = Field(min_length=1, max_length=10)

    @field_validator("competitive_comparison", mode="before")
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _clean_text(value)

    @field_validator(
        "differentiation_opportunities",
        "recommendations",
        "retrieved_facts",
        "ai_interpretations",
        "assumptions_and_limitations",
        mode="before",
    )
    @classmethod
    def strip_list_fields(cls, value: object) -> object:
        return _clean_string_list(value)


class CompetitorAnalysisContent(CompetitorAnalysisAIOutput):
    """Competitor analysis content storing retrieved sources separately."""

    sources: list[SourceReference] = Field(min_length=1)


class CompetitorAnalysisResponse(BaseModel):
    """Persisted competitor analysis report returned by the API."""

    id: str
    project_id: str
    user_id: str
    report_type: Literal["competitor_analysis"] = REPORT_TYPE_COMPETITOR_ANALYSIS
    model_id: str
    search_provider: str = "tavily"
    search_query: str
    analysis: CompetitorAnalysisContent
    created_at: datetime | None = None
    updated_at: datetime | None = None
