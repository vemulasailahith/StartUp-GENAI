from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.api.deps import get_current_user, rate_limit_ai
from app.api.routes.analysis import (
    _AI_ERRORS,
    _READ_ERRORS,
    _handle_analysis_error,
)
from app.schemas.auth import UserPublicResponse
from app.schemas.mentor import (
    CreateConversationRequest,
    MentorConversationListResponse,
    MentorConversationResponse,
    MentorTurnResponse,
    SendMessageRequest,
)
from app.services.mentor_service import (
    ConversationConflictError,
    ConversationLimitReachedError,
    ConversationNotFoundError,
    InvalidConversationIdError,
    create_conversation,
    delete_conversation,
    get_conversation,
    list_conversations,
    send_message,
)

router = APIRouter(prefix="/mentor", tags=["AI Mentor"])

_MENTOR_READ_ERRORS = (
    InvalidConversationIdError,
    ConversationNotFoundError,
    *_READ_ERRORS,
)

_MENTOR_WRITE_ERRORS = (
    InvalidConversationIdError,
    ConversationNotFoundError,
    ConversationLimitReachedError,
    ConversationConflictError,
    *_AI_ERRORS,
)


def _handle_mentor_error(exc: Exception) -> HTTPException:
    if isinstance(exc, InvalidConversationIdError):
        return HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )
    if isinstance(exc, ConversationNotFoundError):
        return HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        )
    if isinstance(exc, (ConversationLimitReachedError, ConversationConflictError)):
        return HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        )
    return _handle_analysis_error(exc)


@router.post(
    "/conversations",
    response_model=MentorConversationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Start a new AI Mentor conversation",
)
def start_mentor_conversation(
    payload: CreateConversationRequest,
    current_user: UserPublicResponse = Depends(rate_limit_ai),
) -> MentorConversationResponse:
    """Create a general or project-linked mentor conversation with an initial AI reply."""
    try:
        return create_conversation(owner_id=current_user.id, payload=payload)
    except _MENTOR_WRITE_ERRORS as exc:
        raise _handle_mentor_error(exc) from exc


@router.get(
    "/conversations",
    response_model=MentorConversationListResponse,
    summary="List the authenticated user's AI Mentor conversations",
)
def read_mentor_conversations(
    project_id: str | None = Query(
        default=None,
        description="Optional startup project ID filter.",
    ),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    current_user: UserPublicResponse = Depends(get_current_user),
) -> MentorConversationListResponse:
    """Return paginated summaries sorted by newest activity first."""
    try:
        return list_conversations(
            owner_id=current_user.id,
            project_id=project_id,
            page=page,
            limit=limit,
        )
    except _MENTOR_READ_ERRORS as exc:
        raise _handle_mentor_error(exc) from exc


@router.get(
    "/conversations/{conversation_id}",
    response_model=MentorConversationResponse,
    summary="Get an AI Mentor conversation with full message history",
)
def read_mentor_conversation(
    conversation_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> MentorConversationResponse:
    """Return one owned conversation and its ordered messages."""
    try:
        return get_conversation(
            owner_id=current_user.id,
            conversation_id=conversation_id,
        )
    except _MENTOR_READ_ERRORS as exc:
        raise _handle_mentor_error(exc) from exc


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MentorTurnResponse,
    summary="Send a follow-up message to an AI Mentor conversation",
)
def append_mentor_message(
    conversation_id: str,
    payload: SendMessageRequest,
    current_user: UserPublicResponse = Depends(rate_limit_ai),
) -> MentorTurnResponse:
    """Generate a mentor reply and atomically append both user and assistant messages."""
    try:
        return send_message(
            owner_id=current_user.id,
            conversation_id=conversation_id,
            payload=payload,
        )
    except _MENTOR_WRITE_ERRORS as exc:
        raise _handle_mentor_error(exc) from exc


@router.delete(
    "/conversations/{conversation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an owned AI Mentor conversation",
)
def remove_mentor_conversation(
    conversation_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> Response:
    """Delete an owned mentor conversation."""
    try:
        delete_conversation(
            owner_id=current_user.id,
            conversation_id=conversation_id,
        )
    except _MENTOR_READ_ERRORS as exc:
        raise _handle_mentor_error(exc) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
