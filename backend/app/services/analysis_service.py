from datetime import UTC, datetime
from typing import Any

from pymongo import DESCENDING

from app.database.mongodb import get_collection
from app.schemas.analysis import (
    REPORT_TYPE_IDEA_ANALYSIS,
    REPORT_TYPE_IDEA_VALIDATION,
    REPORT_TYPE_SWOT_ANALYSIS,
    IdeaAnalysisContent,
    IdeaAnalysisResponse,
    IdeaValidationContent,
    IdeaValidationResponse,
    SwotAnalysisContent,
    SwotAnalysisResponse,
)
from app.services.ai_service import (
    generate_idea_analysis,
    generate_idea_validation,
    generate_swot_analysis,
)
from app.services.project_service import get_project

REPORT_PROJECTION: dict[str, int] = {
    "_id": 1,
    "project_id": 1,
    "user_id": 1,
    "report_type": 1,
    "model_id": 1,
    "analysis": 1,
    "created_at": 1,
    "updated_at": 1,
}


class ReportNotFoundError(LookupError):
    """Raised when no matching report exists for the owned project."""


def _safe_datetime(value: object) -> datetime | None:
    return value if isinstance(value, datetime) else None


def _serialize_report(doc: dict[str, Any]) -> IdeaAnalysisResponse:
    return IdeaAnalysisResponse(
        id=str(doc["_id"]),
        project_id=str(doc["project_id"]),
        user_id=str(doc["user_id"]),
        report_type=REPORT_TYPE_IDEA_ANALYSIS,
        model_id=str(doc.get("model_id", "")),
        analysis=IdeaAnalysisContent.model_validate(doc["analysis"]),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def _serialize_validation_report(doc: dict[str, Any]) -> IdeaValidationResponse:
    return IdeaValidationResponse(
        id=str(doc["_id"]),
        project_id=str(doc["project_id"]),
        user_id=str(doc["user_id"]),
        report_type=REPORT_TYPE_IDEA_VALIDATION,
        model_id=str(doc.get("model_id", "")),
        analysis=IdeaValidationContent.model_validate(doc["analysis"]),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def _serialize_swot_report(doc: dict[str, Any]) -> SwotAnalysisResponse:
    return SwotAnalysisResponse(
        id=str(doc["_id"]),
        project_id=str(doc["project_id"]),
        user_id=str(doc["user_id"]),
        report_type=REPORT_TYPE_SWOT_ANALYSIS,
        model_id=str(doc.get("model_id", "")),
        analysis=SwotAnalysisContent.model_validate(doc["analysis"]),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def _find_latest_report_doc(
    *,
    project_id: str,
    owner_id: str,
    report_type: str,
) -> dict[str, Any] | None:
    reports_collection = get_collection("reports")
    docs = list(
        reports_collection.find(
            {
                "project_id": project_id,
                "user_id": str(owner_id),
                "report_type": report_type,
            },
            REPORT_PROJECTION,
        )
        .sort([("created_at", DESCENDING), ("_id", DESCENDING)])
        .limit(1)
    )
    return docs[0] if docs else None


def _save_report_doc(
    *,
    project_id: str,
    owner_id: str,
    report_type: str,
    model_id: str,
    analysis_dict: dict[str, Any],
) -> dict[str, Any]:
    now = datetime.now(UTC)
    report_doc: dict[str, Any] = {
        "project_id": project_id,
        "user_id": str(owner_id),
        "report_type": report_type,
        "model_id": model_id,
        "analysis": analysis_dict,
        "created_at": now,
        "updated_at": now,
    }
    reports_collection = get_collection("reports")
    result = reports_collection.insert_one(report_doc)
    report_doc["_id"] = result.inserted_id
    return report_doc


def run_idea_analysis(owner_id: str, project_id: str) -> IdeaAnalysisResponse:
    """Verify ownership, run AI idea analysis, and persist the report in MongoDB."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    analysis_content, model_id = generate_idea_analysis(project)
    report_doc = _save_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_IDEA_ANALYSIS,
        model_id=model_id,
        analysis_dict=analysis_content.model_dump(),
    )
    return _serialize_report(report_doc)


def get_latest_idea_analysis(
    owner_id: str,
    project_id: str,
) -> IdeaAnalysisResponse:
    """Return the latest persisted idea analysis report for an owned project."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    doc = _find_latest_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_IDEA_ANALYSIS,
    )
    if doc is None:
        raise ReportNotFoundError("Idea analysis report not found.")
    return _serialize_report(doc)


def run_idea_validation(
    owner_id: str,
    project_id: str,
    *,
    force_refresh: bool = False,
) -> tuple[IdeaValidationResponse, bool]:
    """Return existing validation report or generate and persist a new one."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    if not force_refresh:
        existing = _find_latest_report_doc(
            project_id=project.id,
            owner_id=owner_id,
            report_type=REPORT_TYPE_IDEA_VALIDATION,
        )
        if existing is not None:
            return _serialize_validation_report(existing), False

    content, model_id = generate_idea_validation(project)
    report_doc = _save_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_IDEA_VALIDATION,
        model_id=model_id,
        analysis_dict=content.model_dump(),
    )
    return _serialize_validation_report(report_doc), True


def get_latest_idea_validation(
    owner_id: str,
    project_id: str,
) -> IdeaValidationResponse:
    """Return the latest persisted idea validation report for an owned project."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    doc = _find_latest_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_IDEA_VALIDATION,
    )
    if doc is None:
        raise ReportNotFoundError("Idea validation report not found.")
    return _serialize_validation_report(doc)


def run_swot_analysis(
    owner_id: str,
    project_id: str,
    *,
    force_refresh: bool = False,
) -> tuple[SwotAnalysisResponse, bool]:
    """Return existing SWOT report or generate and persist a new one."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    if not force_refresh:
        existing = _find_latest_report_doc(
            project_id=project.id,
            owner_id=owner_id,
            report_type=REPORT_TYPE_SWOT_ANALYSIS,
        )
        if existing is not None:
            return _serialize_swot_report(existing), False

    content, model_id = generate_swot_analysis(project)
    report_doc = _save_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_SWOT_ANALYSIS,
        model_id=model_id,
        analysis_dict=content.model_dump(),
    )
    return _serialize_swot_report(report_doc), True


def get_latest_swot_analysis(
    owner_id: str,
    project_id: str,
) -> SwotAnalysisResponse:
    """Return the latest persisted SWOT analysis report for an owned project."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    doc = _find_latest_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_SWOT_ANALYSIS,
    )
    if doc is None:
        raise ReportNotFoundError("SWOT analysis report not found.")
    return _serialize_swot_report(doc)
