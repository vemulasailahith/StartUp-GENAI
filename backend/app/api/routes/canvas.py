from fastapi import APIRouter, Depends, Query, Response, status

from app.api.deps import get_current_user, rate_limit_ai
from app.api.routes.analysis import (
    _AI_ERRORS,
    _READ_ERRORS,
    _handle_analysis_error,
)
from app.schemas.auth import UserPublicResponse
from app.schemas.canvas import BusinessModelCanvasResponse
from app.services.canvas_service import (
    get_latest_business_model_canvas,
    run_business_model_canvas,
)

router = APIRouter(prefix="/canvas", tags=["Business Model Canvas"])


@router.post(
    "/{project_id}",
    response_model=BusinessModelCanvasResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate or reuse a Business Model Canvas for a startup project",
)
def generate_project_canvas(
    project_id: str,
    response: Response,
    force_refresh: bool = Query(
        default=False,
        description="Set true to regenerate even if a canvas report already exists.",
    ),
    current_user: UserPublicResponse = Depends(rate_limit_ai),
) -> BusinessModelCanvasResponse:
    """Return an existing canvas (200) or generate and persist a new one (201)."""
    try:
        report, created_new = run_business_model_canvas(
            owner_id=current_user.id,
            project_id=project_id,
            force_refresh=force_refresh,
        )
    except _AI_ERRORS as exc:
        raise _handle_analysis_error(exc) from exc
    if not created_new:
        response.status_code = status.HTTP_200_OK
    return report


@router.get(
    "/{project_id}",
    response_model=BusinessModelCanvasResponse,
    summary="Get the latest Business Model Canvas report for a startup project",
)
def read_latest_project_canvas(
    project_id: str,
    current_user: UserPublicResponse = Depends(rate_limit_ai),
) -> BusinessModelCanvasResponse:
    """Return the most recent saved Business Model Canvas without calling AI."""
    try:
        return get_latest_business_model_canvas(
            owner_id=current_user.id,
            project_id=project_id,
        )
    except _READ_ERRORS as exc:
        raise _handle_analysis_error(exc) from exc
