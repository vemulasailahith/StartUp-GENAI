# StartupGen AI — Backend

Modular monolithic FastAPI backend for **StartupGen AI**, an AI-based startup idea validation and business plan generator.

> **Current status:** Phase 4 complete (User and Admin Dashboard APIs with MongoDB aggregations, explicit projections, and role isolation).

## Tech Stack (Phase 4)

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
│   │       └── dashboard.py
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
│   │   └── dashboard.py
│   └── services/
│       ├── __init__.py
│       └── dashboard_service.py
├── tests/
│   ├── __init__.py
│   ├── test_auth.py
│   ├── test_dashboard.py
│   ├── test_health.py
│   └── test_mongodb.py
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

## Endpoints (Phase 4)

- `GET /health` — Service liveness check (returns HTTP 200 even if MongoDB is disconnected)
- `GET /ready` — Service readiness check (HTTP 200 when MongoDB ping succeeds, HTTP 503 otherwise)
- `POST /api/v1/auth/register` — Register a new user account (always assigned `user` role)
- `POST /api/v1/auth/login` — Authenticate and receive an HS256 JWT access token
- `GET /api/v1/auth/me` — Get the currently authenticated user's profile
- `GET /api/v1/dashboard` — Get the authenticated user's dashboard summary (`recent_limit` 1–20)
- `GET /api/v1/admin/dashboard` — Get platform-wide admin dashboard analytics (admin role only; `recent_limit` 1–20, `days` 1–365)
- `GET /docs` — Swagger UI interactive API documentation
- `GET /redoc` — ReDoc API documentation
- `GET /openapi.json` — OpenAPI JSON schema

## Running Tests

From the `backend/` directory:

```powershell
pytest -v
```
