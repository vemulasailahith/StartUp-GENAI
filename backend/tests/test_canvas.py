import json
import time
from datetime import UTC, datetime
from typing import Any
from unittest.mock import MagicMock, patch

import httpx
import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from pydantic import ValidationError
from pymongo.errors import PyMongoError

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.database.mongodb import DatabaseUnavailableError
from app.main import create_app
from app.schemas.auth import Role
from app.schemas.canvas import BusinessModelCanvasContent
from app.schemas.project import ProjectResponse
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIMalformedResponseError,
    AIRateLimitError,
    AITimeoutError,
    AIUpstreamError,
    generate_business_model_canvas,
)

TEST_JWT_SECRET = "c" * 48
TEST_GROQ_KEY = "gsk_test_phase9_secret"


def _valid_canvas_dict(**overrides) -> dict[str, Any]:
    data = {
        "key_partners": ["Local grocery stores", "Cloud hosting provider"],
        "key_activities": ["Software development", "User onboarding"],
        "key_resources": ["Mobile app", "Planning algorithms"],
        "value_propositions": ["Reduce weekly household food waste"],
        "customer_relationships": ["Self-service app with weekly tips"],
        "channels": ["App stores", "Organic social communities"],
        "customer_segments": ["Urban households", "Budget-conscious families"],
        "cost_structure": ["Cloud hosting", "Development and marketing"],
        "revenue_streams": ["Freemium subscription (hypothesis)"],
        "assumptions_and_notes": ["Willingness to pay not yet validated."],
    }
    data.update(overrides)
    return data


def _test_settings() -> Settings:
    return Settings(
        _env_file=None,
        ai_provider="groq",
        jwt_secret_key=TEST_JWT_SECRET,
        jwt_algorithm="HS256",
        access_token_expire_minutes=60,
        groq_api_key=TEST_GROQ_KEY,
        groq_model_id="openai/gpt-oss-20b",
        groq_base_url="https://api.groq.com/openai/v1",
    )


def _make_user(email: str, role: Role = Role.USER) -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "_id": ObjectId(),
        "email": email,
        "full_name": "Test User",
        "hashed_password": hash_password("StrongPassword123!"),
        "role": role.value,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }


def _make_project(owner_id: str) -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "_id": ObjectId(),
        "user_id": owner_id,
        "title": "EcoCart AI",
        "description": "AI grocery planning assistant reducing household food waste.",
        "industry": "CleanTech",
        "target_location": "India",
        "target_customers": "Urban households",
        "initial_budget": 15000.0,
        "currency": "USD",
        "status": "draft",
        "created_at": now,
        "updated_at": now,
    }


def _bearer(user_doc: dict[str, Any], settings: Settings) -> dict[str, str]:
    with patch("app.core.security.get_settings", return_value=settings):
        token, _ = create_access_token(
            subject=str(user_doc["_id"]),
            role=user_doc["role"],
        )
    return {"Authorization": f"Bearer {token}"}


class FakeInsertResult:
    def __init__(self, inserted_id: ObjectId) -> None:
        self.inserted_id = inserted_id


class FakeCursor:
    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self._docs = docs

    def sort(self, keys: list[tuple[str, int]]) -> "FakeCursor":
        for field, direction in reversed(keys):
            reverse = direction < 0

            def _key(doc: dict[str, Any], f: str = field):
                val = doc.get(f)
                if isinstance(val, datetime):
                    ts = val.replace(tzinfo=UTC) if val.tzinfo is None else val
                    return (1, ts.timestamp())
                return (1, str(val or ""))

            self._docs.sort(key=_key, reverse=reverse)
        return self

    def limit(self, count: int) -> "FakeCursor":
        self._docs = self._docs[:count]
        return self

    def __iter__(self):
        return iter(self._docs)


class FakeCollection:
    def __init__(self, docs: list[dict[str, Any]] | None = None) -> None:
        self.docs: list[dict[str, Any]] = [dict(d) for d in (docs or [])]

    def insert_one(self, doc: dict[str, Any]) -> FakeInsertResult:
        oid = doc.get("_id") or ObjectId()
        stored = dict(doc)
        stored["_id"] = oid
        self.docs.append(stored)
        return FakeInsertResult(oid)

    def find_one(self, query: dict[str, Any], projection=None):
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                return dict(doc)
        return None

    def find(self, query: dict[str, Any], projection=None):
        matched = [
            dict(doc)
            for doc in self.docs
            if all(doc.get(k) == v for k, v in query.items())
        ]
        return FakeCursor(matched)


def _getter(users: FakeCollection, projects: FakeCollection, reports: FakeCollection):
    mapping = {"users": users, "projects": projects, "reports": reports}
    return lambda name: mapping[name]


def test_canvas_schema_rejects_empty_required_block() -> None:
    with pytest.raises(ValidationError):
        BusinessModelCanvasContent.model_validate(_valid_canvas_dict(channels=["   "]))
    with pytest.raises(ValidationError):
        BusinessModelCanvasContent.model_validate(_valid_canvas_dict(revenue_streams=[]))


def test_ai_service_generates_canvas_with_groq() -> None:
    settings = _test_settings()
    proj_doc = _make_project(str(ObjectId()))
    project = ProjectResponse(
        id=str(proj_doc["_id"]),
        **{k: v for k, v in proj_doc.items() if k != "_id"},
    )
    mock_resp = MagicMock(spec=httpx.Response)
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "choices": [{"message": {"content": json.dumps(_valid_canvas_dict())}}]
    }
    mock_client = MagicMock()
    mock_client.post.return_value = mock_resp
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        canvas, model_id = generate_business_model_canvas(project)

    assert model_id == "openai/gpt-oss-20b"
    assert canvas.value_propositions == ["Reduce weekly household food waste"]


def test_canvas_generate_reuse_refresh_get_and_status_unchanged() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    c1 = BusinessModelCanvasContent.model_validate(_valid_canvas_dict())
    c2 = BusinessModelCanvasContent.model_validate(
        _valid_canvas_dict(channels=["Direct web app", "Partner newsletters"])
    )

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.canvas_service.generate_business_model_canvas",
            side_effect=[
                (c1, "openai/gpt-oss-20b"),
                (c2, "openai/gpt-oss-20b"),
            ],
        ) as mock_ai,
    ):
        headers = _bearer(alice, settings)
        assert client.get(f"/api/v1/canvas/{project_id}", headers=headers).status_code == 404
        assert mock_ai.call_count == 0

        r1 = client.post(f"/api/v1/canvas/{project_id}", headers=headers)
        assert r1.status_code == 201
        assert r1.json()["report_type"] == "business_model_canvas"
        assert r1.json()["model_id"] == "openai/gpt-oss-20b"
        assert mock_ai.call_count == 1

        reused = client.post(f"/api/v1/canvas/{project_id}", headers=headers)
        assert reused.status_code == 200
        assert reused.json()["id"] == r1.json()["id"]
        assert mock_ai.call_count == 1

        fetched = client.get(f"/api/v1/canvas/{project_id}", headers=headers)
        assert fetched.status_code == 200
        assert fetched.json()["id"] == r1.json()["id"]
        assert mock_ai.call_count == 1

        time.sleep(0.01)
        refreshed = client.post(
            f"/api/v1/canvas/{project_id}?force_refresh=true",
            headers=headers,
        )
        assert refreshed.status_code == 201
        assert refreshed.json()["id"] != r1.json()["id"]
        assert refreshed.json()["canvas"]["channels"] == [
            "Direct web app",
            "Partner newsletters",
        ]
        assert mock_ai.call_count == 2

    assert projects.docs[0]["status"] == "draft"


def test_canvas_enforces_ownership_for_users_and_admins() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", Role.USER)
    bob = _make_user("bob@example.com", Role.USER)
    admin = _make_user("admin@example.com", Role.ADMIN)
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice, bob, admin])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.canvas_service.generate_business_model_canvas") as mock_ai,
    ):
        for other in (bob, admin):
            headers = _bearer(other, settings)
            assert client.post(f"/api/v1/canvas/{project_id}", headers=headers).status_code == 404
            assert client.get(f"/api/v1/canvas/{project_id}", headers=headers).status_code == 404
        mock_ai.assert_not_called()

        assert client.post("/api/v1/canvas/bad-id", headers=_bearer(alice, settings)).status_code == 400
        assert client.post(f"/api/v1/canvas/{project_id}").status_code == 401
        assert client.get(f"/api/v1/canvas/{project_id}").status_code == 401


@pytest.mark.parametrize(
    ("exc", "expected_status"),
    [
        (AIConfigurationError("AI service is not configured."), 503),
        (AIAuthenticationError("AI provider authentication failed."), 503),
        (AIBillingError("AI provider credits exhausted or billing required."), 402),
        (AIRateLimitError("AI provider rate limit exceeded."), 429),
        (AITimeoutError("AI provider request timed out."), 504),
        (AIUpstreamError("AI provider request failed."), 502),
        (AIMalformedResponseError("AI response did not match the expected structure."), 502),
    ],
)
def test_canvas_maps_ai_errors_safely(exc: Exception, expected_status: int) -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.canvas_service.generate_business_model_canvas", side_effect=exc),
    ):
        resp = client.post(f"/api/v1/canvas/{project_id}", headers=_bearer(alice, settings))

    assert resp.status_code == expected_status
    assert TEST_GROQ_KEY not in resp.text
    assert len(reports.docs) == 0


def test_canvas_returns_503_when_database_unavailable() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    users = FakeCollection([alice])
    client = TestClient(create_app())
    project_id = str(ObjectId())

    for error in (
        DatabaseUnavailableError("Database service is unavailable."),
        PyMongoError("raw db error secret@cluster"),
    ):
        with (
            patch("app.api.deps.get_collection", return_value=users),
            patch("app.services.project_service.get_collection", side_effect=error),
            patch("app.core.security.get_settings", return_value=settings),
        ):
            headers = _bearer(alice, settings)
            assert client.post(f"/api/v1/canvas/{project_id}", headers=headers).status_code == 503
            assert client.get(f"/api/v1/canvas/{project_id}", headers=headers).status_code == 503


def test_openapi_includes_canvas_route() -> None:
    client = TestClient(create_app())
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    assert "/api/v1/canvas/{project_id}" in openapi.json()["paths"]
