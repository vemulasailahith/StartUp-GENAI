import re
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator

REPORT_TYPE_FINANCIAL_PLAN = "financial_plan"
FINANCIAL_DISCLAIMER = (
    "All financial projections and scenarios are deterministic estimates based "
    "strictly on user-provided inputs and stated assumptions. They are not "
    "verified market forecasts or guaranteed financial outcomes."
)
CURRENCY_PATTERN = re.compile(r"^[A-Z]{3}$")


def _clean_text(value: object) -> object:
    if isinstance(value, str):
        return value.strip()
    return value


def _normalize_currency(value: object) -> object:
    if isinstance(value, str):
        normalized = value.strip().upper()
        if not CURRENCY_PATTERN.match(normalized):
            raise ValueError("Currency must be a 3-letter uppercase code (e.g. INR).")
        return normalized
    return value


def _clean_string_list(value: object) -> object:
    if isinstance(value, list):
        return [
            item.strip()
            for item in value
            if isinstance(item, str) and item.strip()
        ]
    return value


class CostItem(BaseModel):
    """Single categorized startup setup or monthly fixed expense entry."""

    name: str = Field(min_length=1, max_length=100)
    category: str = Field(min_length=1, max_length=60)
    amount: Decimal = Field(ge=0, allow_inf_nan=False)

    @field_validator("name", "category", mode="before")
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _clean_text(value)


class FinancialPlanRequest(BaseModel):
    """User-provided inputs for deterministic financial planning."""

    setup_costs: list[CostItem] = Field(default_factory=list, max_length=50)
    monthly_fixed_expenses: list[CostItem] = Field(default_factory=list, max_length=50)
    variable_cost_per_unit: Decimal = Field(ge=0, allow_inf_nan=False)
    selling_price: Decimal = Field(ge=0, allow_inf_nan=False)
    expected_monthly_units: int = Field(ge=0)
    initial_budget: Decimal | None = Field(default=None, ge=0, allow_inf_nan=False)
    funding_amount: Decimal = Field(default=Decimal("0"), ge=0, allow_inf_nan=False)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    include_ai_insights: bool = Field(default=False)

    @field_validator("currency", mode="before")
    @classmethod
    def normalize_currency_field(cls, value: object) -> object:
        return _normalize_currency(value)


class FinancialInputsSnapshot(BaseModel):
    """Resolved inputs stored alongside calculated results."""

    setup_costs: list[dict[str, object]]
    monthly_fixed_expenses: list[dict[str, object]]
    variable_cost_per_unit: float
    selling_price: float
    expected_monthly_units: int
    initial_budget: float
    initial_budget_source: Literal["request", "project"]
    funding_amount: float
    currency: str


class FinancialCalculations(BaseModel):
    """Deterministic Python calculations (never generated or modified by AI)."""

    total_setup_costs: float
    total_monthly_fixed_expenses: float
    total_variable_expenses: float
    monthly_revenue: float
    monthly_total_expenses: float
    monthly_profit_or_loss: float
    profit_margin_percent: float | None = None
    contribution_margin_per_unit: float
    break_even_achievable: bool
    break_even_units: int | None = None
    break_even_revenue: float | None = None
    break_even_note: str
    total_available_capital: float
    budget_remaining_after_setup: float
    budget_shortfall: float


class FinancialScenario(BaseModel):
    """Deterministic low/medium/high monthly sales volume projection."""

    name: Literal["low", "medium", "high"]
    volume_multiplier: float
    assumptions: str
    units_sold: int
    monthly_revenue: float
    total_variable_expenses: float
    monthly_total_expenses: float
    monthly_profit_or_loss: float
    profit_margin_percent: float | None = None


class FinancialInsights(BaseModel):
    """Optional AI commentary explaining Python-calculated financial figures."""

    summary: str = Field(min_length=1, max_length=1500)
    observations: list[str] = Field(min_length=1, max_length=10)
    cost_optimization_suggestions: list[str] = Field(min_length=1, max_length=10)
    risks_and_caveats: list[str] = Field(min_length=1, max_length=10)
    disclaimer: str = Field(default=FINANCIAL_DISCLAIMER, min_length=1, max_length=1000)

    @field_validator("summary", "disclaimer", mode="before")
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _clean_text(value)

    @field_validator(
        "observations",
        "cost_optimization_suggestions",
        "risks_and_caveats",
        mode="before",
    )
    @classmethod
    def strip_list_fields(cls, value: object) -> object:
        return _clean_string_list(value)


class FinancialPlanResponse(BaseModel):
    """Persisted financial plan report returned by the API."""

    id: str
    project_id: str
    user_id: str
    report_type: Literal["financial_plan"] = REPORT_TYPE_FINANCIAL_PLAN
    currency: str
    inputs: FinancialInputsSnapshot
    calculations: FinancialCalculations
    scenarios: list[FinancialScenario]
    ai_insights: FinancialInsights | None = None
    model_id: str | None = None
    disclaimer: str = FINANCIAL_DISCLAIMER
    created_at: datetime | None = None
    updated_at: datetime | None = None
