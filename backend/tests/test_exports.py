import copy
import io
from datetime import UTC, datetime
from typing import Any
from unittest.mock import patch

import pytest
from bson import ObjectId
from docx import Document
from fastapi.testclient import TestClient
from pptx import Presentation
from pymongo.errors import PyMongoError

from app.core.config import Settings
from app.core.security import create_access_token, hash_password
from app.database.mongodb import DatabaseUnavailableError
from app.main import create_app
from app.schemas.analysis import SourceReference
from app.schemas.auth import Role
from app.schemas.business_plan import (
    BUSINESS_PLAN_DISCLAIMER,
    REPORT_TYPE_BUSINESS_PLAN,
    BusinessPlanAIOutput,
    BusinessPlanFinancialSnapshot,
    BusinessPlanResponse,
)
from app.schemas.finance import (
    FINANCIAL_DISCLAIMER,
    FinancialCalculations,
    FinancialInputsSnapshot,
    FinancialScenario,
)
from app.schemas.pitch_deck import (
    PITCH_DECK_DISCLAIMER,
    REPORT_TYPE_PITCH_DECK,
    PitchDeckAIOutput,
    PitchDeckResponse,
)
from app.services.export_service import (
    MIME_DOCX,
    MIME_PDF,
    MIME_PPTX,
    build_business_plan_docx,
    build_business_plan_pdf,
    build_pitch_deck_pptx,
    sanitize_filename,
)

TEST_JWT_SECRET = "e" * 48


def _test_settings() -> Settings:
    return Settings(
        _env_file=None,
        jwt_secret_key=TEST_JWT_SECRET,
        jwt_algorithm="HS256",
        access_token_expire_minutes=60,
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


def _make_project(owner_id: str, title: str = "EcoCart AI") -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "_id": ObjectId(),
        "user_id": owner_id,
        "title": title,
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


def _make_financial_snapshot() -> BusinessPlanFinancialSnapshot:
    return BusinessPlanFinancialSnapshot(
        source_report_id=str(ObjectId()),
        currency="INR",
        inputs=FinancialInputsSnapshot(
            setup_costs=[{"name": "MVP build", "category": "Tech", "amount": 10000.0}],
            monthly_fixed_expenses=[{"name": "Cloud", "category": "Infra", "amount": 5000.0}],
            variable_cost_per_unit=20.0,
            selling_price=50.0,
            expected_monthly_units=100,
            initial_budget=50000.0,
            initial_budget_source="project",
            funding_amount=5000.0,
            currency="INR",
        ),
        calculations=FinancialCalculations(
            total_setup_costs=10000.0,
            total_monthly_fixed_expenses=5000.0,
            total_variable_expenses=2000.0,
            monthly_revenue=5000.0,
            monthly_total_expenses=7000.0,
            monthly_profit_or_loss=-2000.0,
            profit_margin_percent=-40.0,
            contribution_margin_per_unit=30.0,
            break_even_achievable=True,
            break_even_units=167,
            break_even_revenue=8350.0,
            break_even_note="Break-even requires 167 units/month.",
            total_available_capital=55000.0,
            budget_remaining_after_setup=45000.0,
            budget_shortfall=0.0,
        ),
        scenarios=[
            FinancialScenario(
                name="low",
                volume_multiplier=0.7,
                assumptions="70% volume",
                units_sold=70,
                monthly_revenue=3500.0,
                total_variable_expenses=1400.0,
                monthly_total_expenses=6400.0,
                monthly_profit_or_loss=-2900.0,
                profit_margin_percent=-82.86,
            ),
            FinancialScenario(
                name="medium",
                volume_multiplier=1.0,
                assumptions="100% volume",
                units_sold=100,
                monthly_revenue=5000.0,
                total_variable_expenses=2000.0,
                monthly_total_expenses=7000.0,
                monthly_profit_or_loss=-2000.0,
                profit_margin_percent=-40.0,
            ),
            FinancialScenario(
                name="high",
                volume_multiplier=1.3,
                assumptions="130% volume",
                units_sold=130,
                monthly_revenue=6500.0,
                total_variable_expenses=2600.0,
                monthly_total_expenses=7600.0,
                monthly_profit_or_loss=-1100.0,
                profit_margin_percent=-16.92,
            ),
        ],
        disclaimer=FINANCIAL_DISCLAIMER,
    )


def _make_source() -> SourceReference:
    return SourceReference(
        title="Urban Waste Report",
        url="https://example.org/urban-waste",
        snippet="Snippet discussing household food waste.",
        retrieved_at=datetime.now(UTC),
        published_date="2026-08-01",
    )


def _make_bp_report(
    project_id: str,
    owner_id: str,
    *,
    with_financials: bool = True,
    special_chars: bool = False,
) -> dict[str, Any]:
    now = datetime.now(UTC)
    summary = (
        "EcoCart <AI> & Smart Pantry — saves ₹ & time."
        if special_chars
        else "EcoCart AI helps urban households cut food waste."
    )
    sections = BusinessPlanAIOutput(
        executive_summary=summary,
        problem_statement="Households discard edible groceries weekly.",
        proposed_solution="Pantry-aware weekly meal planning.",
        product_service_description="Web and mobile pantry app.",
        target_market="Urban dual-income families in India.",
        market_and_competitor_analysis="Growing interest in meal planning apps.",
        marketing_and_sales_strategy="Community content and freemium onboarding.",
        business_model="Subscription hypothesis.",
        operations_plan="Lean cloud-hosted MVP.",
        financial_estimates_narrative=(
            "Based strictly on saved Phase 10 calculations."
            if with_financials
            else "Financial estimates have not yet been calculated."
        ),
        risks_and_challenges=["Retention risk after onboarding"],
        future_growth_opportunities=["Grocery delivery integrations"],
        research_findings=["Retrieved report notes rising adoption."],
        ai_suggestions=["Run a 30-day pilot with 20 families."],
        assumptions_and_limitations=["Paid conversion unvalidated."],
        cited_source_urls=["https://example.org/urban-waste"],
    )
    return {
        "_id": ObjectId(),
        "project_id": project_id,
        "user_id": owner_id,
        "report_type": REPORT_TYPE_BUSINESS_PLAN,
        "model_id": "openai/gpt-oss-20b",
        "analysis": {
            "sections": sections.model_dump(mode="json"),
            "financial_snapshot": (
                _make_financial_snapshot().model_dump(mode="json")
                if with_financials
                else None
            ),
            "research_sources": [_make_source().model_dump(mode="json")],
            "source_reports_used": ["financial_plan"] if with_financials else [],
            "missing_source_reports": ["swot_analysis"],
            "disclaimer": BUSINESS_PLAN_DISCLAIMER,
        },
        "created_at": now,
        "updated_at": now,
    }


def _slide(num: int, title: str) -> dict[str, Any]:
    return {
        "slide_number": num,
        "title": title,
        "headline": f"{title} headline",
        "bullet_points": [f"{title} key point A", f"{title} key point B"],
        "speaker_notes": f"Speaker notes for slide {num}: {title}.",
    }


def _make_pd_report(
    project_id: str,
    owner_id: str,
    *,
    with_financials: bool = True,
) -> dict[str, Any]:
    now = datetime.now(UTC)
    deck = PitchDeckAIOutput(
        title_and_overview=_slide(1, "Overview"),
        problem=_slide(2, "Problem"),
        solution=_slide(3, "Solution"),
        product_or_service=_slide(4, "Product"),
        target_market_and_opportunity=_slide(5, "Market Opportunity"),
        competitor_analysis=_slide(6, "Competitor Analysis"),
        business_model=_slide(7, "Business Model"),
        financial_overview=_slide(8, "Financial Overview"),
        growth_strategy=_slide(9, "Growth Strategy"),
        investor_summary=_slide(10, "Investor Summary"),
        research_findings=["Retrieved report notes rising adoption."],
        ai_suggestions=["Start with one metro city."],
        assumptions_and_limitations=["No confirmed investor commitments."],
        cited_source_urls=["https://example.org/urban-waste"],
    )
    return {
        "_id": ObjectId(),
        "project_id": project_id,
        "user_id": owner_id,
        "report_type": REPORT_TYPE_PITCH_DECK,
        "model_id": "openai/gpt-oss-20b",
        "analysis": {
            "deck": deck.model_dump(mode="json"),
            "financial_snapshot": (
                _make_financial_snapshot().model_dump(mode="json")
                if with_financials
                else None
            ),
            "research_sources": [_make_source().model_dump(mode="json")],
            "source_reports_used": ["financial_plan"] if with_financials else [],
            "missing_source_reports": ["swot_analysis"],
            "disclaimer": PITCH_DECK_DISCLAIMER,
        },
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


class FakeCursor:
    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self._docs = docs

    def sort(self, keys: list[tuple[str, int]]) -> "FakeCursor":
        for field, direction in reversed(keys):
            reverse = direction < 0
            self._docs.sort(
                key=lambda d, f=field: d.get(f).timestamp()
                if isinstance(d.get(f), datetime)
                else 0,
                reverse=reverse,
            )
        return self

    def limit(self, count: int) -> "FakeCursor":
        self._docs = self._docs[:count]
        return self

    def __iter__(self):
        return iter(self._docs)


class FakeCollection:
    def __init__(self, docs: list[dict[str, Any]] | None = None) -> None:
        self.docs: list[dict[str, Any]] = [copy.deepcopy(d) for d in (docs or [])]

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


def test_sanitize_filename_blocks_traversal_quotes_and_crlf() -> None:
    name = sanitize_filename('../../evil"title\r\nHeader:x', "business_plan", "pdf")
    assert "/" not in name
    assert "\\" not in name
    assert '"' not in name
    assert "\r" not in name
    assert "\n" not in name
    assert name.endswith(".pdf")
    assert sanitize_filename("!!!", "pitch_deck", "pptx") == "startupgen-pitch_deck.pptx"


def test_build_business_plan_pdf_escapes_xml_and_produces_valid_pdf() -> None:
    doc = _make_bp_report(str(ObjectId()), str(ObjectId()), with_financials=True, special_chars=True)
    report = BusinessPlanResponse(
        id=str(doc["_id"]),
        project_id=doc["project_id"],
        user_id=doc["user_id"],
        model_id=doc["model_id"],
        **doc["analysis"],
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )
    pdf_bytes = build_business_plan_pdf("EcoCart <AI> & Pantry", report)
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(pdf_bytes) > 2000

    # Missing financial snapshot also builds cleanly
    doc_no_fin = _make_bp_report(str(ObjectId()), str(ObjectId()), with_financials=False)
    report_no_fin = BusinessPlanResponse(
        id=str(doc_no_fin["_id"]),
        project_id=doc_no_fin["project_id"],
        user_id=doc_no_fin["user_id"],
        model_id=doc_no_fin["model_id"],
        **doc_no_fin["analysis"],
        created_at=doc_no_fin["created_at"],
        updated_at=doc_no_fin["updated_at"],
    )
    pdf_no_fin = build_business_plan_pdf("SoloBrief", report_no_fin)
    assert pdf_no_fin.startswith(b"%PDF-")


def test_build_business_plan_docx_reopens_with_sections_tables_and_sources() -> None:
    doc = _make_bp_report(str(ObjectId()), str(ObjectId()), with_financials=True)
    report = BusinessPlanResponse(
        id=str(doc["_id"]),
        project_id=doc["project_id"],
        user_id=doc["user_id"],
        model_id=doc["model_id"],
        **doc["analysis"],
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )
    raw = build_business_plan_docx("EcoCart AI", report)
    reopened = Document(io.BytesIO(raw))
    full_text = "\n".join(p.text for p in reopened.paragraphs)
    table_text = "\n".join(
        cell.text for tbl in reopened.tables for row in tbl.rows for cell in row.cells
    )
    assert "1. Executive Summary" in full_text
    assert "12. Future Growth Opportunities" in full_text
    assert "Assumptions and Limitations" in full_text
    assert BUSINESS_PLAN_DISCLAIMER in full_text
    assert "INR 10,000.00" in table_text
    assert "INR 5,000.00" in table_text
    assert "167" in table_text
    assert "https://example.org/urban-waste" in table_text

    # Missing financials case
    doc_no_fin = _make_bp_report(str(ObjectId()), str(ObjectId()), with_financials=False)
    report_no_fin = BusinessPlanResponse(
        id=str(doc_no_fin["_id"]),
        project_id=doc_no_fin["project_id"],
        user_id=doc_no_fin["user_id"],
        model_id=doc_no_fin["model_id"],
        **doc_no_fin["analysis"],
        created_at=doc_no_fin["created_at"],
        updated_at=doc_no_fin["updated_at"],
    )
    reopened_no_fin = Document(io.BytesIO(build_business_plan_docx("SoloBrief", report_no_fin)))
    no_fin_text = "\n".join(p.text for p in reopened_no_fin.paragraphs)
    assert "Financial estimates have not yet been calculated" in no_fin_text


def test_build_pitch_deck_pptx_reopens_with_11_slides_notes_and_financials() -> None:
    doc = _make_pd_report(str(ObjectId()), str(ObjectId()), with_financials=True)
    report = PitchDeckResponse(
        id=str(doc["_id"]),
        project_id=doc["project_id"],
        user_id=doc["user_id"],
        model_id=doc["model_id"],
        **doc["analysis"],
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )
    raw = build_pitch_deck_pptx("EcoCart AI", report)
    prs = Presentation(io.BytesIO(raw))
    assert len(prs.slides) == 11
    # Verify 16:9 ratio
    assert round(prs.slide_width.inches / prs.slide_height.inches, 2) == 1.78

    # Every slide must have speaker notes
    for idx, slide in enumerate(prs.slides, start=1):
        notes_text = slide.notes_slide.notes_text_frame.text.strip()
        assert notes_text, f"Slide {idx} missing speaker notes"

    # Slide 8 financial table contains deterministic INR figures
    slide8_text = "\n".join(
        cell.text
        for shape in prs.slides[7].shapes
        if shape.has_table
        for row in shape.table.rows
        for cell in row.cells
    )
    assert "INR 10,000.00" in slide8_text
    assert "INR 5,000.00" in slide8_text
    assert "167" in slide8_text

    # Slide 11 appendix includes source URL & disclaimer
    slide11_text = "\n".join(
        shape.text_frame.text for shape in prs.slides[10].shapes if shape.has_text_frame
    )
    assert "https://example.org/urban-waste" in slide11_text
    assert PITCH_DECK_DISCLAIMER in slide11_text

    # Missing financial snapshot notice on Slide 8
    doc_no_fin = _make_pd_report(str(ObjectId()), str(ObjectId()), with_financials=False)
    report_no_fin = PitchDeckResponse(
        id=str(doc_no_fin["_id"]),
        project_id=doc_no_fin["project_id"],
        user_id=doc_no_fin["user_id"],
        model_id=doc_no_fin["model_id"],
        **doc_no_fin["analysis"],
        created_at=doc_no_fin["created_at"],
        updated_at=doc_no_fin["updated_at"],
    )
    prs_no_fin = Presentation(io.BytesIO(build_pitch_deck_pptx("SoloBrief", report_no_fin)))
    s8_missing_text = "\n".join(
        shape.text_frame.text for shape in prs_no_fin.slides[7].shapes if shape.has_text_frame
    )
    assert "not yet been calculated" in s8_missing_text.lower()


def test_export_endpoints_headers_formats_and_zero_ai_calls() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com")
    proj = _make_project(str(alice["_id"]), title='Eco/Cart "AI"')
    bp_doc = _make_bp_report(str(proj["_id"]), str(alice["_id"]))
    pd_doc = _make_pd_report(str(proj["_id"]), str(alice["_id"]))
    other_rep = {
        "_id": ObjectId(),
        "project_id": str(proj["_id"]),
        "user_id": str(alice["_id"]),
        "report_type": "swot_analysis",
        "model_id": "openai/gpt-oss-20b",
        "analysis": {"strengths": ["Fast"]},
        "created_at": datetime.now(UTC),
        "updated_at": datetime.now(UTC),
    }

    users = FakeCollection([alice])
    projects = FakeCollection([proj])
    reports = FakeCollection([bp_doc, pd_doc, other_rep])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.report_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.ai_service.httpx.Client") as mock_ai_http,
        patch("app.services.research_service.httpx.Client") as mock_tavily_http,
    ):
        headers = _bearer(alice, settings)

        # Business plan PDF via canonical report download
        r_pdf = client.get(f"/api/v1/reports/{bp_doc['_id']}/download?format=pdf", headers=headers)
        assert r_pdf.status_code == 200
        assert r_pdf.headers["content-type"] == MIME_PDF
        assert r_pdf.headers["cache-control"] == "no-store"
        assert "attachment;" in r_pdf.headers["content-disposition"]
        assert ".pdf" in r_pdf.headers["content-disposition"]
        assert r_pdf.content.startswith(b"%PDF-")

        # Business plan DOCX via project export endpoint
        r_docx = client.get(f"/api/v1/business-plan/{proj['_id']}/export?format=docx", headers=headers)
        assert r_docx.status_code == 200
        assert r_docx.headers["content-type"] == MIME_DOCX
        assert r_docx.headers["cache-control"] == "no-store"
        Document(io.BytesIO(r_docx.content))

        # Pitch deck PPTX via both endpoints
        r_pptx1 = client.get(f"/api/v1/reports/{pd_doc['_id']}/download?format=pptx", headers=headers)
        r_pptx2 = client.get(f"/api/v1/pitch-deck/{proj['_id']}/export?format=pptx", headers=headers)
        assert r_pptx1.status_code == 200 and r_pptx2.status_code == 200
        assert r_pptx1.headers["content-type"] == MIME_PPTX
        assert len(Presentation(io.BytesIO(r_pptx1.content)).slides) == 11

        # Incompatible format/report-type combinations -> 400
        assert client.get(f"/api/v1/reports/{bp_doc['_id']}/download?format=pptx", headers=headers).status_code == 400
        assert client.get(f"/api/v1/reports/{pd_doc['_id']}/download?format=pdf", headers=headers).status_code == 400
        assert client.get(f"/api/v1/reports/{other_rep['_id']}/download?format=pdf", headers=headers).status_code == 400
        assert client.get(f"/api/v1/reports/{bp_doc['_id']}/download?format=csv", headers=headers).status_code == 422

        # Zero AI or Tavily calls triggered during any export
        mock_ai_http.assert_not_called()
        mock_tavily_http.assert_not_called()


def test_export_ownership_errors_and_openapi() -> None:
    settings = _test_settings()
    alice = _make_user("alice@example.com", Role.USER)
    bob = _make_user("bob@example.com", Role.USER)
    admin = _make_user("admin@example.com", Role.ADMIN)
    proj = _make_project(str(alice["_id"]))
    bp_doc = _make_bp_report(str(proj["_id"]), str(alice["_id"]))
    pd_doc = _make_pd_report(str(proj["_id"]), str(alice["_id"]))

    users = FakeCollection([alice, bob, admin])
    projects = FakeCollection([proj])
    reports = FakeCollection([bp_doc, pd_doc])
    client = TestClient(create_app())
    getter = _getter(users, projects, reports)

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.report_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
    ):
        for other in (bob, admin):
            h = _bearer(other, settings)
            assert client.get(f"/api/v1/reports/{bp_doc['_id']}/download?format=pdf", headers=h).status_code == 404
            assert client.get(f"/api/v1/business-plan/{proj['_id']}/export?format=pdf", headers=h).status_code == 404
            assert client.get(f"/api/v1/pitch-deck/{proj['_id']}/export?format=pptx", headers=h).status_code == 404

        alice_h = _bearer(alice, settings)
        assert client.get("/api/v1/reports/bad-id/download?format=pdf", headers=alice_h).status_code == 400
        assert client.get("/api/v1/business-plan/bad-id/export?format=pdf", headers=alice_h).status_code == 400
        assert client.get("/api/v1/pitch-deck/bad-id/export?format=pptx", headers=alice_h).status_code == 400

        # Missing reports -> 404
        assert client.get(f"/api/v1/reports/{ObjectId()}/download?format=pdf", headers=alice_h).status_code == 404

        # Unauthenticated -> 401
        assert client.get(f"/api/v1/reports/{bp_doc['_id']}/download?format=pdf").status_code == 401
        assert client.get(f"/api/v1/business-plan/{proj['_id']}/export?format=pdf").status_code == 401
        assert client.get(f"/api/v1/pitch-deck/{proj['_id']}/export?format=pptx").status_code == 401

    # DB unavailable -> 503
    for error in (
        DatabaseUnavailableError("Database service is unavailable."),
        PyMongoError("raw db error secret@cluster"),
    ):
        with (
            patch("app.api.deps.get_collection", return_value=users),
            patch("app.services.report_service.get_collection", side_effect=error),
            patch("app.services.project_service.get_collection", side_effect=error),
            patch("app.core.security.get_settings", return_value=settings),
        ):
            h = _bearer(alice, settings)
            assert client.get(f"/api/v1/reports/{bp_doc['_id']}/download?format=pdf", headers=h).status_code == 503
            assert client.get(f"/api/v1/business-plan/{proj['_id']}/export?format=pdf", headers=h).status_code == 503
            assert client.get(f"/api/v1/pitch-deck/{proj['_id']}/export?format=pptx", headers=h).status_code == 503

    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    assert "get" in paths["/api/v1/reports/{report_id}/download"]
    assert "get" in paths["/api/v1/business-plan/{project_id}/export"]
    assert "get" in paths["/api/v1/pitch-deck/{project_id}/export"]
