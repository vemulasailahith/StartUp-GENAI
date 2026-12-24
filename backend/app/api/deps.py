from collections.abc import Callable
from typing import Any

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pymongo.errors import PyMongoError

from app.core.config import get_settings
from app.core.security import (
    AuthConfigurationError,
    InvalidTokenError,
    decode_access_token,
)
from app.database.mongodb import DatabaseUnavailableError, get_collection
from app.schemas.auth import Role, UserPublicResponse
from app.services.rate_limit_service import enforce_rate_limit, extract_client_ip

bearer_scheme = HTTPBearer(auto_error=False)


def serialize_user(user_doc: dict[str, Any]) -> UserPublicResponse:
    """Convert a MongoDB user document to a public response without secrets."""
    return UserPublicResponse(
        id=str(user_doc["_id"]),
        email=user_doc["email"],
        full_name=user_doc["full_name"],
        role=Role(user_doc["role"]),
        is_active=bool(user_doc.get("is_active", False)),
        created_at=user_doc["created_at"],
    )


def _unauthorized(detail: str = "Could not validate credentials.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> UserPublicResponse:
    """Validate bearer JWT and load the corresponding active user from MongoDB."""
    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not credentials.credentials.strip()
    ):
        raise _unauthorized("Authentication required.")

    try:
        payload = decode_access_token(credentials.credentials)
    except AuthConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is not configured.",
        ) from exc
    except InvalidTokenError as exc:
        raise _unauthorized(str(exc)) from exc

    try:
        user_id = ObjectId(payload["sub"])
    except (InvalidId, TypeError) as exc:
        raise _unauthorized("Invalid access token.") from exc

    try:
        users_collection = get_collection("users")
        user_doc = users_collection.find_one({"_id": user_id})
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is unavailable.",
        ) from exc

    if user_doc is None:
        raise _unauthorized("Could not validate credentials.")

    try:
        user = serialize_user(user_doc)
    except (KeyError, ValueError) as exc:
        raise _unauthorized("Could not validate credentials.") from exc

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive.",
        )

    return user


def require_roles(
    *allowed_roles: Role,
) -> Callable[[UserPublicResponse], UserPublicResponse]:
    """Build a reusable FastAPI dependency that enforces one of the allowed roles."""
    allowed = frozenset(allowed_roles)

    def _role_dependency(
        current_user: UserPublicResponse = Depends(get_current_user),
    ) -> UserPublicResponse:
        if current_user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions.",
            )
        return current_user

    return _role_dependency


require_admin = require_roles(Role.ADMIN)


def rate_limit_auth(request: Request) -> None:
    """Rate-limit unauthenticated auth endpoints (register/login) by client IP."""
    settings = get_settings()
    enforce_rate_limit(
        scope="auth",
        identifier=extract_client_ip(request),
        max_requests=settings.rate_limit_auth_requests,
        window_seconds=settings.rate_limit_auth_window_seconds,
    )


def rate_limit_ai(
    request: Request,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> UserPublicResponse:
    """Rate-limit expensive AI/research endpoints by authenticated user ID."""
    settings = get_settings()
    enforce_rate_limit(
        scope="ai",
        identifier=f"user:{current_user.id}",
        max_requests=settings.rate_limit_ai_requests,
        window_seconds=settings.rate_limit_ai_window_seconds,
    )
    return current_user
