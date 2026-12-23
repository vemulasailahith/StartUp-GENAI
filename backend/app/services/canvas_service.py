from datetime import datetime
from typing import Any

from app.schemas.canvas import (
    REPORT_TYPE_BUSINESS_MODEL_CANVAS,
    BusinessModelCanvasContent,
    BusinessModelCanvasResponse,
)
from app.services.ai_service import generate_business_model_canvas
from app.services.analysis_service import (
    ReportNotFoundError,
    _find_latest_report_doc,
    _save_report_doc,
)
from app.services.project_service import get_project


def _safe_datetime(value: object) -> datetime | None:
    return value if isinstance(value, datetime) else None


def _serialize_canvas_report(doc: dict[str, Any]) -> BusinessModelCanvasResponse:
    return BusinessModelCanvasResponse(
        id=str(doc["_id"]),
        project_id=str(doc["project_id"]),
        user_id=str(doc["user_id"]),
        report_type=REPORT_TYPE_BUSINESS_MODEL_CANVAS,
        model_id=str(doc.get("model_id", "")),
        canvas=BusinessModelCanvasContent.model_validate(doc["analysis"]),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def run_business_model_canvas(
    owner_id: str,
    project_id: str,
    *,
    force_refresh: bool = False,
) -> tuple[BusinessModelCanvasResponse, bool]:
    """Return existing Business Model Canvas or generate and persist a new one."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    if not force_refresh:
        existing = _find_latest_report_doc(
            project_id=project.id,
            owner_id=owner_id,
            report_type=REPORT_TYPE_BUSINESS_MODEL_CANVAS,
        )
        if existing is not None:
            return _serialize_canvas_report(existing), False

    content, model_id = generate_business_model_canvas(project)
    report_doc = _save_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_BUSINESS_MODEL_CANVAS,
        model_id=model_id,
        analysis_dict=content.model_dump(),
    )
    return _serialize_canvas_report(report_doc), True


def get_latest_business_model_canvas(
    owner_id: str,
    project_id: str,
) -> BusinessModelCanvasResponse:
    """Return the latest saved Business Model Canvas report for an owned project."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    doc = _find_latest_report_doc(
        project_id=project.id,
        owner_id=owner_id,
        report_type=REPORT_TYPE_BUSINESS_MODEL_CANVAS,
    )
    if doc is None:
        raise ReportNotFoundError("Business Model Canvas report not found.")
    return _serialize_canvas_report(doc)
