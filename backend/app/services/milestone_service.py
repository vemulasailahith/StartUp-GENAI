from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from bson.errors import InvalidId
from pymongo import ASCENDING, DESCENDING, ReturnDocument

from app.database.mongodb import get_collection
from app.schemas.milestone import (
    MilestoneCreateRequest,
    MilestoneListResponse,
    MilestonePriority,
    MilestoneProgressSummary,
    MilestoneResponse,
    MilestoneStatus,
    MilestoneUpdateRequest,
)
from app.services.project_service import get_project

MILESTONE_PROJECTION: dict[str, int] = {
    "_id": 1,
    "project_id": 1,
    "user_id": 1,
    "title": 1,
    "description": 1,
    "status": 1,
    "priority": 1,
    "due_date": 1,
    "created_at": 1,
    "updated_at": 1,
}

_EDITABLE_FIELDS: frozenset[str] = frozenset(
    {"title", "description", "status", "priority", "due_date"}
)


class InvalidMilestoneIdError(ValueError):
    """Raised when a milestone ID is not a valid MongoDB ObjectId."""


class MilestoneNotFoundError(LookupError):
    """Raised when a milestone does not exist or is not owned by the caller."""


def _parse_object_id(milestone_id: str) -> ObjectId:
    cleaned = milestone_id.strip()
    if not cleaned or not ObjectId.is_valid(cleaned):
        raise InvalidMilestoneIdError("Invalid milestone ID.")
    try:
        return ObjectId(cleaned)
    except (InvalidId, TypeError) as exc:
        raise InvalidMilestoneIdError("Invalid milestone ID.") from exc


def _safe_datetime(value: object) -> datetime | None:
    if not isinstance(value, datetime):
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _serialize_milestone(doc: dict[str, Any]) -> MilestoneResponse:
    return MilestoneResponse(
        id=str(doc["_id"]),
        project_id=str(doc.get("project_id", "")),
        user_id=str(doc.get("user_id", "")),
        title=str(doc.get("title", "")),
        description=str(doc.get("description", "")),
        status=str(doc.get("status", MilestoneStatus.PENDING.value)),
        priority=str(doc.get("priority", MilestonePriority.MEDIUM.value)),
        due_date=_safe_datetime(doc.get("due_date")),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def _compute_progress(docs: list[dict[str, Any]]) -> MilestoneProgressSummary:
    counts = {
        MilestoneStatus.COMPLETED.value: 0,
        MilestoneStatus.IN_PROGRESS.value: 0,
        MilestoneStatus.PENDING.value: 0,
        MilestoneStatus.BLOCKED.value: 0,
    }
    for doc in docs:
        status_value = str(doc.get("status", MilestoneStatus.PENDING.value))
        if status_value in counts:
            counts[status_value] += 1
        else:
            counts[MilestoneStatus.PENDING.value] += 1

    total = len(docs)
    completed = counts[MilestoneStatus.COMPLETED.value]
    completion_percent = round((completed / total) * 100, 2) if total > 0 else 0.0
    return MilestoneProgressSummary(
        total=total,
        completed=completed,
        in_progress=counts[MilestoneStatus.IN_PROGRESS.value],
        pending=counts[MilestoneStatus.PENDING.value],
        blocked=counts[MilestoneStatus.BLOCKED.value],
        completion_percent=completion_percent,
    )


def create_milestone(
    owner_id: str,
    project_id: str,
    payload: MilestoneCreateRequest,
) -> MilestoneResponse:
    """Create a new milestone scoped to an owned startup project."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    now = datetime.now(UTC)
    doc: dict[str, Any] = {
        "project_id": project.id,
        "user_id": str(owner_id),
        "title": payload.title,
        "description": payload.description,
        "status": payload.status.value,
        "priority": payload.priority.value,
        "due_date": payload.due_date,
        "created_at": now,
        "updated_at": now,
    }

    milestones = get_collection("milestones")
    result = milestones.insert_one(doc)
    doc["_id"] = result.inserted_id
    return _serialize_milestone(doc)


def list_project_milestones(
    owner_id: str,
    project_id: str,
    *,
    status: MilestoneStatus | None = None,
) -> MilestoneListResponse:
    """List owned project milestones with optional status filter and full progress summary."""
    project = get_project(owner_id=owner_id, project_id=project_id)
    milestones = get_collection("milestones")
    all_docs = list(
        milestones.find(
            {"project_id": project.id, "user_id": str(owner_id)},
            MILESTONE_PROJECTION,
        ).sort([("created_at", ASCENDING), ("_id", DESCENDING)])
    )
    progress = _compute_progress(all_docs)

    if status is not None:
        visible_docs = [d for d in all_docs if str(d.get("status")) == status.value]
    else:
        visible_docs = all_docs

    return MilestoneListResponse(
        project_id=project.id,
        items=[_serialize_milestone(doc) for doc in visible_docs],
        progress=progress,
    )


def update_milestone(
    owner_id: str,
    milestone_id: str,
    payload: MilestoneUpdateRequest,
) -> MilestoneResponse:
    """Partially update an owned milestone enforcing both _id and user_id."""
    oid = _parse_object_id(milestone_id)
    updates: dict[str, Any] = {}
    for field_name in payload.model_fields_set:
        if field_name not in _EDITABLE_FIELDS:
            continue
        value = getattr(payload, field_name)
        if field_name == "due_date":
            updates[field_name] = value
        elif value is None:
            continue
        elif isinstance(value, (MilestoneStatus, MilestonePriority)):
            updates[field_name] = value.value
        else:
            updates[field_name] = value

    updates["updated_at"] = datetime.now(UTC)

    milestones = get_collection("milestones")
    updated = milestones.find_one_and_update(
        {"_id": oid, "user_id": str(owner_id)},
        {"$set": updates},
        projection=MILESTONE_PROJECTION,
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise MilestoneNotFoundError("Milestone not found.")
    return _serialize_milestone(updated)


def delete_milestone(owner_id: str, milestone_id: str) -> None:
    """Delete one milestone enforcing both _id and owner user_id."""
    oid = _parse_object_id(milestone_id)
    milestones = get_collection("milestones")
    result = milestones.delete_one(
        {"_id": oid, "user_id": str(owner_id)}
    )
    if result.deleted_count == 0:
        raise MilestoneNotFoundError("Milestone not found.")
