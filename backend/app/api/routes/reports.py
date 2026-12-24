from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.api.deps import get_current_user
from app.api.routes.analysis import _READ_ERRORS, _handle_analysis_error
from app.schemas.auth import UserPublicResponse
from app.schemas.report import (
    ReportDetailResponse,
    ReportListResponse,
    ReportType,
)
from app.services.report_service import (
    InvalidReportIdError,
    delete_report_by_id,
    get_report_by_id,
    list_project_reports,
)

router = APIRouter(prefix="/reports", tags=["Reports"])

_REPORT_ERRORS = (InvalidReportIdError, *_READ_ERRORS)


def _handle_report_error(exc: Exception) -> HTTPException:
    if isinstance(exc, InvalidReportIdError):
        return HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    return _handle_analysis_error(exc)


@router.get(
    "/project/{project_id}",
    response_model=ReportListResponse,
    summary="List saved report summaries for an owned startup project",
)
def read_project_reports(
    project_id: str,
    report_type: ReportType | None = Query(
        default=None,
        description="Optional filter by report type.",
    ),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> ReportListResponse:
    """Return paginated report summaries (newest first) without full report bodies."""
    try:
        return list_project_reports(
            owner_id=current_user.id,
            project_id=project_id,
            report_type=report_type,
            page=page,
            limit=limit,
        )
    except _REPORT_ERRORS as exc:
        raise _handle_report_error(exc) from exc


@router.get(
    "/{report_id}",
    response_model=ReportDetailResponse,
    summary="Get a single saved report by ID",
)
def read_report(
    report_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> ReportDetailResponse:
    """Return full saved report details for an owned report."""
    try:
        return get_report_by_id(
            owner_id=current_user.id,
            report_id=report_id,
        )
    except _REPORT_ERRORS as exc:
        raise _handle_report_error(exc) from exc


@router.delete(
    "/{report_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a single saved report by ID",
)
def remove_report(
    report_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> Response:
    """Delete only the selected owned report without touching projects or other reports."""
    try:
        delete_report_by_id(
            owner_id=current_user.id,
            report_id=report_id,
        )
    except _REPORT_ERRORS as exc:
        raise _handle_report_error(exc) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
