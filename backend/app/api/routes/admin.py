from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.errors import PyMongoError

from app.api.deps import require_admin
from app.database.mongodb import DatabaseUnavailableError
from app.schemas.auth import UserPublicResponse
from app.schemas.dashboard import AdminDashboardResponse
from app.services.dashboard_service import get_admin_dashboard

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get(
    "/dashboard",
    response_model=AdminDashboardResponse,
    summary="Get platform-wide admin dashboard analytics",
)
def read_admin_dashboard(
    recent_limit: int = Query(default=10, ge=1, le=20),
    days: int = Query(default=30, ge=1, le=365),
    _admin: UserPublicResponse = Depends(require_admin),
) -> AdminDashboardResponse:
    """Return platform user, project, registration, and activity metrics (admin only)."""
    try:
        return get_admin_dashboard(
            recent_limit=recent_limit,
            days=days,
        )
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is unavailable.",
        ) from exc
