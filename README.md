# StartupGen AI

AI-powered startup idea validation, Tavily-grounded market research, 9-block Business Model Canvas, deterministic financial modeling, and 12-section business plan generation.

## Repository Structure

```text
StartUp-GENAI/
├── backend/                # FastAPI + MongoDB Atlas + GroqCloud + Tavily API
├── frontend/               # React 18 + TypeScript + Vite + Tailwind CSS v4 SPA
├── docs/
│   ├── architecture.md     # System diagrams, data model, security & API reference
│   └── deployment-render.md# Step-by-step Render Blueprint deployment guide
├── figma-plugin/           # Optional Figma UI builder plugin
└── render.yaml             # Render Blueprint (API web service + static frontend)
```

## Quick Start (Local Development)

### 1. Backend (`http://127.0.0.1:8000`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env   # Fill MONGODB_URI, JWT_SECRET_KEY, GROQ_API_KEY, TAVILY_API_KEY
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify health:
- Liveness: `http://127.0.0.1:8000/health`
- Readiness (MongoDB): `http://127.0.0.1:8000/ready`
- Swagger docs: `http://127.0.0.1:8000/docs`

### 2. Frontend (`http://localhost:5173`)

```powershell
cd frontend
npm install
npm run dev
```

In development, Vite proxies `/api`, `/health`, and `/ready` directly to `http://127.0.0.1:8000` (see [`frontend/vite.config.ts`](./frontend/vite.config.ts)).

## Pre-existing Demo Account (Testing)

When `SEED_DEMO_USER=true` (enabled by default in non-test environments), the backend idempotently creates a demo founder account and seeds **2 sample startup projects** with pre-populated reports (`FinFlow AI` and `CampusPulse`):

- **Email:** `demo@startupgen.ai`
- **Password:** `DemoPass123!`
- **One-click login:** Click **Try Demo** on `/login` (calls `POST /api/v1/auth/demo-login`).

Manual seed command (from `backend/`):
```powershell
python -m app.scripts.seed_demo
```

## Documentation & Deployment

- **Architecture:** [docs/architecture.md](./docs/architecture.md)
- **Render Deployment:** [docs/deployment-render.md](./docs/deployment-render.md)
- **Backend Guide:** [backend/README.md](./backend/README.md)
- **Blueprint Config:** [render.yaml](./render.yaml)
