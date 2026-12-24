from fastapi import APIRouter, Depends, status

from app.api.deps import get_current_user, rate_limit_ai
from app.api.routes.analysis import (
    _AI_ERRORS,
    _READ_ERRORS,
    _handle_analysis_error,
)
from app.schemas.auth import UserPublicResponse
from app.schemas.finance import FinancialPlanRequest, FinancialPlanResponse
from app.services.financial_service import (
    calculate_and_save_financial_plan,
    get_latest_financial_plan,
)

router = APIRouter(prefix="/finance", tags=["Financial Planning"])


@router.post(
    "/{project_id}",
    response_model=FinancialPlanResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Calculate and save a new financial plan snapshot for a project",
)
def create_project_financial_plan(
    project_id: str,
    payload: FinancialPlanRequest,
    current_user: UserPublicResponse = Depends(rate_limit_ai),
) -> FinancialPlanResponse:
    """Compute deterministic Decimal financials, optionally add AI commentary, and save."""
    try:
        return calculate_and_save_financial_plan(
            owner_id=current_user.id,
            project_id=project_id,
            payload=payload,
        )
    except _AI_ERRORS as exc:
        raise _handle_analysis_error(exc) from exc


@router.get(
    "/{project_id}",
    response_model=FinancialPlanResponse,
    summary="Get the latest saved financial plan snapshot for a project",
)
def read_latest_project_financial_plan(
    project_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> FinancialPlanResponse:
    """Return the most recent saved financial plan snapshot without calling AI."""
    try:
        return get_latest_financial_plan(
            owner_id=current_user.id,
            project_id=project_id,
        )
    except _READ_ERRORS as exc:
        raise _handle_analysis_error(exc) from exc
