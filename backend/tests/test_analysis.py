import json
import time
from datetime import UTC, datetime
from typing import Any
from unittest.mock import MagicMock, patch

import httpx
import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.database.mongodb import DatabaseUnavailableError
from app.main import create_app
from app.schemas.analysis import IdeaAnalysisContent
from app.schemas.auth import Role
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIMalformedResponseError,
    AIRateLimitError,
    AIService,
    AITimeoutError,
    AIUpstreamError,
    extract_json_object,
)

TEST_JWT_SECRET = "a" * 48
TEST_HF_KEY = "hf_test_token_do_not_expose_123456"


def _valid_analysis_dict(**overrides) -> dict[str, Any]:
    data = {
        "executive_summary": "A focused AI tool helping urban households cut food waste.",
        "problem_statement": "Households lose money and produce waste from poor meal planning.",
        "proposed_solution": "Automated grocery list optimization using inventory cues.",
        "target_audience": "Urban families and working professionals.",
        "value_proposition": "Saves time and reduces weekly grocery waste.",
        "strengths": ["Clear consumer pain point", "Low initial MVP complexity"],
        "risks_and_challenges": ["User habit retention", "Low willingness to pay"],
        "key_assumptions": ["Users will log pantry items weekly"],
        "recommended_next_steps": [
            "Interview 20 target households",
            "Run a manual concierge MVP for 2 weeks",
        ],
        "feasibility_score": 74,
    }
    data.update(overrides)
    return data


def _test_settings(**overrides) -> Settings:
    defaults = {
        "ai_provider": "huggingface",
        "jwt_secret_key": TEST_JWT_SECRET,
        "jwt_algorithm": "HS256",
        "access_token_expire_minutes": 60,
        "mongodb_uri": "",
        "mongodb_database": "startupgen_ai",
        "huggingface_api_key": TEST_HF_KEY,
        "huggingface_model_id": "Qwen/Qwen3.5-9B",
        "huggingface_base_url": "https://router.huggingface.co/v1",
        "huggingface_timeout_seconds": 15.0,
        "huggingface_max_retries": 2,
        "huggingface_max_tokens": 1024,
    }
    defaults.update(overrides)
    return Settings(**defaults)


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


def _make_project(owner_id: str, title: str = "EcoCart AI") -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "_id": ObjectId(),
        "user_id": owner_id,
        "title": title,
        "description": "AI grocery planning tool reducing urban food waste.",
        "industry": "CleanTech",
        "target_location": "India",
        "target_customers": "Urban households",
        "initial_budget": 10000.0,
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

    def find_one(
        self,
        query: dict[str, Any],
        projection: dict[str, int] | None = None,
    ) -> dict[str, Any] | None:
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                return dict(doc)
        return None

    def find(
        self,
        query: dict[str, Any],
        projection: dict[str, int] | None = None,
    ) -> FakeCursor:
        matched = [
            dict(doc)
            for doc in self.docs
            if all(doc.get(k) == v for k, v in query.items())
        ]
        return FakeCursor(matched)


def _collection_getter(
    users: FakeCollection,
    projects: FakeCollection,
    reports: FakeCollection,
):
    mapping = {"users": users, "projects": projects, "reports": reports}

    def _get(name: str) -> FakeCollection:
        return mapping[name]

    return _get


def _make_mock_httpx_response(status_code: int, payload: Any) -> MagicMock:
    resp = MagicMock(spec=httpx.Response)
    resp.status_code = status_code
    resp.json.return_value = payload
    return resp


# --- JSON extraction tests ---


def test_extract_json_object_handles_think_blocks_and_fences() -> None:
    expected = _valid_analysis_dict()
    raw = (
        "<think>Let me analyze this startup carefully...</think>\n"
        f"```json\n{json.dumps(expected)}\n```"
    )
    assert extract_json_object(raw) == expected


def test_extract_json_object_handles_embedded_object_and_rejects_invalid() -> None:
    expected = {"executive_summary": "ok"}
    assert extract_json_object(f"Here is the output: {json.dumps(expected)} done") == expected

    for bad in ("", "   ", "plain text with no json", "[1, 2, 3]", "{not valid json}"):
        with pytest.raises(AIMalformedResponseError):
            extract_json_object(bad)


# --- AIService unit tests ---


@pytest.mark.parametrize(
    "bad_settings",
    [
        {"huggingface_api_key": ""},
        {"huggingface_api_key": "   "},
        {"huggingface_api_key": "your-huggingface-api-token"},
        {"huggingface_model_id": ""},
        {"huggingface_base_url": "ftp://invalid"},
    ],
)
def test_ai_service_rejects_invalid_config(bad_settings: dict[str, Any]) -> None:
    settings = _test_settings(**bad_settings)
    service = AIService()
    with patch("app.services.ai_service.get_settings", return_value=settings):
        with pytest.raises(AIConfigurationError):
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )


def test_ai_service_retries_transient_429_and_succeeds() -> None:
    settings = _test_settings(huggingface_max_retries=2)
    service = AIService()
    mock_client = MagicMock()
    mock_client.post.side_effect = [
        _make_mock_httpx_response(429, {"error": "rate limit"}),
        _make_mock_httpx_response(
            200,
            {
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(_valid_analysis_dict())
                        }
                    }
                ]
            },
        ),
    ]
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
        patch("app.services.ai_service.time.sleep") as mock_sleep,
    ):
        result, model_id = service.generate_structured_json(
            system_prompt="sys",
            user_prompt="user",
            schema=IdeaAnalysisContent,
        )

    assert result.feasibility_score == 74
    assert model_id == "Qwen/Qwen3.5-9B"
    assert mock_client.post.call_count == 2
    mock_sleep.assert_called_once()


def test_ai_service_maps_rate_limit_timeout_auth_and_schema_errors() -> None:
    settings = _test_settings(huggingface_max_retries=1)
    service = AIService()

    # Exhausted 429
    mock_client = MagicMock()
    mock_client.post.return_value = _make_mock_httpx_response(429, {})
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False
    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
        patch("app.services.ai_service.time.sleep"),
    ):
        with pytest.raises(AIRateLimitError):
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )

    # Upstream 401 — must NOT retry and must NOT leak token
    mock_client.post.reset_mock()
    mock_client.post.return_value = _make_mock_httpx_response(
        401, {"error": f"bad key {TEST_HF_KEY}"}
    )
    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        with pytest.raises(AIAuthenticationError) as exc_info:
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )
        assert TEST_HF_KEY not in str(exc_info.value)
        assert mock_client.post.call_count == 1

    # Upstream 402 billing/credits required — must NOT retry and must NOT leak raw message/token
    mock_client.post.reset_mock()
    mock_client.post.return_value = _make_mock_httpx_response(
        402, {"error": f"add card for {TEST_HF_KEY}"}
    )
    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        with pytest.raises(AIBillingError) as exc_info:
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )
        assert str(exc_info.value) == "AI provider credits exhausted or billing required."
        assert TEST_HF_KEY not in str(exc_info.value)
        assert "add card" not in str(exc_info.value)
        assert mock_client.post.call_count == 1

    # Upstream 500 server error
    mock_client.post.reset_mock()
    mock_client.post.return_value = _make_mock_httpx_response(
        500, {"error": "internal server error"}
    )
    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        with pytest.raises(AIUpstreamError):
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )

    # Empty AI response choices
    mock_client.post.return_value = _make_mock_httpx_response(200, {"choices": []})
    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        with pytest.raises(AIMalformedResponseError):
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )

    # Timeout
    mock_client.post.side_effect = httpx.ReadTimeout("timed out")
    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        with pytest.raises(AITimeoutError):
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )

    # Schema mismatch (feasibility_score > 100) — must NOT retry
    mock_client.post.reset_mock()
    mock_client.post.side_effect = None
    mock_client.post.return_value = _make_mock_httpx_response(
        200,
        {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            _valid_analysis_dict(feasibility_score=150)
                        )
                    }
                }
            ]
        },
    )
    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        with pytest.raises(AIMalformedResponseError):
            service.generate_structured_json(
                system_prompt="sys",
                user_prompt="user",
                schema=IdeaAnalysisContent,
            )
        assert mock_client.post.call_count == 1


# --- Endpoint integration tests ---


def test_generate_and_retrieve_latest_idea_analysis_report() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_getter(users, projects, reports)

    first_analysis = IdeaAnalysisContent.model_validate(
        _valid_analysis_dict(feasibility_score=70)
    )
    second_analysis = IdeaAnalysisContent.model_validate(
        _valid_analysis_dict(feasibility_score=82)
    )

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.analysis_service.generate_idea_analysis",
            side_effect=[
                (first_analysis, "Qwen/Qwen3.5-9B"),
                (second_analysis, "Qwen/Qwen3.5-9B"),
            ],
        ) as mock_ai,
    ):
        headers = _bearer(alice, settings)
        assert client.get(f"/api/v1/analysis/{project_id}", headers=headers).status_code == 404
        assert mock_ai.call_count == 0

        r1 = client.post(f"/api/v1/analysis/{project_id}", headers=headers)
        time.sleep(0.01)
        r2 = client.post(f"/api/v1/analysis/{project_id}", headers=headers)
        assert mock_ai.call_count == 2

        latest = client.get(f"/api/v1/analysis/{project_id}", headers=headers)
        # GET must NEVER call the AI service.
        assert mock_ai.call_count == 2

    assert r1.status_code == 201
    assert r2.status_code == 201
    assert len(reports.docs) == 2
    assert r2.json()["project_id"] == project_id
    assert r2.json()["user_id"] == str(alice["_id"])
    assert r2.json()["report_type"] == "idea_analysis"
    assert r2.json()["model_id"] == "Qwen/Qwen3.5-9B"
    assert r2.json()["analysis"]["feasibility_score"] == 82

    # Project status must remain unchanged after AI analysis.
    assert projects.docs[0]["status"] == "draft"

    assert latest.status_code == 200
    assert latest.json()["id"] == r2.json()["id"]
    assert latest.json()["analysis"]["feasibility_score"] == 82


def test_analysis_enforces_ownership_for_users_and_admins() -> None:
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
    getter = _collection_getter(users, projects, reports)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.analysis_service.generate_idea_analysis") as mock_ai,
    ):
        for other in (bob, admin):
            headers = _bearer(other, settings)
            assert (
                client.post(f"/api/v1/analysis/{project_id}", headers=headers).status_code
                == 404
            )
            assert (
                client.get(f"/api/v1/analysis/{project_id}", headers=headers).status_code
                == 404
            )
        mock_ai.assert_not_called()

        # Invalid ObjectId & unauthenticated checks
        assert (
            client.post(
                "/api/v1/analysis/bad-id",
                headers=_bearer(alice, settings),
            ).status_code
            == 400
        )
        assert client.post(f"/api/v1/analysis/{project_id}").status_code == 401
        assert client.get(f"/api/v1/analysis/{project_id}").status_code == 401


@pytest.mark.parametrize(
    ("exc", "expected_status"),
    [
        (AIConfigurationError("AI service is not configured."), 503),
        (
            AIBillingError(
                "AI provider credits exhausted or billing required."
            ),
            402,
        ),
        (AIRateLimitError("AI provider rate limit exceeded."), 429),
        (AITimeoutError("AI provider request timed out."), 504),
        (AIAuthenticationError("AI provider authentication failed."), 503),
        (AIUpstreamError("AI provider request failed."), 502),
        (AIMalformedResponseError("AI response did not match the expected structure."), 502),
    ],
)
def test_analysis_maps_ai_errors_to_safe_http_statuses(
    exc: Exception,
    expected_status: int,
) -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _collection_getter(users, projects, reports)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.analysis_service.generate_idea_analysis", side_effect=exc),
    ):
        response = client.post(
            f"/api/v1/analysis/{project_id}",
            headers=_bearer(alice, settings),
        )

    assert response.status_code == expected_status
    assert TEST_HF_KEY not in response.text
    assert len(reports.docs) == 0  # Failed AI calls must never store partial reports


def test_analysis_returns_503_when_database_unavailable() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    users = FakeCollection([alice])
    client = TestClient(create_app())
    project_id = str(ObjectId())

    for error in (
        DatabaseUnavailableError("Database service is unavailable."),
        PyMongoError("raw db failure secret@host"),
    ):
        with (
            patch("app.api.deps.get_collection", return_value=users),
            patch("app.services.project_service.get_collection", side_effect=error),
            patch("app.core.security.get_settings", return_value=settings),
        ):
            headers = _bearer(alice, settings)
            r_post = client.post(f"/api/v1/analysis/{project_id}", headers=headers)
            r_get = client.get(f"/api/v1/analysis/{project_id}", headers=headers)

        assert r_post.status_code == 503
        assert r_get.status_code == 503
        assert "secret@host" not in r_post.text
        assert "secret@host" not in r_get.text


def test_openapi_includes_analysis_and_existing_routes() -> None:
    client = TestClient(create_app())
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    for expected in (
        "/health",
        "/ready",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/me",
        "/api/v1/dashboard",
        "/api/v1/admin/dashboard",
        "/api/v1/projects",
        "/api/v1/projects/{project_id}",
        "/api/v1/analysis/{project_id}",
    ):
        assert expected in paths
