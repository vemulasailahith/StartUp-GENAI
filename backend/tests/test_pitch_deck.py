import copy
import time
from datetime import UTC, datetime
from typing import Any
from unittest.mock import patch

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
    REPORT_TYPE_COMPETITOR_ANALYSIS,
    REPORT_TYPE_IDEA_ANALYSIS,
    REPORT_TYPE_IDEA_VALIDATION,
    REPORT_TYPE_MARKET_RESEARCH,
    REPORT_TYPE_SWOT_ANALYSIS,
)
from app.schemas.auth import Role
from app.schemas.business_plan import REPORT_TYPE_BUSINESS_PLAN
from app.schemas.canvas import REPORT_TYPE_BUSINESS_MODEL_CANVAS
from app.schemas.finance import FINANCIAL_DISCLAIMER, REPORT_TYPE_FINANCIAL_PLAN
from app.schemas.pitch_deck import (
    REPORT_TYPE_PITCH_DECK,
    PitchDeckAIOutput,
    PitchDeckSlide,
)
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIMalformedResponseError,
    AIRateLimitError,
    AITimeoutError,
    AIUpstreamError,
)
from app.services.pitch_deck_service import PITCH_DECK_UPSTREAM_REPORT_TYPES

TEST_JWT_SECRET = "d" * 48
TEST_GROQ_KEY = "gsk_test_phase12_pitch_secret"


def _slide(num: int, title: str, headline: str | None = None) -> dict[str, Any]:
    return {
        "slide_number": num,
        "title": title,
        "headline": headline or f"{title} key takeaway",
        "bullet_points": [f"{title} point 1", f"{title} point 2"],
        "speaker_notes": f"Presenter notes for {title}.",
    }


def _valid_pitch_deck_dict(**overrides: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "title_and_overview": _slide(1, "EcoCart AI Overview"),
        "problem": _slide(2, "Problem"),
        "solution": _slide(3, "Solution"),
        "product_or_service": _slide(4, "Product"),
        "target_market_and_opportunity": _slide(5, "Target Market"),
        "competitor_analysis": _slide(6, "Competitors"),
        "business_model": _slide(7, "Business Model"),
        "financial_overview": _slide(8, "Financial Overview"),
        "growth_strategy": _slide(9, "Growth Strategy"),
        "investor_summary": _slide(10, "Investor Summary"),
        "research_findings": ["Retrieved source notes rising meal-planning interest."],
        "ai_suggestions": ["Run a 30-day metro pilot before scaling spend."],
        "assumptions_and_limitations": ["Paid conversion remains unvalidated."],
        "cited_source_urls": [],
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
        "initial_budget": 50000.0,
        "currency": "INR",
        "status": "draft",
        "created_at": now,
        "updated_at": now,
    }


def _make_all_upstream_reports(project_id: str, owner_id: str) -> list[dict[str, Any]]:
    now = datetime.now(UTC)
    shared_url = "https://example.org/research/meal-planning"
    comp_url = "https://example.org/competitors/sample-list"
    return [
        {
            "_id": ObjectId(),
            "project_id": project_id,
            "user_id": owner_id,
            "report_type": REPORT_TYPE_IDEA_ANALYSIS,
            "model_id": "openai/gpt-oss-20b",
            "analysis": {
                "executive_summary": "Strong waste-reduction concept.",
                "problem_statement": "Food waste hurts budgets.",
                "proposed_solution": "Pantry-aware planning.",
                "value_proposition": "Save time and cut waste.",
                "risks_and_challenges": ["Retention"],
            },
            "created_at": now,
            "updated_at": now,
        },
        {
            "_id": ObjectId(),
            "project_id": project_id,
            "user_id": owner_id,
            "report_type": REPORT_TYPE_IDEA_VALIDATION,
            "model_id": "openai/gpt-oss-20b",
            "analysis": {
                "problem_solution_fit": "Promising fit.",
                "feasibility_assessment": "MVP feasible.",
                "key_assumptions": ["Weekly pantry entry"],
                "actionable_recommendations": ["Interview 20 families"],
            },
            "created_at": now,
            "updated_at": now,
        },
        {
            "_id": ObjectId(),
            "project_id": project_id,
            "user_id": owner_id,
            "report_type": REPORT_TYPE_SWOT_ANALYSIS,
            "model_id": "openai/gpt-oss-20b",
            "analysis": {
                "strengths": ["Clear utility"],
                "weaknesses": ["Logging friction"],
                "opportunities": ["Rising grocery inflation"],
                "threats": ["Large delivery apps"],
                "strategic_recommendations": ["Expiry alerts"],
            },
            "created_at": now,
            "updated_at": now,
        },
        {
            "_id": ObjectId(),
            "project_id": project_id,
            "user_id": owner_id,
            "report_type": REPORT_TYPE_MARKET_RESEARCH,
            "model_id": "openai/gpt-oss-20b",
            "analysis": {
                "industry_overview": "Emerging kitchen utility market.",
                "target_market_and_segments": ["Urban households"],
                "market_trends": ["Sustainability"],
                "market_opportunities": ["Localized Indian recipes"],
                "preliminary_demand_assessment": "Moderate interest.",
                "market_entry_recommendations": ["Single metro launch"],
                "retrieved_facts": ["Interest in meal-planning apps is rising."],
                "assumptions_and_limitations": ["Unverified conversion rate."],
                "sources": [
                    {
                        "title": "Meal Planning Report",
                        "url": shared_url,
                        "snippet": "Urban adoption snippet.",
                        "retrieved_at": now.isoformat(),
                        "provider": "tavily",
                    }
                ],
            },
            "created_at": now,
            "updated_at": now,
        },
        {
            "_id": ObjectId(),
            "project_id": project_id,
            "user_id": owner_id,
            "report_type": REPORT_TYPE_COMPETITOR_ANALYSIS,
            "model_id": "openai/gpt-oss-20b",
            "analysis": {
                "competitors": [
                    {
                        "name": "SampleListApp",
                        "product_or_service": "Checklist app",
                        "strengths": ["Simple UI"],
                        "weaknesses": ["No expiry alerts"],
                    }
                ],
                "competitive_comparison": "Most lack pantry sync.",
                "differentiation_opportunities": ["Expiry reminders"],
                "retrieved_facts": ["SampleListApp focuses on lists."],
                "sources": [
                    {
                        "title": "Meal Planning Duplicate",
                        "url": shared_url + "/",
                        "snippet": "Duplicate URL.",
                        "retrieved_at": now.isoformat(),
                        "provider": "tavily",
                    },
                    {
                        "title": "Competitor Review",
                        "url": comp_url,
                        "snippet": "Feature comparison.",
                        "retrieved_at": now.isoformat(),
                        "provider": "tavily",
                    },
                ],
            },
            "created_at": now,
            "updated_at": now,
        },
        {
            "_id": ObjectId(),
            "project_id": project_id,
            "user_id": owner_id,
            "report_type": REPORT_TYPE_BUSINESS_MODEL_CANVAS,
            "model_id": "openai/gpt-oss-20b",
            "analysis": {
                "key_partners": ["Local grocers"],
                "key_activities": ["Engineering"],
                "key_resources": ["App"],
                "value_propositions": ["Cut waste"],
                "customer_relationships": ["Self-service"],
                "channels": ["App stores"],
                "customer_segments": ["Urban families"],
                "cost_structure": ["Cloud"],
                "revenue_streams": ["Freemium subscription"],
            },
            "created_at": now,
            "updated_at": now,
        },
        {
            "_id": ObjectId(),
            "project_id": project_id,
            "user_id": owner_id,
            "report_type": REPORT_TYPE_FINANCIAL_PLAN,
            "model_id": None,
            "analysis": {
                "currency": "INR",
                "inputs": {
                    "setup_costs": [{"name": "MVP", "category": "Tech", "amount": 10000.0}],
                    "monthly_fixed_expenses": [{"name": "Cloud", "category": "Infra", "amount": 5000.0}],
                    "variable_cost_per_unit": 20.0,
                    "selling_price": 50.0,
                    "expected_monthly_units": 100,
                    "initial_budget": 50000.0,
                    "initial_budget_source": "project",
                    "funding_amount": 5000.0,
                    "currency": "INR",
                },
                "calculations": {
                    "total_setup_costs": 10000.0,
                    "total_monthly_fixed_expenses": 5000.0,
                    "total_variable_expenses": 2000.0,
                    "monthly_revenue": 5000.0,
                    "monthly_total_expenses": 7000.0,
                    "monthly_profit_or_loss": -2000.0,
                    "profit_margin_percent": -40.0,
                    "contribution_margin_per_unit": 30.0,
                    "break_even_achievable": True,
                    "break_even_units": 167,
                    "break_even_revenue": 8350.0,
                    "break_even_note": "Break-even requires 167 units/month.",
                    "total_available_capital": 55000.0,
                    "budget_remaining_after_setup": 45000.0,
                    "budget_shortfall": 0.0,
                },
                "scenarios": [
                    {
                        "name": "medium",
                        "volume_multiplier": 1.0,
                        "assumptions": "100% expected units.",
                        "units_sold": 100,
                        "monthly_revenue": 5000.0,
                        "total_variable_expenses": 2000.0,
                        "monthly_total_expenses": 7000.0,
                        "monthly_profit_or_loss": -2000.0,
                        "profit_margin_percent": -40.0,
                    }
                ],
                "disclaimer": FINANCIAL_DISCLAIMER,
            },
            "created_at": now,
            "updated_at": now,
        },
        {
            "_id": ObjectId(),
            "project_id": project_id,
            "user_id": owner_id,
            "report_type": REPORT_TYPE_BUSINESS_PLAN,
            "model_id": "openai/gpt-oss-20b",
            "analysis": {
                "sections": {
                    "executive_summary": "Compact BP executive summary.",
                    "target_market": "Urban dual-income families.",
                    "marketing_and_sales_strategy": "Community-led freemium growth.",
                    "operations_plan": "Lean cloud-hosted MVP.",
                    "future_growth_opportunities": ["Delivery API integrations"],
                }
            },
            "created_at": now,
            "updated_at": now,
        },
    ]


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
        self.docs: list[dict[str, Any]] = [copy.deepcopy(d) for d in (docs or [])]

    def insert_one(self, doc: dict[str, Any]) -> FakeInsertResult:
        oid = doc.get("_id") or ObjectId()
        stored = copy.deepcopy(doc)
        stored["_id"] = oid
        self.docs.append(stored)
        return FakeInsertResult(oid)

    def find_one(self, query: dict[str, Any], projection=None):
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                return copy.deepcopy(doc)
        return None

    def find(self, query: dict[str, Any], projection=None):
        matched = [
            copy.deepcopy(doc)
            for doc in self.docs
            if all(doc.get(k) == v for k, v in query.items())
        ]
        return FakeCursor(matched)


def _getter(users: FakeCollection, projects: FakeCollection, reports: FakeCollection):
    mapping = {"users": users, "projects": projects, "reports": reports}
    return lambda name: mapping[name]


def test_pitch_deck_schema_validation_for_all_ten_slides() -> None:
    deck = PitchDeckAIOutput.model_validate(
        _valid_pitch_deck_dict(
            problem=_slide(2, "  Problem  ", "  Trimmed headline  "),
            ai_suggestions=["  Pilot first  ", "   "],
        )
    )
    assert deck.problem.title == "Problem"
    assert deck.problem.headline == "Trimmed headline"
    assert deck.ai_suggestions == ["Pilot first"]
    assert deck.title_and_overview.slide_number == 1
    assert deck.investor_summary.slide_number == 10

    with pytest.raises(ValidationError):
        PitchDeckSlide.model_validate(
            {
                "slide_number": 11,
                "title": "Bad",
                "headline": "Out of range",
                "bullet_points": ["ok"],
                "speaker_notes": "notes",
            }
        )
    with pytest.raises(ValidationError):
        PitchDeckAIOutput.model_validate(
            _valid_pitch_deck_dict(
                financial_overview={
                    "slide_number": 8,
                    "title": "Financials",
                    "headline": "Empty bullets",
                    "bullet_points": ["   "],
                    "speaker_notes": "notes",
                }
            )
        )


def test_pitch_deck_with_all_eight_upstream_reports_preserves_financials_and_sources() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    upstream_docs = _make_all_upstream_reports(project_id, str(alice["_id"]))
    financial_doc = next(
        d for d in upstream_docs if d["report_type"] == REPORT_TYPE_FINANCIAL_PLAN
    )
    original_fin = copy.deepcopy(financial_doc)

    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection(upstream_docs)
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    ai_deck = PitchDeckAIOutput.model_validate(
        _valid_pitch_deck_dict(
            cited_source_urls=[
                "https://example.org/research/meal-planning",
                "https://example.org/competitors/sample-list/",
            ]
        )
    )
    captured: dict[str, Any] = {}

    def _fake_generate(**kwargs):
        captured.update(kwargs)
        return ai_deck, "openai/gpt-oss-20b"

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.pitch_deck_service.generate_pitch_deck",
            side_effect=_fake_generate,
        ),
    ):
        resp = client.post(
            f"/api/v1/pitch-deck/{project_id}",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == 201
    body = resp.json()
    assert body["report_type"] == REPORT_TYPE_PITCH_DECK
    assert body["model_id"] == "openai/gpt-oss-20b"
    assert set(body["source_reports_used"]) == set(PITCH_DECK_UPSTREAM_REPORT_TYPES)
    assert body["missing_source_reports"] == []
    assert len(body["research_sources"]) == 2
    assert body["financial_snapshot"]["source_report_id"] == str(financial_doc["_id"])
    assert body["financial_snapshot"]["calculations"] == original_fin["analysis"]["calculations"]
    assert body["financial_snapshot"]["inputs"] == original_fin["analysis"]["inputs"]
    assert "business_plan" in captured["upstream_context"]
    assert captured["upstream_context"]["business_plan"]["executive_summary"] == "Compact BP executive summary."
    # Original project and financial report untouched
    assert projects.docs[0]["status"] == "draft"
    stored_fin = next(d for d in reports.docs if d["report_type"] == REPORT_TYPE_FINANCIAL_PLAN)
    assert stored_fin == original_fin


def test_pitch_deck_with_no_upstream_reports() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    ai_deck = PitchDeckAIOutput.model_validate(_valid_pitch_deck_dict())
    captured: dict[str, Any] = {}

    def _fake_generate(**kwargs):
        captured.update(kwargs)
        return ai_deck, "openai/gpt-oss-20b"

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.pitch_deck_service.generate_pitch_deck",
            side_effect=_fake_generate,
        ),
    ):
        resp = client.post(
            f"/api/v1/pitch-deck/{project_id}",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == 201
    body = resp.json()
    assert body["financial_snapshot"] is None
    assert body["research_sources"] == []
    assert body["source_reports_used"] == []
    assert set(body["missing_source_reports"]) == set(PITCH_DECK_UPSTREAM_REPORT_TYPES)
    assert "NOT PROVIDED" in captured["upstream_context"]["financial_plan"]


@pytest.mark.parametrize("with_sources", [True, False])
def test_pitch_deck_rejects_unverified_cited_urls(with_sources: bool) -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    initial = (
        _make_all_upstream_reports(project_id, str(alice["_id"])) if with_sources else []
    )
    initial_count = len(initial)
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection(initial)
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    hallucinated = PitchDeckAIOutput.model_validate(
        _valid_pitch_deck_dict(
            cited_source_urls=["https://fabricated.example.org/fake-stat"]
        )
    )

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.pitch_deck_service.generate_pitch_deck",
            return_value=(hallucinated, "openai/gpt-oss-20b"),
        ),
    ):
        resp = client.post(
            f"/api/v1/pitch-deck/{project_id}",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == 502
    assert "unverified" in resp.json()["detail"].lower()
    assert len(reports.docs) == initial_count


def test_pitch_deck_reuse_force_refresh_and_get_without_ai() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    d1 = PitchDeckAIOutput.model_validate(
        _valid_pitch_deck_dict(title_and_overview=_slide(1, "Deck V1"))
    )
    d2 = PitchDeckAIOutput.model_validate(
        _valid_pitch_deck_dict(title_and_overview=_slide(1, "Deck V2"))
    )

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.pitch_deck_service.generate_pitch_deck",
            side_effect=[
                (d1, "openai/gpt-oss-20b"),
                (d2, "openai/gpt-oss-20b"),
            ],
        ) as mock_ai,
    ):
        headers = _bearer(alice, settings)
        assert client.get(f"/api/v1/pitch-deck/{project_id}", headers=headers).status_code == 404
        assert mock_ai.call_count == 0

        created = client.post(f"/api/v1/pitch-deck/{project_id}", headers=headers)
        assert created.status_code == 201
        assert created.json()["deck"]["title_and_overview"]["title"] == "Deck V1"
        assert mock_ai.call_count == 1

        reused = client.post(f"/api/v1/pitch-deck/{project_id}", headers=headers)
        assert reused.status_code == 200
        assert reused.json()["id"] == created.json()["id"]
        assert mock_ai.call_count == 1

        fetched = client.get(f"/api/v1/pitch-deck/{project_id}", headers=headers)
        assert fetched.status_code == 200
        assert fetched.json()["id"] == created.json()["id"]
        assert mock_ai.call_count == 1

        time.sleep(0.01)
        refreshed = client.post(
            f"/api/v1/pitch-deck/{project_id}?force_refresh=true",
            headers=headers,
        )
        assert refreshed.status_code == 201
        assert refreshed.json()["id"] != created.json()["id"]
        assert refreshed.json()["deck"]["title_and_overview"]["title"] == "Deck V2"
        assert mock_ai.call_count == 2


def test_pitch_deck_enforces_ownership_for_users_and_admins() -> None:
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
        patch("app.services.pitch_deck_service.generate_pitch_deck") as mock_ai,
    ):
        for other in (bob, admin):
            headers = _bearer(other, settings)
            assert client.post(f"/api/v1/pitch-deck/{project_id}", headers=headers).status_code == 404
            assert client.get(f"/api/v1/pitch-deck/{project_id}", headers=headers).status_code == 404
        mock_ai.assert_not_called()

        assert client.post("/api/v1/pitch-deck/bad-id", headers=_bearer(alice, settings)).status_code == 400
        assert client.post(f"/api/v1/pitch-deck/{project_id}").status_code == 401
        assert client.get(f"/api/v1/pitch-deck/{project_id}").status_code == 401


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
def test_pitch_deck_maps_ai_errors_safely(exc: Exception, expected_status: int) -> None:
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
            "app.services.pitch_deck_service.generate_pitch_deck",
            side_effect=exc,
        ),
    ):
        resp = client.post(
            f"/api/v1/pitch-deck/{project_id}",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == expected_status
    assert TEST_GROQ_KEY not in resp.text
    assert len(reports.docs) == 0


def test_pitch_deck_returns_503_when_database_unavailable() -> None:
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
            assert client.post(f"/api/v1/pitch-deck/{project_id}", headers=headers).status_code == 503
            assert client.get(f"/api/v1/pitch-deck/{project_id}", headers=headers).status_code == 503


def test_openapi_includes_pitch_deck_route() -> None:
    client = TestClient(create_app())
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    assert set(openapi.json()["paths"]["/api/v1/pitch-deck/{project_id}"].keys()) >= {
        "post",
        "get",
    }
