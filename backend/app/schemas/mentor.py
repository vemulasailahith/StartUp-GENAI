from datetime import datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field, field_validator

MAX_MENTOR_MESSAGE_LENGTH = 4000
MAX_CONVERSATION_MESSAGES = 100
MENTOR_CONTEXT_WINDOW_MESSAGES = 12
MAX_TITLE_LENGTH = 120
MAX_PREVIEW_LENGTH = 160

MentorRole = Literal["user", "assistant"]


def _strip_text(value: object) -> object:
    if isinstance(value, str):
        return value.strip()
    return value


class MentorTopic(str, Enum):
    """Supported focus topics for AI Mentor guidance."""

    GENERAL = "general"
    TERMINOLOGY = "terminology"
    BUSINESS_MODEL = "business_model"
    ROADMAP = "roadmap"
    FUNDING = "funding"


class MentorMessage(BaseModel):
    """Single message turn persisted within an AI Mentor conversation."""

    role: MentorRole
    content: str = Field(min_length=1)
    created_at: datetime | None = None


class CreateConversationRequest(BaseModel):
    """Payload to start a new AI Mentor conversation."""

    message: str = Field(min_length=1, max_length=MAX_MENTOR_MESSAGE_LENGTH)
    title: str | None = Field(default=None, min_length=1, max_length=MAX_TITLE_LENGTH)
    project_id: str | None = Field(default=None, min_length=1, max_length=64)
    topic: MentorTopic | None = None

    @field_validator("message", "title", "project_id", mode="before")
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        return _strip_text(value)


class SendMessageRequest(BaseModel):
    """Payload to append a follow-up question to an existing conversation."""

    message: str = Field(min_length=1, max_length=MAX_MENTOR_MESSAGE_LENGTH)
    topic: MentorTopic | None = None

    @field_validator("message", mode="before")
    @classmethod
    def strip_message(cls, value: object) -> object:
        return _strip_text(value)


class MentorConversationSummaryResponse(BaseModel):
    """Lightweight summary returned when listing owned conversations."""

    id: str
    user_id: str
    project_id: str | None = None
    title: str
    topic: str | None = None
    message_count: int
    last_message_preview: str = ""
    model_id: str = ""
    created_at: datetime | None = None
    updated_at: datetime | None = None


class MentorConversationListResponse(BaseModel):
    """Paginated list of the authenticated user's AI Mentor conversations."""

    items: list[MentorConversationSummaryResponse]
    total: int
    page: int
    limit: int
    total_pages: int


class MentorConversationResponse(BaseModel):
    """Full AI Mentor conversation including ordered message history."""

    id: str
    user_id: str
    project_id: str | None = None
    title: str
    topic: str | None = None
    messages: list[MentorMessage]
    message_count: int
    model_id: str = ""
    version: int = 1
    created_at: datetime | None = None
    updated_at: datetime | None = None


class MentorTurnResponse(BaseModel):
    """Result of sending a follow-up message and receiving a mentor reply."""

    conversation_id: str
    user_message: MentorMessage
    assistant_message: MentorMessage
    model_id: str
    message_count: int
    version: int
    updated_at: datetime
