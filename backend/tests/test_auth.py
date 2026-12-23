from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import jwt
import pytest
from bson import ObjectId
from fastapi import Depends
from fastapi.testclient import TestClient
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.api.deps import require_admin, require_roles
from app.core.config import Settings
from app.core.security import (
    AuthConfigurationError,
    InvalidTokenError,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.database.mongodb import DatabaseUnavailableError
from app.main import create_app
from app.schemas.auth import Role, UserPublicResponse

TEST_SECRET = "t" * 48  # Test-only secret >= 32 chars (never used in production).


class FakeInsertResult:
    def __init__(self, inserted_id: ObjectId) -> None:
        self.inserted_id = inserted_id


class FakeUsersCollection:
    """In-memory fake PyMongo users collection with unique email enforcement."""

    def __init__(self) -> None:
        self.docs: dict[ObjectId, dict] = {}

    def insert_one(self, doc: dict) -> FakeInsertResult:
        email = doc["email"]
        for existing in self.docs.values():
            if existing["email"] == email:
                raise DuplicateKeyError("duplicate email")
        oid = doc.get("_id") or ObjectId()
        stored = dict(doc)
        stored["_id"] = oid
        self.docs[oid] = stored
        return FakeInsertResult(oid)

    def find_one(self, query: dict) -> dict | None:
        for doc in self.docs.values():
            if all(doc.get(k) == v for k, v in query.items()):
                return dict(doc)
        return None


def _test_settings(**overrides) -> Settings:
    defaults = {
        "jwt_secret_key": TEST_SECRET,
        "jwt_algorithm": "HS256",
        "access_token_expire_minutes": 60,
        "mongodb_uri": "",
        "mongodb_database": "startupgen_ai",
    }
    defaults.update(overrides)
    return Settings(**defaults)


def _create_client_with_fake_db(
    users: FakeUsersCollection,
    settings: Settings | None = None,
) -> tuple[TestClient, Settings]:
    active_settings = settings or _test_settings()
    app = create_app()

    @app.get("/api/v1/test-admin-only")
    def _admin_only(
        user: UserPublicResponse = Depends(require_admin),
    ) -> dict:
        return {"ok": True, "role": user.role.value}

    @app.get("/api/v1/test-user-or-admin")
    def _user_or_admin(
        user: UserPublicResponse = Depends(require_roles(Role.USER, Role.ADMIN)),
    ) -> dict:
        return {"ok": True, "role": user.role.value}

    return TestClient(app), active_settings


# --- Security utility tests ---


def test_argon2id_password_hashing_and_verification() -> None:
    digest_1 = hash_password("StrongPass123!")
    digest_2 = hash_password("StrongPass123!")

    assert digest_1.startswith("$argon2id$")
    assert digest_1 != digest_2  # Random salt per hash
    assert "StrongPass123!" not in digest_1
    assert verify_password("StrongPass123!", digest_1) is True
    assert verify_password("WrongPassword!", digest_1) is False
    assert verify_password("", digest_1) is False
    assert verify_password("StrongPass123!", "") is False
    assert verify_password("StrongPass123!", "not-a-valid-hash") is False


def test_jwt_create_and_decode_valid_token() -> None:
    settings = _test_settings(access_token_expire_minutes=30)
    with patch("app.core.security.get_settings", return_value=settings):
        token, expires_in = create_access_token(subject="user-123", role="user")
        payload = decode_access_token(token)

    assert expires_in == 1800
    assert payload["sub"] == "user-123"
    assert payload["role"] == "user"
    assert payload["type"] == "access"
    assert isinstance(payload["iat"], int)
    assert isinstance(payload["exp"], int)
    assert payload["exp"] - payload["iat"] == 1800


def test_jwt_expiration_rejected() -> None:
    settings = _test_settings()
    with patch("app.core.security.get_settings", return_value=settings):
        token, _ = create_access_token(
            subject="user-123",
            role="user",
            expires_delta=timedelta(seconds=-5),
        )
        with pytest.raises(InvalidTokenError, match="expired"):
            decode_access_token(token)


def test_jwt_wrong_signature_and_algorithm_rejected() -> None:
    settings = _test_settings()
    wrong_secret = "w" * 48
    now = datetime.now(UTC)
    claims = {
        "sub": "user-123",
        "role": "admin",
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=30)).timestamp()),
    }
    wrong_sig_token = jwt.encode(claims, wrong_secret, algorithm="HS256")
    hs512_token = jwt.encode(claims, TEST_SECRET, algorithm="HS512")
    none_alg_token = jwt.encode(claims, "", algorithm="none")
    wrong_type_token = jwt.encode(
        {**claims, "type": "refresh"}, TEST_SECRET, algorithm="HS256"
    )

    with patch("app.core.security.get_settings", return_value=settings):
        for bad_token in (
            wrong_sig_token,
            hs512_token,
            none_alg_token,
            wrong_type_token,
            "not.a.jwt",
            "",
        ):
            with pytest.raises(InvalidTokenError):
                decode_access_token(bad_token)


@pytest.mark.parametrize(
    "bad_secret",
    [
        "",
        "   ",
        "replace-with-a-strong-random-secret",
        "your-secret-key-goes-here-123456789012345",
        "short-secret",
    ],
)
def test_jwt_rejects_empty_placeholder_or_short_secret(bad_secret: str) -> None:
    settings = _test_settings(jwt_secret_key=bad_secret)
    with patch("app.core.security.get_settings", return_value=settings):
        with pytest.raises(AuthConfigurationError):
            create_access_token(subject="user-123", role="user")
        with pytest.raises(AuthConfigurationError):
            decode_access_token("abc.def.ghi")


def test_jwt_rejects_non_hs256_algorithm() -> None:
    settings = _test_settings(jwt_algorithm="HS512")
    with patch("app.core.security.get_settings", return_value=settings):
        with pytest.raises(AuthConfigurationError):
            create_access_token(subject="user-123", role="user")


# --- Registration, login, /me, and RBAC endpoint tests ---


def test_register_normalizes_email_hashes_password_and_forces_user_role() -> None:
    users = FakeUsersCollection()
    client, settings = _create_client_with_fake_db(users)

    with (
        patch("app.api.routes.auth.get_collection", return_value=users),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        response = client.post(
            "/api/v1/auth/register",
            json={
                "email": "  Alice@Example.COM  ",
                "password": "StrongPassword123!",
                "full_name": "  Alice Founder  ",
                "role": "admin",  # Attempted privilege escalation must be ignored
            },
        )

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "alice@example.com"
    assert body["full_name"] == "Alice Founder"
    assert body["role"] == "user"
    assert body["is_active"] is True
    assert "id" in body and "created_at" in body
    assert "password" not in body
    assert "hashed_password" not in body

    stored_doc = next(iter(users.docs.values()))
    assert stored_doc["email"] == "alice@example.com"
    assert stored_doc["role"] == "user"
    assert stored_doc["hashed_password"].startswith("$argon2id$")
    assert stored_doc["hashed_password"] != "StrongPassword123!"


def test_register_duplicate_email_returns_409_case_insensitive() -> None:
    users = FakeUsersCollection()
    client, settings = _create_client_with_fake_db(users)

    with (
        patch("app.api.routes.auth.get_collection", return_value=users),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        first = client.post(
            "/api/v1/auth/register",
            json={
                "email": "founder@startup.ai",
                "password": "StrongPassword123!",
                "full_name": "Founder One",
            },
        )
        second = client.post(
            "/api/v1/auth/register",
            json={
                "email": "FOUNDER@STARTUP.AI",
                "password": "AnotherPassword123!",
                "full_name": "Founder Two",
            },
        )

    assert first.status_code == 201
    assert second.status_code == 409


def test_register_validation_errors() -> None:
    users = FakeUsersCollection()
    client, _ = _create_client_with_fake_db(users)

    assert (
        client.post(
            "/api/v1/auth/register",
            json={
                "email": "not-an-email",
                "password": "StrongPassword123!",
                "full_name": "Alice",
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/auth/register",
            json={
                "email": "alice@example.com",
                "password": "short",
                "full_name": "Alice",
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/auth/register",
            json={
                "email": "alice@example.com",
                "password": "StrongPassword123!",
                "full_name": "   ",
            },
        ).status_code
        == 422
    )


def test_login_and_me_flow_and_invalid_credentials() -> None:
    users = FakeUsersCollection()
    client, settings = _create_client_with_fake_db(users)

    with (
        patch("app.api.routes.auth.get_collection", return_value=users),
        patch("app.api.deps.get_collection", return_value=users),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "email": "bob@example.com",
                "password": "ValidPassword123!",
                "full_name": "Bob Builder",
            },
        )
        assert reg.status_code == 201

        login = client.post(
            "/api/v1/auth/login",
            json={
                "email": "  BOB@Example.com ",
                "password": "ValidPassword123!",
            },
        )
        assert login.status_code == 200
        token_body = login.json()
        assert token_body["token_type"] == "bearer"
        assert token_body["expires_in"] == 3600
        token = token_body["access_token"]
        assert TEST_SECRET not in login.text

        me = client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert me.status_code == 200
        me_body = me.json()
        assert me_body["email"] == "bob@example.com"
        assert me_body["role"] == "user"
        assert "hashed_password" not in me_body
        assert "password" not in me_body

        bad_pw = client.post(
            "/api/v1/auth/login",
            json={"email": "bob@example.com", "password": "WrongPassword!"},
        )
        bad_email = client.post(
            "/api/v1/auth/login",
            json={"email": "nobody@example.com", "password": "ValidPassword123!"},
        )
        assert bad_pw.status_code == 401
        assert bad_email.status_code == 401
        assert bad_pw.json()["detail"] == bad_email.json()["detail"]


def test_me_rejects_missing_invalid_expired_and_deleted_user_tokens() -> None:
    users = FakeUsersCollection()
    client, settings = _create_client_with_fake_db(users)

    with (
        patch("app.api.deps.get_collection", return_value=users),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        # Missing header
        assert client.get("/api/v1/auth/me").status_code == 401
        # Malformed token
        assert (
            client.get(
                "/api/v1/auth/me",
                headers={"Authorization": "Bearer invalid-token"},
            ).status_code
            == 401
        )
        # Expired token
        expired_token, _ = create_access_token(
            subject=str(ObjectId()),
            role="user",
            expires_delta=timedelta(seconds=-10),
        )
        assert (
            client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {expired_token}"},
            ).status_code
            == 401
        )
        # Valid token for deleted/non-existent user
        orphan_token, _ = create_access_token(
            subject=str(ObjectId()),
            role="user",
        )
        assert (
            client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {orphan_token}"},
            ).status_code
            == 401
        )


def test_inactive_user_blocked_on_login_and_me() -> None:
    users = FakeUsersCollection()
    now = datetime.now(UTC)
    oid = ObjectId()
    users.docs[oid] = {
        "_id": oid,
        "email": "inactive@example.com",
        "full_name": "Inactive User",
        "hashed_password": hash_password("ValidPassword123!"),
        "role": Role.USER.value,
        "is_active": False,
        "created_at": now,
        "updated_at": now,
    }
    client, settings = _create_client_with_fake_db(users)

    with (
        patch("app.api.routes.auth.get_collection", return_value=users),
        patch("app.api.deps.get_collection", return_value=users),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        assert (
            client.post(
                "/api/v1/auth/login",
                json={
                    "email": "inactive@example.com",
                    "password": "ValidPassword123!",
                },
            ).status_code
            == 403
        )
        token, _ = create_access_token(subject=str(oid), role="user")
        assert (
            client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {token}"},
            ).status_code
            == 403
        )


def test_role_based_and_admin_authorization() -> None:
    users = FakeUsersCollection()
    now = datetime.now(UTC)
    user_oid = ObjectId()
    admin_oid = ObjectId()
    users.docs[user_oid] = {
        "_id": user_oid,
        "email": "member@example.com",
        "full_name": "Regular Member",
        "hashed_password": hash_password("ValidPassword123!"),
        "role": Role.USER.value,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }
    users.docs[admin_oid] = {
        "_id": admin_oid,
        "email": "admin@example.com",
        "full_name": "System Admin",
        "hashed_password": hash_password("ValidPassword123!"),
        "role": Role.ADMIN.value,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }
    client, settings = _create_client_with_fake_db(users)

    with (
        patch("app.api.deps.get_collection", return_value=users),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        user_token, _ = create_access_token(subject=str(user_oid), role="user")
        admin_token, _ = create_access_token(subject=str(admin_oid), role="admin")

        assert (
            client.get(
                "/api/v1/test-admin-only",
                headers={"Authorization": f"Bearer {user_token}"},
            ).status_code
            == 403
        )
        assert (
            client.get(
                "/api/v1/test-admin-only",
                headers={"Authorization": f"Bearer {admin_token}"},
            ).status_code
            == 200
        )
        assert (
            client.get(
                "/api/v1/test-user-or-admin",
                headers={"Authorization": f"Bearer {user_token}"},
            ).status_code
            == 200
        )


def test_placeholder_jwt_secret_returns_503_safely() -> None:
    users = FakeUsersCollection()
    now = datetime.now(UTC)
    oid = ObjectId()
    users.docs[oid] = {
        "_id": oid,
        "email": "user@example.com",
        "full_name": "User",
        "hashed_password": hash_password("ValidPassword123!"),
        "role": Role.USER.value,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }
    bad_settings = _test_settings(jwt_secret_key="replace-with-a-strong-random-secret")
    client, _ = _create_client_with_fake_db(users, settings=bad_settings)

    with (
        patch("app.api.routes.auth.get_collection", return_value=users),
        patch("app.core.security.get_settings", return_value=bad_settings),
    ):
        login = client.post(
            "/api/v1/auth/login",
            json={"email": "user@example.com", "password": "ValidPassword123!"},
        )
        assert login.status_code == 503
        assert "replace-with" not in login.text

        me = client.get(
            "/api/v1/auth/me",
            headers={"Authorization": "Bearer dummy.jwt.token"},
        )
        assert me.status_code == 503
        assert "replace-with" not in me.text


def test_auth_endpoints_return_503_when_database_unavailable() -> None:
    users = FakeUsersCollection()
    client, settings = _create_client_with_fake_db(users)

    with patch("app.core.security.get_settings", return_value=settings):
        token, _ = create_access_token(subject=str(ObjectId()), role="user")

    for error in (
        DatabaseUnavailableError("Database service is unavailable."),
        PyMongoError("raw connection error secret@host"),
    ):
        with (
            patch("app.api.routes.auth.get_collection", side_effect=error),
            patch("app.api.deps.get_collection", side_effect=error),
            patch("app.core.security.get_settings", return_value=settings),
        ):
            reg = client.post(
                "/api/v1/auth/register",
                json={
                    "email": "down@example.com",
                    "password": "ValidPassword123!",
                    "full_name": "Down Test",
                },
            )
            login = client.post(
                "/api/v1/auth/login",
                json={"email": "down@example.com", "password": "ValidPassword123!"},
            )
            me = client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {token}"},
            )

        assert reg.status_code == 503
        assert login.status_code == 503
        assert me.status_code == 503
        assert "secret@host" not in reg.text
        assert "secret@host" not in login.text
        assert "secret@host" not in me.text


def test_openapi_includes_auth_and_existing_health_endpoints() -> None:
    app = create_app()
    client = TestClient(app)

    docs = client.get("/docs")
    assert docs.status_code == 200
    assert "swagger" in docs.text.lower()

    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    for expected in (
        "/health",
        "/ready",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/me",
    ):
        assert expected in paths
