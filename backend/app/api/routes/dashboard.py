from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.errors import PyMongoError

from app.api.deps import get_current_user
from app.database.mongodb import DatabaseUnavailableError
from app.schemas.auth import UserPublicResponse
from app.schemas.dashboard import UserDashboardResponse
from app.services.dashboard_service import get_user_dashboard

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get(
    "",
    response_model=UserDashboardResponse,
    summary="Get the authenticated user's dashboard summary",
)
def read_user_dashboard(
    recent_limit: int = Query(default=5, ge=1, le=20),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> UserDashboardResponse:
    """Return dashboard metrics and activity strictly scoped to the current user."""
    try:
        return get_user_dashboard(
            user_id=current_user.id,
            recent_limit=recent_limit,
        )
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is unavailable.",
        ) from exc
