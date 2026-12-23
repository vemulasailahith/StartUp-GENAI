from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pymongo.errors import PyMongoError

from app.api.deps import get_current_user
from app.database.mongodb import DatabaseUnavailableError
from app.schemas.auth import UserPublicResponse
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectListResponse,
    ProjectResponse,
    ProjectSortField,
    ProjectStatus,
    ProjectUpdateRequest,
    SortOrder,
)
from app.services.project_service import (
    InvalidProjectIdError,
    ProjectNotFoundError,
    create_project,
    delete_project,
    get_project,
    list_projects,
    update_project,
)

router = APIRouter(prefix="/projects", tags=["Projects"])


def _handle_db_error(exc: Exception) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Database service is unavailable.",
    )


@router.post(
    "",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new startup project",
)
def create_user_project(
    payload: ProjectCreateRequest,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> ProjectResponse:
    """Create a startup project owned by the authenticated user with status='draft'."""
    try:
        return create_project(owner_id=current_user.id, payload=payload)
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise _handle_db_error(exc) from exc


@router.get(
    "",
    response_model=ProjectListResponse,
    summary="List the authenticated user's startup projects",
)
def list_user_projects(
    project_status: ProjectStatus | None = Query(default=None, alias="status"),
    industry: str | None = Query(default=None, max_length=80),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    sort_by: ProjectSortField = Query(default=ProjectSortField.UPDATED_AT),
    sort_order: SortOrder = Query(default=SortOrder.DESC),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> ProjectListResponse:
    """Return a paginated, filtered, sorted list of the current user's projects."""
    try:
        return list_projects(
            owner_id=current_user.id,
            status=project_status,
            industry=industry,
            page=page,
            limit=limit,
            sort_by=sort_by,
            sort_order=sort_order,
        )
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise _handle_db_error(exc) from exc


@router.get(
    "/{project_id}",
    response_model=ProjectResponse,
    summary="Get a single startup project by ID",
)
def get_user_project(
    project_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> ProjectResponse:
    """Return one project if it exists and is owned by the authenticated user."""
    try:
        return get_project(owner_id=current_user.id, project_id=project_id)
    except InvalidProjectIdError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except ProjectNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise _handle_db_error(exc) from exc


@router.patch(
    "/{project_id}",
    response_model=ProjectResponse,
    summary="Update an existing startup project",
)
def update_user_project(
    project_id: str,
    payload: ProjectUpdateRequest,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> ProjectResponse:
    """Partially update an owned project and refresh updated_at."""
    try:
        return update_project(
            owner_id=current_user.id,
            project_id=project_id,
            payload=payload,
        )
    except InvalidProjectIdError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except ProjectNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise _handle_db_error(exc) from exc


@router.delete(
    "/{project_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a startup project",
)
def delete_user_project(
    project_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> Response:
    """Delete an owned project by ID."""
    try:
        delete_project(owner_id=current_user.id, project_id=project_id)
    except InvalidProjectIdError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except ProjectNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise _handle_db_error(exc) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
