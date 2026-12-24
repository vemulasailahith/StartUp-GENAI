# Deploying StartupGen AI to Render

This repository includes a declarative Render Blueprint at [`render.yaml`](../render.yaml) that deploys:

1. **`startupgen-ai-api`** — FastAPI Web Service (`runtime: python`, `rootDir: backend`)
2. **`startupgen-ai-web`** — React + Vite Static Site (`runtime: static`, `rootDir: frontend`, SPA rewrite `/* → /index.html`, security & cache headers)

MongoDB Atlas, GroqCloud, and Tavily run as external managed services connected via environment variables.

---

## 1. Prerequisites

1. **GitHub repository pushed** with `render.yaml`, `backend/`, and `frontend/`:
   ```powershell
   git add -A
   git commit -m "Connect frontend/backend, polish UI, add demo seed & Render Blueprint"
   git push origin main
   ```
2. **MongoDB Atlas cluster** with Network Access allowing Render outbound connections (`0.0.0.0/0` or your Render region's static outbound IPs).
3. **API Keys ready** (never commit these to Git):
   - `GROQ_API_KEY` from [console.groq.com](https://console.groq.com)
   - `TAVILY_API_KEY` from [tavily.com](https://tavily.com)

---

## 2. Deploy via Render Blueprint Deeplink

Once `render.yaml` is pushed to `main`:

1. Open the Render Blueprint link:
   **`https://dashboard.render.com/blueprint/new?repo=https://github.com/vemulasailahith/StartUp-GENAI`**
2. Authorize GitHub access if prompted.
3. Review the two services (`startupgen-ai-api` and `startupgen-ai-web`).
4. Fill in the prompted `sync: false` environment variables (see table below).
5. Click **Apply**.

---

## 3. Environment Variables Reference

### Backend (`startupgen-ai-api`)

| Key | Source | Notes |
| :--- | :--- | :--- |
| `ENVIRONMENT` | Blueprint (`production`) | Disables dev defaults |
| `DEBUG` | Blueprint (`false`) | Safe production setting |
| `API_V1_PREFIX` | Blueprint (`/api/v1`) | Matches frontend client |
| `MONGODB_DATABASE` | Blueprint (`startupgen_ai`) | Atlas DB name |
| `MONGODB_URI` | `sync: false` | Paste your `mongodb+srv://...` connection string |
| `JWT_SECRET_KEY` | `generateValue: true` | Auto-generated strong secret (≥ 32 chars) |
| `JWT_ALGORITHM` | Blueprint (`HS256`) | Required HS256 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Blueprint (`60`) | Token TTL |
| `AI_PROVIDER` | Blueprint (`groq`) | Primary LLM provider |
| `GROQ_MODEL_ID` | Blueprint (`openai/gpt-oss-20b`) | Default GroqCloud model |
| `GROQ_API_KEY` | `sync: false` | Your GroqCloud API key |
| `TAVILY_API_KEY` | `sync: false` | Your Tavily API key |
| `ALLOWED_ORIGINS` | `sync: false` | Set to exact frontend URL, e.g. `https://startupgen-ai-web.onrender.com` |
| `SEED_DEMO_USER` | Blueprint (`true`) | Auto-seeds demo account & sample projects |
| `ENABLE_DEMO_LOGIN` | Blueprint (`true`) | Enables one-click **Try Demo** button (`false` to disable) |
| `DEMO_USER_EMAIL` | Blueprint (`demo@startupgen.ai`) | Pre-existing demo login email |
| `DEMO_USER_PASSWORD` | `sync: false` | Set to `DemoPass123!` (or a custom password) |
| `DEMO_USER_NAME` | Blueprint (`Alex Rivera`) | Demo founder display name |

### Frontend (`startupgen-ai-web`)

| Key | Source | Notes |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `sync: false` | Set to exact backend URL (no trailing slash), e.g. `https://startupgen-ai-api.onrender.com` |

> **Important:** `VITE_API_BASE_URL` is baked into the Vite bundle at build time. After the first deploy confirms your backend's exact `.onrender.com` URL:
> 1. Update `VITE_API_BASE_URL` on `startupgen-ai-web` and trigger a **Manual Deploy → Clear build cache & deploy**.
> 2. Update `ALLOWED_ORIGINS` on `startupgen-ai-api` to match the frontend's exact `https://...onrender.com` URL (no trailing slash) and let it restart.

---

## 4. Validate Blueprint Locally

```powershell
render blueprints validate render.yaml
```

Fix any reported schema or platform errors before pushing.

---

## 5. Post-Deploy Verification Checklist

1. **Backend liveness**: `GET https://<api>.onrender.com/health` → `200 OK` with `{"status":"ok", ...}`.
2. **Database readiness**: `GET https://<api>.onrender.com/ready` → `200 OK` with `{"status":"ready","database":"connected"}`.
3. **Swagger docs**: Open `https://<api>.onrender.com/docs`.
4. **Frontend load**: Open `https://<web>.onrender.com` and confirm the top navbar badge shows **API Online**.
5. **SPA refresh test**: Navigate directly to `https://<web>.onrender.com/login` and reload (`Ctrl+R`) — should return the login view (not 404).
6. **Demo login test**: Click **Try Demo** on `/login` — should sign in, show 2 sample projects (`FinFlow AI` and `CampusPulse`), and load saved reports across tabs.
7. **Live AI generation test**: Open a project and run **Market Research** or **SWOT** to verify GroqCloud + Tavily keys in production.

---

## 6. Notes on Free Tier

- Free Render web services spin down after inactivity; the first request after idle takes ~30–50 seconds. The frontend gracefully shows `"Checking"` until the backend responds.
- To disable the demo account later in production, set `SEED_DEMO_USER=false` and `ENABLE_DEMO_LOGIN=false` on `startupgen-ai-api`.
