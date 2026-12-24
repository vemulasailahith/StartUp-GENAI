from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError, PyMongoError

from pydantic import BaseModel

from app.api.deps import get_current_user, serialize_user
from app.core.config import get_settings
from app.core.security import (
    AuthConfigurationError,
    create_access_token,
    hash_password,
    verify_password,
)
from app.database.mongodb import DatabaseUnavailableError, get_collection
from app.schemas.auth import (
    LoginRequest,
    RegisterRequest,
    Role,
    TokenResponse,
    UserPublicResponse,
)
from app.services.seed_service import ensure_demo_account_and_data


class DemoInfoResponse(BaseModel):
    enabled: bool
    email: str | None = None
    full_name: str | None = None

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=UserPublicResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user account",
)
def register_user(payload: RegisterRequest) -> UserPublicResponse:
    """Create a new user account with the `user` role and an Argon2id password hash."""
    now = datetime.now(UTC)
    user_doc = {
        "email": payload.email,
        "full_name": payload.full_name,
        "hashed_password": hash_password(payload.password),
        "role": Role.USER.value,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }

    try:
        users_collection = get_collection("users")
        result = users_collection.insert_one(user_doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from exc
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is unavailable.",
        ) from exc

    user_doc["_id"] = result.inserted_id
    return serialize_user(user_doc)


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Authenticate and obtain a JWT access token",
)
def login_user(payload: LoginRequest) -> TokenResponse:
    """Verify credentials and return a signed HS256 JWT access token."""
    try:
        users_collection = get_collection("users")
        user_doc = users_collection.find_one({"email": payload.email})
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is unavailable.",
        ) from exc

    if user_doc is None or not verify_password(
        payload.password,
        str(user_doc.get("hashed_password", "")),
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user_doc.get("is_active", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive.",
        )

    try:
        role = Role(user_doc["role"])
    except (KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    try:
        access_token, expires_in = create_access_token(
            subject=str(user_doc["_id"]),
            role=role.value,
        )
    except AuthConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is not configured.",
        ) from exc

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in=expires_in,
    )


@router.get(
    "/me",
    response_model=UserPublicResponse,
    summary="Get the currently authenticated user",
)
def read_current_user(
    current_user: UserPublicResponse = Depends(get_current_user),
) -> UserPublicResponse:
    """Return the authenticated user's public profile."""
    return current_user


@router.get(
    "/demo-info",
    response_model=DemoInfoResponse,
    summary="Check whether the pre-existing demo account is enabled",
)
def read_demo_info() -> DemoInfoResponse:
    """Return public availability metadata for the testing demo account."""
    settings = get_settings()
    if not settings.enable_demo_login:
        return DemoInfoResponse(enabled=False)
    return DemoInfoResponse(
        enabled=True,
        email=settings.demo_user_email.strip().lower(),
        full_name=settings.demo_user_name.strip() or "Alex Rivera",
    )


@router.post(
    "/demo-login",
    response_model=TokenResponse,
    summary="Sign in to the pre-existing demo account for testing",
)
def login_demo_user() -> TokenResponse:
    """Idempotently ensure the demo account exists and issue its JWT access token."""
    settings = get_settings()
    if not settings.enable_demo_login:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo login is disabled in this environment.",
        )

    demo_email = settings.demo_user_email.strip().lower()
    try:
        if settings.seed_demo_user:
            ensure_demo_account_and_data()
        users_collection = get_collection("users")
        user_doc = users_collection.find_one({"email": demo_email})
    except (DatabaseUnavailableError, PyMongoError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is unavailable.",
        ) from exc

    if user_doc is None or not user_doc.get("is_active", False):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Demo account is not available.",
        )

    try:
        access_token, expires_in = create_access_token(
            subject=str(user_doc["_id"]),
            role=str(user_doc.get("role", Role.USER.value)),
        )
    except AuthConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is not configured.",
        ) from exc

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in=expires_in,
    )
