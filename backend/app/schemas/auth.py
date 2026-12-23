from datetime import datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator


class Role(str, Enum):
    """Supported application roles."""

    USER = "user"
    ADMIN = "admin"


def _normalize_email(value: object) -> object:
    if isinstance(value, str):
        return value.strip().lower()
    return value


class RegisterRequest(BaseModel):
    """Public registration payload. Always assigned the `user` role server-side."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=120)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email_before(cls, value: object) -> object:
        return _normalize_email(value)

    @field_validator("email", mode="after")
    @classmethod
    def normalize_email_after(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("full_name", mode="before")
    @classmethod
    def strip_full_name(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value


class LoginRequest(BaseModel):
    """Credentials payload for JWT login."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email_before(cls, value: object) -> object:
        return _normalize_email(value)

    @field_validator("email", mode="after")
    @classmethod
    def normalize_email_after(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class TokenResponse(BaseModel):
    """JWT access token response."""

    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int


class UserPublicResponse(BaseModel):
    """Public user representation excluding credentials and password hashes."""

    id: str
    email: EmailStr
    full_name: str
    role: Role
    is_active: bool
    created_at: datetime
