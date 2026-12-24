from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pymongo.errors import PyMongoError

from app.api.deps import get_current_user
from app.database.mongodb import DatabaseUnavailableError
from app.schemas.auth import UserPublicResponse
from app.schemas.milestone import (
    MilestoneCreateRequest,
    MilestoneListResponse,
    MilestoneResponse,
    MilestoneStatus,
    MilestoneUpdateRequest,
)
from app.services.milestone_service import (
    InvalidMilestoneIdError,
    MilestoneNotFoundError,
    create_milestone,
    delete_milestone,
    list_project_milestones,
    update_milestone,
)
from app.services.project_service import (
    InvalidProjectIdError,
    ProjectNotFoundError,
)

router = APIRouter(prefix="/milestones", tags=["Milestones"])

_MILESTONE_ERRORS = (
    InvalidMilestoneIdError,
    MilestoneNotFoundError,
    InvalidProjectIdError,
    ProjectNotFoundError,
    DatabaseUnavailableError,
    PyMongoError,
)


def _handle_milestone_error(exc: Exception) -> HTTPException:
    if isinstance(exc, (InvalidMilestoneIdError, InvalidProjectIdError)):
        return HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    if isinstance(exc, (MilestoneNotFoundError, ProjectNotFoundError)):
        return HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        )
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Database service is unavailable.",
    )


@router.post(
    "/{project_id}",
    response_model=MilestoneResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a milestone for an owned startup project",
)
def create_project_milestone(
    project_id: str,
    payload: MilestoneCreateRequest,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> MilestoneResponse:
    """Create a milestone belonging to the authenticated user and owned project."""
    try:
        return create_milestone(
            owner_id=current_user.id,
            project_id=project_id,
            payload=payload,
        )
    except _MILESTONE_ERRORS as exc:
        raise _handle_milestone_error(exc) from exc


@router.get(
    "/{project_id}",
    response_model=MilestoneListResponse,
    summary="List milestones and progress summary for an owned startup project",
)
def read_project_milestones(
    project_id: str,
    milestone_status: MilestoneStatus | None = Query(
        default=None,
        alias="status",
        description="Optional milestone status filter.",
    ),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> MilestoneListResponse:
    """Return project milestones (optionally filtered) and project-wide progress metrics."""
    try:
        return list_project_milestones(
            owner_id=current_user.id,
            project_id=project_id,
            status=milestone_status,
        )
    except _MILESTONE_ERRORS as exc:
        raise _handle_milestone_error(exc) from exc


@router.patch(
    "/{milestone_id}",
    response_model=MilestoneResponse,
    summary="Partially update an owned milestone",
)
def patch_milestone(
    milestone_id: str,
    payload: MilestoneUpdateRequest,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> MilestoneResponse:
    """Update one or more fields of an owned milestone and refresh updated_at."""
    try:
        return update_milestone(
            owner_id=current_user.id,
            milestone_id=milestone_id,
            payload=payload,
        )
    except _MILESTONE_ERRORS as exc:
        raise _handle_milestone_error(exc) from exc


@router.delete(
    "/{milestone_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an owned milestone",
)
def remove_milestone(
    milestone_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> Response:
    """Delete only the selected owned milestone without affecting projects or siblings."""
    try:
        delete_milestone(
            owner_id=current_user.id,
            milestone_id=milestone_id,
        )
    except _MILESTONE_ERRORS as exc:
        raise _handle_milestone_error(exc) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
