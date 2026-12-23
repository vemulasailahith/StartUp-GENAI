from datetime import UTC, datetime, timedelta
from typing import Any

from pymongo import DESCENDING
from pymongo.collection import Collection

from app.database.mongodb import get_collection
from app.schemas.dashboard import (
    ActivityItem,
    AdminDashboardResponse,
    ProjectSummary,
    RegistrationStat,
    UserDashboardResponse,
)

DEFAULT_STATUS = "unknown"
DEFAULT_PROJECT_TITLE = "Untitled project"
QUICK_ACCESS_LIMIT = 5

PROJECT_SUMMARY_PROJECTION: dict[str, int] = {
    "_id": 1,
    "title": 1,
    "status": 1,
    "created_at": 1,
    "updated_at": 1,
}

ADMIN_USER_ACTIVITY_PROJECTION: dict[str, int] = {
    "_id": 1,
    "role": 1,
    "is_active": 1,
    "created_at": 1,
}


def _safe_str(value: object, fallback: str) -> str:
    if isinstance(value, str):
        cleaned = value.strip()
        return cleaned if cleaned else fallback
    return fallback


def _safe_datetime(value: object) -> datetime | None:
    if isinstance(value, datetime):
        return value
    return None


def _timestamp_sort_key(value: datetime | None) -> float:
    if value is None:
        return float("-inf")
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC).timestamp()
    return value.astimezone(UTC).timestamp()


def _serialize_project_summary(doc: dict[str, Any]) -> ProjectSummary:
    return ProjectSummary(
        id=str(doc.get("_id", "")),
        title=_safe_str(doc.get("title"), DEFAULT_PROJECT_TITLE),
        status=_safe_str(doc.get("status"), DEFAULT_STATUS),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def _project_activity_item(doc: dict[str, Any]) -> ActivityItem:
    entity_id = str(doc.get("_id", ""))
    title = _safe_str(doc.get("title"), DEFAULT_PROJECT_TITLE)
    status = _safe_str(doc.get("status"), DEFAULT_STATUS)
    created_at = _safe_datetime(doc.get("created_at"))
    updated_at = _safe_datetime(doc.get("updated_at"))

    if (
        updated_at is not None
        and created_at is not None
        and _timestamp_sort_key(updated_at) > _timestamp_sort_key(created_at)
    ):
        return ActivityItem(
            type="project_updated",
            entity_id=entity_id,
            title=title,
            description=f"Project status: {status}",
            timestamp=updated_at,
        )

    return ActivityItem(
        type="project_created",
        entity_id=entity_id,
        title=title,
        description=f"Project created ({status})",
        timestamp=created_at or updated_at,
    )


def _user_activity_item(doc: dict[str, Any]) -> ActivityItem:
    role = _safe_str(doc.get("role"), "unknown")
    return ActivityItem(
        type="user_registered",
        entity_id=str(doc.get("_id", "")),
        title="New user registration",
        description=f"Role: {role}",
        timestamp=_safe_datetime(doc.get("created_at")),
    )


def _aggregate_counts_by_field(
    collection: Collection,
    field: str,
    match_filter: dict[str, Any] | None = None,
    fallback: str = DEFAULT_STATUS,
) -> dict[str, int]:
    pipeline: list[dict[str, Any]] = []
    if match_filter:
        pipeline.append({"$match": match_filter})
    pipeline.extend(
        [
            {
                "$group": {
                    "_id": {"$ifNull": [f"${field}", fallback]},
                    "count": {"$sum": 1},
                }
            },
            {"$sort": {"_id": 1}},
        ]
    )

    counts: dict[str, int] = {}
    for row in collection.aggregate(pipeline):
        key = _safe_str(row.get("_id"), fallback)
        counts[key] = counts.get(key, 0) + int(row.get("count", 0))
    return dict(sorted(counts.items()))


def _get_daily_registration_stats(
    users_collection: Collection,
    days: int,
) -> list[RegistrationStat]:
    cutoff = datetime.now(UTC) - timedelta(days=days)
    pipeline: list[dict[str, Any]] = [
        {"$match": {"created_at": {"$gte": cutoff, "$type": "date"}}},
        {
            "$group": {
                "_id": {
                    "$dateToString": {
                        "format": "%Y-%m-%d",
                        "date": "$created_at",
                        "timezone": "UTC",
                    }
                },
                "count": {"$sum": 1},
            }
        },
        {"$sort": {"_id": 1}},
    ]

    stats: list[RegistrationStat] = []
    for row in users_collection.aggregate(pipeline):
        date_key = _safe_str(row.get("_id"), "")
        if date_key:
            stats.append(
                RegistrationStat(date=date_key, count=int(row.get("count", 0)))
            )
    return stats


def get_user_dashboard(
    user_id: str,
    recent_limit: int = 5,
    quick_limit: int = QUICK_ACCESS_LIMIT,
) -> UserDashboardResponse:
    """Build the authenticated user's dashboard strictly scoped to user_id."""
    projects_collection = get_collection("projects")
    owner_filter = {"user_id": user_id}

    projects_by_status = _aggregate_counts_by_field(
        projects_collection,
        field="status",
        match_filter=owner_filter,
        fallback=DEFAULT_STATUS,
    )
    total_projects = sum(projects_by_status.values())

    fetch_limit = max(recent_limit, quick_limit)
    project_docs = list(
        projects_collection.find(owner_filter, PROJECT_SUMMARY_PROJECTION)
        .sort([("updated_at", DESCENDING), ("created_at", DESCENDING)])
        .limit(fetch_limit)
    )

    project_docs.sort(
        key=lambda doc: _timestamp_sort_key(
            _safe_datetime(doc.get("updated_at"))
            or _safe_datetime(doc.get("created_at"))
        ),
        reverse=True,
    )

    summaries = [_serialize_project_summary(doc) for doc in project_docs]
    recent_projects = summaries[:recent_limit]
    quick_access_projects = summaries[:quick_limit]

    recent_activity = [_project_activity_item(doc) for doc in project_docs]
    recent_activity.sort(
        key=lambda item: _timestamp_sort_key(item.timestamp),
        reverse=True,
    )

    return UserDashboardResponse(
        total_projects=total_projects,
        projects_by_status=projects_by_status,
        recent_projects=recent_projects,
        recent_activity=recent_activity[:recent_limit],
        quick_access_projects=quick_access_projects,
    )


def get_admin_dashboard(
    recent_limit: int = 10,
    days: int = 30,
) -> AdminDashboardResponse:
    """Build platform-wide admin dashboard statistics without private user data."""
    users_collection = get_collection("users")
    projects_collection = get_collection("projects")

    users_by_role = _aggregate_counts_by_field(
        users_collection,
        field="role",
        fallback="unknown",
    )
    total_users = sum(users_by_role.values())
    active_users = int(users_collection.count_documents({"is_active": True}))

    projects_by_status = _aggregate_counts_by_field(
        projects_collection,
        field="status",
        fallback=DEFAULT_STATUS,
    )
    total_projects = sum(projects_by_status.values())

    registration_stats = _get_daily_registration_stats(
        users_collection,
        days=days,
    )

    recent_users = list(
        users_collection.find({}, ADMIN_USER_ACTIVITY_PROJECTION)
        .sort([("created_at", DESCENDING)])
        .limit(recent_limit)
    )
    recent_projects = list(
        projects_collection.find({}, PROJECT_SUMMARY_PROJECTION)
        .sort([("updated_at", DESCENDING), ("created_at", DESCENDING)])
        .limit(recent_limit)
    )

    activity_items: list[ActivityItem] = [
        *(_user_activity_item(doc) for doc in recent_users),
        *(_project_activity_item(doc) for doc in recent_projects),
    ]
    activity_items.sort(
        key=lambda item: _timestamp_sort_key(item.timestamp),
        reverse=True,
    )

    return AdminDashboardResponse(
        total_users=total_users,
        active_users=active_users,
        users_by_role=users_by_role,
        total_projects=total_projects,
        projects_by_status=projects_by_status,
        registration_stats=registration_stats,
        recent_activity=activity_items[:recent_limit],
    )
