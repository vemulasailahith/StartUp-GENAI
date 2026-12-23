from datetime import datetime

from pydantic import BaseModel, Field


class ProjectSummary(BaseModel):
    """Lightweight project representation for dashboard views."""

    id: str
    title: str
    status: str
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ActivityItem(BaseModel):
    """Derived activity entry without exposing private user data."""

    type: str
    entity_id: str
    title: str
    description: str
    timestamp: datetime | None = None


class RegistrationStat(BaseModel):
    """Daily user registration count in UTC."""

    date: str
    count: int = Field(ge=0)


class UserDashboardResponse(BaseModel):
    """Dashboard overview scoped strictly to the authenticated user."""

    total_projects: int = Field(ge=0)
    projects_by_status: dict[str, int]
    recent_projects: list[ProjectSummary]
    recent_activity: list[ActivityItem]
    quick_access_projects: list[ProjectSummary]


class AdminDashboardResponse(BaseModel):
    """Platform-wide dashboard statistics restricted to admin users."""

    total_users: int = Field(ge=0)
    active_users: int = Field(ge=0)
    users_by_role: dict[str, int]
    total_projects: int = Field(ge=0)
    projects_by_status: dict[str, int]
    registration_stats: list[RegistrationStat]
    recent_activity: list[ActivityItem]
