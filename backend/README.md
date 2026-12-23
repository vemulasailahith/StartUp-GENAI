# StartupGen AI — Backend

Modular monolithic FastAPI backend for **StartupGen AI**, an AI-based startup idea validation and business plan generator.

> **Current status:** Phase 5 complete (Startup Project Creation and CRUD APIs with strict owner isolation, pagination, filtering, and sorting).

## Tech Stack (Phase 5)

- Python 3.11+
- FastAPI
- Uvicorn
- MongoDB Atlas (PyMongo + dnspython)
- Pydantic, Pydantic Settings & email-validator
- python-dotenv
- PyJWT & pwdlib[argon2]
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
│   │       ├── auth.py
│   │       ├── dashboard.py
│   │       └── projects.py
│   ├── core/
│   │   ├── __init__.py
│   │   ├── config.py
│   │   └── security.py
│   ├── database/
│   │   ├── __init__.py
│   │   └── mongodb.py
│   ├── schemas/
│   │   ├── __init__.py
│   │   ├── auth.py
│   │   ├── dashboard.py
│   │   └── project.py
│   └── services/
│       ├── __init__.py
│       ├── dashboard_service.py
│       └── project_service.py
├── tests/
│   ├── __init__.py
│   ├── test_auth.py
│   ├── test_dashboard.py
│   ├── test_health.py
│   ├── test_mongodb.py
│   └── test_projects.py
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

## Endpoints (Phase 5)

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
- `GET /docs` — Swagger UI interactive API documentation
- `GET /redoc` — ReDoc API documentation
- `GET /openapi.json` — OpenAPI JSON schema

## Running Tests

From the `backend/` directory:

```powershell
pytest -v
```
