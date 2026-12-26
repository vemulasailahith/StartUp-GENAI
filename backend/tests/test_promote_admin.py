from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.main import create_app
from app.schemas.auth import Role
from scripts.promote_admin import (
    AccountNotFoundError,
    AdminPromotionError,
    PromotionCancelledError,
    promote_user_to_admin,
)

TEST_JWT_SECRET = "e" * 48


class InMemoryUsersCollection:
    def __init__(self, docs: list[dict[str, Any]] | None = None) -> None:
        self.docs = [dict(d) for d in (docs or [])]
        self.update_calls = 0

    def insert_one(self, doc: dict[str, Any]) -> SimpleNamespace:
        stored = dict(doc)
        stored.setdefault("_id", ObjectId())
        self.docs.append(stored)
        return SimpleNamespace(inserted_id=stored["_id"])

    def find_one(self, query: dict[str, Any]) -> dict[str, Any] | None:
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                return dict(doc)
        return None

    def update_one(
        self,
        query: dict[str, Any],
        update: dict[str, Any],
    ) -> SimpleNamespace:
        self.update_calls += 1
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                if "$set" in update:
                    doc.update(update["$set"])
                return SimpleNamespace(matched_count=1, modified_count=1)
        return SimpleNamespace(matched_count=0, modified_count=0)

    def count_documents(self, query: dict[str, Any]) -> int:
        return sum(
            1 for doc in self.docs if all(doc.get(k) == v for k, v in query.items())
        )


def _make_user(email: str, role: str = Role.USER.value) -> dict[str, Any]:
    now = datetime(2026, 1, 1, tzinfo=UTC)
    return {
        "_id": ObjectId(),
        "email": email,
        "full_name": "Test Founder",
        "hashed_password": hash_password("StrongPass123!"),
        "role": role,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }


def _test_settings() -> Settings:
    return Settings(
        jwt_secret_key=TEST_JWT_SECRET,
        jwt_algorithm="HS256",
        access_token_expire_minutes=60,
        rate_limit_enabled=False,
    )


def _bearer(user_doc: dict[str, Any], settings: Settings) -> dict[str, str]:
    with patch("app.core.security.get_settings", return_value=settings):
        token, _ = create_access_token(
            subject=str(user_doc["_id"]),
            role=user_doc["role"],
        )
    return {"Authorization": f"Bearer {token}"}


def test_promote_existing_user_preserves_password_hash_and_other_fields() -> None:
    user = _make_user("founder@example.com")
    original_hash = user["hashed_password"]
    original_created_at = user["created_at"]
    users = InMemoryUsersCollection([user])

    result = promote_user_to_admin(
        email="  FOUNDER@EXAMPLE.COM  ",
        users_collection=users,
        confirm=True,
    )

    assert result.already_admin is False
    assert result.previous_role == Role.USER.value
    assert result.new_role == Role.ADMIN.value
    updated = users.find_one({"_id": user["_id"]})
    assert updated is not None
    assert updated["role"] == Role.ADMIN.value
    assert updated["hashed_password"] == original_hash
    assert updated["email"] == "founder@example.com"
    assert updated["full_name"] == "Test Founder"
    assert updated["is_active"] is True
    assert updated["created_at"] == original_created_at


def test_promote_nonexistent_email_fails_safely() -> None:
    users = InMemoryUsersCollection([])
    with pytest.raises(AccountNotFoundError):
        promote_user_to_admin(
            email="missing@example.com",
            users_collection=users,
            confirm=True,
        )
    assert users.update_calls == 0


def test_promote_invalid_email_rejected() -> None:
    users = InMemoryUsersCollection([])
    with pytest.raises(AdminPromotionError):
        promote_user_to_admin(
            email="not-an-email",
            users_collection=users,
            confirm=True,
        )


def test_promote_requires_explicit_confirmation() -> None:
    user = _make_user("founder@example.com")
    users = InMemoryUsersCollection([user])

    with pytest.raises(PromotionCancelledError):
        promote_user_to_admin(
            email="founder@example.com",
            users_collection=users,
            confirm=False,
            input_fn=lambda _prompt: "yes",
        )

    assert users.update_calls == 0
    assert users.find_one({"_id": user["_id"]})["role"] == Role.USER.value

    result = promote_user_to_admin(
        email="founder@example.com",
        users_collection=users,
        confirm=False,
        input_fn=lambda _prompt: "PROMOTE",
    )
    assert result.new_role == Role.ADMIN.value
    assert users.find_one({"_id": user["_id"]})["role"] == Role.ADMIN.value


def test_promote_is_idempotent_on_repeated_execution() -> None:
    user = _make_user("founder@example.com")
    users = InMemoryUsersCollection([user])

    first = promote_user_to_admin(
        email="founder@example.com",
        users_collection=users,
        confirm=True,
    )
    second = promote_user_to_admin(
        email="founder@example.com",
        users_collection=users,
        confirm=True,
    )

    assert first.already_admin is False
    assert second.already_admin is True
    assert len(users.docs) == 1
    assert users.update_calls == 1


def test_public_registration_cannot_create_admin_account() -> None:
    settings = _test_settings()
    users = InMemoryUsersCollection([])
    client = TestClient(create_app())

    with (
        patch("app.api.routes.auth.get_collection", return_value=users),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        resp = client.post(
            "/api/v1/auth/register",
            json={
                "email": "attacker@example.com",
                "password": "StrongPassword123!",
                "full_name": "Attacker",
                "role": "admin",
            },
        )

    assert resp.status_code == 201
    assert resp.json()["role"] == Role.USER.value
    assert users.find_one({"email": "attacker@example.com"})["role"] == Role.USER.value


def test_promoted_admin_accesses_admin_dashboard_while_normal_user_gets_403() -> None:
    settings = _test_settings()
    normal_user = _make_user("normal@example.com")
    promoted_user = _make_user("operator@example.com")
    users = InMemoryUsersCollection([normal_user, promoted_user])

    promote_user_to_admin(
        email="operator@example.com",
        users_collection=users,
        confirm=True,
    )
    promoted_doc = users.find_one({"_id": promoted_user["_id"]})

    client = TestClient(create_app())
    fake_admin_data = {
        "total_users": 2,
        "active_users": 2,
        "users_by_role": {"user": 1, "admin": 1},
        "total_projects": 0,
        "projects_by_status": {},
        "registration_stats": [],
        "recent_activity": [],
    }

    with (
        patch("app.api.deps.get_collection", return_value=users),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.api.routes.admin.get_admin_dashboard", return_value=fake_admin_data),
    ):
        user_resp = client.get(
            "/api/v1/admin/dashboard",
            headers=_bearer(normal_user, settings),
        )
        admin_resp = client.get(
            "/api/v1/admin/dashboard",
            headers=_bearer(promoted_doc, settings),
        )

    assert user_resp.status_code == 403
    assert admin_resp.status_code == 200
    assert admin_resp.json()["users_by_role"] == {"user": 1, "admin": 1}
