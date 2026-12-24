import copy
import io
import json
from datetime import UTC, datetime
from typing import Any
from unittest.mock import MagicMock, patch

import httpx
from bson import ObjectId
from docx import Document
from fastapi.testclient import TestClient
from pptx import Presentation

from app.core.config import Settings
from app.main import create_app

TEST_JWT_SECRET = "e2e_" + ("x" * 44)


def _e2e_settings() -> Settings:
    return Settings(
        _env_file=None,
        environment="test",
        debug=False,
        ai_provider="groq",
        jwt_secret_key=TEST_JWT_SECRET,
        jwt_algorithm="HS256",
        access_token_expire_minutes=60,
        groq_api_key="gsk_test_e2e_secret",
        groq_model_id="openai/gpt-oss-20b",
        tavily_api_key="tvly_test_e2e_secret",
        rate_limit_enabled=False,
    )


class InMemoryCursor:
    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self._docs = docs

    def sort(self, keys: list[tuple[str, int]]) -> "InMemoryCursor":
        for field, direction in reversed(keys):
            reverse = direction < 0
            self._docs.sort(
                key=lambda d, f=field: d.get(f).timestamp()
                if isinstance(d.get(f), datetime)
                else str(d.get(f) or ""),
                reverse=reverse,
            )
        return self

    def skip(self, count: int) -> "InMemoryCursor":
        self._docs = self._docs[count:]
        return self

    def limit(self, count: int) -> "InMemoryCursor":
        self._docs = self._docs[:count]
        return self

    def __iter__(self):
        return iter(self._docs)


class InMemoryCollection:
    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []

    def insert_one(self, doc: dict[str, Any]):
        oid = doc.get("_id") or ObjectId()
        stored = copy.deepcopy(doc)
        stored["_id"] = oid
        self.docs.append(stored)
        return type("InsertRes", (), {"inserted_id": oid})()

    def count_documents(self, query: dict[str, Any]) -> int:
        return sum(1 for d in self.docs if all(d.get(k) == v for k, v in query.items()))

    def find_one(self, query: dict[str, Any], projection=None):
        for d in self.docs:
            if all(d.get(k) == v for k, v in query.items()):
                return copy.deepcopy(d)
        return None

    def find(self, query: dict[str, Any], projection=None):
        return InMemoryCursor(
            [copy.deepcopy(d) for d in self.docs if all(d.get(k) == v for k, v in query.items())]
        )

    def find_one_and_update(
        self, query: dict[str, Any], update: dict[str, Any], projection=None, return_document=None
    ):
        for d in self.docs:
            if all(d.get(k) == v for k, v in query.items()):
                d.update(copy.deepcopy(update.get("$set", {})))
                return copy.deepcopy(d)
        return None

    def update_one(self, query: dict[str, Any], update: dict[str, Any]):
        for d in self.docs:
            if all(d.get(k) == v for k, v in query.items()):
                if "$push" in update:
                    for k, v in update["$push"].items():
                        d.setdefault(k, []).extend(copy.deepcopy(v["$each"]))
                if "$set" in update:
                    d.update(copy.deepcopy(update["$set"]))
                if "$inc" in update:
                    for k, delta in update["$inc"].items():
                        d[k] = d.get(k, 0) + delta
                return type("UpdRes", (), {"matched_count": 1})()
        return type("UpdRes", (), {"matched_count": 0})()

    def update_many(self, query: dict[str, Any], update: dict[str, Any]):
        matched = 0
        for d in self.docs:
            if all(d.get(k) == v for k, v in query.items()):
                matched += 1
                d.update(copy.deepcopy(update.get("$set", {})))
        return type("UpdManyRes", (), {"matched_count": matched})()

    def delete_one(self, query: dict[str, Any]):
        for i, d in enumerate(self.docs):
            if all(d.get(k) == v for k, v in query.items()):
                self.docs.pop(i)
                return type("DelRes", (), {"deleted_count": 1})()
        return type("DelRes", (), {"deleted_count": 0})()

    def delete_many(self, query: dict[str, Any]):
        kept = []
        deleted = 0
        for d in self.docs:
            if all(d.get(k) == v for k, v in query.items()):
                deleted += 1
            else:
                kept.append(d)
        self.docs = kept
        return type("DelRes", (), {"deleted_count": deleted})()


def _slide(num: int, title: str) -> dict[str, Any]:
    return {
        "slide_number": num,
        "title": title,
        "headline": f"{title} headline",
        "bullet_points": [f"{title} point 1"],
        "speaker_notes": f"Notes for {title}.",
    }


def _mock_tavily_client() -> MagicMock:
    resp = MagicMock(spec=httpx.Response)
    resp.status_code = 200
    resp.json.return_value = {
        "results": [
            {
                "title": "Urban Food Waste Report",
                "url": "https://example.org/waste-report",
                "content": "ExampleRival offers pantry tracking at $10/month.",
                "published_date": "2026-09-01",
            }
        ]
    }
    client = MagicMock()
    client.post.return_value = resp
    cm = MagicMock()
    cm.__enter__.return_value = client
    cm.__exit__.return_value = False
    return cm


def test_complete_backend_end_to_end_workflow() -> None:
    """Exercise all 18 workflow steps from registration through exports and cleanup."""
    settings = _e2e_settings()
    cols = {
        name: InMemoryCollection()
        for name in ("users", "projects", "reports", "conversations", "milestones", "rate_limits")
    }
    getter = lambda name: cols[name]

    def _fake_groq_post(url: str, headers=None, json=None):
        sys_msg = json["messages"][0]["content"].lower()
        if "pragmatic, experienced startup mentor" in sys_msg:
            content = "Start by interviewing 15 target households before writing code."
        elif "feasibility_score" in sys_msg:
            content = _json(
                {
                    "executive_summary": "Strong waste-reduction concept.",
                    "problem_statement": "Households waste food.",
                    "proposed_solution": "Pantry meal planner.",
                    "target_audience": "Urban families",
                    "value_proposition": "Save grocery spend.",
                    "strengths": ["Clear utility"],
                    "risks_and_challenges": ["Retention"],
                    "key_assumptions": ["Weekly use"],
                    "recommended_next_steps": ["Pilot 20 users"],
                    "feasibility_score": 78,
                }
            )
        elif "validation_score" in sys_msg:
            content = _json(
                {
                    "problem_solution_fit": "Good fit.",
                    "strengths": ["Practical"],
                    "weaknesses": ["Manual entry"],
                    "market_opportunities": ["Rising grocery prices"],
                    "risks_and_challenges": ["Competition"],
                    "feasibility_assessment": "MVP feasible.",
                    "key_assumptions": ["Habit formation"],
                    "actionable_recommendations": ["Interview 20 families"],
                    "validation_score": 72,
                    "score_limitations": "Preliminary AI estimate only.",
                }
            )
        elif "swot" in sys_msg:
            content = _json(
                {
                    "strengths": ["Focused UX"],
                    "weaknesses": ["Cold start"],
                    "opportunities": ["Grocery partnerships"],
                    "threats": ["Big apps"],
                    "strategic_recommendations": ["Add expiry alerts"],
                }
            )
        elif "customer_personas" in sys_msg:
            content = _json(
                {
                    "industry_overview": "Emerging kitchen utility market.",
                    "target_market_and_segments": ["Urban households"],
                    "customer_personas": [
                        {
                            "name": "Busy Parent",
                            "description": "Plans weekly groceries",
                            "pain_points": ["Spoiled food"],
                            "goals": ["Save money"],
                        }
                    ],
                    "market_trends": ["Meal prepping"],
                    "customer_needs": ["Quick recipes"],
                    "market_opportunities": ["Indian pantry presets"],
                    "preliminary_demand_assessment": "Moderate interest.",
                    "market_entry_recommendations": ["Start in one metro"],
                    "retrieved_facts": ["ExampleRival offers pantry tracking."],
                    "ai_interpretations": ["Localization can differentiate."],
                    "assumptions_and_limitations": ["Single source only."],
                    "cited_source_urls": ["https://example.org/waste-report"],
                }
            )
        elif "competitive intelligence analyst" in sys_msg and "business_model" in sys_msg:
            content = _json(
                {
                    "competitors": [
                        {
                            "name": "ExampleRival",
                            "product_or_service": "Pantry app",
                            "target_customers": "Households",
                            "main_features": ["Pantry tracking"],
                            "business_model": "Subscription",
                            "pricing": "$10/month",
                            "strengths": ["Simple"],
                            "weaknesses": ["No Indian recipes"],
                            "differentiation_notes": "Localize for India.",
                            "source_urls": ["https://example.org/waste-report"],
                        }
                    ],
                    "retrieved_facts": ["ExampleRival charges $10/month."],
                    "ai_analysis": ["Pricing benchmark."],
                    "assumptions_and_unavailable": ["No user count disclosed."],
                }
            )
        elif "competitive intelligence analyst" in sys_msg:
            content = _json(
                {
                    "competitors": [
                        {
                            "name": "ExampleRival",
                            "product_or_service": "Pantry app",
                            "target_customers": "Households",
                            "main_features": ["Pantry tracking"],
                            "strengths": ["Simple"],
                            "weaknesses": ["No Indian recipes"],
                            "source_urls": ["https://example.org/waste-report"],
                        }
                    ],
                    "competitive_comparison": "ExampleRival lacks Indian recipes.",
                    "differentiation_opportunities": ["Indian pantry presets"],
                    "recommendations": ["Focus on localization"],
                    "retrieved_facts": ["ExampleRival offers pantry tracking."],
                    "ai_interpretations": ["Clear localization gap."],
                    "assumptions_and_limitations": ["Single retrieved source."],
                }
            )
        elif "business model canvas" in sys_msg:
            content = _json(
                {
                    "key_partners": ["Grocers"],
                    "key_activities": ["Software dev"],
                    "key_resources": ["App"],
                    "value_propositions": ["Cut waste"],
                    "customer_relationships": ["Self-service"],
                    "channels": ["App stores"],
                    "customer_segments": ["Urban families"],
                    "cost_structure": ["Cloud hosting"],
                    "revenue_streams": ["Freemium"],
                    "assumptions_and_notes": ["Unvalidated WTP"],
                }
            )
        elif "12-section business plan" in sys_msg:
            content = _json(
                {
                    "executive_summary": "EcoCart cuts food waste.",
                    "problem_statement": "Grocery spoilage.",
                    "proposed_solution": "Smart pantry planning.",
                    "product_service_description": "Mobile + web app.",
                    "target_market": "Urban India.",
                    "market_and_competitor_analysis": "ExampleRival lacks localization.",
                    "marketing_and_sales_strategy": "Community pilot.",
                    "business_model": "Freemium.",
                    "operations_plan": "Lean MVP.",
                    "financial_estimates_narrative": "Uses saved Phase 10 INR snapshot.",
                    "risks_and_challenges": ["Retention"],
                    "future_growth_opportunities": ["Delivery APIs"],
                    "research_findings": ["ExampleRival offers pantry tracking."],
                    "ai_suggestions": ["Pilot first."],
                    "assumptions_and_limitations": ["Hypothetical conversion."],
                    "cited_source_urls": ["https://example.org/waste-report"],
                }
            )
        elif "10-slide pitch deck" in sys_msg:
            content = _json(
                {
                    "title_and_overview": _slide(1, "EcoCart"),
                    "problem": _slide(2, "Problem"),
                    "solution": _slide(3, "Solution"),
                    "product_or_service": _slide(4, "Product"),
                    "target_market_and_opportunity": _slide(5, "Market"),
                    "competitor_analysis": _slide(6, "Competitors"),
                    "business_model": _slide(7, "Business Model"),
                    "financial_overview": _slide(8, "Financials"),
                    "growth_strategy": _slide(9, "Growth"),
                    "investor_summary": _slide(10, "Investor Summary"),
                    "research_findings": ["ExampleRival offers pantry tracking."],
                    "ai_suggestions": ["Pilot first."],
                    "assumptions_and_limitations": ["No investor commitments."],
                    "cited_source_urls": ["https://example.org/waste-report"],
                }
            )
        else:
            content = _json(
                {
                    "executive_summary": "EcoCart leads on localization.",
                    "similarities": ["Both target India."],
                    "key_differences": ["Different industries."],
                    "relative_strengths_by_project": {},
                    "potential_opportunities": ["Pilot EcoCart first."],
                    "assumptions_and_limitations": ["Preliminary comparison."],
                }
            )
        r = MagicMock(spec=httpx.Response)
        r.status_code = 200
        r.json.return_value = {"choices": [{"message": {"content": content}}]}
        return r

    def _fake_http_post(url: str, headers=None, json=None):
        if "api.tavily.com" in url:
            resp = MagicMock(spec=httpx.Response)
            resp.status_code = 200
            resp.json.return_value = {
                "results": [
                    {
                        "title": "Urban Food Waste Report",
                        "url": "https://example.org/waste-report",
                        "content": "ExampleRival offers pantry tracking at $10/month.",
                        "published_date": "2026-09-01",
                    }
                ]
            }
            return resp
        return _fake_groq_post(url, headers=headers, json=json)

    shared_http_client = MagicMock()
    shared_http_client.post.side_effect = _fake_http_post
    shared_cm = MagicMock()
    shared_cm.__enter__.return_value = shared_http_client
    shared_cm.__exit__.return_value = False

    client = TestClient(create_app())

    with (
        patch("app.api.deps.get_collection", side_effect=getter),
        patch("app.api.routes.auth.get_collection", side_effect=getter),
        patch("app.services.project_service.get_collection", side_effect=getter),
        patch("app.services.analysis_service.get_collection", side_effect=getter),
        patch("app.services.comparison_service.get_collection", side_effect=getter),
        patch("app.services.mentor_service.get_collection", side_effect=getter),
        patch("app.services.milestone_service.get_collection", side_effect=getter),
        patch("app.services.report_service.get_collection", side_effect=getter),
        patch("app.core.security.get_settings", return_value=settings),
        patch("app.services.ai_service.get_settings", return_value=settings),
        patch("app.services.research_service.get_settings", return_value=settings),
        patch("httpx.Client", return_value=shared_cm),
    ):
        try:
            # 1–3. Register, Login, Current User
            assert (
                client.post(
                    "/api/v1/auth/register",
                    json={"email": "e2e@example.com", "password": "StrongPassword123!", "full_name": "E2E User"},
                ).status_code
                == 201
            )
            tok = client.post(
                "/api/v1/auth/login",
                json={"email": "e2e@example.com", "password": "StrongPassword123!"},
            ).json()["access_token"]
            h = {"Authorization": f"Bearer {tok}"}
            assert client.get("/api/v1/auth/me", headers=h).status_code == 200

            # 4. Create 2 startup projects
            p1 = client.post(
                "/api/v1/projects",
                headers=h,
                json={
                    "title": "EcoCart AI",
                    "description": "AI pantry and weekly meal planning app for urban households.",
                    "industry": "CleanTech",
                    "target_location": "India",
                    "target_customers": "Urban families",
                    "initial_budget": 50000,
                    "currency": "INR",
                },
            ).json()["id"]
            p2 = client.post(
                "/api/v1/projects",
                headers=h,
                json={
                    "title": "SoloInvoice",
                    "description": "Automated invoice reminder tool for freelance designers.",
                    "industry": "SaaS",
                    "target_location": "India",
                    "target_customers": "Freelancers",
                    "initial_budget": 20000,
                    "currency": "INR",
                },
            ).json()["id"]

            # 5–8. Analysis, Validation, SWOT, Research, Competitors, Canvas
            assert client.post(f"/api/v1/analysis/{p1}", headers=h).status_code == 201
            assert client.post(f"/api/v1/analysis/{p1}/validate", headers=h).status_code == 201
            assert client.post(f"/api/v1/analysis/{p1}/swot", headers=h).status_code == 201
            assert client.post(f"/api/v1/analysis/{p1}/research", headers=h).status_code == 201
            assert client.post(f"/api/v1/analysis/{p1}/competitors", headers=h).status_code == 201
            assert client.post(f"/api/v1/canvas/{p1}", headers=h).status_code == 201

            # 9. Financial planning
            assert (
                client.post(
                    f"/api/v1/finance/{p1}",
                    headers=h,
                    json={
                        "setup_costs": [{"name": "MVP", "category": "Tech", "amount": 10000}],
                        "monthly_fixed_expenses": [{"name": "Cloud", "category": "Infra", "amount": 5000}],
                        "variable_cost_per_unit": 20,
                        "selling_price": 50,
                        "expected_monthly_units": 100,
                        "funding_amount": 5000,
                        "currency": "INR",
                    },
                ).status_code
                == 201
            )

            # 10–11. Business Plan & Pitch Deck + reuse check
            bp = client.post(f"/api/v1/business-plan/{p1}", headers=h)
            assert bp.status_code == 201
            assert bp.json()["financial_snapshot"]["calculations"]["break_even_units"] == 167
            assert client.post(f"/api/v1/business-plan/{p1}", headers=h).status_code == 200

            pd = client.post(f"/api/v1/pitch-deck/{p1}", headers=h)
            assert pd.status_code == 201
            assert client.post(f"/api/v1/pitch-deck/{p1}", headers=h).status_code == 200

            # 12. AI Mentor conversation linked to p1
            conv = client.post(
                "/api/v1/mentor/conversations",
                headers=h,
                json={"message": "How do I validate?", "project_id": p1},
            )
            assert conv.status_code == 201
            conv_id = conv.json()["id"]
            assert client.get(f"/api/v1/mentor/conversations/{conv_id}", headers=h).status_code == 200

            # 13. Milestones create -> complete -> 100% progress
            ms = client.post(
                f"/api/v1/milestones/{p1}",
                headers=h,
                json={"title": "Run 20 interviews"},
            )
            assert ms.status_code == 201
            ms_id = ms.json()["id"]
            assert client.patch(f"/api/v1/milestones/{ms_id}", headers=h, json={"status": "completed"}).status_code == 200
            ms_list = client.get(f"/api/v1/milestones/{p1}", headers=h)
            assert ms_list.json()["progress"]["completion_percent"] == 100.0

            # 14. Compare both projects (reusing p1's competitor_analysis)
            comp = client.post(
                "/api/v1/comparisons",
                headers=h,
                json={"project_ids": [p1, p2], "include_external_competitors": True},
            )
            assert comp.status_code == 201
            assert comp.json()["compared_project_ids"] == [p1, p2]

            # 15. List & retrieve saved reports
            rep_list = client.get(f"/api/v1/reports/project/{p1}", headers=h)
            assert rep_list.status_code == 200
            assert rep_list.json()["total"] == 10  # 9 reports on p1 + 1 comparison anchored on p1

            # 16. Download PDF, DOCX, PPTX
            pdf = client.get(f"/api/v1/business-plan/{p1}/export?format=pdf", headers=h)
            docx_r = client.get(f"/api/v1/business-plan/{p1}/export?format=docx", headers=h)
            pptx_r = client.get(f"/api/v1/pitch-deck/{p1}/export?format=pptx", headers=h)
            assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF-")
            assert docx_r.status_code == 200 and len(Document(io.BytesIO(docx_r.content)).paragraphs) > 10
            assert pptx_r.status_code == 200 and len(Presentation(io.BytesIO(pptx_r.content)).slides) == 11

            # 18. Delete project p1 -> reports & milestones cleaned up, mentor conversation preserved & unlinked!
            assert client.delete(f"/api/v1/projects/{p1}", headers=h).status_code == 204
            assert len(cols["reports"].docs) == 0
            assert len(cols["milestones"].docs) == 0
            assert len(cols["conversations"].docs) == 1
            assert cols["conversations"].docs[0]["project_id"] is None
        finally:
            for c in cols.values():
                c.docs.clear()


def _json(obj: dict[str, Any]) -> str:
    return json.dumps(obj)
