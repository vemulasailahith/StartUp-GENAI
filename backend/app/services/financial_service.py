from datetime import datetime
from decimal import ROUND_CEILING, ROUND_FLOOR, ROUND_HALF_UP, Decimal
from typing import Any

from app.schemas.finance import (
    FINANCIAL_DISCLAIMER,
    REPORT_TYPE_FINANCIAL_PLAN,
    FinancialCalculations,
    FinancialInputsSnapshot,
    FinancialInsights,
    FinancialPlanRequest,
    FinancialPlanResponse,
    FinancialScenario,
)
from app.services.ai_service import generate_financial_insights
from app.services.analysis_service import (
    ReportNotFoundError,
    _find_latest_report_doc,
    _save_report_doc,
)
from app.services.project_service import get_project

TWO_PLACES = Decimal("0.01")
ZERO = Decimal("0")
HUNDRED = Decimal("100")

SCENARIO_DEFINITIONS: tuple[tuple[str, Decimal, str, str], ...] = (
    (
        "low",
        Decimal("0.7"),
        ROUND_FLOOR,
        "Conservative scenario assuming 70% of expected monthly sales volume "
        "(rounded down to whole units). Fixed costs, variable cost per unit, and "
        "selling price remain unchanged.",
    ),
    (
        "medium",
        Decimal("1.0"),
        ROUND_HALF_UP,
        "Expected scenario assuming 100% of expected monthly sales volume. Fixed "
        "costs, variable cost per unit, and selling price remain unchanged.",
    ),
    (
        "high",
        Decimal("1.3"),
        ROUND_CEILING,
        "Optimistic scenario assuming 130% of expected monthly sales volume "
        "(rounded up to whole units). Fixed costs, variable cost per unit, and "
        "selling price remain unchanged.",
    ),
)


def _round_money(value: Decimal) -> Decimal:
    return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def _to_float(value: Decimal) -> float:
    return float(_round_money(value))


def _safe_datetime(value: object) -> datetime | None:
    return value if isinstance(value, datetime) else None


def _compute_profit_margin(profit: Decimal, revenue: Decimal) -> float | None:
    if revenue <= ZERO:
        return None
    return _to_float((profit / revenue) * HUNDRED)


def _compute_decimal_core(
    *,
    setup_total: Decimal,
    fixed_total: Decimal,
    variable_cost_per_unit: Decimal,
    selling_price: Decimal,
    expected_units: int,
    initial_budget: Decimal,
    funding_amount: Decimal,
) -> tuple[FinancialCalculations, list[FinancialScenario]]:
    """Perform all financial calculations strictly in Decimal precision."""
    units_dec = Decimal(expected_units)
    revenue = selling_price * units_dec
    variable_total = variable_cost_per_unit * units_dec
    total_expenses = fixed_total + variable_total
    profit = revenue - total_expenses
    profit_margin = _compute_profit_margin(profit, revenue)
    contribution_margin = selling_price - variable_cost_per_unit

    if contribution_margin > ZERO:
        if fixed_total == ZERO:
            break_even_units = 0
            break_even_revenue = ZERO
            break_even_note = "No monthly fixed expenses; break-even occurs at 0 units."
        else:
            break_even_units = int(
                (fixed_total / contribution_margin).to_integral_value(
                    rounding=ROUND_CEILING
                )
            )
            break_even_revenue = Decimal(break_even_units) * selling_price
            break_even_note = (
                "Break-even units are rounded up to the next whole unit based on "
                "fixed expenses divided by unit contribution margin."
            )
        break_even_achievable = True
        be_revenue_out: float | None = _to_float(break_even_revenue)
    else:
        break_even_achievable = False
        break_even_units = None
        be_revenue_out = None
        break_even_note = (
            "Break-even cannot be achieved because selling price must exceed "
            "variable cost per unit (contribution margin is zero or negative)."
        )

    total_capital = initial_budget + funding_amount
    budget_remaining = total_capital - setup_total
    budget_shortfall = -budget_remaining if budget_remaining < ZERO else ZERO

    calculations = FinancialCalculations(
        total_setup_costs=_to_float(setup_total),
        total_monthly_fixed_expenses=_to_float(fixed_total),
        total_variable_expenses=_to_float(variable_total),
        monthly_revenue=_to_float(revenue),
        monthly_total_expenses=_to_float(total_expenses),
        monthly_profit_or_loss=_to_float(profit),
        profit_margin_percent=profit_margin,
        contribution_margin_per_unit=_to_float(contribution_margin),
        break_even_achievable=break_even_achievable,
        break_even_units=break_even_units,
        break_even_revenue=be_revenue_out,
        break_even_note=break_even_note,
        total_available_capital=_to_float(total_capital),
        budget_remaining_after_setup=_to_float(budget_remaining),
        budget_shortfall=_to_float(budget_shortfall),
    )

    scenarios: list[FinancialScenario] = []
    for name, multiplier, rounding_mode, assumptions in SCENARIO_DEFINITIONS:
        scen_units = int(
            (units_dec * multiplier).to_integral_value(rounding=rounding_mode)
        )
        scen_units_dec = Decimal(scen_units)
        scen_revenue = selling_price * scen_units_dec
        scen_var = variable_cost_per_unit * scen_units_dec
        scen_total_exp = fixed_total + scen_var
        scen_profit = scen_revenue - scen_total_exp
        scenarios.append(
            FinancialScenario(
                name=name,  # type: ignore[arg-type]
                volume_multiplier=float(multiplier),
                assumptions=assumptions,
                units_sold=scen_units,
                monthly_revenue=_to_float(scen_revenue),
                total_variable_expenses=_to_float(scen_var),
                monthly_total_expenses=_to_float(scen_total_exp),
                monthly_profit_or_loss=_to_float(scen_profit),
                profit_margin_percent=_compute_profit_margin(
                    scen_profit, scen_revenue
                ),
            )
        )

    return calculations, scenarios


def _serialize_financial_plan_report(doc: dict[str, Any]) -> FinancialPlanResponse:
    data = doc["analysis"]
    raw_insights = data.get("ai_insights")
    insights = (
        FinancialInsights.model_validate(raw_insights)
        if raw_insights is not None
        else None
    )
    model_id_raw = doc.get("model_id")
    model_id = str(model_id_raw) if model_id_raw else None
    return FinancialPlanResponse(
        id=str(doc["_id"]),
        project_id=str(doc["project_id"]),
        user_id=str(doc["user_id"]),
        report_type=REPORT_TYPE_FINANCIAL_PLAN,
        currency=str(data.get("currency", "INR")),
        inputs=FinancialInputsSnapshot.model_validate(data["inputs"]),
        calculations=FinancialCalculations.model_validate(data["calculations"]),
        scenarios=[
            FinancialScenario.model_validate(item)
            for item in data.get("scenarios", [])
        ],
        ai_insights=insights,
        model_id=model_id,
        disclaimer=str(data.get("disclaimer", FINANCIAL_DISCLAIMER)),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def calculate_and_save_financial_plan(
    owner_id: str,
    project_id: str,
    payload: FinancialPlanRequest,
) -> FinancialPlanResponse:
    """Verify ownership, calculate deterministically with Decimal, and save snapshot."""
    project = get_project(owner_id=owner_id, project_id=project_id)

    if payload.initial_budget is not None:
        resolved_budget = payload.initial_budget
        budget_source = "request"
    else:
        resolved_budget = Decimal(str(project.initial_budget))
        budget_source = "project"

    setup_total = sum((item.amount for item in payload.setup_costs), ZERO)
    fixed_total = sum(
        (item.amount for item in payload.monthly_fixed_expenses), ZERO
    )

    calculations, scenarios = _compute_decimal_core(
        setup_total=setup_total,
        fixed_total=fixed_total,
        variable_cost_per_unit=payload.variable_cost_per_unit,
        selling_price=payload.selling_price,
        expected_units=payload.expected_monthly_units,
        initial_budget=resolved_budget,
        funding_amount=payload.funding_amount,
    )

    inputs_snapshot = FinancialInputsSnapshot(
        setup_costs=[
            {
                "name": item.name,
                "category": item.category,
                "amount": _to_float(item.amount),
            }
            for item in payload.setup_costs
        ],
        monthly_fixed_expenses=[
            {
                "name": item.name,
                "category": item.category,
                "amount": _to_float(item.amount),
            }
            for item in payload.monthly_fixed_expenses
        ],
        variable_cost_per_unit=_to_float(payload.variable_cost_per_unit),
        selling_price=_to_float(payload.selling_price),
        expected_monthly_units=payload.expected_monthly_units,
        initial_budget=_to_float(resolved_budget),
        initial_budget_source=budget_source,  # type: ignore[arg-type]
        funding_amount=_to_float(payload.funding_amount),
        currency=payload.currency,
    )

    ai_insights: FinancialInsights | None = None
    model_id: str | None = None
    if payload.include_ai_insights:
        ai_insights, model_id = generate_financial_insights(
            project=project,
            currency=payload.currency,
            calculations=calculations,
            scenarios=scenarios,
        )

    stored_payload: dict[str, Any] = {
        "currency": payload.currency,
        "inputs": inputs_snapshot.model_dump(mode="json"),
        "calculations": calculations.model_dump(mode="json"),
        "scenarios": [s.model_dump(mode="json") for s in scenarios],
        "ai_insights": (
            ai_insights.model_dump(mode="json") if ai_insights is not None else None
        ),
        "disclaimer": FINANCIAL_DISCLAIMER,
    }

    report_doc = _save_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_FINANCIAL_PLAN,
        model_id=model_id or "deterministic-python",
        analysis_dict=stored_payload,
    )
    return _serialize_financial_plan_report(report_doc)


def get_latest_financial_plan(
    owner_id: str,
    project_id: str,
) -> FinancialPlanResponse:
    """Return the latest saved financial plan snapshot without calling AI."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    doc = _find_latest_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_FINANCIAL_PLAN,
    )
    if doc is None:
        raise ReportNotFoundError("Financial plan report not found.")
    return _serialize_financial_plan_report(doc)
