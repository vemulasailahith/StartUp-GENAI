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
