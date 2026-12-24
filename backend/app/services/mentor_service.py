import math
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from bson.errors import InvalidId
from pymongo import DESCENDING

from app.database.mongodb import get_collection
from app.schemas.mentor import (
    MAX_CONVERSATION_MESSAGES,
    MAX_PREVIEW_LENGTH,
    MENTOR_CONTEXT_WINDOW_MESSAGES,
    CreateConversationRequest,
    MentorConversationListResponse,
    MentorConversationResponse,
    MentorConversationSummaryResponse,
    MentorMessage,
    MentorTurnResponse,
    SendMessageRequest,
)
from app.services.ai_service import generate_mentor_reply
from app.services.project_service import InvalidProjectIdError, get_project

CONVERSATION_SUMMARY_PROJECTION: dict[str, int] = {
    "_id": 1,
    "user_id": 1,
    "project_id": 1,
    "title": 1,
    "topic": 1,
    "message_count": 1,
    "last_message_preview": 1,
    "model_id": 1,
    "created_at": 1,
    "updated_at": 1,
}

CONVERSATION_FULL_PROJECTION: dict[str, int] = {
    **CONVERSATION_SUMMARY_PROJECTION,
    "messages": 1,
    "version": 1,
}


class InvalidConversationIdError(ValueError):
    """Raised when a conversation ID is not a valid MongoDB ObjectId."""


class ConversationNotFoundError(LookupError):
    """Raised when a conversation does not exist or is not owned by the caller."""


class ConversationLimitReachedError(RuntimeError):
    """Raised when a conversation has reached MAX_CONVERSATION_MESSAGES."""


class ConversationConflictError(RuntimeError):
    """Raised when an optimistic concurrency update detects a concurrent write."""


def _parse_object_id(conversation_id: str) -> ObjectId:
    cleaned = conversation_id.strip()
    if not cleaned or not ObjectId.is_valid(cleaned):
        raise InvalidConversationIdError("Invalid conversation ID.")
    try:
        return ObjectId(cleaned)
    except (InvalidId, TypeError) as exc:
        raise InvalidConversationIdError("Invalid conversation ID.") from exc


def _parse_project_filter_id(project_id: str) -> str:
    cleaned = project_id.strip()
    if not cleaned or not ObjectId.is_valid(cleaned):
        raise InvalidProjectIdError("Invalid project ID.")
    return str(ObjectId(cleaned))


def _safe_datetime(value: object) -> datetime | None:
    return value if isinstance(value, datetime) else None


def _derive_title(opening_message: str, max_len: int = 80) -> str:
    collapsed = " ".join(opening_message.split())
    if len(collapsed) <= max_len:
        return collapsed
    return collapsed[: max_len - 3].rstrip() + "..."


def _build_preview(text: str, max_len: int = MAX_PREVIEW_LENGTH) -> str:
    collapsed = " ".join(text.split())
    if len(collapsed) <= max_len:
        return collapsed
    return collapsed[: max_len - 3].rstrip() + "..."


def _serialize_message(raw: dict[str, Any]) -> MentorMessage:
    return MentorMessage(
        role=raw["role"],
        content=str(raw.get("content", "")),
        created_at=_safe_datetime(raw.get("created_at")),
    )


def _serialize_summary(doc: dict[str, Any]) -> MentorConversationSummaryResponse:
    return MentorConversationSummaryResponse(
        id=str(doc["_id"]),
        user_id=str(doc.get("user_id", "")),
        project_id=str(doc["project_id"]) if doc.get("project_id") else None,
        title=str(doc.get("title", "")),
        topic=str(doc["topic"]) if doc.get("topic") else None,
        message_count=int(doc.get("message_count", 0)),
        last_message_preview=str(doc.get("last_message_preview", "")),
        model_id=str(doc.get("model_id", "")),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def _serialize_conversation(doc: dict[str, Any]) -> MentorConversationResponse:
    raw_messages = doc.get("messages") or []
    messages = [
        _serialize_message(m)
        for m in raw_messages
        if isinstance(m, dict) and m.get("role") in {"user", "assistant"}
    ]
    return MentorConversationResponse(
        id=str(doc["_id"]),
        user_id=str(doc.get("user_id", "")),
        project_id=str(doc["project_id"]) if doc.get("project_id") else None,
        title=str(doc.get("title", "")),
        topic=str(doc["topic"]) if doc.get("topic") else None,
        messages=messages,
        message_count=int(doc.get("message_count", len(messages))),
        model_id=str(doc.get("model_id", "")),
        version=int(doc.get("version", 1)),
        created_at=_safe_datetime(doc.get("created_at")),
        updated_at=_safe_datetime(doc.get("updated_at")),
    )


def create_conversation(
    owner_id: str,
    payload: CreateConversationRequest,
) -> MentorConversationResponse:
    """Start a new AI Mentor conversation and persist it after AI reply succeeds."""
    project = None
    linked_project_id: str | None = None
    if payload.project_id is not None:
        project = get_project(owner_id=owner_id, project_id=payload.project_id)
        linked_project_id = project.id

    topic_value = payload.topic.value if payload.topic is not None else None
    reply_text, model_id = generate_mentor_reply(
        history=[],
        user_message=payload.message,
        project=project,
        topic=topic_value,
    )

    now = datetime.now(UTC)
    user_msg: dict[str, Any] = {
        "role": "user",
        "content": payload.message,
        "created_at": now,
    }
    assistant_msg: dict[str, Any] = {
        "role": "assistant",
        "content": reply_text,
        "created_at": now,
    }
    title = payload.title if payload.title else _derive_title(payload.message)
    doc: dict[str, Any] = {
        "user_id": str(owner_id),
        "project_id": linked_project_id,
        "title": title,
        "topic": topic_value,
        "messages": [user_msg, assistant_msg],
        "message_count": 2,
        "last_message_preview": _build_preview(reply_text),
        "model_id": model_id,
        "version": 1,
        "created_at": now,
        "updated_at": now,
    }

    conversations = get_collection("conversations")
    result = conversations.insert_one(doc)
    doc["_id"] = result.inserted_id
    return _serialize_conversation(doc)


def send_message(
    owner_id: str,
    conversation_id: str,
    payload: SendMessageRequest,
) -> MentorTurnResponse:
    """Append a user+assistant turn atomically with optimistic concurrency control."""
    oid = _parse_object_id(conversation_id)
    conversations = get_collection("conversations")
    doc = conversations.find_one(
        {"_id": oid, "user_id": str(owner_id)},
        CONVERSATION_FULL_PROJECTION,
    )
    if doc is None:
        raise ConversationNotFoundError("Conversation not found.")

    existing_messages: list[dict[str, Any]] = [
        m for m in (doc.get("messages") or []) if isinstance(m, dict)
    ]
    current_count = int(doc.get("message_count", len(existing_messages)))
    if len(existing_messages) != current_count:
        current_count = len(existing_messages)
    current_version = int(doc.get("version", 1))

    if current_count + 2 > MAX_CONVERSATION_MESSAGES:
        raise ConversationLimitReachedError(
            f"Conversation has reached the maximum limit of {MAX_CONVERSATION_MESSAGES} "
            "messages. Please start a new conversation."
        )

    project = None
    if doc.get("project_id"):
        project = get_project(owner_id=owner_id, project_id=str(doc["project_id"]))

    recent_history = [
        {"role": str(m.get("role", "")), "content": str(m.get("content", ""))}
        for m in existing_messages[-MENTOR_CONTEXT_WINDOW_MESSAGES:]
    ]
    effective_topic = (
        payload.topic.value
        if payload.topic is not None
        else (str(doc["topic"]) if doc.get("topic") else None)
    )

    reply_text, model_id = generate_mentor_reply(
        history=recent_history,
        user_message=payload.message,
        project=project,
        topic=effective_topic,
    )

    now = datetime.now(UTC)
    user_msg: dict[str, Any] = {
        "role": "user",
        "content": payload.message,
        "created_at": now,
    }
    assistant_msg: dict[str, Any] = {
        "role": "assistant",
        "content": reply_text,
        "created_at": now,
    }

    set_fields: dict[str, Any] = {
        "model_id": model_id,
        "last_message_preview": _build_preview(reply_text),
        "updated_at": now,
    }
    if payload.topic is not None:
        set_fields["topic"] = payload.topic.value

    update_filter: dict[str, Any] = {
        "_id": oid,
        "user_id": str(owner_id),
        "version": current_version,
        "message_count": current_count,
    }
    result = conversations.update_one(
        update_filter,
        {
            "$push": {"messages": {"$each": [user_msg, assistant_msg]}},
            "$set": set_fields,
            "$inc": {"message_count": 2, "version": 1},
        },
    )
    if result.matched_count == 0:
        raise ConversationConflictError(
            "Conversation was modified by another request. Please retry."
        )

    return MentorTurnResponse(
        conversation_id=str(oid),
        user_message=_serialize_message(user_msg),
        assistant_message=_serialize_message(assistant_msg),
        model_id=model_id,
        message_count=current_count + 2,
        version=current_version + 1,
        updated_at=now,
    )


def list_conversations(
    owner_id: str,
    *,
    project_id: str | None = None,
    page: int = 1,
    limit: int = 10,
) -> MentorConversationListResponse:
    """List paginated summaries for conversations owned strictly by owner_id."""
    query: dict[str, Any] = {"user_id": str(owner_id)}
    if project_id is not None:
        query["project_id"] = _parse_project_filter_id(project_id)

    conversations = get_collection("conversations")
    total = int(conversations.count_documents(query))
    total_pages = math.ceil(total / limit) if total > 0 else 0
    skip = (page - 1) * limit

    docs = list(
        conversations.find(query, CONVERSATION_SUMMARY_PROJECTION)
        .sort([("updated_at", DESCENDING), ("_id", DESCENDING)])
        .skip(skip)
        .limit(limit)
    )
    return MentorConversationListResponse(
        items=[_serialize_summary(doc) for doc in docs],
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


def get_conversation(
    owner_id: str,
    conversation_id: str,
) -> MentorConversationResponse:
    """Return full ordered message history for an owned conversation."""
    oid = _parse_object_id(conversation_id)
    conversations = get_collection("conversations")
    doc = conversations.find_one(
        {"_id": oid, "user_id": str(owner_id)},
        CONVERSATION_FULL_PROJECTION,
    )
    if doc is None:
        raise ConversationNotFoundError("Conversation not found.")
    return _serialize_conversation(doc)


def delete_conversation(
    owner_id: str,
    conversation_id: str,
) -> None:
    """Delete a conversation enforcing both _id and owner user_id."""
    oid = _parse_object_id(conversation_id)
    conversations = get_collection("conversations")
    result = conversations.delete_one(
        {"_id": oid, "user_id": str(owner_id)}
    )
    if result.deleted_count == 0:
        raise ConversationNotFoundError("Conversation not found.")
