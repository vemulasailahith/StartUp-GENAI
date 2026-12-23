from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from jwt.exceptions import ExpiredSignatureError, PyJWTError
from pwdlib import PasswordHash

from app.core.config import get_settings

ALLOWED_JWT_ALGORITHMS: frozenset[str] = frozenset({"HS256"})
MIN_JWT_SECRET_LENGTH = 32
_PLACEHOLDER_MARKERS = (
    "replace-",
    "your-",
    "changeme",
    "change-me",
    "placeholder",
    "example-secret",
    "secret-key",
)

_password_hasher = PasswordHash.recommended()


class AuthConfigurationError(RuntimeError):
    """Raised when JWT signing configuration is missing, weak, or unsupported."""


class InvalidTokenError(ValueError):
    """Raised when an access token is invalid, malformed, or expired."""


def hash_password(plain_password: str) -> str:
    """Hash a plain-text password with Argon2id."""
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain-text password against an Argon2id hash."""
    if not plain_password or not hashed_password:
        return False
    try:
        return _password_hasher.verify(plain_password, hashed_password)
    except Exception:
        return False


def _is_placeholder_secret(secret: str) -> bool:
    lowered = secret.strip().lower()
    return any(
        lowered.startswith(marker) or lowered == marker
        for marker in _PLACEHOLDER_MARKERS
    )


def _get_validated_jwt_config() -> tuple[str, str, int]:
    """Return validated (secret_key, algorithm, expire_minutes) or raise safely."""
    settings = get_settings()
    algorithm = settings.jwt_algorithm.strip().upper()
    if algorithm not in ALLOWED_JWT_ALGORITHMS:
        raise AuthConfigurationError(
            "Authentication service is not properly configured."
        )

    secret = settings.jwt_secret_key.strip()
    if (
        not secret
        or _is_placeholder_secret(secret)
        or len(secret) < MIN_JWT_SECRET_LENGTH
    ):
        raise AuthConfigurationError(
            "Authentication service is not properly configured."
        )

    return secret, algorithm, settings.access_token_expire_minutes


def create_access_token(
    subject: str,
    role: str,
    expires_delta: timedelta | None = None,
) -> tuple[str, int]:
    """Create a signed HS256 JWT access token and return (token, expires_in_seconds)."""
    secret, algorithm, default_minutes = _get_validated_jwt_config()
    now = datetime.now(UTC)
    lifetime = (
        expires_delta
        if expires_delta is not None
        else timedelta(minutes=default_minutes)
    )
    expires_at = now + lifetime
    payload: dict[str, Any] = {
        "sub": subject,
        "role": role,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    token = jwt.encode(payload, secret, algorithm=algorithm)
    expires_in = max(int(lifetime.total_seconds()), 0)
    return token, expires_in


def decode_access_token(token: str) -> dict[str, Any]:
    """Verify signature, HS256 algorithm, expiration, and claims of an access token."""
    secret, algorithm, _ = _get_validated_jwt_config()
    if not token or not token.strip():
        raise InvalidTokenError("Invalid access token.")

    try:
        payload = jwt.decode(
            token,
            secret,
            algorithms=[algorithm],
            options={"require": ["sub", "role", "type", "iat", "exp"]},
        )
    except ExpiredSignatureError as exc:
        raise InvalidTokenError("Access token has expired.") from exc
    except PyJWTError as exc:
        raise InvalidTokenError("Invalid access token.") from exc

    if payload.get("type") != "access":
        raise InvalidTokenError("Invalid access token.")
    if not isinstance(payload.get("sub"), str) or not payload["sub"].strip():
        raise InvalidTokenError("Invalid access token.")
    if not isinstance(payload.get("role"), str) or not payload["role"].strip():
        raise InvalidTokenError("Invalid access token.")

    return payload
