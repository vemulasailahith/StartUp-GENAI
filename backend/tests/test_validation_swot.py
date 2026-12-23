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
from app.schemas.analysis import IdeaValidationContent, SwotAnalysisContent
from app.schemas.auth import Role
from app.schemas.project import ProjectResponse
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIMalformedResponseError,
    AIRateLimitError,
    AITimeoutError,
    AIUpstreamError,
    generate_idea_validation,
    generate_swot_analysis,
)

TEST_JWT_SECRET = "v" * 48
TEST_HF_KEY = "hf_test_phase7_secret_token"


def _valid_validation_dict(**overrides) -> dict[str, Any]:
    data = {
        "problem_solution_fit": "Strong conceptual fit for urban households managing food waste.",
        "strengths": ["Clear pain point", "Lightweight MVP scope"],
        "weaknesses": ["Requires consistent user logging"],
        "market_opportunities": ["Growing interest in household budgeting tools"],
        "risks_and_challenges": ["Low retention after first month"],
        "feasibility_assessment": "Moderate technical feasibility within the stated initial budget.",
        "key_assumptions": ["Users will maintain pantry lists weekly"],
        "actionable_recommendations": [
            "Run 15 problem-discovery interviews",
            "Test a manual WhatsApp concierge pilot",
        ],
        "validation_score": 68,
        "score_limitations": "Preliminary AI-generated qualitative estimate; not verified market evidence.",
    }
    data.update(overrides)
    return data


def _valid_swot_dict(**overrides) -> dict[str, Any]:
    data = {
        "strengths": ["Low infrastructure cost", "Simple onboarding flow"],
        "weaknesses": ["Manual inventory input friction"],
        "opportunities": ["Partnerships with local grocers"],
        "threats": ["Users reverting to default notes apps"],
        "strategic_recommendations": [
            "Reduce input friction with receipt scanning or quick templates",
            "Focus early pilots on cost-conscious urban households",
        ],
    }
    data.update(overrides)
    return data


def _test_settings() -> Settings:
    return Settings(
        ai_provider="huggingface",
        jwt_secret_key=TEST_JWT_SECRET,
        jwt_algorithm="HS256",
        access_token_expire_minutes=60,
        mongodb_uri="",
        mongodb_database="startupgen_ai",
        huggingface_api_key=TEST_HF_KEY,
        huggingface_model_id="Qwen/Qwen3.5-9B",
        huggingface_base_url="https://router.huggingface.co/v1",
        huggingface_timeout_seconds=15.0,
        huggingface_max_retries=1,
        huggingface_max_tokens=1024,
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
        "description": "AI grocery planning assistant that reduces household food waste.",
        "industry": "CleanTech",
        "target_location": "India",
        "target_customers": "Urban households",
        "initial_budget": 15000.0,
        "currency": "USD",
        "status": "draft",
        "created_at": now,
        "updated_at": now,
    }


def _project_response(project_doc: dict[str, Any]) -> ProjectResponse:
    return ProjectResponse(
        id=str(project_doc["_id"]),
        user_id=project_doc["user_id"],
        title=project_doc["title"],
        description=project_doc["description"],
        industry=project_doc["industry"],
        target_location=project_doc["target_location"],
        target_customers=project_doc["target_customers"],
        initial_budget=project_doc["initial_budget"],
        currency=project_doc["currency"],
        status=project_doc["status"],
        created_at=project_doc["created_at"],
        updated_at=project_doc["updated_at"],
    )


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


def _getter(users: FakeCollection, projects: FakeCollection, reports: FakeCollection):
    mapping = {"users": users, "projects": projects, "reports": reports}
    return lambda name: mapping[name]


def _mock_hf_response(content_dict: dict[str, Any]) -> MagicMock:
    resp = MagicMock(spec=httpx.Response)
    resp.status_code = 200
    resp.json.return_value = {
        "choices": [
            {
                "message": {
                    "content": f"<think>reasoning</think>```json\n{json.dumps(content_dict)}\n```"
                }
            }
        ]
    }
    return resp


# --- Schema & AI prompt integration tests ---


def test_validation_and_swot_schema_constraints() -> None:
    with pytest.raises(ValidationError):
        IdeaValidationContent.model_validate(_valid_validation_dict(validation_score=101))
    with pytest.raises(ValidationError):
        IdeaValidationContent.model_validate(_valid_validation_dict(score_limitations="   "))
    with pytest.raises(ValidationError):
        SwotAnalysisContent.model_validate(_valid_swot_dict(strengths=["   "]))


def test_ai_service_generates_validation_and_swot_structured_outputs() -> None:
    settings = _test_settings()
    proj = _project_response(_make_project(str(ObjectId())))

    mock_client = MagicMock()
    mock_client.post.side_effect = [
        _mock_hf_response(_valid_validation_dict()),
        _mock_hf_response(_valid_swot_dict()),
    ]
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False

    with (
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client", return_value=mock_cm),
    ):
        val_result, val_model = generate_idea_validation(proj)
        swot_result, swot_model = generate_swot_analysis(proj)

    assert val_model == "Qwen/Qwen3.5-9B"
    assert val_result.validation_score == 68
    assert swot_model == "Qwen/Qwen3.5-9B"
    assert len(swot_result.strategic_recommendations) == 2


# --- Endpoint persistence, reuse, refresh & isolation tests ---


def test_validation_generate_reuse_refresh_get_and_status_unchanged() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    first = IdeaValidationContent.model_validate(_valid_validation_dict(validation_score=62))
    second = IdeaValidationContent.model_validate(_valid_validation_dict(validation_score=77))

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.analysis_service.generate_idea_validation",
            side_effect=[
                (first, "Qwen/Qwen3.5-9B"),
                (second, "Qwen/Qwen3.5-9B"),
            ],
        ) as mock_ai,
    ):
        headers = _bearer(alice, settings)
        assert client.get(f"/api/v1/analysis/{project_id}/validate", headers=headers).status_code == 404
        assert mock_ai.call_count == 0

        # First POST creates and saves report (201)
        created = client.post(f"/api/v1/analysis/{project_id}/validate", headers=headers)
        assert created.status_code == 201
        assert created.json()["report_type"] == "idea_validation"
        assert created.json()["analysis"]["validation_score"] == 62
        assert mock_ai.call_count == 1

        # Second POST reuses existing report (200) without calling AI again
        reused = client.post(f"/api/v1/analysis/{project_id}/validate", headers=headers)
        assert reused.status_code == 200
        assert reused.json()["id"] == created.json()["id"]
        assert mock_ai.call_count == 1

        # GET retrieves saved report without calling AI
        fetched = client.get(f"/api/v1/analysis/{project_id}/validate", headers=headers)
        assert fetched.status_code == 200
        assert fetched.json()["id"] == created.json()["id"]
        assert mock_ai.call_count == 1

        # force_refresh=true regenerates and stores a new report (201)
        time.sleep(0.01)
        refreshed = client.post(
            f"/api/v1/analysis/{project_id}/validate?force_refresh=true",
            headers=headers,
        )
        assert refreshed.status_code == 201
        assert refreshed.json()["id"] != created.json()["id"]
        assert refreshed.json()["analysis"]["validation_score"] == 77
        assert mock_ai.call_count == 2
        assert len(reports.docs) == 2

        latest = client.get(f"/api/v1/analysis/{project_id}/validate", headers=headers)
        assert latest.status_code == 200
        assert latest.json()["id"] == refreshed.json()["id"]
        assert mock_ai.call_count == 2

    # Project status must remain unchanged
    assert projects.docs[0]["status"] == "draft"


def test_swot_generate_reuse_refresh_and_separate_report_types() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection(
        [
            {
                "_id": ObjectId(),
                "project_id": project_id,
                "user_id": str(alice["_id"]),
                "report_type": "idea_validation",
                "model_id": "Qwen/Qwen3.5-9B",
                "analysis": _valid_validation_dict(),
                "created_at": datetime.now(UTC),
                "updated_at": datetime.now(UTC),
            }
        ]
    )
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    swot_1 = SwotAnalysisContent.model_validate(_valid_swot_dict())
    swot_2 = SwotAnalysisContent.model_validate(
        _valid_swot_dict(threats=["Market crowding", "Rising acquisition costs"])
    )

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.analysis_service.generate_swot_analysis",
            side_effect=[
                (swot_1, "Qwen/Qwen3.5-9B"),
                (swot_2, "Qwen/Qwen3.5-9B"),
            ],
        ) as mock_ai,
    ):
        headers = _bearer(alice, settings)
        # Existing validation report must NOT interfere with SWOT GET
        assert client.get(f"/api/v1/analysis/{project_id}/swot", headers=headers).status_code == 404

        r1 = client.post(f"/api/v1/analysis/{project_id}/swot", headers=headers)
        assert r1.status_code == 201
        assert r1.json()["report_type"] == "swot_analysis"
        assert mock_ai.call_count == 1

        reused = client.post(f"/api/v1/analysis/{project_id}/swot", headers=headers)
        assert reused.status_code == 200
        assert reused.json()["id"] == r1.json()["id"]
        assert mock_ai.call_count == 1

        time.sleep(0.01)
        refreshed = client.post(
            f"/api/v1/analysis/{project_id}/swot?force_refresh=true",
            headers=headers,
        )
        assert refreshed.status_code == 201
        assert refreshed.json()["analysis"]["threats"] == [
            "Market crowding",
            "Rising acquisition costs",
        ]
        assert mock_ai.call_count == 2

        latest = client.get(f"/api/v1/analysis/{project_id}/swot", headers=headers)
        assert latest.status_code == 200
        assert latest.json()["id"] == refreshed.json()["id"]
        assert mock_ai.call_count == 2

    assert projects.docs[0]["status"] == "draft"


def test_validation_and_swot_enforce_ownership_and_auth() -> None:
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
        patch("app.services.analysis_service.generate_idea_validation") as mock_val,
        patch("app.services.analysis_service.generate_swot_analysis") as mock_swot,
    ):
        for other in (bob, admin):
            headers = _bearer(other, settings)
            for suffix in ("validate", "swot"):
                assert client.post(f"/api/v1/analysis/{project_id}/{suffix}", headers=headers).status_code == 404
                assert client.get(f"/api/v1/analysis/{project_id}/{suffix}", headers=headers).status_code == 404
        mock_val.assert_not_called()
        mock_swot.assert_not_called()

        # Invalid ObjectId & unauthenticated requests
        alice_headers = _bearer(alice, settings)
        for suffix in ("validate", "swot"):
            assert client.post(f"/api/v1/analysis/invalid-id/{suffix}", headers=alice_headers).status_code == 400
            assert client.get(f"/api/v1/analysis/invalid-id/{suffix}", headers=alice_headers).status_code == 400
            assert client.post(f"/api/v1/analysis/{project_id}/{suffix}").status_code == 401
            assert client.get(f"/api/v1/analysis/{project_id}/{suffix}").status_code == 401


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
def test_validation_and_swot_map_ai_errors_safely(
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
    getter = _getter(users, projects, reports)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.analysis_service.generate_idea_validation", side_effect=exc),
        patch("app.services.analysis_service.generate_swot_analysis", side_effect=exc),
    ):
        headers = _bearer(alice, settings)
        r_val = client.post(f"/api/v1/analysis/{project_id}/validate", headers=headers)
        r_swot = client.post(f"/api/v1/analysis/{project_id}/swot", headers=headers)

    assert r_val.status_code == expected_status
    assert r_swot.status_code == expected_status
    assert TEST_HF_KEY not in r_val.text
    assert TEST_HF_KEY not in r_swot.text
    assert len(reports.docs) == 0
    assert projects.docs[0]["status"] == "draft"


def test_validation_and_swot_return_503_when_database_unavailable() -> None:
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
            for suffix in ("validate", "swot"):
                rp = client.post(f"/api/v1/analysis/{project_id}/{suffix}", headers=headers)
                rg = client.get(f"/api/v1/analysis/{project_id}/{suffix}", headers=headers)
                assert rp.status_code == 503 and "secret@cluster" not in rp.text
                assert rg.status_code == 503 and "secret@cluster" not in rg.text


def test_openapi_includes_phase_7_and_existing_routes() -> None:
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
        "/api/v1/analysis/{project_id}/validate",
        "/api/v1/analysis/{project_id}/swot",
    ):
        assert expected in paths
