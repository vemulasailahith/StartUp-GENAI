from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.api.deps import get_current_user, rate_limit_ai
from app.api.routes.analysis import (
    _AI_ERRORS,
    _READ_ERRORS,
    _handle_analysis_error,
)
from app.schemas.auth import UserPublicResponse
from app.schemas.comparison import (
    ProjectComparisonListResponse,
    ProjectComparisonRequest,
    ProjectComparisonResponse,
)
from app.services.comparison_service import (
    get_comparison,
    list_comparisons,
    run_project_comparison,
)
from app.services.report_service import InvalidReportIdError

router = APIRouter(prefix="/comparisons", tags=["Comparisons"])

_COMP_READ_ERRORS = (InvalidReportIdError, *_READ_ERRORS)


def _handle_comparison_error(exc: Exception) -> HTTPException:
    if isinstance(exc, InvalidReportIdError):
        return HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    return _handle_analysis_error(exc)


@router.post(
    "",
    response_model=ProjectComparisonResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Compare 2–5 owned startup projects with optional external competitor research",
)
def compare_projects(
    payload: ProjectComparisonRequest,
    response: Response,
    current_user: UserPublicResponse = Depends(rate_limit_ai),
) -> ProjectComparisonResponse:
    """Reuse an eligible comparison (200) or build and save a new one (201)."""
    try:
        report, created_new = run_project_comparison(
            owner_id=current_user.id,
            payload=payload,
        )
    except _AI_ERRORS as exc:
        raise _handle_comparison_error(exc) from exc
    if not created_new:
        response.status_code = status.HTTP_200_OK
    return report


@router.get(
    "",
    response_model=ProjectComparisonListResponse,
    summary="List saved startup project comparisons for the authenticated user",
)
def read_comparisons(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> ProjectComparisonListResponse:
    """Return paginated comparison summaries without triggering AI or Tavily calls."""
    try:
        return list_comparisons(
            owner_id=current_user.id,
            page=page,
            limit=limit,
        )
    except _COMP_READ_ERRORS as exc:
        raise _handle_comparison_error(exc) from exc


@router.get(
    "/{report_id}",
    response_model=ProjectComparisonResponse,
    summary="Get a saved startup project comparison report by ID",
)
def read_comparison(
    report_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> ProjectComparisonResponse:
    """Return full saved comparison report strictly owned by the authenticated user."""
    try:
        return get_comparison(
            owner_id=current_user.id,
            report_id=report_id,
        )
    except _COMP_READ_ERRORS as exc:
        raise _handle_comparison_error(exc) from exc
