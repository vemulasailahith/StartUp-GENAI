import copy
import threading
from datetime import UTC, datetime
from typing import Any
from unittest.mock import patch

import pytest
from bson import ObjectId
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from pymongo.errors import PyMongoError
from starlette.requests import Request

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.database.mongodb import DatabaseUnavailableError
from app.main import create_app
from app.schemas.auth import Role
from app.services.rate_limit_service import enforce_rate_limit, extract_client_ip

TEST_JWT_SECRET = "t" * 48


def _test_settings(**overrides: Any) -> Settings:
    defaults: dict[str, Any] = {
        "_env_file": None,
        "environment": "test",
        "debug": False,
        "jwt_secret_key": TEST_JWT_SECRET,
        "jwt_algorithm": "HS256",
        "access_token_expire_minutes": 60,
        "rate_limit_enabled": True,
        "rate_limit_auth_requests": 2,
        "rate_limit_auth_window_seconds": 60,
        "rate_limit_ai_requests": 2,
        "rate_limit_ai_window_seconds": 60,
        "trust_proxy_headers": False,
    }
    defaults.update(overrides)
    return Settings(**defaults)


class FakeInsertResult:
    def __init__(self, inserted_id: Any) -> None:
        self.inserted_id = inserted_id


class ThreadSafeRateLimitCollection:
    """Thread-safe atomic counter simulating MongoDB find_one_and_update(..., upsert=True)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.docs: dict[str, dict[str, Any]] = {}

    def find_one_and_update(
        self,
        query: dict[str, Any],
        update: dict[str, Any],
        upsert: bool = False,
        return_document: Any = None,
    ) -> dict[str, Any] | None:
        key = query["_id"]
        with self._lock:
            doc = self.docs.get(key)
            if doc is None:
                if not upsert:
                    return None
                doc = {"_id": key}
                if "$setOnInsert" in update:
                    doc.update(copy.deepcopy(update["$setOnInsert"]))
                self.docs[key] = doc
            if "$inc" in update:
                for field, delta in update["$inc"].items():
                    doc[field] = doc.get(field, 0) + delta
            return copy.deepcopy(doc)


class SimpleCol:
    def __init__(self, docs: list[dict[str, Any]] | None = None) -> None:
        self.docs = list(docs or [])

    def find_one(self, query: dict[str, Any], projection=None):
        for d in self.docs:
            if all(d.get(k) == v for k, v in query.items()):
                return dict(d)
        return None

    def insert_one(self, doc: dict[str, Any]) -> FakeInsertResult:
        oid = doc.get("_id") or ObjectId()
        stored = dict(doc)
        stored["_id"] = oid
        self.docs.append(stored)
        return FakeInsertResult(oid)


def _make_user(email: str) -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "_id": ObjectId(),
        "email": email,
        "full_name": "Tester",
        "hashed_password": hash_password("StrongPassword123!"),
        "role": Role.USER.value,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }


def _fake_request(client_host: str = "10.0.0.5", xff: str | None = None) -> Request:
    headers = []
    if xff is not None:
        headers.append((b"x-forwarded-for", xff.encode("latin-1")))
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/v1/auth/login",
        "headers": headers,
        "client": (client_host, 12345),
    }
    return Request(scope)


def test_production_settings_hardening_validation() -> None:
    # Default debug is False
    dev_default = Settings(_env_file=None)
    assert dev_default.debug is False

    # Valid production config succeeds
    prod_ok = Settings(
        _env_file=None,
        environment="production",
        debug=False,
        jwt_secret_key="p" * 48,
        allowed_origins="https://startupgen.vercel.app",
    )
    assert prod_ok.debug is False

    # Production rejects debug=True, weak JWT, wildcard CORS, and localhost CORS
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            environment="production",
            debug=True,
            jwt_secret_key="p" * 48,
            allowed_origins="https://startupgen.vercel.app",
        )
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            environment="production",
            debug=False,
            jwt_secret_key="replace-with-a-strong-random-secret",
            allowed_origins="https://startupgen.vercel.app",
        )
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            environment="production",
            debug=False,
            jwt_secret_key="p" * 48,
            allowed_origins="*",
        )
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            environment="production",
            debug=False,
            jwt_secret_key="p" * 48,
            allowed_origins="http://localhost:5173",
        )


def test_trusted_proxy_ip_extraction() -> None:
    req = _fake_request(client_host="10.0.0.99", xff="203.0.113.42, 10.0.0.99")
    with patch(
        "app.services.rate_limit_service.get_settings",
        return_value=_test_settings(trust_proxy_headers=False),
    ):
        assert extract_client_ip(req) == "10.0.0.99"

    with patch(
        "app.services.rate_limit_service.get_settings",
        return_value=_test_settings(trust_proxy_headers=True),
    ):
        assert extract_client_ip(req) == "203.0.113.42"


def test_rate_limit_window_reset_and_concurrency() -> None:
    col = ThreadSafeRateLimitCollection()
    settings = _test_settings(rate_limit_ai_requests=5, rate_limit_ai_window_seconds=60)

    t1 = datetime(2026, 12, 24, 12, 0, 10, tzinfo=UTC)
    t2 = datetime(2026, 12, 24, 12, 1, 10, tzinfo=UTC)  # next 60s window

    results: list[int] = []
    lock = threading.Lock()

    def _worker() -> None:
        try:
            enforce_rate_limit(
                scope="ai",
                identifier="user:u1",
                max_requests=5,
                window_seconds=60,
            )
            code = 200
        except HTTPException as exc:
            code = exc.status_code
        with lock:
            results.append(code)

    class _FrozenDT(datetime):
        current = t1

        @classmethod
        def now(cls, tz=None):
            return cls.current

    with (
        patch("app.services.rate_limit_service.get_settings", return_value=settings),
        patch("app.services.rate_limit_service.get_collection", return_value=col),
        patch("app.services.rate_limit_service.datetime", _FrozenDT),
    ):
        threads = [threading.Thread(target=_worker) for _ in range(8)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        assert results.count(200) == 5
        assert results.count(429) == 3

        # Next window resets cleanly
        _FrozenDT.current = t2
        enforce_rate_limit(
            scope="ai",
            identifier="user:u1",
            max_requests=5,
            window_seconds=60,
        )


def test_rate_limit_fails_open_safely_on_database_errors() -> None:
    settings = _test_settings()
    for err in (
        DatabaseUnavailableError("unavailable"),
        PyMongoError("secret@cluster"),
    ):
        with (
            patch("app.services.rate_limit_service.get_settings", return_value=settings),
            patch("app.services.rate_limit_service.get_collection", side_effect=err),
        ):
            # Must not raise or expose DB details
            enforce_rate_limit(
                scope="auth",
                identifier="1.2.3.4",
                max_requests=1,
                window_seconds=60,
            )


def test_auth_and_ai_routes_return_429_while_health_and_reads_stay_unthrottled() -> None:
    settings = _test_settings(
        rate_limit_auth_requests=2,
        rate_limit_ai_requests=1,
    )
    alice = _make_user("alice@example.com")
    rate_col = ThreadSafeRateLimitCollection()
    users = SimpleCol([alice])
    projects = SimpleCol([])
    reports = SimpleCol([])
    client = TestClient(create_app())

    def _getter(name: str):
        return {
            "users": users,
            "projects": projects,
            "reports": reports,
            "rate_limits": rate_col,
        }[name]

    with (
        patch("app.services.rate_limit_service.get_settings", return_value=settings),
        patch("app.services.rate_limit_service.get_collection", side_effect=_getter),
        patch("app.api.deps.get_settings", return_value=settings),
        patch("app.api.deps.get_collection", side_effect=_getter),
        patch("app.api.routes.auth.get_collection", side_effect=_getter),
        patch("app.services.project_service.get_collection", side_effect=_getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        # 2 login attempts allowed, 3rd throttled with 429 + Retry-After
        for _ in range(2):
            r = client.post(
                "/api/v1/auth/login",
                json={"email": "alice@example.com", "password": "StrongPassword123!"},
            )
            assert r.status_code == 200
        blocked_auth = client.post(
            "/api/v1/auth/login",
            json={"email": "alice@example.com", "password": "StrongPassword123!"},
        )
        assert blocked_auth.status_code == 429
        assert "Retry-After" in blocked_auth.headers
        assert blocked_auth.json()["detail"] == "Too many requests. Please try again later."

        # Health, docs, and GET /auth/me remain unthrottled
        tok, _ = create_access_token(subject=str(alice["_id"]), role="user")
        h = {"Authorization": f"Bearer {tok}"}
        for _ in range(5):
            assert client.get("/health").status_code == 200
            assert client.get("/openapi.json").status_code == 200
            assert client.get("/api/v1/auth/me", headers=h).status_code == 200

        # AI endpoint: 1st reaches ownership/404, 2nd is throttled with 429
        assert client.post(f"/api/v1/analysis/{ObjectId()}", headers=h).status_code == 404
        blocked_ai = client.post(f"/api/v1/analysis/{ObjectId()}", headers=h)
        assert blocked_ai.status_code == 429
