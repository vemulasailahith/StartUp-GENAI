&lt;&lt;&lt;&lt;&lt;&lt;&lt; HEAD

# StartupGen AI

Full-stack AI startup idea validation and planning platform featuring **idea analysis**, **validation scoring**, **SWOT matrices**, **Tavily-grounded market & competitor research**, a **9-block Business Model Canvas**, **deterministic Python** `Decimal` **financial modeling**, and **12-section investor-ready business plan generation**.

## Repository Structure

```text
StartUp-GENAI/
├── backend/                 # FastAPI + MongoDB Atlas + GroqCloud + Tavily API
│   ├── app/                 # Routers, schemas, services, seed script
│   ├── tests/               # Pytest suite
│   ├── .env.example         # Backend environment variable template
│   ├── .python-version      # Pinned to 3.12.7 for Render deploys
│   └── requirements.txt     # Python 3.12 & 3.14 compatible ranges
├── frontend/                # React 18 + TypeScript + Vite + Tailwind CSS v4 SPA
│   ├── src/                 # Pages, workspace tabs, AuthContext, API client
│   ├── .env.example         # Frontend environment variable template
│   └── vite.config.ts       # Dev proxy (/api, /health, /ready -> :8000)
├── docs/
│   ├── architecture.md      # System diagrams, data model, security & API reference
│   └── deployment-render.md # Step-by-step Render Blueprint deployment guide
├── figma-plugin/            # Optional Figma UI builder plugin
├── .gitignore               # Root ignore rules (env, venv, node_modules, dist)
└── render.yaml              # Render Blueprint (API web service + static frontend)
```

## Quick Start (Local Development)

### 1. Backend (`http://127.0.0.1:8000`)

From `backend/`:

```powershell
# Recommended on Python 3.12 or 3.14 (prebuilt wheels via updated requirements.txt)
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env   # Fill MONGODB_URI, JWT_SECRET_KEY, GROQ_API_KEY, TAVILY_API_KEY
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

> **Tip (matching Render's Python 3.12 locally with** `uv`**):**
>
> ```powershell
> uv venv --python 3.12 .venv
> uv pip install --python .\.venv\Scripts\python.exe -r requirements.txt
> ```

Verify backend endpoints:

- **Liveness:** `http://127.0.0.1:8000/health`
- **Readiness (MongoDB):** `http://127.0.0.1:8000/ready`
- **Swagger UI:** `http://127.0.0.1:8000/docs`

Run tests:

```powershell
.\.venv\Scripts\python.exe -m pytest tests -q
```

### 2. Frontend (`http://localhost:5173`)

From `frontend/` (in a second terminal):

```powershell
npm install
npm run dev
```

During local development, Vite proxies `/api`, `/health`, and `/ready` to `http://127.0.0.1:8000` (leave `VITE_API_BASE_URL` empty in local dev).

Build & typecheck:

```powershell
npm run typecheck
npm run build
```

## Pre-existing Demo Account (Testing)

When `SEED_DEMO_USER=true` (default in non-test environments), the backend idempotently creates a demo founder account and seeds **2 sample startup projects** (`FinFlow AI` and `CampusPulse`) with saved reports:

- **Email:** `demo@startupgen.ai`
- **Password:** `DemoPass123!`
- **One-click login:** Click **Try Demo** on `/login` (`POST /api/v1/auth/demo-login`).

Disable in strict production by setting `SEED_DEMO_USER=false` and `ENABLE_DEMO_LOGIN=false`.

Manual seed command (from `backend/`):

```powershell
.\.venv\Scripts\python.exe -m app.scripts.seed_demo
```

## Key Environment Variables

- **Backend** (`backend/.env.example`): `MONGODB_URI`, `MONGODB_DATABASE`, `JWT_SECRET_KEY`, `AI_PROVIDER` (`groq` default), `GROQ_API_KEY`, `GROQ_MODEL_ID`, `TAVILY_API_KEY`, `ALLOWED_ORIGINS`, `ALLOWED_ORIGIN_REGEX`, `SEED_DEMO_USER`, `ENABLE_DEMO_LOGIN`, `DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD`.
- **Frontend** (`frontend/.env.example`): `VITE_API_BASE_URL` (empty in local dev; set to deployed FastAPI URL on Render), `VITE_DEV_PROXY_TARGET`.

## Deployment (Render)

1. Push `render.yaml`, `backend/`, and `frontend/` to GitHub.
2. Validate locally (optional, requires Render CLI workspace): `render blueprints validate render.yaml`.
3. Open the Blueprint setup guide in [docs/deployment-render.md](./docs/deployment-render.md).

## Documentation

- **System Architecture:** [docs/architecture.md](./docs/architecture.md)
- **Render Deployment Guide:** [docs/deployment-render.md](./docs/deployment-render.md)
- **Backend Guide:** [backend/README.md](./backend/README.md)
- **Figma Plugin:** [figma-plugin/README.md](./figma-plugin/README.md)
- **Render Blueprint:** [render.yaml](./render.yaml)

## Security Notes

- Never commit `.env` files, API keys, MongoDB URIs, or `JWT_SECRET_KEY`.
- `node_modules/`, `.venv/`, `__pycache__/`, `dist/`, and `*.tsbuildinfo` are excluded via `.gitignore`. =======

# StartupGen AI — Backend

Modular monolithic FastAPI backend for **StartupGen AI**, an AI-based startup idea validation and business plan generator.

> **Current status:** Phase 1 complete (FastAPI skeleton, configuration management, health endpoint, Swagger docs, and unit tests). MongoDB Atlas connection starts in Phase 2.

## Tech Stack (Phase 1)

- Python 3.11+
- FastAPI
- Uvicorn
- Pydantic & Pydantic Settings
- python-dotenv
- Pytest & HTTPX (testing)

## Project Structure

```text
backend/
├── app/
│   ├── __init__.py
│   ├── main.py
│   └── core/
│       ├── __init__.py
│       └── config.py
├── tests/
│   ├── __init__.py
│   └── test_health.py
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

## Endpoints (Phase 1)

- `GET /health` — Service health check
- `GET /docs` — Swagger UI interactive API documentation
- `GET /redoc` — ReDoc API documentation
- `GET /openapi.json` — OpenAPI JSON schema

## Running Tests

From the `backend/` directory:

```powershell
pytest -v
```

> > > > > > > main