import math
import re
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from bson.errors import InvalidId
from pymongo import ASCENDING, DESCENDING, ReturnDocument

from app.database.mongodb import get_collection
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectListResponse,
    ProjectResponse,
    ProjectSortField,
    ProjectStatus,
    ProjectUpdateRequest,
    SortOrder,
)

PROJECT_RESPONSE_PROJECTION: dict[str, int] = {
    "_id": 1,
    "user_id": 1,
    "title": 1,
    "description": 1,
    "industry": 1,
    "target_location": 1,
    "target_customers": 1,
    "initial_budget": 1,
    "currency": 1,
    "status": 1,
    "created_at": 1,
    "updated_at": 1,
}

_EDITABLE_UPDATE_FIELDS: frozenset[str] = frozenset(
    {
        "title",
        "description",
        "industry",
        "target_location",
        "target_customers",
        "initial_budget",
        "currency",
        "status",
    }
)


class InvalidProjectIdError(ValueError):
    """Raised when a project ID is not a valid MongoDB ObjectId."""


class ProjectNotFoundError(LookupError):
    """Raised when a project does not exist or is not owned by the caller."""


def _parse_object_id(project_id: str) -> ObjectId:
    cleaned = project_id.strip()
    if not cleaned or not ObjectId.is_valid(cleaned):
        raise InvalidProjectIdError("Invalid project ID.")
    try:
        return ObjectId(cleaned)
    except (InvalidId, TypeError) as exc:
        raise InvalidProjectIdError("Invalid project ID.") from exc


def _safe_datetime(value: object) -> datetime | None:
    return value if isinstance(value, datetime) else None


def _serialize_project(doc: dict[str, Any]) -> ProjectResponse:
    raw_budget = doc.get("initial_budget", 0.0)
    budget = float(raw_budget) if isinstance(raw_budget, (int, float)) else 0.0
    return ProjectResponse(
        id=str(doc["_id"]),
        user_id=str(doc.get("user_id", "")),
        title=str(doc.get("title", "")),
        description=str(doc.get("description", "")),
        industry=str(doc.get("industry", "")),
        target_location=str(doc.get("target_location", "")),
        target_customers=str(doc.get("target_customers", "")),
        initial_budget=budget,
        currency=str(doc.get("currency", "USD")),
        status=str(doc.get("status", "unknown")),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def create_project(
    owner_id: str,
    payload: ProjectCreateRequest,
) -> ProjectResponse:
    """Create a new startup project owned by owner_id with status='draft'."""
    now = datetime.now(UTC)
    doc: dict[str, Any] = {
        "user_id": str(owner_id),
        "title": payload.title,
        "description": payload.description,
        "industry": payload.industry,
        "target_location": payload.target_location,
        "target_customers": payload.target_customers,
        "initial_budget": float(payload.initial_budget),
        "currency": payload.currency,
        "status": ProjectStatus.DRAFT.value,
        "created_at": now,
        "updated_at": now,
    }

    projects_collection = get_collection("projects")
    result = projects_collection.insert_one(doc)
    doc["_id"] = result.inserted_id
    return _serialize_project(doc)


def list_projects(
    owner_id: str,
    status: ProjectStatus | None = None,
    industry: str | None = None,
    page: int = 1,
    limit: int = 10,
    sort_by: ProjectSortField = ProjectSortField.UPDATED_AT,
    sort_order: SortOrder = SortOrder.DESC,
) -> ProjectListResponse:
    """List paginated startup projects belonging strictly to owner_id."""
    query: dict[str, Any] = {"user_id": str(owner_id)}
    if status is not None:
        query["status"] = status.value
    if industry is not None:
        cleaned_industry = industry.strip()
        if cleaned_industry:
            query["industry"] = {
                "$regex": f"^{re.escape(cleaned_industry)}$",
                "$options": "i",
            }

    projects_collection = get_collection("projects")
    total = int(projects_collection.count_documents(query))
    pages = math.ceil(total / limit) if total > 0 else 0
    skip = (page - 1) * limit
    direction = ASCENDING if sort_order == SortOrder.ASC else DESCENDING

    docs = list(
        projects_collection.find(query, PROJECT_RESPONSE_PROJECTION)
        .sort([(sort_by.value, direction), ("_id", DESCENDING)])
        .skip(skip)
        .limit(limit)
    )

    return ProjectListResponse(
        items=[_serialize_project(doc) for doc in docs],
        total=total,
        page=page,
        limit=limit,
        pages=pages,
    )


def get_project(owner_id: str, project_id: str) -> ProjectResponse:
    """Fetch a single project enforcing both _id and owner user_id."""
    oid = _parse_object_id(project_id)
    projects_collection = get_collection("projects")
    doc = projects_collection.find_one(
        {"_id": oid, "user_id": str(owner_id)},
        PROJECT_RESPONSE_PROJECTION,
    )
    if doc is None:
        raise ProjectNotFoundError("Project not found.")
    return _serialize_project(doc)


def update_project(
    owner_id: str,
    project_id: str,
    payload: ProjectUpdateRequest,
) -> ProjectResponse:
    """Update allowed fields of an owned project and refresh updated_at."""
    oid = _parse_object_id(project_id)
    updates: dict[str, Any] = {}
    for field_name in payload.model_fields_set:
        if field_name not in _EDITABLE_UPDATE_FIELDS:
            continue
        value = getattr(payload, field_name)
        if value is None:
            continue
        if isinstance(value, ProjectStatus):
            updates[field_name] = value.value
        elif field_name == "initial_budget":
            updates[field_name] = float(value)
        else:
            updates[field_name] = value

    updates["updated_at"] = datetime.now(UTC)

    projects_collection = get_collection("projects")
    updated_doc = projects_collection.find_one_and_update(
        {"_id": oid, "user_id": str(owner_id)},
        {"$set": updates},
        projection=PROJECT_RESPONSE_PROJECTION,
        return_document=ReturnDocument.AFTER,
    )
    if updated_doc is None:
        raise ProjectNotFoundError("Project not found.")
    return _serialize_project(updated_doc)


def delete_project(owner_id: str, project_id: str) -> None:
    """Delete an owned project and clean up owned reports, milestones, and conversation links."""
    oid = _parse_object_id(project_id)
    owner_str = str(owner_id)
    project_id_str = str(oid)

    projects_collection = get_collection("projects")
    result = projects_collection.delete_one(
        {"_id": oid, "user_id": owner_str}
    )
    if result.deleted_count == 0:
        raise ProjectNotFoundError("Project not found.")

    get_collection("reports").delete_many(
        {"project_id": project_id_str, "user_id": owner_str}
    )
    get_collection("milestones").delete_many(
        {"project_id": project_id_str, "user_id": owner_str}
    )
    get_collection("conversations").update_many(
        {"project_id": project_id_str, "user_id": owner_str},
        {"$set": {"project_id": None, "updated_at": datetime.now(UTC)}},
    )
