import logging
from datetime import datetime
from typing import Any

from app.schemas.analysis import (
    REPORT_TYPE_COMPETITOR_ANALYSIS,
    REPORT_TYPE_IDEA_ANALYSIS,
    REPORT_TYPE_IDEA_VALIDATION,
    REPORT_TYPE_MARKET_RESEARCH,
    REPORT_TYPE_SWOT_ANALYSIS,
    SourceReference,
)
from app.schemas.business_plan import (
    BUSINESS_PLAN_DISCLAIMER,
    REPORT_TYPE_BUSINESS_PLAN,
    BusinessPlanAIOutput,
    BusinessPlanFinancialSnapshot,
    BusinessPlanResponse,
)
from app.schemas.canvas import REPORT_TYPE_BUSINESS_MODEL_CANVAS
from app.schemas.finance import (
    FINANCIAL_DISCLAIMER,
    REPORT_TYPE_FINANCIAL_PLAN,
    FinancialCalculations,
    FinancialInputsSnapshot,
    FinancialScenario,
)
from app.services.ai_service import AIMalformedResponseError, generate_business_plan
from app.services.analysis_service import (
    ReportNotFoundError,
    _find_latest_report_doc,
    _save_report_doc,
    _validate_cited_urls,
)
from app.services.project_service import get_project
from app.services.research_service import normalize_url

logger = logging.getLogger("startupgen.business_plan")

UPSTREAM_REPORT_TYPES: tuple[str, ...] = (
    REPORT_TYPE_IDEA_ANALYSIS,
    REPORT_TYPE_IDEA_VALIDATION,
    REPORT_TYPE_SWOT_ANALYSIS,
    REPORT_TYPE_MARKET_RESEARCH,
    REPORT_TYPE_COMPETITOR_ANALYSIS,
    REPORT_TYPE_BUSINESS_MODEL_CANVAS,
    REPORT_TYPE_FINANCIAL_PLAN,
)


def _safe_datetime(value: object) -> datetime | None:
    return value if isinstance(value, datetime) else None


def _collect_deduplicated_sources(
    upstream_docs: dict[str, dict[str, Any]],
) -> list[SourceReference]:
    seen_urls: set[str] = set()
    collected: list[SourceReference] = []
    for report_type in (REPORT_TYPE_MARKET_RESEARCH, REPORT_TYPE_COMPETITOR_ANALYSIS):
        doc = upstream_docs.get(report_type)
        if not doc:
            continue
        analysis_data = doc.get("analysis") or {}
        raw_sources = analysis_data.get("sources") or []
        for raw_src in raw_sources:
            try:
                src = SourceReference.model_validate(raw_src)
            except Exception:
                continue
            norm = normalize_url(src.url)
            if norm in seen_urls:
                continue
            seen_urls.add(norm)
            collected.append(src)
    return collected


def _extract_financial_snapshot(
    financial_doc: dict[str, Any] | None,
) -> BusinessPlanFinancialSnapshot | None:
    if financial_doc is None:
        return None
    data = financial_doc.get("analysis") or {}
    return BusinessPlanFinancialSnapshot(
        source_report_id=str(financial_doc["_id"]),
        currency=str(data.get("currency", "INR")),
        inputs=FinancialInputsSnapshot.model_validate(data["inputs"]),
        calculations=FinancialCalculations.model_validate(data["calculations"]),
        scenarios=[
            FinancialScenario.model_validate(item)
            for item in data.get("scenarios", [])
        ],
        disclaimer=str(data.get("disclaimer", FINANCIAL_DISCLAIMER)),
    )


def _build_compact_upstream_context(
    upstream_docs: dict[str, dict[str, Any]],
    financial_snapshot: BusinessPlanFinancialSnapshot | None,
) -> dict[str, Any]:
    """Build a token-efficient summary of saved reports without redundant metadata."""
    context: dict[str, Any] = {}

    if REPORT_TYPE_IDEA_ANALYSIS in upstream_docs:
        d = upstream_docs[REPORT_TYPE_IDEA_ANALYSIS].get("analysis") or {}
        context["idea_analysis"] = {
            "executive_summary": d.get("executive_summary"),
            "problem_statement": d.get("problem_statement"),
            "proposed_solution": d.get("proposed_solution"),
            "value_proposition": d.get("value_proposition"),
            "risks_and_challenges": d.get("risks_and_challenges", [])[:6],
        }

    if REPORT_TYPE_IDEA_VALIDATION in upstream_docs:
        d = upstream_docs[REPORT_TYPE_IDEA_VALIDATION].get("analysis") or {}
        context["idea_validation"] = {
            "problem_solution_fit": d.get("problem_solution_fit"),
            "feasibility_assessment": d.get("feasibility_assessment"),
            "key_assumptions": d.get("key_assumptions", [])[:6],
            "actionable_recommendations": d.get("actionable_recommendations", [])[:6],
        }

    if REPORT_TYPE_SWOT_ANALYSIS in upstream_docs:
        d = upstream_docs[REPORT_TYPE_SWOT_ANALYSIS].get("analysis") or {}
        context["swot_analysis"] = {
            "strengths": d.get("strengths", [])[:5],
            "weaknesses": d.get("weaknesses", [])[:5],
            "opportunities": d.get("opportunities", [])[:5],
            "threats": d.get("threats", [])[:5],
            "strategic_recommendations": d.get("strategic_recommendations", [])[:5],
        }

    if REPORT_TYPE_MARKET_RESEARCH in upstream_docs:
        d = upstream_docs[REPORT_TYPE_MARKET_RESEARCH].get("analysis") or {}
        context["market_research"] = {
            "industry_overview": d.get("industry_overview"),
            "target_market_and_segments": d.get("target_market_and_segments", [])[:6],
            "market_trends": d.get("market_trends", [])[:6],
            "market_opportunities": d.get("market_opportunities", [])[:6],
            "preliminary_demand_assessment": d.get("preliminary_demand_assessment"),
            "market_entry_recommendations": d.get("market_entry_recommendations", [])[:6],
            "retrieved_facts": d.get("retrieved_facts", [])[:6],
            "assumptions_and_limitations": d.get("assumptions_and_limitations", [])[:5],
        }

    if REPORT_TYPE_COMPETITOR_ANALYSIS in upstream_docs:
        d = upstream_docs[REPORT_TYPE_COMPETITOR_ANALYSIS].get("analysis") or {}
        context["competitor_analysis"] = {
            "competitors": [
                {
                    "name": c.get("name"),
                    "product_or_service": c.get("product_or_service"),
                    "strengths": (c.get("strengths") or [])[:3],
                    "weaknesses": (c.get("weaknesses") or [])[:3],
                }
                for c in (d.get("competitors") or [])[:5]
                if isinstance(c, dict)
            ],
            "competitive_comparison": d.get("competitive_comparison"),
            "differentiation_opportunities": d.get("differentiation_opportunities", [])[:5],
            "retrieved_facts": d.get("retrieved_facts", [])[:6],
        }

    if REPORT_TYPE_BUSINESS_MODEL_CANVAS in upstream_docs:
        d = upstream_docs[REPORT_TYPE_BUSINESS_MODEL_CANVAS].get("analysis") or {}
        context["business_model_canvas"] = {
            k: (d.get(k) or [])[:5]
            for k in (
                "key_partners",
                "key_activities",
                "key_resources",
                "value_propositions",
                "customer_relationships",
                "channels",
                "customer_segments",
                "cost_structure",
                "revenue_streams",
            )
        }

    if financial_snapshot is not None:
        context["financial_plan"] = {
            "currency": financial_snapshot.currency,
            "calculations": financial_snapshot.calculations.model_dump(),
            "scenarios": [
                {
                    "name": s.name,
                    "units_sold": s.units_sold,
                    "monthly_revenue": s.monthly_revenue,
                    "monthly_total_expenses": s.monthly_total_expenses,
                    "monthly_profit_or_loss": s.monthly_profit_or_loss,
                    "profit_margin_percent": s.profit_margin_percent,
                }
                for s in financial_snapshot.scenarios
            ],
        }
    else:
        context["financial_plan"] = (
            "NOT PROVIDED — explicitly state that financial estimates have not "
            "yet been calculated."
        )

    return context


def _serialize_business_plan_report(doc: dict[str, Any]) -> BusinessPlanResponse:
    data = doc["analysis"]
    raw_fin = data.get("financial_snapshot")
    financial_snapshot = (
        BusinessPlanFinancialSnapshot.model_validate(raw_fin)
        if raw_fin is not None
        else None
    )
    research_sources = [
        SourceReference.model_validate(src)
        for src in data.get("research_sources", [])
    ]
    return BusinessPlanResponse(
        id=str(doc["_id"]),
        project_id=str(doc["project_id"]),
        user_id=str(doc["user_id"]),
        report_type=REPORT_TYPE_BUSINESS_PLAN,
        model_id=str(doc.get("model_id", "")),
        sections=BusinessPlanAIOutput.model_validate(data["sections"]),
        financial_snapshot=financial_snapshot,
        research_sources=research_sources,
        source_reports_used=list(data.get("source_reports_used", [])),
        missing_source_reports=list(data.get("missing_source_reports", [])),
        disclaimer=str(data.get("disclaimer", BUSINESS_PLAN_DISCLAIMER)),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def _resolve_and_validate_citations(
    sections: BusinessPlanAIOutput,
    research_sources: list[SourceReference],
) -> tuple[list[str], list[str]]:
    """Resolve verified source IDs and validate cited URLs strictly.

    Returns ``(verified_source_ids, verified_urls)`` deduplicated in order.
    Raises ``AIMalformedResponseError`` if any source ID or URL is unverified.
    """
    id_to_url: dict[str, str] = {}
    url_by_norm: dict[str, str] = {}
    id_by_norm: dict[str, str] = {}
    for idx, src in enumerate(research_sources, start=1):
        sid = f"S{idx}"
        norm = normalize_url(src.url)
        id_to_url[sid] = src.url
        url_by_norm[norm] = src.url
        id_by_norm[norm] = sid

    resolved_ids: list[str] = []
    resolved_urls: list[str] = []
    seen_norm: set[str] = set()
    rejected_count = 0

    for raw_id in sections.cited_source_ids:
        sid = raw_id.strip().upper()
        if sid not in id_to_url:
            rejected_count += 1
            continue
        url = id_to_url[sid]
        norm = normalize_url(url)
        if norm not in seen_norm:
            seen_norm.add(norm)
            resolved_ids.append(sid)
            resolved_urls.append(url)

    allowed_urls = set(url_by_norm.keys())
    for raw_url in sections.cited_source_urls:
        norm = normalize_url(raw_url)
        if norm not in allowed_urls:
            rejected_count += 1
            continue
        if norm not in seen_norm:
            seen_norm.add(norm)
            resolved_ids.append(id_by_norm[norm])
            resolved_urls.append(url_by_norm[norm])

    if rejected_count:
        logger.warning(
            "Business plan cited unverified sources (verified=%d, rejected=%d, available=%d).",
            len(resolved_urls),
            rejected_count,
            len(research_sources),
        )
        raise AIMalformedResponseError("AI response cited unverified source URLs.")

    logger.info(
        "Business plan citations verified (verified=%d, rejected=0, available=%d).",
        len(resolved_urls),
        len(research_sources),
    )
    return resolved_ids, resolved_urls


def run_business_plan(
    owner_id: str,
    project_id: str,
    *,
    force_refresh: bool = False,
) -> tuple[BusinessPlanResponse, bool]:
    """Reuse existing business plan or synthesize one from saved upstream reports."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    if not force_refresh:
        existing = _find_latest_report_doc(
            project_id=project.id,
            owner_id=owner_id,
            report_type=REPORT_TYPE_BUSINESS_PLAN,
        )
        if existing is not None:
            return _serialize_business_plan_report(existing), False

    upstream_docs: dict[str, dict[str, Any]] = {}
    used: list[str] = []
    missing: list[str] = []
    for report_type in UPSTREAM_REPORT_TYPES:
        doc = _find_latest_report_doc(
            project_id=project.id,
            owner_id=owner_id,
            report_type=report_type,
        )
        if doc is not None:
            upstream_docs[report_type] = doc
            used.append(report_type)
        else:
            missing.append(report_type)

    research_sources = _collect_deduplicated_sources(upstream_docs)
    financial_snapshot = _extract_financial_snapshot(
        upstream_docs.get(REPORT_TYPE_FINANCIAL_PLAN)
    )
    compact_context = _build_compact_upstream_context(
        upstream_docs,
        financial_snapshot,
    )

    sections, model_id = generate_business_plan(
        project=project,
        upstream_context=compact_context,
        available_sources=research_sources,
        missing_reports=missing,
    )

    verified_ids, verified_urls = _resolve_and_validate_citations(
        sections, research_sources
    )
    sections = sections.model_copy(
        update={
            "cited_source_ids": verified_ids,
            "cited_source_urls": verified_urls,
        }
    )

    stored_payload: dict[str, Any] = {
        "sections": sections.model_dump(mode="json"),
        "financial_snapshot": (
            financial_snapshot.model_dump(mode="json")
            if financial_snapshot is not None
            else None
        ),
        "research_sources": [s.model_dump(mode="json") for s in research_sources],
        "source_reports_used": used,
        "missing_source_reports": missing,
        "disclaimer": BUSINESS_PLAN_DISCLAIMER,
    }

    report_doc = _save_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_BUSINESS_PLAN,
        model_id=model_id,
        analysis_dict=stored_payload,
    )
    return _serialize_business_plan_report(report_doc), True


def get_latest_business_plan(
    owner_id: str,
    project_id: str,
) -> BusinessPlanResponse:
    """Return the latest saved business plan report without calling AI."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    doc = _find_latest_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_BUSINESS_PLAN,
    )
    if doc is None:
        raise ReportNotFoundError("Business plan report not found.")
    return _serialize_business_plan_report(doc)
