# StartupGen AI — System Architecture

> Comprehensive technical architecture for **StartupGen AI**, a full-stack AI startup idea validation, grounded market research, deterministic financial planning, and 12-section business plan platform.

---

## 1. System Overview

StartupGen AI is organized as a **decoupled SPA frontend + modular monolithic FastAPI backend**:

- **Frontend (`frontend/`)**: React 18, TypeScript, Vite, Tailwind CSS v4, React Router v6, and `lucide-react`. Served via Vite dev proxy in development and as a Render Static Site (CDN) in production.
- **Backend (`backend/`)**: FastAPI (Python 3.11/3.12), Pydantic v2, Pydantic Settings, PyMongo (MongoDB Atlas), Argon2id password hashing (`pwdlib`), and HS256 JWT (`PyJWT`).
- **AI Inference Layer**: OpenAI-compatible REST client supporting **GroqCloud** (default: `openai/gpt-oss-20b`), optional local **Ollama**, or legacy **Hugging Face** router fallback.
- **Grounded Web Research**: **Tavily REST API** retrieves live web sources before synthesis; URLs cited by the model are strictly verified against retrieved sources.
- **Deterministic Financial Engine**: Pure Python `Decimal` arithmetic calculates setup totals, unit contribution margin, break-even units/revenue, capital shortfall, and Low (`0.7×`) / Medium (`1.0×`) / High (`1.4×`) scenarios—AI only adds narrative commentary.

```mermaid
flowchart LR
    User["Browser / Founder"] -->|"HTTPS / SPA"| Web["React + Vite Frontend\n(Render Static Site)"]
    Web -->|"REST + Bearer JWT\nCORS"| API["FastAPI Backend\n(Render Web Service)"]

    subgraph BackendLayers["FastAPI Layered Monolith"]
        Routes["API Routers\n/api/v1/*"] --> Deps["Auth & RBAC Deps\nget_current_user"]
        Deps --> Services["Domain Services\n(analysis, research, canvas,\nfinance, business_plan, seed)"]
    end

    API --> Routes
    Services -->|"PyMongo (Sync)"| Mongo[("MongoDB Atlas\nusers · projects · reports")]
    Services -->|"OpenAI-compat REST"| LLM["GroqCloud / Ollama / HF"]
    Services -->|"REST Search API"| Tavily["Tavily Web Search"]
```

---

## 2. Backend Layered Architecture

```text
backend/app/
├── main.py                     # FastAPI factory, CORS, lifespan (MongoDB + demo seeding), /health, /ready
├── core/
│   ├── config.py               # Pydantic Settings loaded from env / backend/.env
│   └── security.py             # Argon2id hashing, HS256 JWT encode/decode & secret validation
├── database/
│   └── mongodb.py              # Managed MongoClient singleton, allowlist, idempotent indexes
├── schemas/                    # Strict Pydantic v2 request/response contracts & validators
│   ├── auth.py
│   ├── project.py
│   ├── dashboard.py
│   ├── analysis.py
│   ├── canvas.py
│   ├── finance.py
│   └── business_plan.py
├── api/
│   ├── deps.py                 # Bearer token extraction, current user lookup, role guards
│   └── routes/                 # Thin HTTP controllers mapping domain errors to status codes
│       ├── auth.py             # register, login, me, demo-info, demo-login
│       ├── dashboard.py        # authenticated user dashboard summary
│       ├── admin.py            # platform-wide admin analytics (role=admin)
│       ├── projects.py         # paginated CRUD scoped by owner user_id
│       ├── analysis.py         # idea analysis, validation, SWOT, research, competitors
│       ├── canvas.py           # 9-block Business Model Canvas
│       ├── finance.py          # deterministic financial modeling
│       └── business_plan.py    # 12-section plan synthesizer
├── services/                   # Core business logic & external integrations
│   ├── ai_service.py           # Prompt construction, retries, strict JSON/schema parsing
│   ├── research_service.py     # Tavily REST client, URL normalization & source mapping
│   ├── analysis_service.py     # Persistence, reuse-vs-refresh, URL verification
│   ├── canvas_service.py       # Canvas persistence & reuse logic
│   ├── financial_service.py    # Decimal math engine + optional AI commentary
│   ├── business_plan_service.py# Upstream report aggregation & verbatim snapshot copying
│   ├── project_service.py      # Ownership-enforced project CRUD
│   ├── dashboard_service.py    # Aggregation helpers for user & admin dashboards
│   └── seed_service.py         # Idempotent pre-existing demo user & sample projects seeding
└── scripts/
    └── seed_demo.py            # Standalone CLI runner: python -m app.scripts.seed_demo
```

### Design Invariants
1. **Strict Ownership Isolation**: Every project and report query filters on both `project_id` and `user_id` (`current_user.id`). Cross-user access returns `404 Not Found` rather than leaking existence.
2. **Degraded Startup Mode**: If MongoDB is unreachable at boot, `/health` still returns `200 OK` (liveness) while `/ready` returns `503 Service Unavailable` (readiness). Data routes return `503`.
3. **Reuse by Default**: `POST` on `validate`, `swot`, `research`, `competitors`, `canvas`, and `business-plan` returns the latest saved report (`200 OK`) unless `?force_refresh=true` is passed (`201 Created`).
4. **No Hallucinated Sources or Numbers**:
   - Research and competitor citations are validated against normalized Tavily URLs retrieved in that request.
   - Financial calculations run exclusively in Python `Decimal` and are copied verbatim into the Business Plan snapshot.

---

## 3. Frontend Architecture

```text
frontend/src/
├── main.tsx                    # React 18 root
├── App.tsx                     # BrowserRouter, AuthProvider, RequireAuth route guards
├── index.css                   # Tailwind v4 @theme tokens, utilities, print styles
├── types/api.ts                # TypeScript mirrors of backend Pydantic schemas
├── lib/
│   ├── api.ts                  # Typed fetch client, Bearer token injection, 401 handler, backendUrl()
│   └── format.ts               # INR/USD currency formatting, relative dates, status metadata
├── context/
│   └── AuthContext.tsx         # Session hydration (/me), login, demoLogin, register, logout
├── components/
│   ├── BrandMark.tsx           # Vector mark
│   ├── Charts.tsx              # Lightweight SVG ProgressRing, Sparkline, SlimBarChart
│   ├── ProjectModal.tsx        # Create/edit startup project modal
│   ├── UiPrimitives.tsx        # StatusPill, ErrorBanner, LoadingCard, EmptyModuleState
│   ├── WorkspaceLayout.tsx     # Edge-to-edge dark sidebar, live API status indicator, top bar
│   └── workspace/              # 8 modular startup pipeline views
│       ├── IdeaAnalysisTab.tsx
│       ├── ValidationTab.tsx
│       ├── SwotTab.tsx
│       ├── ResearchTab.tsx
│       ├── CompetitorsTab.tsx
│       ├── CanvasTab.tsx
│       ├── FinanceTab.tsx
│       └── BusinessPlanTab.tsx
└── pages/
    ├── LandingPage.tsx         # Marketing page with live API status & interactive 3-tab preview
    ├── AuthPage.tsx            # Sign in / register + one-click Demo Account card
    ├── DashboardPage.tsx       # Founder KPIs, active project spotlight, status chart, activity
    ├── ProjectsPage.tsx        # Filterable, sortable, paginated project grid
    ├── ProjectWorkspacePage.tsx# Sticky 01–08 module pipeline & saved report orchestration
    └── AdminDashboardPage.tsx  # Role-gated platform analytics
```

### Routing Table

| Route | Auth Required | Component |
| :--- | :--- | :--- |
| `/` | Public | `LandingPage` |
| `/login` | Public (`?demo=1` highlights demo card) | `AuthPage` (`login`) |
| `/register` | Public | `AuthPage` (`register`) |
| `/dashboard` | JWT (`RequireAuth`) | `DashboardPage` |
| `/projects` | JWT (`RequireAuth`, `?new=1` opens modal) | `ProjectsPage` |
| `/projects/:projectId` | JWT (`RequireAuth`, `?tab=<module>`) | `ProjectWorkspacePage` |
| `/admin` | JWT + `role === "admin"` | `AdminDashboardPage` |

### Frontend ↔ Backend Connectivity
- **Development**: `vite.config.ts` proxies `/api`, `/health`, and `/ready` to `VITE_DEV_PROXY_TARGET` (default `http://127.0.0.1:8000`). `VITE_API_BASE_URL` remains empty.
- **Production**: `VITE_API_BASE_URL` is set at build time to the deployed FastAPI origin (e.g. `https://startupgen-ai-api.onrender.com`). The backend `ALLOWED_ORIGINS` (and optional `ALLOWED_ORIGIN_REGEX`) must include the deployed frontend origin.
- **401 Handling**: Any `401` on an authenticated call clears the stored JWT and triggers `UNAUTHORIZED_EVENT` / `AuthContext.logout()`, returning the user cleanly to `/login`.
- **Health Monitoring**: Both `LandingPage` and `WorkspaceLayout` probe `/ready` (falling back to `/health`) to show live **API & DB Connected / DB Degraded / API Offline** status.

---

## 4. AI & Grounded Research Pipeline

```mermaid
sequenceDiagram
    actor User as Founder
    participant UI as React Workspace
    participant API as FastAPI Route
    participant Svc as Domain Service
    participant DB as MongoDB Atlas
    participant Tav as Tavily API
    participant LLM as GroqCloud / LLM

    User->>UI: Click "Run Market Research"
    UI->>API: POST /api/v1/analysis/{id}/research?force_refresh=false
    API->>Svc: run_market_research(owner_id, project_id)
    Svc->>DB: Check project ownership & latest saved report
    alt Cached report exists and not force_refresh
        DB-->>Svc: Existing report
        Svc-->>UI: 200 OK (saved report)
    else Generate fresh report
        Svc->>Tav: POST /search (query derived from project)
        Tav-->>Svc: Retrieved web sources (title, url, snippet)
        Svc->>LLM: Structured JSON prompt + retrieved sources
        LLM-->>Svc: JSON synthesis
        Svc->>Svc: Validate Pydantic schema & cited URLs ⊆ Tavily URLs
        Svc->>DB: Insert new report document
        Svc-->>UI: 201 Created (report + verified sources)
    end
```

### Upstream Synthesis in Business Plan (`08`)
When generating a **12-section Business Plan**, `business_plan_service.py`:
1. Fetches the latest saved documents for all 7 upstream report types (`idea_analysis`, `idea_validation`, `swot_analysis`, `market_research`, `competitor_analysis`, `business_model_canvas`, `financial_plan`).
2. Records `source_reports_used` and `missing_source_reports` explicitly.
3. Deduplicates Tavily `research_sources` across market research and competitors.
4. Copies the latest `financial_plan` verbatim into `financial_snapshot` (never letting the LLM alter numbers).
5. Calls the LLM with a compact upstream context to generate the 12 sections plus research findings, suggestions, and assumptions.

---

## 5. Data Model & MongoDB Collections

Managed indexes are defined in `backend/app/database/mongodb.py` (`INDEX_SPECS`) and applied idempotently during connection.

```mermaid
erDiagram
    USERS ||--o{ PROJECTS : owns
    PROJECTS ||--o{ REPORTS : generates
    USERS ||--o{ REPORTS : owns
    PROJECTS ||--o{ MILESTONES : tracks
    USERS ||--o{ CONVERSATIONS : owns

    USERS {
        ObjectId _id PK
        string email UK
        string full_name
        string hashed_password
        string role "user | admin"
        bool is_active
        datetime created_at
        datetime updated_at
    }

    PROJECTS {
        ObjectId _id PK
        string user_id FK
        string title
        string description
        string industry
        string target_location
        string target_customers
        float initial_budget
        string currency "INR | USD | EUR | GBP"
        string status "draft|analyzing|validated|in_progress|completed|archived"
        datetime created_at
        datetime updated_at
    }

    REPORTS {
        ObjectId _id PK
        string project_id FK
        string user_id FK
        string report_type
        string model_id
        string search_provider "optional (tavily)"
        string search_query "optional"
        object analysis "typed payload per report_type"
        datetime created_at
        datetime updated_at
    }
```

### Approved Collections & Indexes

| Collection | Index Name | Keys | Unique |
| :--- | :--- | :--- | :--- |
| `users` | `idx_users_email_unique` | `(email ASC)` | Yes |
| `projects` | `idx_projects_user_updated` | `(user_id ASC, updated_at DESC)` | No |
| `reports` | `idx_reports_project_created` | `(project_id ASC, created_at DESC)` | No |
| `conversations` | `idx_conversations_user_created` | `(user_id ASC, created_at DESC)` | No |
| `milestones` | `idx_milestones_project_status` | `(project_id ASC, status ASC)` | No |

---

## 6. Security Model

- **Password Hashing**: `pwdlib[argon2]` (Argon2id recommended parameters). Plain-text passwords are never logged or stored.
- **JWT Tokens**: Signed with `HS256`, minimum 32-character non-placeholder `JWT_SECRET_KEY`. Required claims: `sub`, `role`, `type="access"`, `iat`, `exp`.
- **RBAC**: Self-registration always assigns `role="user"`. `/api/v1/admin/dashboard` enforces `require_admin`.
- **CORS**: Explicit origin list via `ALLOWED_ORIGINS` (normalized by stripping whitespace and trailing slashes) plus optional `ALLOWED_ORIGIN_REGEX`.
- **Demo Account Controls**: Controlled via `SEED_DEMO_USER` and `ENABLE_DEMO_LOGIN`. Operators can disable one-click demo login in strict production environments by setting `ENABLE_DEMO_LOGIN=false` and `SEED_DEMO_USER=false`.
- **Safe Error Handling**: Database URIs, API keys, and raw driver traces are never exposed in HTTP responses or logs.

---

## 7. API Endpoint Reference

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Liveness check (`200 OK` even in degraded mode) |
| `GET` | `/ready` | Public | Readiness check (`200` if MongoDB ping succeeds, else `503`) |
| `POST` | `/api/v1/auth/register` | Public | Register a new `user` account |
| `POST` | `/api/v1/auth/login` | Public | Authenticate with email/password for JWT |
| `GET` | `/api/v1/auth/me` | Bearer | Return current user profile |
| `GET` | `/api/v1/auth/demo-info` | Public | Check whether demo login is enabled |
| `POST` | `/api/v1/auth/demo-login` | Public | Seed (if enabled) and issue JWT for demo account |
| `GET` | `/api/v1/dashboard` | Bearer | User summary KPIs, recent projects, activity |
| `GET` | `/api/v1/admin/dashboard` | Admin | Platform analytics (`days`, `recent_limit`) |
| `POST` | `/api/v1/projects` | Bearer | Create project (`status="draft"`) |
| `GET` | `/api/v1/projects` | Bearer | Paginated/filtered/sorted project list |
| `GET` | `/api/v1/projects/{id}` | Bearer | Read single owned project |
| `PATCH` | `/api/v1/projects/{id}` | Bearer | Partially update owned project |
| `DELETE` | `/api/v1/projects/{id}` | Bearer | Delete owned project (`204`) |
| `POST`/`GET` | `/api/v1/analysis/{id}` | Bearer | Generate or read Idea Analysis |
| `POST`/`GET` | `/api/v1/analysis/{id}/validate` | Bearer | Generate/reuse (`?force_refresh`) or read Validation |
| `POST`/`GET` | `/api/v1/analysis/{id}/swot` | Bearer | Generate/reuse or read SWOT Analysis |
| `POST`/`GET` | `/api/v1/analysis/{id}/research` | Bearer | Tavily-grounded Market Research |
| `POST`/`GET` | `/api/v1/analysis/{id}/competitors` | Bearer | Tavily-grounded Competitor Analysis |
| `POST`/`GET` | `/api/v1/canvas/{id}` | Bearer | 9-block Business Model Canvas |
| `POST`/`GET` | `/api/v1/finance/{id}` | Bearer | Deterministic financial snapshot + optional AI insights |
| `POST`/`GET` | `/api/v1/business-plan/{id}` | Bearer | 12-section Business Plan synthesis |

Interactive OpenAPI docs are served at `/docs` (Swagger UI), `/redoc` (ReDoc), and `/openapi.json`.

---

## 8. Render Deployment Topology

```mermaid
flowchart TD
    Repo["GitHub Repo\nvemulasailahith/StartUp-GENAI"] --> Blueprint["render.yaml Blueprint"]
    Blueprint --> Web["Static Site: startupgen-ai-web\nrootDir: frontend · publish: dist\nSPA rewrite /* -> /index.html"]
    Blueprint --> API["Web Service: startupgen-ai-api\nrootDir: backend · Python 3.12\nuvicorn app.main:app --port $PORT"]
    API --> Atlas[("External: MongoDB Atlas")]
    API --> Groq["External: GroqCloud API"]
    API --> Tavily["External: Tavily Search API"]
    Web -->|"HTTPS (VITE_API_BASE_URL)"| API
```

See [deployment-render.md](./deployment-render.md) for the exact step-by-step rollout checklist.
