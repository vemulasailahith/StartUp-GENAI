# StartupGen AI — Backend

Modular monolithic FastAPI backend for **StartupGen AI**, an AI-based startup idea validation and business plan generator.

> **Current status:** Phase 13 Step 5 complete (Saved Reports Management, Milestones & Progress Tracking, Startup Idea Comparison, and dynamic PDF/DOCX/PPTX Exports).

## Tech Stack (Phase 13)

- Python 3.11+
- FastAPI
- Uvicorn
- MongoDB Atlas (PyMongo + dnspython)
- Pydantic, Pydantic Settings & email-validator
- python-dotenv
- PyJWT & pwdlib[argon2]
- ReportLab, python-docx & python-pptx (PDF, DOCX & PPTX exports)
- Pytest & HTTPX (testing)

## Project Structure

```text
backend/
├── app/
│   ├── __init__.py
│   ├── main.py
│   ├── api/
│   │   ├── __init__.py
│   │   ├── deps.py
│   │   └── routes/
│   │       ├── __init__.py
│   │       ├── admin.py
│   │       ├── analysis.py
│   │       ├── auth.py
│   │       ├── business_plan.py
│   │       ├── canvas.py
│   │       ├── comparison.py
│   │       ├── dashboard.py
│   │       ├── exports.py
│   │       ├── finance.py
│   │       ├── mentor.py
│   │       ├── milestones.py
│   │       ├── pitch_deck.py
│   │       ├── projects.py
│   │       └── reports.py
│   ├── core/
│   │   ├── __init__.py
│   │   ├── config.py
│   │   └── security.py
│   ├── database/
│   │   ├── __init__.py
│   │   └── mongodb.py
│   ├── schemas/
│   │   ├── __init__.py
│   │   ├── analysis.py
│   │   ├── auth.py
│   │   ├── business_plan.py
│   │   ├── canvas.py
│   │   ├── comparison.py
│   │   ├── dashboard.py
│   │   ├── finance.py
│   │   ├── mentor.py
│   │   ├── milestone.py
│   │   ├── pitch_deck.py
│   │   ├── project.py
│   │   └── report.py
│   └── services/
│       ├── __init__.py
│       ├── ai_service.py
│       ├── analysis_service.py
│       ├── business_plan_service.py
│       ├── canvas_service.py
│       ├── comparison_service.py
│       ├── dashboard_service.py
│       ├── export_service.py
│       ├── financial_service.py
│       ├── mentor_service.py
│       ├── milestone_service.py
│       ├── pitch_deck_service.py
│       ├── project_service.py
│       ├── rate_limit_service.py
│       ├── report_service.py
│       └── research_service.py
├── tests/
│   ├── __init__.py
│   ├── test_ai_service_extensions.py
│   ├── test_analysis.py
│   ├── test_auth.py
│   ├── test_business_plan.py
│   ├── test_canvas.py
│   ├── test_comparison.py
│   ├── test_dashboard.py
│   ├── test_e2e_workflow.py
│   ├── test_exports.py
│   ├── test_finance.py
│   ├── test_groq_provider.py
│   ├── test_health.py
│   ├── test_mentor.py
│   ├── test_milestones.py
│   ├── test_mongodb.py
│   ├── test_pitch_deck.py
│   ├── test_projects.py
│   ├── test_rate_limiting.py
│   ├── test_reports.py
│   ├── test_research_competitors.py
│   └── test_validation_swot.py
├── .env.example
├── .gitignore
├── README.md
└── requirements.txt
```

## Setup

From the `backend/` directory:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Adjust values in `.env` as needed (do not commit `.env`).

## Running the Server

From the `backend/` directory:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Endpoints (Phase 13)

- `GET /health` — Service liveness check (returns HTTP 200 even if MongoDB is disconnected)
- `GET /ready` — Service readiness check (HTTP 200 when MongoDB ping succeeds, HTTP 503 otherwise)
- `POST /api/v1/auth/register` — Register a new user account (always assigned `user` role)
- `POST /api/v1/auth/login` — Authenticate and receive an HS256 JWT access token
- `GET /api/v1/auth/me` — Get the currently authenticated user's profile
- `GET /api/v1/dashboard` — Get the authenticated user's dashboard summary (`recent_limit` 1–20)
- `GET /api/v1/admin/dashboard` — Get platform-wide admin dashboard analytics (admin role only; `recent_limit` 1–20, `days` 1–365)
- `POST /api/v1/projects` — Create a startup project (always owned by current user, `status="draft"`)
- `GET /api/v1/projects` — List the authenticated user's projects (`status`, `industry`, `page`, `limit`, `sort_by`, `sort_order`)
- `GET /api/v1/projects/{project_id}` — Get one owned project by ID
- `PATCH /api/v1/projects/{project_id}` — Partially update an owned project and refresh `updated_at`
- `DELETE /api/v1/projects/{project_id}` — Delete an owned project by ID (`204`)
- `POST /api/v1/analysis/{project_id}` — Generate and save an AI startup idea analysis report for an owned project (`201`)
- `GET /api/v1/analysis/{project_id}` — Retrieve the latest saved AI idea analysis report for an owned project (`200`)
- `POST /api/v1/analysis/{project_id}/validate` — Generate (`201`) or reuse (`200`) an AI idea validation report (`force_refresh=true` to regenerate)
- `GET /api/v1/analysis/{project_id}/validate` — Retrieve the latest saved AI idea validation report without calling AI (`200`)
- `POST /api/v1/analysis/{project_id}/swot` — Generate (`201`) or reuse (`200`) an AI SWOT analysis report (`force_refresh=true` to regenerate)
- `GET /api/v1/analysis/{project_id}/swot` — Retrieve the latest saved AI SWOT analysis report without calling AI (`200`)
- `POST /api/v1/analysis/{project_id}/research` — Retrieve Tavily sources and generate (`201`) or reuse (`200`) grounded market research (`force_refresh=true` to refresh)
- `GET /api/v1/analysis/{project_id}/research` — Retrieve the latest saved market research report without calling Tavily or AI (`200`)
- `POST /api/v1/analysis/{project_id}/competitors` — Retrieve Tavily sources and generate (`201`) or reuse (`200`) grounded competitor analysis (`force_refresh=true` to refresh)
- `GET /api/v1/analysis/{project_id}/competitors` — Retrieve the latest saved competitor analysis report without calling Tavily or AI (`200`)
- `POST /api/v1/canvas/{project_id}` — Generate (`201`) or reuse (`200`) a 9-block Business Model Canvas (`force_refresh=true` to regenerate)
- `GET /api/v1/canvas/{project_id}` — Retrieve the latest saved Business Model Canvas without calling AI (`200`)
- `POST /api/v1/finance/{project_id}` — Calculate deterministically (`Decimal`, default `INR`), optionally attach AI commentary, and save a fresh financial plan snapshot (`201`)
- `GET /api/v1/finance/{project_id}` — Retrieve the latest saved financial plan snapshot without calling AI (`200`)
- `POST /api/v1/business-plan/{project_id}` — Generate (`201`) or reuse (`200`) a 12-section business plan from saved upstream reports (`force_refresh=true` to regenerate)
- `GET /api/v1/business-plan/{project_id}` — Retrieve the latest saved business plan without calling AI (`200`)
- `POST /api/v1/mentor/conversations` — Start a general or project-linked AI Mentor conversation (`201`)
- `GET /api/v1/mentor/conversations` — List the authenticated user's AI Mentor conversations (`project_id`, `page`, `limit`)
- `GET /api/v1/mentor/conversations/{conversation_id}` — Retrieve an owned AI Mentor conversation with full ordered history (`200`)
- `POST /api/v1/mentor/conversations/{conversation_id}/messages` — Send a follow-up question and atomically persist both turns (`200`; `409` on conflict or message cap)
- `DELETE /api/v1/mentor/conversations/{conversation_id}` — Delete an owned AI Mentor conversation (`204`)
- `POST /api/v1/pitch-deck/{project_id}` — Generate (`201`) or reuse (`200`) a 10-slide pitch deck from saved upstream reports (`force_refresh=true` to regenerate)
- `GET /api/v1/pitch-deck/{project_id}` — Retrieve the latest saved pitch deck without calling AI (`200`)
- `GET /api/v1/reports/project/{project_id}` — List saved report summaries for an owned project (`report_type`, `page`, `limit`)
- `GET /api/v1/reports/{report_id}` — Retrieve full saved report detail for an owned report (`200`)
- `DELETE /api/v1/reports/{report_id}` — Delete one owned saved report without touching projects or sibling reports (`204`)
- `POST /api/v1/milestones/{project_id}` — Create a milestone for an owned project (`201`)
- `GET /api/v1/milestones/{project_id}` — List milestones (`status` filter) and project-wide progress summary (`200`)
- `PATCH /api/v1/milestones/{milestone_id}` — Partially update an owned milestone (`200`)
- `DELETE /api/v1/milestones/{milestone_id}` — Delete one owned milestone (`204`)
- `POST /api/v1/comparisons` — Compare 2–5 owned projects with optional external Tavily competitor research (`201` new / `200` reused)
- `GET /api/v1/comparisons` — List saved comparison summaries (`page`, `limit`)
- `GET /api/v1/comparisons/{report_id}` — Retrieve a saved comparison report without calling AI or Tavily (`200`)
- `GET /api/v1/reports/{report_id}/download?format=pdf|docx|pptx` — Download an owned business plan (`pdf`/`docx`) or pitch deck (`pptx`) dynamically in memory
- `GET /api/v1/business-plan/{project_id}/export?format=pdf|docx` — Export the latest saved business plan as PDF or DOCX
- `GET /api/v1/pitch-deck/{project_id}/export?format=pptx` — Export the latest saved pitch deck as a 16:9 11-slide PPTX
- `GET /docs` — Swagger UI interactive API documentation
- `GET /redoc` — ReDoc API documentation
- `GET /openapi.json` — OpenAPI JSON schema

## Running Tests

From the `backend/` directory:

```powershell
pytest -v
```

## Production Deployment (Render + MongoDB Atlas + Vercel)

### Required Environment Variables
Set these in Render Environment Variables (never commit `.env` or secrets):
- `ENVIRONMENT=production`
- `DEBUG=false`
- `MONGODB_URI=<your MongoDB Atlas SRV connection string>`
- `MONGODB_DATABASE=startupgen_ai`
- `JWT_SECRET_KEY=<strong random secret >= 32 chars>`
- `ALLOWED_ORIGINS=https://your-frontend.vercel.app` (exact comma-separated Vercel origins; `*` and `localhost` are rejected in production)
- `TRUST_PROXY_HEADERS=true` (enables trusted `X-Forwarded-For` client IP resolution behind Render's edge proxy)
- `AI_PROVIDER=groq`
- `GROQ_API_KEY=<your GroqCloud API key>`
- `GROQ_MODEL_ID=openai/gpt-oss-20b`
- `TAVILY_API_KEY=<your Tavily API key>`
- Optional rate-limit tuning: `RATE_LIMIT_ENABLED=true`, `RATE_LIMIT_AUTH_REQUESTS=10`, `RATE_LIMIT_AUTH_WINDOW_SECONDS=60`, `RATE_LIMIT_AI_REQUESTS=30`, `RATE_LIMIT_AI_WINDOW_SECONDS=60`

### Render Deployment Steps
1. Use the repository-root `render.yaml` Blueprint (or create a Python Web Service with Root Directory `backend`).
2. Build Command: `pip install --upgrade pip && pip install -r requirements.txt`
3. Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips='*'`
4. Health Check Path: `/health` (liveness, returns HTTP `200`).
5. Readiness Check: `GET /ready` (verifies live MongoDB Atlas ping and index readiness, returns HTTP `200` or `503`).
6. In MongoDB Atlas Network Access, allow Render outbound IPs (or `0.0.0.0/0` with strong credentials) and ensure your Atlas user has read/write + `createIndex` permissions on `startupgen_ai`.
