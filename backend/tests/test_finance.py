import time
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any
from unittest.mock import patch

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.database.mongodb import DatabaseUnavailableError
from app.main import create_app
from app.schemas.auth import Role
from app.schemas.finance import FinancialInsights
from app.services.ai_service import (
    AIAuthenticationError,
    AIBillingError,
    AIConfigurationError,
    AIMalformedResponseError,
    AIRateLimitError,
    AITimeoutError,
    AIUpstreamError,
)
from app.services.financial_service import _compute_decimal_core

TEST_JWT_SECRET = "f" * 48
TEST_GROQ_KEY = "gsk_test_phase10_secret"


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


def _make_project(owner_id: str, initial_budget: float = 100000.0) -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "_id": ObjectId(),
        "user_id": owner_id,
        "title": "EcoCart AI",
        "description": "AI grocery planning assistant reducing household food waste.",
        "industry": "CleanTech",
        "target_location": "India",
        "target_customers": "Urban households",
        "initial_budget": initial_budget,
        "currency": "INR",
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


def _valid_payload(**overrides) -> dict[str, Any]:
    data: dict[str, Any] = {
        "setup_costs": [
            {"name": "MVP Build", "category": "tech", "amount": "40000.10"},
            {"name": "Registration", "category": "legal", "amount": "10000.20"},
        ],
        "monthly_fixed_expenses": [
            {"name": "Cloud", "category": "infra", "amount": "1000.00"},
            {"name": "Tools", "category": "ops", "amount": "500.00"},
        ],
        "variable_cost_per_unit": "20.00",
        "selling_price": "50.00",
        "expected_monthly_units": 100,
        "funding_amount": "25000.00",
    }
    data.update(overrides)
    return data


# --- Deterministic Decimal calculation tests ---


def test_decimal_precision_and_core_formulas() -> None:
    calcs, scenarios = _compute_decimal_core(
        setup_total=Decimal("0.10") + Decimal("0.20"),
        fixed_total=Decimal("1000.00"),
        variable_cost_per_unit=Decimal("2.00"),
        selling_price=Decimal("5.00"),
        expected_units=500,
        initial_budget=Decimal("1.00"),
        funding_amount=Decimal("0.50"),
    )

    assert calcs.total_setup_costs == 0.3
    assert calcs.total_monthly_fixed_expenses == 1000.0
    assert calcs.total_variable_expenses == 1000.0
    assert calcs.monthly_revenue == 2500.0
    assert calcs.monthly_total_expenses == 2000.0
    assert calcs.monthly_profit_or_loss == 500.0
    assert calcs.profit_margin_percent == 20.0
    assert calcs.contribution_margin_per_unit == 3.0
    # ceil(1000 / 3) = 334
    assert calcs.break_even_achievable is True
    assert calcs.break_even_units == 334
    assert calcs.break_even_revenue == 1670.0
    assert calcs.total_available_capital == 1.5
    assert calcs.budget_remaining_after_setup == 1.2
    assert calcs.budget_shortfall == 0.0

    # Check scenarios: 0.7x = 350, 1.0x = 500, 1.3x = 650
    by_name = {s.name: s for s in scenarios}
    assert by_name["low"].units_sold == 350
    assert by_name["low"].monthly_revenue == 1750.0
    assert by_name["low"].monthly_profit_or_loss == 50.0
    assert by_name["medium"].units_sold == 500
    assert by_name["medium"].monthly_revenue == 2500.0
    assert by_name["high"].units_sold == 650
    assert by_name["high"].monthly_revenue == 3250.0
    assert by_name["high"].monthly_profit_or_loss == 950.0


def test_zero_revenue_and_zero_fixed_expenses() -> None:
    calcs, scenarios = _compute_decimal_core(
        setup_total=Decimal("50000"),
        fixed_total=Decimal("0"),
        variable_cost_per_unit=Decimal("10"),
        selling_price=Decimal("25"),
        expected_units=0,
        initial_budget=Decimal("30000"),
        funding_amount=Decimal("0"),
    )

    assert calcs.monthly_revenue == 0.0
    assert calcs.profit_margin_percent is None
    assert calcs.break_even_achievable is True
    assert calcs.break_even_units == 0
    assert calcs.break_even_revenue == 0.0
    assert calcs.budget_remaining_after_setup == -20000.0
    assert calcs.budget_shortfall == 20000.0
    assert all(s.profit_margin_percent is None for s in scenarios)


@pytest.mark.parametrize(
    ("selling_price", "variable_cost"),
    [
        (Decimal("20"), Decimal("20")),
        (Decimal("15"), Decimal("20")),
    ],
)
def test_break_even_impossible_when_price_lte_variable_cost(
    selling_price: Decimal,
    variable_cost: Decimal,
) -> None:
    calcs, _ = _compute_decimal_core(
        setup_total=Decimal("0"),
        fixed_total=Decimal("5000"),
        variable_cost_per_unit=variable_cost,
        selling_price=selling_price,
        expected_units=100,
        initial_budget=Decimal("10000"),
        funding_amount=Decimal("0"),
    )

    assert calcs.break_even_achievable is False
    assert calcs.break_even_units is None
    assert calcs.break_even_revenue is None
    assert "must exceed" in calcs.break_even_note.lower()


# --- Validation tests ---


@pytest.mark.parametrize(
    "bad_override",
    [
        {"variable_cost_per_unit": -1},
        {"selling_price": -5},
        {"expected_monthly_units": -10},
        {"initial_budget": -100},
        {"funding_amount": -50},
        {"currency": "IN"},
        {"currency": "123"},
        {"setup_costs": [{"name": "Rent", "category": "ops", "amount": -1}]},
        {"monthly_fixed_expenses": [{"name": "", "category": "ops", "amount": 100}]},
    ],
)
def test_finance_rejects_negative_and_invalid_inputs(
    bad_override: dict[str, Any],
) -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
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
    ):
        resp = client.post(
            f"/api/v1/finance/{project['_id']}",
            headers=_bearer(alice, settings),
            json=_valid_payload(**bad_override),
        )

    assert resp.status_code == 422


# --- Endpoint persistence, defaults, fresh POST & optional AI tests ---


def test_post_uses_project_budget_default_inr_saves_fresh_snapshots_and_get() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]), initial_budget=100000.0)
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
        patch("app.services.financial_service.generate_financial_insights") as mock_ai,
    ):
        headers = _bearer(alice, settings)
        assert client.get(f"/api/v1/finance/{project_id}", headers=headers).status_code == 404

        # First POST omits initial_budget & currency -> uses project budget (100000) & INR
        r1 = client.post(
            f"/api/v1/finance/{project_id}",
            headers=headers,
            json=_valid_payload(),
        )
        assert r1.status_code == 201
        b1 = r1.json()
        assert b1["report_type"] == "financial_plan"
        assert b1["currency"] == "INR"
        assert b1["inputs"]["initial_budget"] == 100000.0
        assert b1["inputs"]["initial_budget_source"] == "project"
        assert b1["calculations"]["total_setup_costs"] == 50000.3
        assert b1["calculations"]["total_available_capital"] == 125000.0
        assert b1["calculations"]["budget_remaining_after_setup"] == 74999.7
        assert b1["calculations"]["break_even_units"] == 50
        assert b1["ai_insights"] is None
        assert b1["model_id"] == "deterministic-python"
        assert len(b1["scenarios"]) == 3
        mock_ai.assert_not_called()

        # Second POST overrides initial_budget & currency -> always creates fresh snapshot
        time.sleep(0.01)
        r2 = client.post(
            f"/api/v1/finance/{project_id}",
            headers=headers,
            json=_valid_payload(initial_budget=60000, currency="usd"),
        )
        assert r2.status_code == 201
        b2 = r2.json()
        assert b2["id"] != b1["id"]
        assert b2["currency"] == "USD"
        assert b2["inputs"]["initial_budget"] == 60000.0
        assert b2["inputs"]["initial_budget_source"] == "request"
        assert len(reports.docs) == 2

        # Project document's initial_budget and status must remain unchanged
        assert projects.docs[0]["initial_budget"] == 100000.0
        assert projects.docs[0]["status"] == "draft"

        # GET returns latest snapshot without calling AI
        latest = client.get(f"/api/v1/finance/{project_id}", headers=headers)
        assert latest.status_code == 200
        assert latest.json()["id"] == b2["id"]
        mock_ai.assert_not_called()


def test_optional_ai_insights_never_overwrites_python_calculations() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    project = _make_project(str(alice["_id"]))
    project_id = str(project["_id"])
    users = FakeCollection([alice])
    projects = FakeCollection([project])
    reports = FakeCollection([])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    fake_insights = FinancialInsights(
        summary="The expected scenario projects positive monthly profit based on inputs.",
        observations=["Fixed expenses are covered at 50 units."],
        cost_optimization_suggestions=["Keep cloud infra lean during early pilots."],
        risks_and_caveats=["Lower-than-expected conversion could reduce profit."],
    )

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch(
            "app.services.financial_service.generate_financial_insights",
            return_value=(fake_insights, "openai/gpt-oss-20b"),
        ) as mock_ai,
    ):
        resp = client.post(
            f"/api/v1/finance/{project_id}",
            headers=_bearer(alice, settings),
            json=_valid_payload(include_ai_insights=True),
        )

    assert resp.status_code == 201
    mock_ai.assert_called_once()
    body = resp.json()
    assert body["model_id"] == "openai/gpt-oss-20b"
    assert body["ai_insights"]["summary"] == fake_insights.summary
    # Deterministic Python figures remain exact
    assert body["calculations"]["monthly_revenue"] == 5000.0
    assert body["calculations"]["monthly_profit_or_loss"] == 1500.0
    assert body["calculations"]["break_even_units"] == 50


def test_finance_ownership_auth_and_invalid_id() -> None:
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
    ):
        for other in (bob, admin):
            headers = _bearer(other, settings)
            assert client.post(f"/api/v1/finance/{project_id}", headers=headers, json=_valid_payload()).status_code == 404
            assert client.get(f"/api/v1/finance/{project_id}", headers=headers).status_code == 404

        alice_headers = _bearer(alice, settings)
        assert client.post("/api/v1/finance/bad-id", headers=alice_headers, json=_valid_payload()).status_code == 400
        assert client.get("/api/v1/finance/bad-id", headers=alice_headers).status_code == 400
        assert client.post(f"/api/v1/finance/{project_id}", json=_valid_payload()).status_code == 401
        assert client.get(f"/api/v1/finance/{project_id}").status_code == 401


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
def test_finance_maps_optional_ai_errors_without_saving_partial_report(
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
        patch("app.services.financial_service.generate_financial_insights", side_effect=exc),
    ):
        resp = client.post(
            f"/api/v1/finance/{project_id}",
            headers=_bearer(alice, settings),
            json=_valid_payload(include_ai_insights=True),
        )

    assert resp.status_code == expected_status
    assert TEST_GROQ_KEY not in resp.text
    assert len(reports.docs) == 0


def test_finance_returns_503_when_database_unavailable() -> None:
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
            rp = client.post(f"/api/v1/finance/{project_id}", headers=headers, json=_valid_payload())
            rg = client.get(f"/api/v1/finance/{project_id}", headers=headers)
            assert rp.status_code == 503 and "secret@cluster" not in rp.text
            assert rg.status_code == 503 and "secret@cluster" not in rg.text


def test_openapi_includes_finance_route() -> None:
    client = TestClient(create_app())
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    assert "/api/v1/finance/{project_id}" in openapi.json()["paths"]
