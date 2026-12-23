from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pymongo.errors import PyMongoError

from app.api.deps import get_current_user
from app.database.mongodb import DatabaseUnavailableError
from app.schemas.analysis import (
    IdeaAnalysisResponse,
    IdeaValidationResponse,
    SwotAnalysisResponse,
)
from app.schemas.auth import UserPublicResponse
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIMalformedResponseError,
    AIRateLimitError,
    AITimeoutError,
    AIUpstreamError,
)
from app.services.analysis_service import (
    ReportNotFoundError,
    get_latest_idea_analysis,
    get_latest_idea_validation,
    get_latest_swot_analysis,
    run_idea_analysis,
    run_idea_validation,
    run_swot_analysis,
)
from app.services.project_service import (
    InvalidProjectIdError,
    ProjectNotFoundError,
)

router = APIRouter(prefix="/analysis", tags=["Analysis"])


def _handle_analysis_error(exc: Exception) -> HTTPException:
    if isinstance(exc, InvalidProjectIdError):
        return HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    if isinstance(exc, (ProjectNotFoundError, ReportNotFoundError)):
        return HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        )
    if isinstance(exc, (AIConfigurationError, AIAuthenticationError)):
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        )
    if isinstance(exc, AIBillingError):
        return HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=str(exc),
        )
    if isinstance(exc, AIRateLimitError):
        return HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        )
    if isinstance(exc, AITimeoutError):
        return HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=str(exc),
        )
    if isinstance(exc, (AIUpstreamError, AIMalformedResponseError)):
        return HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        )
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Database service is unavailable.",
    )


@router.post(
    "/{project_id}",
    response_model=IdeaAnalysisResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate and store AI idea analysis for a startup project",
)
def generate_project_idea_analysis(
    project_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> IdeaAnalysisResponse:
    """Run AI-powered idea analysis on an owned project and save the report."""
    try:
        return run_idea_analysis(
            owner_id=current_user.id,
            project_id=project_id,
        )
    except (
        InvalidProjectIdError,
        ProjectNotFoundError,
        AIConfigurationError,
        AIBillingError,
        AIRateLimitError,
        AITimeoutError,
        AIAuthenticationError,
        AIUpstreamError,
        AIMalformedResponseError,
        DatabaseUnavailableError,
        PyMongoError,
    ) as exc:
        raise _handle_analysis_error(exc) from exc


@router.get(
    "/{project_id}",
    response_model=IdeaAnalysisResponse,
    summary="Get the latest AI idea analysis report for a startup project",
)
def read_latest_project_idea_analysis(
    project_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> IdeaAnalysisResponse:
    """Return the most recent saved idea analysis report for an owned project."""
    try:
        return get_latest_idea_analysis(
            owner_id=current_user.id,
            project_id=project_id,
        )
    except (
        InvalidProjectIdError,
        ProjectNotFoundError,
        ReportNotFoundError,
        DatabaseUnavailableError,
        PyMongoError,
    ) as exc:
        raise _handle_analysis_error(exc) from exc


@router.post(
    "/{project_id}/validate",
    response_model=IdeaValidationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate or reuse AI idea validation for a startup project",
)
def generate_project_idea_validation(
    project_id: str,
    response: Response,
    force_refresh: bool = Query(
        default=False,
        description="Set true to regenerate even if a validation report already exists.",
    ),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> IdeaValidationResponse:
    """Return an existing validation report (200) or generate and save a new one (201)."""
    try:
        report, created_new = run_idea_validation(
            owner_id=current_user.id,
            project_id=project_id,
            force_refresh=force_refresh,
        )
    except (
        InvalidProjectIdError,
        ProjectNotFoundError,
        AIConfigurationError,
        AIBillingError,
        AIRateLimitError,
        AITimeoutError,
        AIAuthenticationError,
        AIUpstreamError,
        AIMalformedResponseError,
        DatabaseUnavailableError,
        PyMongoError,
    ) as exc:
        raise _handle_analysis_error(exc) from exc
    if not created_new:
        response.status_code = status.HTTP_200_OK
    return report


@router.get(
    "/{project_id}/validate",
    response_model=IdeaValidationResponse,
    summary="Get the latest AI idea validation report for a startup project",
)
def read_latest_project_idea_validation(
    project_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> IdeaValidationResponse:
    """Return the most recent saved idea validation report without calling AI."""
    try:
        return get_latest_idea_validation(
            owner_id=current_user.id,
            project_id=project_id,
        )
    except (
        InvalidProjectIdError,
        ProjectNotFoundError,
        ReportNotFoundError,
        DatabaseUnavailableError,
        PyMongoError,
    ) as exc:
        raise _handle_analysis_error(exc) from exc


@router.post(
    "/{project_id}/swot",
    response_model=SwotAnalysisResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate or reuse AI SWOT analysis for a startup project",
)
def generate_project_swot_analysis(
    project_id: str,
    response: Response,
    force_refresh: bool = Query(
        default=False,
        description="Set true to regenerate even if a SWOT report already exists.",
    ),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> SwotAnalysisResponse:
    """Return an existing SWOT report (200) or generate and save a new one (201)."""
    try:
        report, created_new = run_swot_analysis(
            owner_id=current_user.id,
            project_id=project_id,
            force_refresh=force_refresh,
        )
    except (
        InvalidProjectIdError,
        ProjectNotFoundError,
        AIConfigurationError,
        AIBillingError,
        AIRateLimitError,
        AITimeoutError,
        AIAuthenticationError,
        AIUpstreamError,
        AIMalformedResponseError,
        DatabaseUnavailableError,
        PyMongoError,
    ) as exc:
        raise _handle_analysis_error(exc) from exc
    if not created_new:
        response.status_code = status.HTTP_200_OK
    return report


@router.get(
    "/{project_id}/swot",
    response_model=SwotAnalysisResponse,
    summary="Get the latest AI SWOT analysis report for a startup project",
)
def read_latest_project_swot_analysis(
    project_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> SwotAnalysisResponse:
    """Return the most recent saved SWOT analysis report without calling AI."""
    try:
        return get_latest_swot_analysis(
            owner_id=current_user.id,
            project_id=project_id,
        )
    except (
        InvalidProjectIdError,
        ProjectNotFoundError,
        ReportNotFoundError,
        DatabaseUnavailableError,
        PyMongoError,
    ) as exc:
        raise _handle_analysis_error(exc) from exc
