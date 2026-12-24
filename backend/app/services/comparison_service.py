import math
from datetime import datetime
from typing import Any

from pymongo import DESCENDING

from app.database.mongodb import get_collection
from app.schemas.analysis import (
    REPORT_TYPE_COMPETITOR_ANALYSIS,
    REPORT_TYPE_IDEA_ANALYSIS,
    REPORT_TYPE_IDEA_VALIDATION,
    REPORT_TYPE_MARKET_RESEARCH,
    REPORT_TYPE_SWOT_ANALYSIS,
    SourceReference,
)
from app.schemas.comparison import (
    BUSINESS_MODEL_UNAVAILABLE,
    COMPARISON_DISCLAIMER,
    MAX_COMPARISON_COMPETITORS_PER_PROJECT,
    PRICING_UNAVAILABLE,
    REPORT_TYPE_PROJECT_COMPARISON,
    ComparisonSourceReference,
    CrossProjectSynthesisAIOutput,
    EnrichedCompetitorAIOutput,
    ExternalCompetitorProfile,
    InternalProjectSnapshot,
    ProjectComparisonListResponse,
    ProjectComparisonRequest,
    ProjectComparisonResponse,
    ProjectComparisonSettings,
    ProjectComparisonSummaryResponse,
    ProjectExternalCompetitorComparison,
)
from app.schemas.finance import REPORT_TYPE_FINANCIAL_PLAN
from app.schemas.project import ProjectResponse
from app.services.ai_service import (
    AIServiceError,
    generate_enriched_competitors,
    generate_project_comparison_synthesis,
)
from app.services.analysis_service import (
    REPORT_PROJECTION,
    ReportNotFoundError,
    _find_latest_report_doc,
    _save_report_doc,
    _validate_cited_urls,
)
from app.services.project_service import get_project
from app.services.report_service import _parse_object_id
from app.services.research_service import (
    ResearchNoResultsError,
    ResearchServiceError,
    fetch_comparison_competitor_sources,
    normalize_url,
)

_COMPARISON_UPSTREAM_TYPES: tuple[str, ...] = (
    REPORT_TYPE_IDEA_ANALYSIS,
    REPORT_TYPE_IDEA_VALIDATION,
    REPORT_TYPE_SWOT_ANALYSIS,
    REPORT_TYPE_MARKET_RESEARCH,
    REPORT_TYPE_FINANCIAL_PLAN,
)

_COMPARISON_SUMMARY_PROJECTION: dict[str, int] = {
    "_id": 1,
    "project_id": 1,
    "user_id": 1,
    "report_type": 1,
    "model_id": 1,
    "analysis.compared_project_ids": 1,
    "analysis.settings": 1,
    "created_at": 1,
    "updated_at": 1,
}


def _safe_datetime(value: object) -> datetime | None:
    return value if isinstance(value, datetime) else None


def _to_comparison_source(raw: SourceReference | dict[str, Any]) -> ComparisonSourceReference | None:
    try:
        src = raw if isinstance(raw, SourceReference) else SourceReference.model_validate(raw)
    except Exception:
        return None
    date_status = "available" if src.published_date else "publication_date_unavailable"
    return ComparisonSourceReference(
        **src.model_dump(),
        date_status=date_status,
    )


def _find_reusable_comparison(
    *,
    owner_id: str,
    ordered_project_ids: list[str],
    include_external_competitors: bool,
) -> dict[str, Any] | None:
    reports = get_collection("reports")
    docs = list(
        reports.find(
            {
                "user_id": str(owner_id),
                "report_type": REPORT_TYPE_PROJECT_COMPARISON,
                "project_id": ordered_project_ids[0],
            },
            REPORT_PROJECTION,
        )
        .sort([("created_at", DESCENDING), ("_id", DESCENDING)])
        .limit(20)
    )
    for doc in docs:
        analysis = doc.get("analysis") or {}
        if analysis.get("compared_project_ids") != ordered_project_ids:
            continue
        saved_settings = analysis.get("settings") or {}
        if bool(saved_settings.get("include_external_competitors", False)) != include_external_competitors:
            continue
        return doc
    return None


def _build_internal_snapshot(
    owner_id: str,
    project: ProjectResponse,
) -> InternalProjectSnapshot:
    used: list[str] = []
    missing: list[str] = []
    docs: dict[str, dict[str, Any]] = {}
    for report_type in _COMPARISON_UPSTREAM_TYPES:
        doc = _find_latest_report_doc(
            project_id=project.id,
            owner_id=owner_id,
            report_type=report_type,
        )
        if doc is not None:
            docs[report_type] = doc
            used.append(report_type)
        else:
            missing.append(report_type)

    idea_data = (docs.get(REPORT_TYPE_IDEA_ANALYSIS) or {}).get("analysis") or {}
    val_data = (docs.get(REPORT_TYPE_IDEA_VALIDATION) or {}).get("analysis") or {}
    swot_data = (docs.get(REPORT_TYPE_SWOT_ANALYSIS) or {}).get("analysis") or {}
    fin_data = (docs.get(REPORT_TYPE_FINANCIAL_PLAN) or {}).get("analysis") or {}

    strengths = list(
        (swot_data.get("strengths") or idea_data.get("strengths") or [])[:5]
    )
    weaknesses = list(
        (swot_data.get("weaknesses") or val_data.get("weaknesses") or [])[:5]
    )
    opportunities = list(
        (swot_data.get("opportunities") or val_data.get("market_opportunities") or [])[:5]
    )
    threats = list((swot_data.get("threats") or [])[:5])

    financial_summary: dict[str, Any] | None = None
    if fin_data and isinstance(fin_data.get("calculations"), dict):
        calcs = fin_data["calculations"]
        financial_summary = {
            "currency": fin_data.get("currency", project.currency),
            "monthly_revenue": calcs.get("monthly_revenue"),
            "monthly_profit_or_loss": calcs.get("monthly_profit_or_loss"),
            "break_even_units": calcs.get("break_even_units"),
            "budget_remaining_after_setup": calcs.get("budget_remaining_after_setup"),
        }

    return InternalProjectSnapshot(
        project_id=project.id,
        title=project.title,
        description=project.description,
        industry=project.industry,
        target_location=project.target_location,
        target_customers=project.target_customers,
        initial_budget=project.initial_budget,
        currency=project.currency,
        status=project.status,
        problem_statement=idea_data.get("problem_statement"),
        proposed_solution=idea_data.get("proposed_solution"),
        value_proposition=idea_data.get("value_proposition"),
        feasibility_score=idea_data.get("feasibility_score"),
        validation_score=val_data.get("validation_score"),
        problem_solution_fit=val_data.get("problem_solution_fit"),
        strengths=strengths,
        weaknesses=weaknesses,
        opportunities=opportunities,
        threats=threats,
        financial_summary=financial_summary,
        saved_reports_used=used,
        missing_reports=missing,
    )


def _external_from_saved_report(
    project: ProjectResponse,
    saved_doc: dict[str, Any],
) -> ProjectExternalCompetitorComparison:
    data = saved_doc.get("analysis") or {}
    sources: list[ComparisonSourceReference] = []
    for raw_src in data.get("sources") or []:
        converted = _to_comparison_source(raw_src)
        if converted is not None:
            sources.append(converted)

    competitors: list[ExternalCompetitorProfile] = []
    for raw_comp in data.get("competitors") or []:
        if not isinstance(raw_comp, dict):
            continue
        try:
            competitors.append(
                ExternalCompetitorProfile(
                    name=raw_comp["name"],
                    product_or_service=raw_comp["product_or_service"],
                    target_customers=raw_comp["target_customers"],
                    main_features=raw_comp.get("main_features") or [],
                    business_model=raw_comp.get("business_model") or BUSINESS_MODEL_UNAVAILABLE,
                    pricing=raw_comp.get("pricing") or PRICING_UNAVAILABLE,
                    strengths=raw_comp.get("strengths") or [],
                    weaknesses=raw_comp.get("weaknesses") or [],
                    differentiation_notes="Derived from saved competitor_analysis report.",
                    source_urls=raw_comp["source_urls"],
                )
            )
        except Exception:
            continue

    assumptions = list(data.get("assumptions_and_limitations") or [])
    assumptions.append(
        "Reused saved competitor_analysis report; business model and pricing "
        "fields may be unavailable unless research is refreshed."
    )
    if any(src.date_status == "publication_date_unavailable" for src in sources):
        assumptions.append(
            "One or more sources lacked publication dates; retrieval dates are not publication dates."
        )

    return ProjectExternalCompetitorComparison(
        project_id=project.id,
        project_title=project.title,
        research_status="saved_report_reused",
        search_query=saved_doc.get("search_query"),
        retrieved_at=_safe_datetime(saved_doc.get("created_at")),
        competitors=competitors[:MAX_COMPARISON_COMPETITORS_PER_PROJECT],
        retrieved_facts=list(data.get("retrieved_facts") or []),
        ai_analysis=list(data.get("ai_interpretations") or []),
        assumptions_and_unavailable=assumptions,
        sources=sources,
    )


def _fetch_external_competitors_for_project(
    owner_id: str,
    project: ProjectResponse,
    *,
    force_refresh_research: bool,
) -> ProjectExternalCompetitorComparison:
    if not force_refresh_research:
        saved = _find_latest_report_doc(
            project_id=project.id,
            owner_id=owner_id,
            report_type=REPORT_TYPE_COMPETITOR_ANALYSIS,
        )
        if saved is not None:
            return _external_from_saved_report(project, saved)

    try:
        query, raw_sources = fetch_comparison_competitor_sources(project)
    except ResearchNoResultsError as exc:
        return ProjectExternalCompetitorComparison(
            project_id=project.id,
            project_title=project.title,
            research_status="no_results",
            status_reason=str(exc),
            assumptions_and_unavailable=[
                "No grounded external competitor sources were returned by Tavily."
            ],
        )
    except ResearchServiceError as exc:
        return ProjectExternalCompetitorComparison(
            project_id=project.id,
            project_title=project.title,
            research_status="unavailable",
            status_reason=str(exc),
            assumptions_and_unavailable=[
                "External competitor research was temporarily unavailable for this project."
            ],
        )

    comp_sources = [
        converted
        for src in raw_sources
        if (converted := _to_comparison_source(src)) is not None
    ]
    retrieved_at = raw_sources[0].retrieved_at if raw_sources else None
    allowed_urls = {normalize_url(src.url) for src in raw_sources}

    try:
        extracted, _ = generate_enriched_competitors(
            project=project,
            sources=raw_sources,
            schema=EnrichedCompetitorAIOutput,
        )
        for comp in extracted.competitors:
            _validate_cited_urls(
                comp.source_urls,
                allowed_urls,
                "AI response cited unverified competitor source URLs.",
            )
    except AIServiceError as exc:
        return ProjectExternalCompetitorComparison(
            project_id=project.id,
            project_title=project.title,
            research_status="unavailable",
            status_reason=str(exc),
            search_query=query,
            retrieved_at=retrieved_at,
            sources=comp_sources,
            assumptions_and_unavailable=[
                "Retrieved sources were preserved, but external competitor extraction failed."
            ],
        )

    assumptions = list(extracted.assumptions_and_unavailable)
    if any(src.date_status == "publication_date_unavailable" for src in comp_sources):
        assumptions.append(
            "One or more retrieved sources lacked publication dates; retrieval dates are not publication dates."
        )

    return ProjectExternalCompetitorComparison(
        project_id=project.id,
        project_title=project.title,
        research_status="fresh_research",
        search_query=query,
        retrieved_at=retrieved_at,
        competitors=extracted.competitors[:MAX_COMPARISON_COMPETITORS_PER_PROJECT],
        retrieved_facts=extracted.retrieved_facts,
        ai_analysis=extracted.ai_analysis,
        assumptions_and_unavailable=assumptions,
        sources=comp_sources,
    )


def _serialize_comparison_response(doc: dict[str, Any]) -> ProjectComparisonResponse:
    data = doc.get("analysis") or {}
    return ProjectComparisonResponse(
        id=str(doc["_id"]),
        project_id=str(doc.get("project_id", "")),
        user_id=str(doc.get("user_id", "")),
        report_type=REPORT_TYPE_PROJECT_COMPARISON,
        model_id=str(doc.get("model_id", "") or ""),
        compared_project_ids=list(data.get("compared_project_ids") or []),
        settings=ProjectComparisonSettings.model_validate(data.get("settings") or {}),
        internal_comparison=[
            InternalProjectSnapshot.model_validate(item)
            for item in data.get("internal_comparison") or []
        ],
        external_competitors=[
            ProjectExternalCompetitorComparison.model_validate(item)
            for item in data.get("external_competitors") or []
        ],
        ai_synthesis=CrossProjectSynthesisAIOutput.model_validate(data["ai_synthesis"]),
        disclaimer=str(data.get("disclaimer", COMPARISON_DISCLAIMER)),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def _serialize_comparison_summary(doc: dict[str, Any]) -> ProjectComparisonSummaryResponse:
    data = doc.get("analysis") or {}
    saved_settings = data.get("settings") or {}
    return ProjectComparisonSummaryResponse(
        id=str(doc["_id"]),
        project_id=str(doc.get("project_id", "")),
        user_id=str(doc.get("user_id", "")),
        report_type=REPORT_TYPE_PROJECT_COMPARISON,
        compared_project_ids=list(data.get("compared_project_ids") or []),
        include_external_competitors=bool(
            saved_settings.get("include_external_competitors", False)
        ),
        model_id=str(doc.get("model_id", "") or ""),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def run_project_comparison(
    owner_id: str,
    payload: ProjectComparisonRequest,
) -> tuple[ProjectComparisonResponse, bool]:
    """Compare 2–5 owned projects (internal + optional external competitor research)."""
    # Verify ALL project IDs and ownership BEFORE any Tavily or Groq call.
    ordered_projects: list[ProjectResponse] = [
        get_project(owner_id=owner_id, project_id=pid) for pid in payload.project_ids
    ]
    ordered_ids = [p.id for p in ordered_projects]

    existing_matching = _find_reusable_comparison(
        owner_id=owner_id,
        ordered_project_ids=ordered_ids,
        include_external_competitors=payload.include_external_competitors,
    )
    if (
        not payload.force_refresh_research
        and not payload.force_refresh_comparison
        and existing_matching is not None
    ):
        return _serialize_comparison_response(existing_matching), False

    internal_snapshots = [
        _build_internal_snapshot(owner_id, project) for project in ordered_projects
    ]

    cached_external_by_project: dict[str, ProjectExternalCompetitorComparison] = {}
    if (
        payload.include_external_competitors
        and payload.force_refresh_comparison
        and not payload.force_refresh_research
        and existing_matching is not None
    ):
        raw_cached_ext = (existing_matching.get("analysis") or {}).get(
            "external_competitors"
        ) or []
        for item in raw_cached_ext:
            try:
                parsed_ext = ProjectExternalCompetitorComparison.model_validate(item)
            except Exception:
                continue
            if parsed_ext.research_status in {"saved_report_reused", "fresh_research"}:
                if len(parsed_ext.competitors) > MAX_COMPARISON_COMPETITORS_PER_PROJECT:
                    parsed_ext = parsed_ext.model_copy(
                        update={
                            "competitors": parsed_ext.competitors[
                                :MAX_COMPARISON_COMPETITORS_PER_PROJECT
                            ]
                        }
                    )
                cached_external_by_project[parsed_ext.project_id] = parsed_ext

    external_results: list[ProjectExternalCompetitorComparison] = []
    if payload.include_external_competitors:
        for project in ordered_projects:
            if project.id in cached_external_by_project:
                external_results.append(cached_external_by_project[project.id])
                continue
            external_results.append(
                _fetch_external_competitors_for_project(
                    owner_id=owner_id,
                    project=project,
                    force_refresh_research=payload.force_refresh_research,
                )
            )
    else:
        for project in ordered_projects:
            external_results.append(
                ProjectExternalCompetitorComparison(
                    project_id=project.id,
                    project_title=project.title,
                    research_status="skipped",
                    status_reason="External competitor research was disabled for this request.",
                )
            )

    compact_external_summaries = [
        {
            "project_id": ext.project_id,
            "project_title": ext.project_title,
            "research_status": ext.research_status,
            "status_reason": ext.status_reason,
            "competitor_names": [c.name for c in ext.competitors[:5]],
            "retrieved_facts": ext.retrieved_facts[:5],
            "assumptions_and_unavailable": ext.assumptions_and_unavailable[:4],
        }
        for ext in external_results
    ]

    # If final cross-project synthesis fails, exception propagates and nothing is saved.
    synthesis, model_id = generate_project_comparison_synthesis(
        internal_snapshots=[snap.model_dump() for snap in internal_snapshots],
        external_summaries=compact_external_summaries,
        schema=CrossProjectSynthesisAIOutput,
    )

    stored_settings = ProjectComparisonSettings(
        include_external_competitors=payload.include_external_competitors,
        force_refresh_research=payload.force_refresh_research,
        force_refresh_comparison=payload.force_refresh_comparison,
    )
    analysis_payload: dict[str, Any] = {
        "compared_project_ids": ordered_ids,
        "settings": stored_settings.model_dump(mode="json"),
        "internal_comparison": [s.model_dump(mode="json") for s in internal_snapshots],
        "external_competitors": [e.model_dump(mode="json") for e in external_results],
        "ai_synthesis": synthesis.model_dump(mode="json"),
        "disclaimer": COMPARISON_DISCLAIMER,
    }

    report_doc = _save_report_doc(
        project_id=ordered_ids[0],
        owner_id=owner_id,
        report_type=REPORT_TYPE_PROJECT_COMPARISON,
        model_id=model_id,
        analysis_dict=analysis_payload,
    )
    return _serialize_comparison_response(report_doc), True


def list_comparisons(
    owner_id: str,
    *,
    page: int = 1,
    limit: int = 10,
) -> ProjectComparisonListResponse:
    """List paginated summaries of saved comparisons owned by owner_id."""
    reports = get_collection("reports")
    query: dict[str, Any] = {
        "user_id": str(owner_id),
        "report_type": REPORT_TYPE_PROJECT_COMPARISON,
    }
    total = int(reports.count_documents(query))
    total_pages = math.ceil(total / limit) if total > 0 else 0
    skip = (page - 1) * limit

    docs = list(
        reports.find(query, _COMPARISON_SUMMARY_PROJECTION)
        .sort([("created_at", DESCENDING), ("_id", DESCENDING)])
        .skip(skip)
        .limit(limit)
    )
    return ProjectComparisonListResponse(
        items=[_serialize_comparison_summary(doc) for doc in docs],
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


def get_comparison(owner_id: str, report_id: str) -> ProjectComparisonResponse:
    """Fetch a single saved comparison report strictly owned by owner_id."""
    oid = _parse_object_id(report_id)
    reports = get_collection("reports")
    doc = reports.find_one(
        {
            "_id": oid,
            "user_id": str(owner_id),
            "report_type": REPORT_TYPE_PROJECT_COMPARISON,
        },
        REPORT_PROJECTION,
    )
    if doc is None:
        raise ReportNotFoundError("Comparison report not found.")
    return _serialize_comparison_response(doc)
