# StartupGen AI — Backend

Modular monolithic FastAPI backend for **StartupGen AI**, an AI-based startup idea validation and business plan generator.

> **Current status:** Phase 2 complete (MongoDB Atlas PyMongo manager, indexes, lifespan integration, and `/ready` endpoint). Authentication starts in Phase 3.

## Tech Stack (Phase 2)

- Python 3.11+
- FastAPI
- Uvicorn
- MongoDB Atlas (PyMongo + dnspython)
- Pydantic & Pydantic Settings
- python-dotenv
- Pytest & HTTPX (testing)

## Project Structure

```text
backend/
├── app/
│   ├── __init__.py
│   ├── main.py
│   ├── core/
│   │   ├── __init__.py
│   │   └── config.py
│   └── database/
│       ├── __init__.py
│       └── mongodb.py
├── tests/
│   ├── __init__.py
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

## Endpoints (Phase 2)

- `GET /health` — Service liveness check (returns HTTP 200 even if MongoDB is disconnected)
- `GET /ready` — Service readiness check (HTTP 200 when MongoDB ping succeeds, HTTP 503 otherwise)
- `GET /docs` — Swagger UI interactive API documentation
- `GET /redoc` — ReDoc API documentation
- `GET /openapi.json` — OpenAPI JSON schema

## Running Tests

From the `backend/` directory:

```powershell
pytest -v
```
