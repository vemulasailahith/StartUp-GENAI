# StartupGen AI — Backend

Modular monolithic FastAPI backend for **StartupGen AI**, powering authentication, project management, AI startup validation, Tavily-grounded research, Business Model Canvas, deterministic financial modeling, 12-section business plans, and demo workspace seeding.

## Tech Stack

- **Python 3.12+** (pinned to `3.12.7` in `.python-version` for Render; `requirements.txt` also supports Python 3.14)
- **FastAPI** & **Uvicorn**
- **MongoDB Atlas** (`pymongo`, `dnspython`)
- **Pydantic v2** & **Pydantic Settings** (`email-validator`, `python-dotenv`)
- **Security**: `PyJWT` (HS256) & `pwdlib[argon2]` (Argon2id)
- **AI & Search**: GroqCloud (default `openai/gpt-oss-20b`), optional local Ollama, legacy Hugging Face fallback, and **Tavily REST API**
- **Testing**: `pytest` & `httpx`

## Project Structure

```text
backend/
├── app/
│   ├── main.py                  # App factory, CORS, lifespan (DB + demo seed), /health, /ready
│   ├── api/
│   │   ├── deps.py              # JWT extraction & role guards
│   │   └── routes/              # auth, dashboard, admin, projects, analysis, canvas, finance, business_plan
│   ├── core/                    # config.py, security.py
│   ├── database/                # mongodb.py (singleton + idempotent indexes)
│   ├── schemas/                 # Strict Pydantic v2 contracts
│   ├── services/                # ai, research, analysis, canvas, finance, business_plan, project, dashboard, seed
│   └── scripts/
│       └── seed_demo.py         # CLI demo seeder: python -m app.scripts.seed_demo
├── tests/                       # Pytest suite
├── .env.example
├── .gitignore
├── .python-version
├── README.md
└── requirements.txt
```

## Setup & Running Locally

From `backend/`:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Fill in `MONGODB_URI`, `JWT_SECRET_KEY` (32+ chars), `GROQ_API_KEY`, and `TAVILY_API_KEY` in `.env` (never commit `.env`).

Start the API server:

```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

> **Note for Python 3.14 / Render parity:** To use Python 3.12 locally with `uv`:
> ```powershell
> uv venv --python 3.12 .venv
> uv pip install --python .\.venv\Scripts\python.exe -r requirements.txt
> ```

## Demo Account Seeding

On startup (when `SEED_DEMO_USER=true` and `ENVIRONMENT != "test"`), the backend idempotently seeds:
- **User:** `demo@startupgen.ai` / `DemoPass123!` (`DEMO_USER_NAME=Alex Rivera`)
- **Sample Projects:** `FinFlow AI` (6 saved reports) & `CampusPulse` (1 saved report)

Manual CLI run:
```powershell
.\.venv\Scripts\python.exe -m app.scripts.seed_demo
```

## Endpoints Overview

- **Health:** `GET /health`, `GET /ready`
- **Auth:** `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `GET /api/v1/auth/demo-info`, `POST /api/v1/auth/demo-login`
- **Dashboards:** `GET /api/v1/dashboard`, `GET /api/v1/admin/dashboard` (admin only)
- **Projects:** `POST`, `GET`, `GET /{id}`, `PATCH /{id}`, `DELETE /{id}` under `/api/v1/projects`
- **Analysis:** `POST`/`GET /api/v1/analysis/{id}` plus `/validate`, `/swot`, `/research`, `/competitors` (`?force_refresh=true` to regenerate)
- **Canvas:** `POST`/`GET /api/v1/canvas/{id}`
- **Finance:** `POST`/`GET /api/v1/finance/{id}` (deterministic `Decimal`, default `INR`)
- **Business Plan:** `POST`/`GET /api/v1/business-plan/{id}` (12-section synthesis)
- **OpenAPI:** `/docs`, `/redoc`, `/openapi.json`

## Running Tests

```powershell
.\.venv\Scripts\python.exe -m pytest tests -q
```
