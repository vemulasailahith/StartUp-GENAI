from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.api.deps import get_current_user
from app.api.routes.analysis import _READ_ERRORS, _handle_analysis_error
from app.schemas.auth import UserPublicResponse
from app.schemas.business_plan import (
    REPORT_TYPE_BUSINESS_PLAN,
    BusinessPlanResponse,
)
from app.schemas.pitch_deck import (
    REPORT_TYPE_PITCH_DECK,
    PitchDeckResponse,
)
from app.services.business_plan_service import (
    _serialize_business_plan_report,
    get_latest_business_plan,
)
from app.services.export_service import (
    EXPORT_MIME_TYPES,
    build_business_plan_docx,
    build_business_plan_pdf,
    build_pitch_deck_pptx,
    sanitize_filename,
)
from app.services.pitch_deck_service import (
    _serialize_pitch_deck_report,
    get_latest_pitch_deck,
)
from app.services.project_service import get_project
from app.services.report_service import InvalidReportIdError, get_report_by_id

router = APIRouter(tags=["Exports"])

_EXPORT_ERRORS = (InvalidReportIdError, *_READ_ERRORS)


def _handle_export_error(exc: Exception) -> HTTPException:
    if isinstance(exc, InvalidReportIdError):
        return HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    return _handle_analysis_error(exc)


def _build_download_response(content: bytes, filename: str, fmt: str) -> Response:
    return Response(
        content=content,
        media_type=EXPORT_MIME_TYPES[fmt],
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


def _export_business_plan(
    project_title: str,
    report: BusinessPlanResponse,
    fmt: Literal["pdf", "docx"],
) -> Response:
    if fmt == "pdf":
        data = build_business_plan_pdf(project_title, report)
    else:
        data = build_business_plan_docx(project_title, report)
    filename = sanitize_filename(project_title, "business_plan", fmt)
    return _build_download_response(data, filename, fmt)


def _export_pitch_deck(
    project_title: str,
    report: PitchDeckResponse,
) -> Response:
    data = build_pitch_deck_pptx(project_title, report)
    filename = sanitize_filename(project_title, "pitch_deck", "pptx")
    return _build_download_response(data, filename, "pptx")


@router.get(
    "/reports/{report_id}/download",
    summary="Download a saved business plan (PDF/DOCX) or pitch deck (PPTX) by report ID",
)
def download_saved_report(
    report_id: str,
    export_format: Literal["pdf", "docx", "pptx"] = Query(..., alias="format"),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> Response:
    """Dynamically render and stream an owned saved report without AI or Tavily calls."""
    try:
        detail = get_report_by_id(owner_id=current_user.id, report_id=report_id)
        project = get_project(owner_id=current_user.id, project_id=detail.project_id)
    except _EXPORT_ERRORS as exc:
        raise _handle_export_error(exc) from exc

    doc_like = {
        "_id": detail.id,
        "project_id": detail.project_id,
        "user_id": detail.user_id,
        "report_type": detail.report_type,
        "model_id": detail.model_id,
        "analysis": detail.analysis,
        "created_at": detail.created_at,
        "updated_at": detail.updated_at,
    }

    if detail.report_type == REPORT_TYPE_BUSINESS_PLAN:
        if export_format not in ("pdf", "docx"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Business plan reports can only be exported as pdf or docx.",
            )
        bp_report = _serialize_business_plan_report(doc_like)
        return _export_business_plan(project.title, bp_report, export_format)

    if detail.report_type == REPORT_TYPE_PITCH_DECK:
        if export_format != "pptx":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Pitch deck reports can only be exported as pptx.",
            )
        pd_report = _serialize_pitch_deck_report(doc_like)
        return _export_pitch_deck(project.title, pd_report)

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="This report type does not support file export.",
    )


@router.get(
    "/business-plan/{project_id}/export",
    summary="Export the latest saved business plan for a project as PDF or DOCX",
)
def export_latest_business_plan(
    project_id: str,
    export_format: Literal["pdf", "docx"] = Query(..., alias="format"),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> Response:
    """Stream the latest saved business plan without calling AI or Tavily."""
    try:
        project = get_project(owner_id=current_user.id, project_id=project_id)
        report = get_latest_business_plan(
            owner_id=current_user.id,
            project_id=project.id,
        )
    except _EXPORT_ERRORS as exc:
        raise _handle_export_error(exc) from exc
    return _export_business_plan(project.title, report, export_format)


@router.get(
    "/pitch-deck/{project_id}/export",
    summary="Export the latest saved pitch deck for a project as PPTX",
)
def export_latest_pitch_deck(
    project_id: str,
    export_format: Literal["pptx"] = Query(default="pptx", alias="format"),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> Response:
    """Stream the latest saved pitch deck without calling AI or Tavily."""
    try:
        project = get_project(owner_id=current_user.id, project_id=project_id)
        report = get_latest_pitch_deck(
            owner_id=current_user.id,
            project_id=project.id,
        )
    except _EXPORT_ERRORS as exc:
        raise _handle_export_error(exc) from exc
    return _export_pitch_deck(project.title, report)
