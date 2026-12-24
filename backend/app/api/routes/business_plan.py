from fastapi import APIRouter, Depends, Query, Response, status

from app.api.deps import get_current_user, rate_limit_ai
from app.api.routes.analysis import (
    _AI_ERRORS,
    _READ_ERRORS,
    _handle_analysis_error,
)
from app.schemas.auth import UserPublicResponse
from app.schemas.business_plan import BusinessPlanResponse
from app.services.business_plan_service import (
    get_latest_business_plan,
    run_business_plan,
)

router = APIRouter(prefix="/business-plan", tags=["Business Plan"])


@router.post(
    "/{project_id}",
    response_model=BusinessPlanResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate or reuse a comprehensive business plan for a startup project",
)
def generate_project_business_plan(
    project_id: str,
    response: Response,
    force_refresh: bool = Query(
        default=False,
        description=(
            "Set true to regenerate using the latest saved upstream reports "
            "even if a business plan already exists."
        ),
    ),
    current_user: UserPublicResponse = Depends(rate_limit_ai),
) -> BusinessPlanResponse:
    """Return an existing plan (200) or generate and save a new one (201)."""
    try:
        report, created_new = run_business_plan(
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
    response_model=BusinessPlanResponse,
    summary="Get the latest saved business plan for a startup project",
)
def read_latest_project_business_plan(
    project_id: str,
    current_user: UserPublicResponse = Depends(rate_limit_ai),
) -> BusinessPlanResponse:
    """Return the most recent saved business plan without calling AI."""
    try:
        return get_latest_business_plan(
            owner_id=current_user.id,
            project_id=project_id,
        )
    except _READ_ERRORS as exc:
        raise _handle_analysis_error(exc) from exc
