import copy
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
    REPORT_TYPE_COMPETITOR_ANALYSIS,
    REPORT_TYPE_IDEA_ANALYSIS,
    REPORT_TYPE_IDEA_VALIDATION,
    REPORT_TYPE_MARKET_RESEARCH,
    REPORT_TYPE_SWOT_ANALYSIS,
)
from app.schemas.auth import Role
from app.schemas.business_plan import (
    REPORT_TYPE_BUSINESS_PLAN,
    BusinessPlanAIOutput,
)
from app.schemas.canvas import REPORT_TYPE_BUSINESS_MODEL_CANVAS
from app.schemas.finance import FINANCIAL_DISCLAIMER, REPORT_TYPE_FINANCIAL_PLAN
from app.schemas.project import ProjectResponse
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIMalformedResponseError,
    AIRateLimitError,
    AITimeoutError,
    AIUpstreamError,
    build_business_plan_prompts,
    generate_business_plan,
)
from app.services.business_plan_service import UPSTREAM_REPORT_TYPES

TEST_JWT_SECRET = "p" * 48
TEST_GROQ_KEY = "gsk_test_phase11_secret"


def _valid_business_plan_output(**overrides) -> dict[str, Any]:
    data = {
        "executive_summary": "EcoCart AI helps urban households cut food waste through smart meal and grocery planning.",
        "problem_statement": "Households lose money and produce avoidable waste due to unplanned grocery shopping.",
        "proposed_solution": "An AI-assisted planning app that aligns pantry items with weekly meal plans.",
        "product_service_description": "Mobile/web app with pantry tracking, recipe matching, and grocery lists.",
        "target_market": "Urban dual-income households and budget-conscious families in India.",
        "market_and_competitor_analysis": "Retrieved sources show growing meal-planning interest; direct comparisons remain preliminary.",
        "marketing_and_sales_strategy": "Content marketing, community partnerships, and freemium onboarding.",
        "business_model": "Freemium subscription hypothesis supplemented by optional affiliate referrals.",
        "operations_plan": "Lean cloud-hosted MVP operated by a small product and engineering team.",
        "financial_estimates_narrative": "Based strictly on the saved deterministic financial plan snapshot.",
        "risks_and_challenges": ["User retention after initial signup", "Data entry friction for pantry items"],
        "future_growth_opportunities": ["Grocery delivery API integrations", "Family shared pantry plans"],
        "research_findings": ["Retrieved articles note rising adoption of digital meal-planning tools."],
        "ai_suggestions": ["Validate willingness to pay with a 30-day pilot before scaling marketing."],
        "assumptions_and_limitations": ["Demand and conversion estimates are unproven hypotheses."],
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


def _make_upstream_reports(project_id: str, owner_id: str) -> list[dict[str, Any]]:
    now = datetime.now(UTC)
    shared_url = "https://example.com/research/meal-planning"
    comp_url = "https://example.com/competitors/app-review"

    return [
        {
            "_id": ObjectId(),
            "project_id": project_id,
            "user_id": owner_id,
            "report_type": REPORT_TYPE_IDEA_ANALYSIS,
            "model_id": "openai/gpt-oss-20b",
            "analysis": {
                "executive_summary": "Strong waste-reduction value prop.",
                "problem_statement": "Food waste hurts budgets.",
                "proposed_solution": "Smart pantry-aware planning.",
                "value_proposition": "Save time and reduce waste.",
                "risks_and_challenges": ["Retention risk"],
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
                "problem_solution_fit": "Promising fit for busy families.",
                "feasibility_assessment": "Technically feasible MVP.",
                "key_assumptions": ["Users log groceries weekly"],
                "actionable_recommendations": ["Interview 20 households"],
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
                "weaknesses": ["Manual logging friction"],
                "opportunities": ["Rising food prices"],
                "threats": ["Big grocery apps"],
                "strategic_recommendations": ["Automate receipt scanning"],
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
            "search_provider": "tavily",
            "search_query": "india meal planning apps",
            "analysis": {
                "industry_overview": "Growing digital kitchen utility market.",
                "target_market_and_segments": ["Urban households"],
                "market_trends": ["Sustainability awareness"],
                "market_opportunities": ["Localized Indian recipes"],
                "preliminary_demand_assessment": "Moderate emerging demand.",
                "market_entry_recommendations": ["Start in one metro city"],
                "retrieved_facts": ["Meal-planning app interest is rising."],
                "assumptions_and_limitations": ["No verified paid conversion rate yet."],
                "sources": [
                    {
                        "title": "Meal Planning Report",
                        "url": shared_url,
                        "snippet": "Urban adoption overview.",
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
            "search_provider": "tavily",
            "search_query": "grocery planner competitors",
            "analysis": {
                "competitors": [
                    {
                        "name": "ExamplePlanner",
                        "product_or_service": "Weekly meal list app",
                        "strengths": ["Simple UI"],
                        "weaknesses": ["No pantry sync"],
                    }
                ],
                "competitive_comparison": "Most tools lack local pantry intelligence.",
                "differentiation_opportunities": ["Localized pantry tracking"],
                "retrieved_facts": ["ExamplePlanner focuses on list sharing."],
                "sources": [
                    {
                        "title": "Meal Planning Report Duplicate",
                        "url": shared_url + "/",
                        "snippet": "Duplicate trailing-slash URL.",
                        "retrieved_at": now.isoformat(),
                        "provider": "tavily",
                    },
                    {
                        "title": "App Review",
                        "url": comp_url,
                        "snippet": "Feature breakdown.",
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
                "key_activities": ["Product engineering"],
                "key_resources": ["Planning engine"],
                "value_propositions": ["Cut household waste"],
                "customer_relationships": ["Self-service app"],
                "channels": ["App stores"],
                "customer_segments": ["Urban families"],
                "cost_structure": ["Cloud hosting"],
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
                    "setup_costs": [{"name": "MVP build", "category": "Tech", "amount": 10000.0}],
                    "monthly_fixed_expenses": [{"name": "Hosting", "category": "Cloud", "amount": 5000.0}],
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
                    "break_even_note": "Break-even requires selling 167 units per month.",
                    "total_available_capital": 55000.0,
                    "budget_remaining_after_setup": 45000.0,
                    "budget_shortfall": 0.0,
                },
                "scenarios": [
                    {
                        "name": "low",
                        "volume_multiplier": 0.7,
                        "assumptions": "70% of expected units.",
                        "units_sold": 70,
                        "monthly_revenue": 3500.0,
                        "total_variable_expenses": 1400.0,
                        "monthly_total_expenses": 6400.0,
                        "monthly_profit_or_loss": -2900.0,
                        "profit_margin_percent": -82.86,
                    },
                    {
                        "name": "medium",
                        "volume_multiplier": 1.0,
                        "assumptions": "100% of expected units.",
                        "units_sold": 100,
                        "monthly_revenue": 5000.0,
                        "total_variable_expenses": 2000.0,
                        "monthly_total_expenses": 7000.0,
                        "monthly_profit_or_loss": -2000.0,
                        "profit_margin_percent": -40.0,
                    },
                    {
                        "name": "high",
                        "volume_multiplier": 1.3,
                        "assumptions": "130% of expected units.",
                        "units_sold": 130,
                        "monthly_revenue": 6500.0,
                        "total_variable_expenses": 2600.0,
                        "monthly_total_expenses": 7600.0,
                        "monthly_profit_or_loss": -1100.0,
                        "profit_margin_percent": -16.92,
                    },
                ],
                "disclaimer": FINANCIAL_DISCLAIMER,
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


def test_business_plan_schema_validation_and_trimming() -> None:
    parsed = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(
            executive_summary="  Trimmed summary  ",
            risks_and_challenges=["  Risk A  ", "   "],
        )
    )
    assert parsed.executive_summary == "Trimmed summary"
    assert parsed.risks_and_challenges == ["Risk A"]

    with pytest.raises(ValidationError):
        BusinessPlanAIOutput.model_validate(
            _valid_business_plan_output(executive_summary="   ")
        )
    with pytest.raises(ValidationError):
        BusinessPlanAIOutput.model_validate(
            _valid_business_plan_output(risks_and_challenges=[])
        )
    with pytest.raises(ValidationError):
        BusinessPlanAIOutput.model_validate(
            _valid_business_plan_output(ai_suggestions=["   "])
        )


def test_ai_service_generates_business_plan_with_groq() -> None:
    settings = _test_settings()
    proj_doc = _make_project(str(ObjectId()))
    project = ProjectResponse(
        id=str(proj_doc["_id"]),
        **{k: v for k, v in proj_doc.items() if k != "_id"},
    )
    mock_resp = MagicMock(spec=httpx.Response)
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "choices": [{"message": {"content": json.dumps(_valid_business_plan_output())}}]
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
        plan, model_id = generate_business_plan(
            project=project,
            upstream_context={"financial_plan": "NOT PROVIDED"},
            available_sources=[],
            missing_reports=list(UPSTREAM_REPORT_TYPES),
        )

    assert model_id == "openai/gpt-oss-20b"
    assert plan.executive_summary.startswith("EcoCart AI")
    assert plan.cited_source_urls == []


def test_business_plan_with_all_upstream_reports_preserves_sources_and_financial_snapshot() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    upstream_docs = _make_upstream_reports(project_id, str(alice["_id"]))
    financial_doc = next(
        d for d in upstream_docs if d["report_type"] == REPORT_TYPE_FINANCIAL_PLAN
    )
    original_financial_copy = copy.deepcopy(financial_doc)

    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection(upstream_docs)
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    ai_out = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(
            financial_estimates_narrative="AI narrative claims revenue is 999999 (must not override snapshot).",
            cited_source_urls=[
                "https://example.com/research/meal-planning",
                "https://example.com/competitors/app-review/",
            ],
        )
    )

    captured_kwargs: dict[str, Any] = {}

    def _fake_generate(**kwargs):
        captured_kwargs.update(kwargs)
        return ai_out, "openai/gpt-oss-20b"

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.business_plan_service.generate_business_plan",
            side_effect=_fake_generate,
        ),
    ):
        resp = client.post(
            f"/api/v1/business-plan/{project_id}",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == 201
    body = resp.json()
    assert body["report_type"] == REPORT_TYPE_BUSINESS_PLAN
    assert body["model_id"] == "openai/gpt-oss-20b"
    assert set(body["source_reports_used"]) == set(UPSTREAM_REPORT_TYPES)
    assert body["missing_source_reports"] == []
    # Deduplicated across market_research and competitor_analysis
    assert len(body["research_sources"]) == 2
    assert {s["url"].rstrip("/") for s in body["research_sources"]} == {
        "https://example.com/research/meal-planning",
        "https://example.com/competitors/app-review",
    }
    # Financial snapshot copied verbatim from MongoDB Phase 10 report
    fin_snap = body["financial_snapshot"]
    assert fin_snap is not None
    assert fin_snap["source_report_id"] == str(financial_doc["_id"])
    assert fin_snap["currency"] == "INR"
    assert fin_snap["calculations"] == original_financial_copy["analysis"]["calculations"]
    assert fin_snap["inputs"] == original_financial_copy["analysis"]["inputs"]
    assert fin_snap["scenarios"] == original_financial_copy["analysis"]["scenarios"]
    assert fin_snap["disclaimer"] == FINANCIAL_DISCLAIMER
    # Compact prompt omits redundant Mongo metadata
    sys_p, user_p = build_business_plan_prompts(
        project=captured_kwargs["project"],
        upstream_context=captured_kwargs["upstream_context"],
        available_sources=captured_kwargs["available_sources"],
        missing_reports=captured_kwargs["missing_reports"],
    )
    assert "_id" not in user_p
    assert "created_at" not in user_p
    assert "updated_at" not in user_p
    assert "search_query" not in user_p
    assert "NOT PROVIDED" not in user_p
    assert "cited_source_urls" in sys_p
    # Original project and financial report untouched
    assert projects.docs[0]["status"] == "draft"
    assert projects.docs[0]["initial_budget"] == 50000.0
    stored_fin = next(
        d for d in reports.docs if d["report_type"] == REPORT_TYPE_FINANCIAL_PLAN
    )
    assert stored_fin == original_financial_copy


def test_business_plan_with_no_prior_reports() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    ai_out = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(
            financial_estimates_narrative="Financial estimates have not yet been calculated.",
            research_findings=[],
            cited_source_urls=[],
        )
    )
    captured: dict[str, Any] = {}

    def _fake_generate(**kwargs):
        captured.update(kwargs)
        return ai_out, "openai/gpt-oss-20b"

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.business_plan_service.generate_business_plan",
            side_effect=_fake_generate,
        ),
    ):
        resp = client.post(
            f"/api/v1/business-plan/{project_id}",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == 201
    body = resp.json()
    assert body["financial_snapshot"] is None
    assert body["research_sources"] == []
    assert body["source_reports_used"] == []
    assert body["missing_source_reports"] == list(UPSTREAM_REPORT_TYPES)
    assert "NOT PROVIDED" in captured["upstream_context"]["financial_plan"]
    assert captured["available_sources"] == []


def test_business_plan_with_partial_upstream_reports() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    all_docs = _make_upstream_reports(project_id, str(alice["_id"]))
    partial_docs = [
        d
        for d in all_docs
        if d["report_type"] in {REPORT_TYPE_BUSINESS_MODEL_CANVAS, REPORT_TYPE_FINANCIAL_PLAN}
    ]
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection(partial_docs)
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    ai_out = BusinessPlanAIOutput.model_validate(_valid_business_plan_output())

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.business_plan_service.generate_business_plan",
            return_value=(ai_out, "openai/gpt-oss-20b"),
        ),
    ):
        resp = client.post(
            f"/api/v1/business-plan/{project_id}",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == 201
    body = resp.json()
    assert set(body["source_reports_used"]) == {
        REPORT_TYPE_BUSINESS_MODEL_CANVAS,
        REPORT_TYPE_FINANCIAL_PLAN,
    }
    assert REPORT_TYPE_MARKET_RESEARCH in body["missing_source_reports"]
    assert REPORT_TYPE_COMPETITOR_ANALYSIS in body["missing_source_reports"]
    assert body["financial_snapshot"] is not None
    assert body["research_sources"] == []


@pytest.mark.parametrize("with_sources", [True, False])
def test_business_plan_rejects_unverified_cited_urls(with_sources: bool) -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    initial_reports = (
        _make_upstream_reports(project_id, str(alice["_id"])) if with_sources else []
    )
    initial_count = len(initial_reports)
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection(initial_reports)
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    hallucinated = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(
            cited_source_urls=["https://fabricated.example.com/fake-report"]
        )
    )

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.business_plan_service.generate_business_plan",
            return_value=(hallucinated, "openai/gpt-oss-20b"),
        ),
    ):
        resp = client.post(
            f"/api/v1/business-plan/{project_id}",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == 502
    assert "unverified" in resp.json()["detail"].lower()
    assert len(reports.docs) == initial_count


def test_business_plan_reuse_force_refresh_and_get_without_ai() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    plan_1 = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(executive_summary="First business plan.")
    )
    plan_2 = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(executive_summary="Refreshed business plan.")
    )

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.business_plan_service.generate_business_plan",
            side_effect=[
                (plan_1, "openai/gpt-oss-20b"),
                (plan_2, "openai/gpt-oss-20b"),
            ],
        ) as mock_ai,
    ):
        headers = _bearer(alice, settings)
        assert client.get(f"/api/v1/business-plan/{project_id}", headers=headers).status_code == 404
        assert mock_ai.call_count == 0

        created = client.post(f"/api/v1/business-plan/{project_id}", headers=headers)
        assert created.status_code == 201
        assert created.json()["sections"]["executive_summary"] == "First business plan."
        assert mock_ai.call_count == 1

        # Simulate a new upstream report arriving after business plan creation
        time.sleep(0.01)
        newer_upstream = _make_upstream_reports(project_id, str(alice["_id"]))[-1]
        reports.insert_one(newer_upstream)

        # Without force_refresh, existing saved plan must be reused
        reused = client.post(f"/api/v1/business-plan/{project_id}", headers=headers)
        assert reused.status_code == 200
        assert reused.json()["id"] == created.json()["id"]
        assert reused.json()["financial_snapshot"] is None
        assert mock_ai.call_count == 1

        # GET never calls AI
        fetched = client.get(f"/api/v1/business-plan/{project_id}", headers=headers)
        assert fetched.status_code == 200
        assert fetched.json()["id"] == created.json()["id"]
        assert mock_ai.call_count == 1

        # force_refresh=true picks up the newer upstream financial report
        time.sleep(0.01)
        refreshed = client.post(
            f"/api/v1/business-plan/{project_id}?force_refresh=true",
            headers=headers,
        )
        assert refreshed.status_code == 201
        assert refreshed.json()["id"] != created.json()["id"]
        assert refreshed.json()["sections"]["executive_summary"] == "Refreshed business plan."
        assert refreshed.json()["financial_snapshot"] is not None
        assert mock_ai.call_count == 2

    assert projects.docs[0]["status"] == "draft"


def test_business_plan_enforces_ownership_auth_and_valid_ids() -> None:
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
        patch("app.services.business_plan_service.generate_business_plan") as mock_ai,
    ):
        for other in (bob, admin):
            headers = _bearer(other, settings)
            assert client.post(f"/api/v1/business-plan/{project_id}", headers=headers).status_code == 404
            assert client.get(f"/api/v1/business-plan/{project_id}", headers=headers).status_code == 404
        mock_ai.assert_not_called()

        assert client.post("/api/v1/business-plan/bad-id", headers=_bearer(alice, settings)).status_code == 400
        assert client.post(f"/api/v1/business-plan/{project_id}").status_code == 401
        assert client.get(f"/api/v1/business-plan/{project_id}").status_code == 401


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
def test_business_plan_maps_ai_errors_safely(exc: Exception, expected_status: int) -> None:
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
            "app.services.business_plan_service.generate_business_plan",
            side_effect=exc,
        ),
    ):
        resp = client.post(
            f"/api/v1/business-plan/{project_id}",
            headers=_bearer(alice, settings),
        )

    assert resp.status_code == expected_status
    assert TEST_GROQ_KEY not in resp.text
    assert len(reports.docs) == 0


def test_business_plan_returns_503_when_database_unavailable() -> None:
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
            assert client.post(f"/api/v1/business-plan/{project_id}", headers=headers).status_code == 503
            assert client.get(f"/api/v1/business-plan/{project_id}", headers=headers).status_code == 503


def test_openapi_includes_business_plan_route() -> None:
    client = TestClient(create_app())
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    assert "/api/v1/business-plan/{project_id}" in openapi.json()["paths"]


def test_generate_business_plan_sets_low_reasoning_and_4000_tokens() -> None:
    project_dict = _make_project(str(ObjectId()))
    project = ProjectResponse(
        id=str(project_dict["_id"]),
        user_id=project_dict["user_id"],
        title=project_dict["title"],
        description=project_dict["description"],
        industry=project_dict["industry"],
        target_location=project_dict["target_location"],
        target_customers=project_dict["target_customers"],
        initial_budget=project_dict["initial_budget"],
        currency=project_dict["currency"],
        status=project_dict["status"],
        created_at=project_dict["created_at"],
        updated_at=project_dict["updated_at"],
    )
    with patch("app.services.ai_service.ai_service.generate_structured_json") as mock_gen:
        mock_gen.return_value = (
            BusinessPlanAIOutput.model_validate(_valid_business_plan_output()),
            "openai/gpt-oss-20b",
        )
        generate_business_plan(
            project=project,
            upstream_context={},
            available_sources=[],
            missing_reports=[],
        )
        kwargs = mock_gen.call_args.kwargs
        assert kwargs["max_tokens"] == 4000
        assert kwargs["reasoning_effort"] == "low"
        assert kwargs["operation"] == "business_plan"


def test_extract_json_object_handles_fenced_json_with_surrounding_text() -> None:
    from app.services.ai_service import extract_json_object

    payload = _valid_business_plan_output()
    raw = (
        "Here is your generated business plan:\n"
        f"```json\n{json.dumps(payload)}\n```\n"
        "Hope this helps!"
    )
    parsed = extract_json_object(raw)
    validated = BusinessPlanAIOutput.model_validate(parsed)
    assert validated.executive_summary == payload["executive_summary"]


def test_generate_structured_json_logs_safe_diagnostics_on_parse_and_validation_error(
    caplog,
) -> None:
    from app.services.ai_service import AIService

    svc = AIService()
    truncated_env = {
        "choices": [{"finish_reason": "length", "message": {"content": '{"executive_summary": "cut off'}}],
        "usage": {"completion_tokens": 3000, "completion_tokens_details": {"reasoning_tokens": 2800}},
    }
    with (
        patch("app.services.ai_service.get_settings", return_value=_test_settings()),
        patch.object(svc, "_request_completion", return_value=truncated_env),
        caplog.at_level("WARNING", logger="startupgen.ai"),
    ):
        with pytest.raises(AIMalformedResponseError):
            svc.generate_structured_json(
                system_prompt="sys",
                user_prompt="secret user prompt should not log",
                schema=BusinessPlanAIOutput,
                operation="business_plan",
            )
    log_text = caplog.text
    assert "operation=business_plan" in log_text
    assert "finish_reason=length" in log_text
    assert "reasoning_tokens=2800" in log_text
    assert "secret user prompt should not log" not in log_text
    assert TEST_GROQ_KEY not in log_text

    caplog.clear()
    invalid_schema_env = {
        "choices": [{"finish_reason": "stop", "message": {"content": json.dumps({"executive_summary": "Only one field"})}}],
        "usage": {"completion_tokens": 20},
    }
    with (
        patch("app.services.ai_service.get_settings", return_value=_test_settings()),
        patch.object(svc, "_request_completion", return_value=invalid_schema_env),
        caplog.at_level("WARNING", logger="startupgen.ai"),
    ):
        with pytest.raises(AIMalformedResponseError):
            svc.generate_structured_json(
                system_prompt="sys",
                user_prompt="secret user prompt should not log",
                schema=BusinessPlanAIOutput,
                operation="business_plan",
            )
    log_text = caplog.text
    assert "operation=business_plan" in log_text
    assert "problem_statement" in log_text
    assert "Only one field" not in log_text
    assert TEST_GROQ_KEY not in log_text


def _make_source(url: str, title: str = "Source") -> Any:
    from app.schemas.analysis import SourceReference

    return SourceReference(
        title=title,
        url=url,
        snippet="Verified snippet.",
        source="example.com",
        retrieved_at=datetime.now(UTC),
    )


def test_citation_resolution_exact_trailing_slash_query_and_dedupe() -> None:
    from app.services.business_plan_service import _resolve_and_validate_citations

    sources = [
        _make_source("https://example.com/research/a", "A"),
        _make_source("https://example.com/research/b/?b=2&a=1", "B"),
    ]
    sections = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(
            cited_source_ids=[],
            cited_source_urls=[
                "https://example.com/research/a",
                "https://example.com/research/a/",
                "HTTPS://EXAMPLE.COM/research/b?a=1&b=2#section",
            ],
        )
    )
    ids, urls = _resolve_and_validate_citations(sections, sources)
    assert ids == ["S1", "S2"]
    assert urls == [
        "https://example.com/research/a",
        "https://example.com/research/b/?b=2&a=1",
    ]


def test_citation_resolution_rejects_different_query_params_and_unknown_url() -> None:
    from app.services.business_plan_service import _resolve_and_validate_citations

    sources = [_make_source("https://example.com/page?id=1", "Page 1")]

    bad_query = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(cited_source_urls=["https://example.com/page?id=2"])
    )
    with pytest.raises(AIMalformedResponseError):
        _resolve_and_validate_citations(bad_query, sources)

    unknown = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(cited_source_urls=["https://unknown.example.com/x"])
    )
    with pytest.raises(AIMalformedResponseError):
        _resolve_and_validate_citations(unknown, sources)


def test_citation_resolution_source_ids_multiple_empty_and_missing() -> None:
    from app.services.business_plan_service import _resolve_and_validate_citations

    sources = [
        _make_source("https://example.com/one", "One"),
        _make_source("https://example.com/two", "Two"),
    ]

    # Source ID mapping with duplicate ID
    by_id = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(cited_source_ids=["S1", "s2", "S1"], cited_source_urls=[])
    )
    ids, urls = _resolve_and_validate_citations(by_id, sources)
    assert ids == ["S1", "S2"]
    assert urls == ["https://example.com/one", "https://example.com/two"]

    # Unknown source ID rejected
    bad_id = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(cited_source_ids=["S99"])
    )
    with pytest.raises(AIMalformedResponseError):
        _resolve_and_validate_citations(bad_id, sources)

    # Missing citations allowed
    empty_citations = BusinessPlanAIOutput.model_validate(
        _valid_business_plan_output(cited_source_ids=[], cited_source_urls=[])
    )
    assert _resolve_and_validate_citations(empty_citations, sources) == ([], [])

    # Empty research results: empty citations pass, any ID/URL fails
    assert _resolve_and_validate_citations(empty_citations, []) == ([], [])
    with pytest.raises(AIMalformedResponseError):
        _resolve_and_validate_citations(
            BusinessPlanAIOutput.model_validate(_valid_business_plan_output(cited_source_ids=["S1"])),
            [],
        )


def test_business_plan_prompt_includes_source_ids() -> None:
    project_dict = _make_project(str(ObjectId()))
    project = ProjectResponse(
        id=str(project_dict["_id"]),
        user_id=project_dict["user_id"],
        title=project_dict["title"],
        description=project_dict["description"],
        industry=project_dict["industry"],
        target_location=project_dict["target_location"],
        target_customers=project_dict["target_customers"],
        initial_budget=project_dict["initial_budget"],
        currency=project_dict["currency"],
        status=project_dict["status"],
        created_at=project_dict["created_at"],
        updated_at=project_dict["updated_at"],
    )
    sources = [
        _make_source("https://example.com/one", "Source One"),
        _make_source("https://example.com/two", "Source Two"),
    ]
    sys_p, user_p = build_business_plan_prompts(
        project=project,
        upstream_context={},
        available_sources=sources,
        missing_reports=[],
    )
    assert "cited_source_ids" in sys_p
    assert "[S1] Source One: https://example.com/one" in user_p
    assert "[S2] Source Two: https://example.com/two" in user_p
