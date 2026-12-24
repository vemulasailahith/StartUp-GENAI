"""Idempotent seeding of a pre-existing demo founder account and sample workspace."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from pymongo.errors import PyMongoError

from app.core.config import get_settings
from app.core.security import hash_password
from app.database.mongodb import DatabaseUnavailableError, get_collection
from app.schemas.analysis import (
    REPORT_TYPE_IDEA_ANALYSIS,
    REPORT_TYPE_IDEA_VALIDATION,
    REPORT_TYPE_SWOT_ANALYSIS,
)
from app.schemas.auth import Role
from app.schemas.business_plan import (
    BUSINESS_PLAN_DISCLAIMER,
    REPORT_TYPE_BUSINESS_PLAN,
)
from app.schemas.canvas import REPORT_TYPE_BUSINESS_MODEL_CANVAS
from app.schemas.finance import (
    FINANCIAL_DISCLAIMER,
    REPORT_TYPE_FINANCIAL_PLAN,
)

logger = logging.getLogger("startupgen.seed")


def _build_finflow_reports(
    project_id: str,
    user_id: str,
    now: datetime,
) -> list[dict[str, Any]]:
    """Build rich, schema-valid sample reports for the primary demo project."""
    fin_created = now - timedelta(days=2)
    financial_payload: dict[str, Any] = {
        "currency": "INR",
        "inputs": {
            "setup_costs": [
                {"name": "Core MVP & Bank API Integration", "category": "Product", "amount": 220000.0},
                {"name": "Security Audit & Compliance", "category": "Compliance", "amount": 60000.0},
                {"name": "Brand & Launch Site", "category": "Marketing", "amount": 40000.0},
            ],
            "monthly_fixed_expenses": [
                {"name": "Cloud Hosting & Database", "category": "Infrastructure", "amount": 24000.0},
                {"name": "Customer Support & Ops", "category": "Operations", "amount": 42000.0},
                {"name": "Growth & Content Marketing", "category": "Acquisition", "amount": 38000.0},
            ],
            "variable_cost_per_unit": 220.0,
            "selling_price": 1499.0,
            "expected_monthly_units": 140,
            "initial_budget": 800000.0,
            "initial_budget_source": "project",
            "funding_amount": 0.0,
            "currency": "INR",
        },
        "calculations": {
            "total_setup_costs": 320000.0,
            "total_monthly_fixed_expenses": 104000.0,
            "total_variable_expenses": 30800.0,
            "monthly_revenue": 209860.0,
            "monthly_total_expenses": 134800.0,
            "monthly_profit_or_loss": 75060.0,
            "profit_margin_percent": 35.77,
            "contribution_margin_per_unit": 1279.0,
            "break_even_achievable": True,
            "break_even_units": 82,
            "break_even_revenue": 122918.0,
            "break_even_note": "At ₹1,279 contribution margin per subscription, break-even occurs at 82 paying SMBs.",
            "total_available_capital": 800000.0,
            "budget_remaining_after_setup": 480000.0,
            "budget_shortfall": 0.0,
        },
        "scenarios": [
            {
                "name": "low",
                "volume_multiplier": 0.7,
                "assumptions": "Conservative acquisition ramp at 70% of expected monthly paying SMBs.",
                "units_sold": 98,
                "monthly_revenue": 146902.0,
                "total_variable_expenses": 21560.0,
                "monthly_total_expenses": 125560.0,
                "monthly_profit_or_loss": 21342.0,
                "profit_margin_percent": 14.53,
            },
            {
                "name": "medium",
                "volume_multiplier": 1.0,
                "assumptions": "Base case assuming 140 active paying SMB subscriptions per month.",
                "units_sold": 140,
                "monthly_revenue": 209860.0,
                "total_variable_expenses": 30800.0,
                "monthly_total_expenses": 134800.0,
                "monthly_profit_or_loss": 75060.0,
                "profit_margin_percent": 35.77,
            },
            {
                "name": "high",
                "volume_multiplier": 1.4,
                "assumptions": "Upside case with CA/accountant partner referrals lifting volume to 140%.",
                "units_sold": 196,
                "monthly_revenue": 293804.0,
                "total_variable_expenses": 43120.0,
                "monthly_total_expenses": 147120.0,
                "monthly_profit_or_loss": 146684.0,
                "profit_margin_percent": 49.93,
            },
        ],
        "ai_insights": {
            "summary": "Unit economics are healthy with an 85.3% gross contribution margin and comfortable runway after setup costs.",
            "observations": [
                "Break-even at 82 paying accounts leaves a strong 58-account buffer under base-case volume.",
                "Setup capital consumes 40% of the initial ₹8L budget, preserving ₹4.8L for acquisition experiments.",
            ],
            "cost_optimization_suggestions": [
                "Bundle annual billing at a 15% discount to pull forward working capital.",
                "Use usage-based cloud tiers until exceeding 250 active workspaces.",
            ],
            "risks_and_caveats": [
                "Projections exclude founder salaries and GST filings; factor these before full-time scaling.",
                "Churn above 6% monthly would lengthen payback periods significantly.",
            ],
            "disclaimer": FINANCIAL_DISCLAIMER,
        },
        "model_id": "seed/demo-v1",
        "disclaimer": FINANCIAL_DISCLAIMER,
    }

    return [
        {
            "project_id": project_id,
            "user_id": user_id,
            "report_type": REPORT_TYPE_IDEA_ANALYSIS,
            "model_id": "seed/demo-v1",
            "analysis": {
                "executive_summary": (
                    "FinFlow AI is a cashflow forecasting and GST-aware invoicing copilot tailored for "
                    "Indian SMBs and boutique agencies. It unifies bank statements, overdue invoice alerts, "
                    "and 90-day runway simulations in one uncluttered dashboard."
                ),
                "problem_statement": (
                    "Most small businesses track receivables across spreadsheets, WhatsApp reminders, and "
                    "separate accounting tools, discovering cash crunches only days before payroll."
                ),
                "proposed_solution": (
                    "Automated bank-feed ingestion paired with AI-assisted invoice categorization, polite "
                    "WhatsApp/email follow-up scheduling, and rolling 90-day liquidity forecasts."
                ),
                "target_audience": "Service agencies, D2C studios, and SMBs with 5–50 employees in India.",
                "value_proposition": "Prevent surprise cash crunches and cut overdue collections time by half.",
                "strengths": [
                    "Addresses an urgent, recurring pain point tied directly to founder liquidity.",
                    "Strong distribution leverage via chartered accountants and bookkeeping partners.",
                    "High software gross margins with clear subscription pricing tiers.",
                ],
                "risks_and_challenges": [
                    "Trust and data-security objections when connecting bank statements.",
                    "Competition from entrenched accounting platforms adding AI copilots.",
                    "Onboarding friction if manual CSV imports are needed early on.",
                ],
                "key_assumptions": [
                    "SMBs will pay ₹1,499/month for proactive cashflow visibility.",
                    "Accountant referral partnerships can lower CAC below ₹4,500.",
                ],
                "recommended_next_steps": [
                    "Interview 15 agency founders about their current receivables workflow.",
                    "Ship a read-only CSV + Tally import prototype before full bank aggregation.",
                    "Run a 30-day pilot with 5 SMBs to measure overdue payment recovery.",
                ],
                "feasibility_score": 84,
            },
            "created_at": now - timedelta(days=5),
            "updated_at": now - timedelta(days=5),
        },
        {
            "project_id": project_id,
            "user_id": user_id,
            "report_type": REPORT_TYPE_IDEA_VALIDATION,
            "model_id": "seed/demo-v1",
            "analysis": {
                "problem_solution_fit": (
                    "Strong problem-solution fit for cashflow-sensitive service businesses that already "
                    "issue recurring invoices but lack dedicated finance controllers."
                ),
                "strengths": [
                    "Immediate ROI framing when a single recovered invoice covers months of subscription.",
                    "Lightweight workflow complements rather than replaces existing filing software.",
                ],
                "weaknesses": [
                    "Requires clean historical data for accurate 90-day forecasting.",
                    "Longer sales cycles if positioned as an accounting replacement.",
                ],
                "market_opportunities": [
                    "Rising adoption of cloud invoicing and Account Aggregator rails in India.",
                    "Underserved mid-tier agencies outgrowing spreadsheets but priced out of ERPs.",
                ],
                "risks_and_challenges": [
                    "Price sensitivity among micro-businesses under ₹25L annual revenue.",
                    "Data integration maintenance across varied bank statement formats.",
                ],
                "feasibility_assessment": (
                    "Technically feasible within an 8-week MVP cycle using modern REST APIs, "
                    "rule-based ledger parsing, and LLM categorization fallbacks."
                ),
                "key_assumptions": [
                    "Founders review cashflow alerts weekly once configured.",
                    "Read-only statement analysis delivers sufficient value before automated reminders.",
                ],
                "actionable_recommendations": [
                    "Focus initial GTM on 10–40 person digital agencies before horizontal SMBs.",
                    "Offer a 14-day free cashflow health check using one uploaded statement.",
                ],
                "validation_score": 82,
                "score_limitations": (
                    "Demo score generated for sample exploration; validate demand through real customer "
                    "interviews and willingness-to-pay pilots."
                ),
            },
            "created_at": now - timedelta(days=4),
            "updated_at": now - timedelta(days=4),
        },
        {
            "project_id": project_id,
            "user_id": user_id,
            "report_type": REPORT_TYPE_SWOT_ANALYSIS,
            "model_id": "seed/demo-v1",
            "analysis": {
                "strengths": [
                    "Focused cashflow-first UX designed for non-finance founders.",
                    "Healthy unit economics with 82-unit break-even threshold.",
                    "Automated reminders connect insight directly to action.",
                ],
                "weaknesses": [
                    "No established brand trust yet in handling sensitive financial records.",
                    "Small initial team limits concurrent bank/accounting integrations.",
                ],
                "opportunities": [
                    "Partner channel via independent CAs managing 20–50 SMB clients each.",
                    "Expansion into automated GST reconciliation and invoice financing referrals.",
                ],
                "threats": [
                    "Feature bundling by incumbents like Zoho Books or RazorpayX.",
                    "Regulatory updates affecting financial data aggregation APIs.",
                ],
                "strategic_recommendations": [
                    "Lead with simplicity and speed-to-insight (under 5 minutes from signup).",
                    "Build a dedicated multi-client dashboard for partner accountants early.",
                ],
            },
            "created_at": now - timedelta(days=3),
            "updated_at": now - timedelta(days=3),
        },
        {
            "project_id": project_id,
            "user_id": user_id,
            "report_type": REPORT_TYPE_BUSINESS_MODEL_CANVAS,
            "model_id": "seed/demo-v1",
            "analysis": {
                "key_partners": [
                    "Chartered accountant firms & fractional CFOs",
                    "Account Aggregator & payment gateway providers",
                    "Cloud infrastructure & WhatsApp Business API vendors",
                ],
                "key_activities": [
                    "Statement ingestion & categorization engine",
                    "Cashflow forecasting & alert automation",
                    "Partner onboarding and SMB customer success",
                ],
                "key_resources": [
                    "Categorization pipeline & forecasting models",
                    "Secure cloud data architecture",
                    "Founder domain relationships with agency networks",
                ],
                "value_propositions": [
                    "Zero-spreadsheet 90-day cashflow visibility",
                    "Automated overdue invoice nudges with context",
                    "GST-aware expense and runway snapshots",
                ],
                "customer_relationships": [
                    "Self-serve onboarding with guided checklist",
                    "Automated weekly executive digest emails",
                    "Dedicated WhatsApp support for Growth tier",
                ],
                "channels": [
                    "CA & bookkeeping partner referral network",
                    "LinkedIn founder content & free runway calculator",
                    "Direct outreach to agency communities",
                ],
                "customer_segments": [
                    "Digital & creative agencies (5–50 employees)",
                    "B2B consulting studios & boutique IT firms",
                    "Growing D2C brands managing supplier credit cycles",
                ],
                "cost_structure": [
                    "Product engineering & API maintenance",
                    "Cloud hosting, database, and LLM inference",
                    "Customer acquisition & partner revenue share",
                ],
                "revenue_streams": [
                    "Starter SaaS plan at ₹1,499 / month",
                    "Growth plan with multi-entity & WhatsApp nudges at ₹3,499 / month",
                    "Accountant workspace bundle pricing",
                ],
                "assumptions_and_notes": [
                    "Assumes annual-plan incentives improve net cash conversion during year one.",
                ],
            },
            "created_at": now - timedelta(days=3),
            "updated_at": now - timedelta(days=3),
        },
        {
            "project_id": project_id,
            "user_id": user_id,
            "report_type": REPORT_TYPE_FINANCIAL_PLAN,
            "model_id": "seed/demo-v1",
            "analysis": financial_payload,
            "created_at": fin_created,
            "updated_at": fin_created,
        },
        {
            "project_id": project_id,
            "user_id": user_id,
            "report_type": REPORT_TYPE_BUSINESS_PLAN,
            "model_id": "seed/demo-v1",
            "analysis": {
                "sections": {
                    "executive_summary": (
                        "FinFlow AI empowers Indian SMBs and service agencies to stay ahead of cashflow "
                        "volatility without hiring a full-time finance controller. With a ₹8,00,000 initial "
                        "budget and a lean ₹1,499/month subscription model, the business reaches operational "
                        "break-even at just 82 paying customers."
                    ),
                    "problem_statement": (
                        "Founders rely on fragmented bank portals, Excel sheets, and manual follow-ups to "
                        "track receivables, leading to delayed collections and avoidable cash crunches."
                    ),
                    "proposed_solution": (
                        "A lightweight cashflow copilot combining automated statement ingestion, smart "
                        "categorization, 90-day runway modeling, and scheduled payment reminders."
                    ),
                    "product_service_description": (
                        "Web dashboard with drag-and-drop CSV/PDF statement parsing, live burn & margin "
                        "widgets, overdue invoice queues, and weekly founder email digests."
                    ),
                    "target_market": (
                        "Initial beachhead targets 5–50 person digital, marketing, and IT service agencies "
                        "across Bengaluru, Mumbai, Hyderabad, and Delhi NCR."
                    ),
                    "market_and_competitor_analysis": (
                        "Existing accounting suites optimize for compliance and filing rather than real-time "
                        "founder decision-making. FinFlow AI differentiates with speed-to-value and proactive "
                        "collections nudges. Run the Market Research and Competitors tabs to attach live Tavily citations."
                    ),
                    "marketing_and_sales_strategy": (
                        "Combine inbound founder tools (free runway health check) with a partner channel "
                        "rewarding chartered accountants for every active SMB workspace onboarded."
                    ),
                    "business_model": (
                        "Recurring B2B SaaS starting at ₹1,499/month (₹1,279 unit contribution margin after "
                        "₹220 variable inference and messaging cost), with expansion tiers for multi-entity teams."
                    ),
                    "operations_plan": (
                        "Months 1–2: MVP ingestion + dashboard. Month 3: 5-customer closed beta. Months 4–6: "
                        "Automated reminders, CA partner portal, and paid pilot conversion."
                    ),
                    "financial_estimates_narrative": (
                        "Deterministic projections estimate ₹3,20,000 in one-time setup costs and ₹1,04,000 "
                        "in monthly fixed overhead. At 140 paying SMBs, monthly revenue reaches ₹2,09,860 with "
                        "₹75,060 operating profit (35.8% margin). Break-even occurs at 82 paying customers."
                    ),
                    "risks_and_challenges": [
                        "Overcoming SMB hesitation to share financial statements with a new vendor.",
                        "Preventing churn after initial one-time cashflow cleanup.",
                        "Managing support overhead across inconsistent bank statement exports.",
                    ],
                    "future_growth_opportunities": [
                        "Multi-client accountant dashboards for 10x distribution leverage.",
                        "Automated GST input-credit mismatch alerts.",
                        "Working-capital invoice discounting partnerships.",
                    ],
                    "research_findings": [
                        "Run the Market Research module with Tavily enabled to append live verified web findings.",
                    ],
                    "ai_suggestions": [
                        "Launch with a zero-integration CSV upload mode to cut onboarding drop-off.",
                        "Publish anonymized cashflow benchmarks for creative agencies to attract organic leads.",
                    ],
                    "assumptions_and_limitations": [
                        "Financial figures reflect demo input assumptions and exclude founder compensation and taxes.",
                        "Competitive benchmarks should be verified via the Competitors tab before investor meetings.",
                    ],
                    "cited_source_urls": [],
                },
                "financial_snapshot": {
                    "source_report_id": "seed-financial-snapshot",
                    "currency": "INR",
                    "inputs": financial_payload["inputs"],
                    "calculations": financial_payload["calculations"],
                    "scenarios": financial_payload["scenarios"],
                    "disclaimer": FINANCIAL_DISCLAIMER,
                },
                "research_sources": [],
                "source_reports_used": [
                    REPORT_TYPE_IDEA_ANALYSIS,
                    REPORT_TYPE_IDEA_VALIDATION,
                    REPORT_TYPE_SWOT_ANALYSIS,
                    REPORT_TYPE_BUSINESS_MODEL_CANVAS,
                    REPORT_TYPE_FINANCIAL_PLAN,
                ],
                "missing_source_reports": ["market_research", "competitor_analysis"],
                "disclaimer": BUSINESS_PLAN_DISCLAIMER,
            },
            "created_at": now - timedelta(days=1),
            "updated_at": now - timedelta(days=1),
        },
    ]


def _build_campus_reports(
    project_id: str,
    user_id: str,
    now: datetime,
) -> list[dict[str, Any]]:
    """Build lightweight sample reports for the second demo project."""
    return [
        {
            "project_id": project_id,
            "user_id": user_id,
            "report_type": REPORT_TYPE_IDEA_ANALYSIS,
            "model_id": "seed/demo-v1",
            "analysis": {
                "executive_summary": (
                    "CampusPulse transforms lecture slides and syllabus PDFs into adaptive revision "
                    "timelines, bite-sized quizzes, and peer study rooms for engineering undergraduates."
                ),
                "problem_statement": (
                    "Students cram across scattered PDFs and YouTube playlists without knowing which "
                    "exam topics carry the highest weight or weakest mastery."
                ),
                "proposed_solution": (
                    "Syllabus-aware study planner generating daily spaced-repetition cards and mock "
                    "short-answer evaluations grounded in course handouts."
                ),
                "target_audience": "Undergraduate STEM and management students preparing for semester exams.",
                "value_proposition": "Turn passive lecture notes into measurable exam readiness in 20 minutes a day.",
                "strengths": [
                    "High viral potential inside college WhatsApp and Discord study groups.",
                    "Seasonal spikes drive strong organic signups every exam cycle.",
                ],
                "risks_and_challenges": [
                    "Low willingness to pay directly from students without freemium hooks.",
                    "Retention dips sharply between semester finals.",
                ],
                "key_assumptions": [
                    "Freemium exam-pack passes convert at 4–6% during midterms.",
                ],
                "recommended_next_steps": [
                    "Pilot with one 120-student department cohort before expanding.",
                    "Measure Day-14 retention across quiz streaks.",
                ],
                "feasibility_score": 76,
            },
            "created_at": now - timedelta(days=2),
            "updated_at": now - timedelta(days=2),
        }
    ]


def ensure_demo_account_and_data() -> dict[str, Any]:
    """Idempotently ensure the pre-existing demo user and sample projects exist.

    Safe to run repeatedly on startup or via CLI. Never overwrites existing user data
    and never raises out of startup callers when invoked safely.
    """
    settings = get_settings()
    email = settings.demo_user_email.strip().lower()
    password = settings.demo_user_password
    full_name = settings.demo_user_name.strip() or "Alex Rivera"

    if not email or not password:
        logger.info("Demo seeding skipped (empty email or password).")
        return {"user_created": False, "projects_created": 0, "skipped": True}

    users = get_collection("users")
    projects = get_collection("projects")
    reports = get_collection("reports")
    now = datetime.now(UTC)

    user_doc = users.find_one({"email": email})
    user_created = False
    if user_doc is None:
        doc = {
            "email": email,
            "full_name": full_name,
            "hashed_password": hash_password(password),
            "role": Role.USER.value,
            "is_active": True,
            "created_at": now - timedelta(days=7),
            "updated_at": now - timedelta(days=7),
        }
        inserted = users.insert_one(doc)
        user_id = str(inserted.inserted_id)
        user_created = True
        logger.info("Seeded demo user account '%s'.", email)
    else:
        user_id = str(user_doc["_id"])

    existing_count = projects.count_documents({"user_id": user_id})
    projects_created = 0

    if existing_count == 0:
        finflow_doc = {
            "user_id": user_id,
            "title": "FinFlow AI — SMB Cashflow Copilot",
            "description": (
                "Automated bank-statement cashflow forecasting, overdue invoice follow-ups, "
                "and 90-day runway visibility built for Indian agencies and SMBs."
            ),
            "industry": "FinTech",
            "target_location": "India",
            "target_customers": "Service agencies, D2C studios, and SMBs (5–50 employees)",
            "initial_budget": 800000.0,
            "currency": "INR",
            "status": "validated",
            "created_at": now - timedelta(days=6),
            "updated_at": now - timedelta(days=1),
        }
        finflow_id = str(projects.insert_one(finflow_doc).inserted_id)
        reports.insert_many(_build_finflow_reports(finflow_id, user_id, now))
        projects_created += 1

        campus_doc = {
            "user_id": user_id,
            "title": "CampusPulse — Adaptive Study Planner",
            "description": (
                "Syllabus-aware AI study companion turning lecture PDFs into daily revision "
                "timelines, spaced-repetition flashcards, and mock exam quizzes."
            ),
            "industry": "EdTech",
            "target_location": "India & Global",
            "target_customers": "Undergraduate STEM and business students",
            "initial_budget": 250000.0,
            "currency": "INR",
            "status": "analyzing",
            "created_at": now - timedelta(days=3),
            "updated_at": now - timedelta(hours=18),
        }
        campus_id = str(projects.insert_one(campus_doc).inserted_id)
        reports.insert_many(_build_campus_reports(campus_id, user_id, now))
        projects_created += 1

        logger.info("Seeded %d sample startup projects for demo user.", projects_created)

    return {
        "user_created": user_created,
        "email": email,
        "projects_created": projects_created,
        "skipped": False,
    }


def safe_ensure_demo_account_and_data() -> None:
    """Wrapper for app lifespan startup that never crashes the server."""
    try:
        ensure_demo_account_and_data()
    except (DatabaseUnavailableError, PyMongoError, ValueError) as exc:
        logger.warning(
            "Demo account seeding skipped due to database error (error_type=%s).",
            type(exc).__name__,
        )
