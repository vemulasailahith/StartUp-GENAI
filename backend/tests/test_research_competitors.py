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
from app.schemas.analysis import (
    CompetitorAnalysisAIOutput,
    MarketResearchAIOutput,
    SourceReference,
)
from app.schemas.auth import Role
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIMalformedResponseError,
    AIRateLimitError,
    AITimeoutError,
    AIUpstreamError,
)
from app.services.research_service import (
    ResearchAuthenticationError,
    ResearchConfigurationError,
    ResearchNoResultsError,
    ResearchRateLimitError,
    ResearchTimeoutError,
    ResearchUpstreamError,
    TavilyResearchService,
)

TEST_JWT_SECRET = "r" * 48
TEST_HF_KEY = "hf_test_phase8_token"
TEST_TAVILY_KEY = "tvly_test_phase8_secret_key"

SRC_1_URL = "https://example.com/cleantech-report"
SRC_2_URL = "https://example.org/grocery-app-competitors"


def _make_sources() -> list[SourceReference]:
    now = datetime.now(UTC)
    return [
        SourceReference(
            title="CleanTech Consumer Trends",
            url=SRC_1_URL,
            snippet="Consumers increasingly seek tools to cut household food waste.",
            retrieved_at=now,
            provider="tavily",
        ),
        SourceReference(
            title="Meal Planning Apps Overview",
            url=SRC_2_URL,
            snippet="Apps like RealPlanner offer pantry lists and recipe suggestions.",
            retrieved_at=now,
            provider="tavily",
        ),
    ]


def _valid_research_ai_dict(**overrides) -> dict[str, Any]:
    data = {
        "industry_overview": "Consumer CleanTech tools focused on food waste reduction.",
        "target_market_and_segments": ["Urban households", "Budget-conscious families"],
        "customer_personas": [
            {
                "name": "Busy Urban Parent",
                "description": "Manages weekly groceries for a household of four.",
                "pain_points": ["Expired produce", "Time-consuming meal planning"],
                "goals": ["Save money", "Reduce wasted food"],
            }
        ],
        "market_trends": ["Interest in household waste reduction tools"],
        "customer_needs": ["Quick pantry tracking", "Practical weekly shopping lists"],
        "market_opportunities": ["Simple mobile-first planning workflows"],
        "preliminary_demand_assessment": "Qualitative signals from retrieved snippets indicate consumer interest; primary validation still required.",
        "market_entry_recommendations": ["Launch a focused pilot with urban families"],
        "retrieved_facts": [
            "Retrieved source notes consumers seek tools to cut household food waste."
        ],
        "ai_interpretations": [
            "Low-friction onboarding may improve repeat weekly usage."
        ],
        "assumptions_and_limitations": [
            "No verified TAM/SAM statistics were retrieved."
        ],
        "cited_source_urls": [SRC_1_URL],
    }
    data.update(overrides)
    return data


def _valid_competitor_ai_dict(**overrides) -> dict[str, Any]:
    data = {
        "competitors": [
            {
                "name": "RealPlanner",
                "product_or_service": "Pantry list and recipe suggestion app.",
                "target_customers": "Home cooks and households",
                "main_features": ["Pantry lists", "Recipe suggestions"],
                "strengths": ["Clear utility mentioned in source"],
                "weaknesses": ["Not enough retrieved data on pricing or retention"],
                "source_urls": [SRC_2_URL],
            }
        ],
        "competitive_comparison": "Based only on retrieved snippets, RealPlanner addresses overlapping pantry planning workflows.",
        "differentiation_opportunities": ["Waste-reduction focus tailored to target location"],
        "recommendations": ["Conduct hands-on review of RealPlanner before final positioning"],
        "retrieved_facts": [
            "Source mentions RealPlanner offers pantry lists and recipe suggestions."
        ],
        "ai_interpretations": [
            "Opportunity may exist in localized grocery workflows."
        ],
        "assumptions_and_limitations": [
            "Analysis covers only competitors appearing in retrieved Tavily results."
        ],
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
        "tavily_api_key": TEST_TAVILY_KEY,
        "tavily_base_url": "https://api.tavily.com",
        "tavily_max_results": 5,
        "tavily_timeout_seconds": 15.0,
        "tavily_search_depth": "basic",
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

    def find_one(self, query: dict[str, Any], projection: dict[str, int] | None = None):
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                return dict(doc)
        return None

    def find(self, query: dict[str, Any], projection: dict[str, int] | None = None):
        matched = [
            dict(doc)
            for doc in self.docs
            if all(doc.get(k) == v for k, v in query.items())
        ]
        return FakeCursor(matched)


def _getter(users: FakeCollection, projects: FakeCollection, reports: FakeCollection):
    mapping = {"users": users, "projects": projects, "reports": reports}
    return lambda name: mapping[name]


# --- Tavily service tests ---


def test_tavily_rejects_missing_or_placeholder_key() -> None:
    service = TavilyResearchService()
    for bad_key in ("", "   ", "your-tavily-api-key", "tvly-xxx"):
        settings = _test_settings(tavily_api_key=bad_key)
        with patch("app.services.research_service.get_settings", return_value=settings):
            with pytest.raises(ResearchConfigurationError):
                service.search("cleantech market trends")


def test_tavily_search_deduplicates_filters_invalid_and_uses_bearer_header() -> None:
    settings = _test_settings()
    service = TavilyResearchService()
    mock_resp = MagicMock(spec=httpx.Response)
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "results": [
            {
                "title": "Valid Source",
                "url": f"{SRC_1_URL}/",
                "content": "Real snippet text.",
            },
            {
                "title": "Duplicate Source",
                "url": SRC_1_URL,
                "content": "Duplicate snippet.",
            },
            {
                "title": "Bad Scheme",
                "url": "javascript:alert(1)",
                "content": "Ignored.",
            },
            {
                "title": "Missing Content",
                "url": "https://example.com/empty",
                "content": "",
            },
        ]
    }
    mock_client = MagicMock()
    mock_client.post.return_value = mock_resp
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False

    with (
        patch("app.services.research_service.get_settings", return_value=settings),
        patch("app.services.research_service.httpx.Client", return_value=mock_cm),
    ):
        results = service.search("cleantech trends")

    assert len(results) == 1
    assert results[0].title == "Valid Source"
    assert results[0].provider == "tavily"
    call_kwargs = mock_client.post.call_args.kwargs
    assert call_kwargs["headers"]["Authorization"] == f"Bearer {TEST_TAVILY_KEY}"
    assert "api_key" not in call_kwargs["json"]


def test_tavily_maps_auth_rate_limit_timeout_and_empty_results() -> None:
    settings = _test_settings()
    service = TavilyResearchService()
    mock_client = MagicMock()
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_client
    mock_cm.__exit__.return_value = False

    with (
        patch("app.services.research_service.get_settings", return_value=settings),
        patch("app.services.research_service.httpx.Client", return_value=mock_cm),
    ):
        resp_401 = MagicMock(spec=httpx.Response, status_code=401)
        mock_client.post.return_value = resp_401
        with pytest.raises(ResearchAuthenticationError) as exc_info:
            service.search("q")
        assert TEST_TAVILY_KEY not in str(exc_info.value)

        resp_429 = MagicMock(spec=httpx.Response, status_code=429)
        mock_client.post.return_value = resp_429
        with pytest.raises(ResearchRateLimitError):
            service.search("q")

        resp_empty = MagicMock(spec=httpx.Response, status_code=200)
        resp_empty.json.return_value = {"results": []}
        mock_client.post.return_value = resp_empty
        with pytest.raises(ResearchNoResultsError):
            service.search("q")

        mock_client.post.side_effect = httpx.ReadTimeout("timeout")
        with pytest.raises(ResearchTimeoutError):
            service.search("q")


def test_source_reference_rejects_non_http_url() -> None:
    with pytest.raises(ValidationError):
        SourceReference(
            title="Bad",
            url="ftp://example.com/file",
            snippet="Not http.",
            retrieved_at=datetime.now(UTC),
        )


# --- Endpoint persistence, reuse, refresh & anti-fabrication tests ---


def test_market_research_generate_reuse_refresh_and_status_unchanged() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)
    sources = _make_sources()
    ai_out = MarketResearchAIOutput.model_validate(_valid_research_ai_dict())

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.analysis_service.fetch_market_research_sources",
            return_value=("CleanTech market query", sources),
        ) as mock_search,
        patch(
            "app.services.analysis_service.generate_market_research",
            return_value=(ai_out, "Qwen/Qwen3.5-9B"),
        ) as mock_ai,
    ):
        headers = _bearer(alice, settings)
        assert client.get(f"/api/v1/analysis/{project_id}/research", headers=headers).status_code == 404
        assert mock_search.call_count == 0 and mock_ai.call_count == 0

        r1 = client.post(f"/api/v1/analysis/{project_id}/research", headers=headers)
        assert r1.status_code == 201
        body = r1.json()
        assert body["report_type"] == "market_research"
        assert body["search_provider"] == "tavily"
        assert body["model_id"] == "Qwen/Qwen3.5-9B"
        assert len(body["analysis"]["sources"]) == 2
        assert body["analysis"]["retrieved_facts"]
        assert body["analysis"]["ai_interpretations"]
        assert mock_search.call_count == 1 and mock_ai.call_count == 1

        # Reuse without calling Tavily or AI
        reused = client.post(f"/api/v1/analysis/{project_id}/research", headers=headers)
        assert reused.status_code == 200
        assert reused.json()["id"] == body["id"]
        assert mock_search.call_count == 1 and mock_ai.call_count == 1

        # GET never calls Tavily or AI
        fetched = client.get(f"/api/v1/analysis/{project_id}/research", headers=headers)
        assert fetched.status_code == 200
        assert fetched.json()["id"] == body["id"]
        assert mock_search.call_count == 1 and mock_ai.call_count == 1

        # force_refresh triggers fresh retrieval + AI synthesis
        time.sleep(0.01)
        refreshed = client.post(
            f"/api/v1/analysis/{project_id}/research?force_refresh=true",
            headers=headers,
        )
        assert refreshed.status_code == 201
        assert refreshed.json()["id"] != body["id"]
        assert mock_search.call_count == 2 and mock_ai.call_count == 2

    assert projects.docs[0]["status"] == "draft"


def test_competitor_analysis_generate_reuse_and_rejects_fabricated_urls() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)
    sources = _make_sources()

    fabricated_comp = CompetitorAnalysisAIOutput.model_validate(
        _valid_competitor_ai_dict(
            competitors=[
                {
                    "name": "FakeCorp",
                    "product_or_service": "Imaginary app",
                    "target_customers": "Everyone",
                    "main_features": ["Magic"],
                    "strengths": ["None"],
                    "weaknesses": ["Doesn't exist"],
                    "source_urls": ["https://fabricated-source.invalid/fake"],
                }
            ]
        )
    )
    valid_comp = CompetitorAnalysisAIOutput.model_validate(_valid_competitor_ai_dict())

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.analysis_service.fetch_competitor_sources",
            return_value=("CleanTech competitors query", sources),
        ) as mock_search,
        patch(
            "app.services.analysis_service.generate_competitor_analysis",
            side_effect=[
                (fabricated_comp, "Qwen/Qwen3.5-9B"),
                (valid_comp, "Qwen/Qwen3.5-9B"),
            ],
        ) as mock_ai,
    ):
        headers = _bearer(alice, settings)
        bad = client.post(f"/api/v1/analysis/{project_id}/competitors", headers=headers)
        assert bad.status_code == 502
        assert "unverified" in bad.json()["detail"].lower()
        assert len(reports.docs) == 0  # Fabricated output must NOT be saved

        ok = client.post(f"/api/v1/analysis/{project_id}/competitors", headers=headers)
        assert ok.status_code == 201
        assert ok.json()["report_type"] == "competitor_analysis"
        assert ok.json()["analysis"]["competitors"][0]["name"] == "RealPlanner"
        assert len(ok.json()["analysis"]["sources"]) == 2
        assert len(reports.docs) == 1

        reused = client.post(f"/api/v1/analysis/{project_id}/competitors", headers=headers)
        assert reused.status_code == 200
        assert reused.json()["id"] == ok.json()["id"]
        assert mock_search.call_count == 2 and mock_ai.call_count == 2

    assert projects.docs[0]["status"] == "draft"


def test_market_research_rejects_fabricated_cited_urls() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    fabricated_research = MarketResearchAIOutput.model_validate(
        _valid_research_ai_dict(cited_source_urls=["https://hallucinated.example/report"])
    )

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.analysis_service.fetch_market_research_sources",
            return_value=("query", _make_sources()),
        ),
        patch(
            "app.services.analysis_service.generate_market_research",
            return_value=(fabricated_research, "Qwen/Qwen3.5-9B"),
        ),
    ):
        resp = client.post(
            f"/api/v1/analysis/{project_id}/research",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == 502
    assert len(reports.docs) == 0


def test_research_and_competitors_enforce_ownership_and_auth() -> None:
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
        patch("app.services.analysis_service.fetch_market_research_sources") as mock_rs,
        patch("app.services.analysis_service.fetch_competitor_sources") as mock_cs,
    ):
        for other in (bob, admin):
            headers = _bearer(other, settings)
            for suffix in ("research", "competitors"):
                assert client.post(f"/api/v1/analysis/{project_id}/{suffix}", headers=headers).status_code == 404
                assert client.get(f"/api/v1/analysis/{project_id}/{suffix}", headers=headers).status_code == 404
        mock_rs.assert_not_called()
        mock_cs.assert_not_called()

        alice_headers = _bearer(alice, settings)
        for suffix in ("research", "competitors"):
            assert client.post(f"/api/v1/analysis/invalid-id/{suffix}", headers=alice_headers).status_code == 400
            assert client.post(f"/api/v1/analysis/{project_id}/{suffix}").status_code == 401
            assert client.get(f"/api/v1/analysis/{project_id}/{suffix}").status_code == 401


@pytest.mark.parametrize(
    ("exc", "expected_status"),
    [
        (ResearchConfigurationError("External research service is not configured."), 503),
        (ResearchAuthenticationError("External research authentication failed."), 503),
        (ResearchRateLimitError("External research rate limit exceeded."), 429),
        (ResearchTimeoutError("External research request timed out."), 504),
        (ResearchUpstreamError("External research request failed."), 502),
        (ResearchNoResultsError("No grounded research sources were found."), 502),
    ],
)
def test_tavily_errors_prevent_ai_call_and_fake_research(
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
        patch("app.services.analysis_service.fetch_market_research_sources", side_effect=exc),
        patch("app.services.analysis_service.fetch_competitor_sources", side_effect=exc),
        patch("app.services.analysis_service.generate_market_research") as mock_ai_r,
        patch("app.services.analysis_service.generate_competitor_analysis") as mock_ai_c,
    ):
        headers = _bearer(alice, settings)
        r1 = client.post(f"/api/v1/analysis/{project_id}/research", headers=headers)
        r2 = client.post(f"/api/v1/analysis/{project_id}/competitors", headers=headers)

    assert r1.status_code == expected_status
    assert r2.status_code == expected_status
    assert TEST_TAVILY_KEY not in r1.text
    assert TEST_TAVILY_KEY not in r2.text
    mock_ai_r.assert_not_called()
    mock_ai_c.assert_not_called()
    assert len(reports.docs) == 0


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
def test_ai_errors_on_research_and_competitors(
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
        patch(
            "app.services.analysis_service.fetch_market_research_sources",
            return_value=("query", _make_sources()),
        ),
        patch(
            "app.services.analysis_service.fetch_competitor_sources",
            return_value=("query", _make_sources()),
        ),
        patch("app.services.analysis_service.generate_market_research", side_effect=exc),
        patch("app.services.analysis_service.generate_competitor_analysis", side_effect=exc),
    ):
        headers = _bearer(alice, settings)
        r1 = client.post(f"/api/v1/analysis/{project_id}/research", headers=headers)
        r2 = client.post(f"/api/v1/analysis/{project_id}/competitors", headers=headers)

    assert r1.status_code == expected_status
    assert r2.status_code == expected_status
    assert len(reports.docs) == 0


def test_research_and_competitors_return_503_on_database_failure() -> None:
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
            for suffix in ("research", "competitors"):
                rp = client.post(f"/api/v1/analysis/{project_id}/{suffix}", headers=headers)
                rg = client.get(f"/api/v1/analysis/{project_id}/{suffix}", headers=headers)
                assert rp.status_code == 503 and "secret@cluster" not in rp.text
                assert rg.status_code == 503 and "secret@cluster" not in rg.text


def test_openapi_includes_phase_8_and_existing_routes() -> None:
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
        "/api/v1/analysis/{project_id}/research",
        "/api/v1/analysis/{project_id}/competitors",
    ):
        assert expected in paths


def test_generate_market_research_uses_low_reasoning_and_expanded_token_budget() -> None:
    from app.schemas.project import ProjectResponse
    from app.services.ai_service import generate_market_research

    project = ProjectResponse(
        id=str(ObjectId()),
        user_id=str(ObjectId()),
        title="EcoBox",
        description="Reusable zero-waste packaging marketplace for local food businesses.",
        industry="CleanTech",
        target_location="Bengaluru, India",
        target_customers="Urban restaurants",
        initial_budget=150000.0,
        currency="INR",
        status="draft",
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )
    sources = _make_sources()
    valid_ai = MarketResearchAIOutput.model_validate(_valid_research_ai_dict())

    with patch(
        "app.services.ai_service.ai_service.generate_structured_json",
        return_value=(valid_ai, "openai/gpt-oss-20b"),
    ) as mock_gen:
        result, model_id = generate_market_research(project, sources)

    assert model_id == "openai/gpt-oss-20b"
    assert result.industry_overview == valid_ai.industry_overview
    _, kwargs = mock_gen.call_args
    assert kwargs["max_tokens"] == 3200
    assert kwargs["reasoning_effort"] == "low"
    assert kwargs["schema"] is MarketResearchAIOutput


def test_market_research_accepts_empty_optional_cited_urls_and_rejects_empty_required_lists() -> None:
    valid_without_citations = _valid_research_ai_dict(cited_source_urls=[])
    parsed = MarketResearchAIOutput.model_validate(valid_without_citations)
    assert parsed.cited_source_urls == []

    with pytest.raises(ValidationError):
        MarketResearchAIOutput.model_validate(_valid_research_ai_dict(market_trends=[]))

    with pytest.raises(ValidationError):
        MarketResearchAIOutput.model_validate(_valid_research_ai_dict(customer_personas=[]))


def test_generate_competitor_analysis_uses_low_reasoning_and_expanded_token_budget() -> None:
    from app.schemas.analysis import CompetitorAnalysisAIOutput
    from app.schemas.project import ProjectResponse
    from app.services.ai_service import generate_competitor_analysis

    project = ProjectResponse(
        id=str(ObjectId()),
        user_id=str(ObjectId()),
        title="PayLedger SMB",
        description="Automated GST invoicing and digital bookkeeping software for Indian small businesses.",
        industry="Accounting SaaS",
        target_location="India",
        target_customers="Small and medium businesses",
        initial_budget=300000.0,
        currency="INR",
        status="draft",
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )
    sources = _make_sources()
    valid_ai = CompetitorAnalysisAIOutput.model_validate(_valid_competitor_ai_dict())

    with patch(
        "app.services.ai_service.ai_service.generate_structured_json",
        return_value=(valid_ai, "openai/gpt-oss-20b"),
    ) as mock_gen:
        result, model_id = generate_competitor_analysis(project, sources)

    assert model_id == "openai/gpt-oss-20b"
    assert len(result.competitors) == 1
    _, kwargs = mock_gen.call_args
    assert kwargs["max_tokens"] == 3200
    assert kwargs["reasoning_effort"] == "low"
    assert kwargs["schema"] is CompetitorAnalysisAIOutput


def test_competitor_analysis_schema_rejects_empty_competitors_and_invalid_urls() -> None:
    with pytest.raises(ValidationError):
        CompetitorAnalysisAIOutput.model_validate(_valid_competitor_ai_dict(competitors=[]))

    bad_comp = _valid_competitor_ai_dict()
    bad_comp["competitors"][0]["source_urls"] = []
    with pytest.raises(ValidationError):
        CompetitorAnalysisAIOutput.model_validate(bad_comp)
