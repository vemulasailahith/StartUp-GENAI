from datetime import datetime
from typing import Any

from app.schemas.analysis import SourceReference
from app.schemas.business_plan import (
    REPORT_TYPE_BUSINESS_PLAN,
    BusinessPlanFinancialSnapshot,
)
from app.schemas.finance import REPORT_TYPE_FINANCIAL_PLAN
from app.schemas.pitch_deck import (
    PITCH_DECK_DISCLAIMER,
    REPORT_TYPE_PITCH_DECK,
    PitchDeckAIOutput,
    PitchDeckResponse,
)
from app.services.ai_service import generate_pitch_deck
from app.services.analysis_service import (
    ReportNotFoundError,
    _find_latest_report_doc,
    _save_report_doc,
    _validate_cited_urls,
)
from app.services.business_plan_service import (
    UPSTREAM_REPORT_TYPES,
    _build_compact_upstream_context,
    _collect_deduplicated_sources,
    _extract_financial_snapshot,
)
from app.services.project_service import get_project
from app.services.research_service import normalize_url

PITCH_DECK_UPSTREAM_REPORT_TYPES: tuple[str, ...] = (
    *UPSTREAM_REPORT_TYPES,
    REPORT_TYPE_BUSINESS_PLAN,
)


def _safe_datetime(value: object) -> datetime | None:
    return value if isinstance(value, datetime) else None


def _build_pitch_deck_upstream_context(
    upstream_docs: dict[str, dict[str, Any]],
    financial_snapshot: BusinessPlanFinancialSnapshot | None,
) -> dict[str, Any]:
    """Reuse compact business plan context and add saved business plan highlights."""
    context = _build_compact_upstream_context(upstream_docs, financial_snapshot)
    bp_doc = upstream_docs.get(REPORT_TYPE_BUSINESS_PLAN)
    if bp_doc is not None:
        sections = (bp_doc.get("analysis") or {}).get("sections") or {}
        if isinstance(sections, dict):
            context["business_plan"] = {
                "executive_summary": sections.get("executive_summary"),
                "target_market": sections.get("target_market"),
                "marketing_and_sales_strategy": sections.get(
                    "marketing_and_sales_strategy"
                ),
                "operations_plan": sections.get("operations_plan"),
                "future_growth_opportunities": (
                    sections.get("future_growth_opportunities") or []
                )[:4],
            }
    return context


def _serialize_pitch_deck_report(doc: dict[str, Any]) -> PitchDeckResponse:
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
    return PitchDeckResponse(
        id=str(doc["_id"]),
        project_id=str(doc["project_id"]),
        user_id=str(doc["user_id"]),
        report_type=REPORT_TYPE_PITCH_DECK,
        model_id=str(doc.get("model_id", "")),
        deck=PitchDeckAIOutput.model_validate(data["deck"]),
        financial_snapshot=financial_snapshot,
        research_sources=research_sources,
        source_reports_used=list(data.get("source_reports_used", [])),
        missing_source_reports=list(data.get("missing_source_reports", [])),
        disclaimer=str(data.get("disclaimer", PITCH_DECK_DISCLAIMER)),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def run_pitch_deck(
    owner_id: str,
    project_id: str,
    *,
    force_refresh: bool = False,
) -> tuple[PitchDeckResponse, bool]:
    """Reuse an existing pitch deck or synthesize a 10-slide deck from saved reports."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    if not force_refresh:
        existing = _find_latest_report_doc(
            project_id=project.id,
            owner_id=owner_id,
            report_type=REPORT_TYPE_PITCH_DECK,
        )
        if existing is not None:
            return _serialize_pitch_deck_report(existing), False

    upstream_docs: dict[str, dict[str, Any]] = {}
    used: list[str] = []
    missing: list[str] = []
    for report_type in PITCH_DECK_UPSTREAM_REPORT_TYPES:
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
    compact_context = _build_pitch_deck_upstream_context(
        upstream_docs,
        financial_snapshot,
    )

    deck, model_id = generate_pitch_deck(
        project=project,
        upstream_context=compact_context,
        available_sources=research_sources,
        missing_reports=missing,
        schema=PitchDeckAIOutput,
    )

    allowed_urls = {normalize_url(src.url) for src in research_sources}
    _validate_cited_urls(
        deck.cited_source_urls,
        allowed_urls,
        "AI response cited unverified source URLs.",
    )

    stored_payload: dict[str, Any] = {
        "deck": deck.model_dump(mode="json"),
        "financial_snapshot": (
            financial_snapshot.model_dump(mode="json")
            if financial_snapshot is not None
            else None
        ),
        "research_sources": [s.model_dump(mode="json") for s in research_sources],
        "source_reports_used": used,
        "missing_source_reports": missing,
        "disclaimer": PITCH_DECK_DISCLAIMER,
    }

    report_doc = _save_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_PITCH_DECK,
        model_id=model_id,
        analysis_dict=stored_payload,
    )
    return _serialize_pitch_deck_report(report_doc), True


def get_latest_pitch_deck(
    owner_id: str,
    project_id: str,
) -> PitchDeckResponse:
    """Return the latest saved pitch deck report without calling AI."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    doc = _find_latest_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_PITCH_DECK,
    )
    if doc is None:
        raise ReportNotFoundError("Pitch deck report not found.")
    return _serialize_pitch_deck_report(doc)
