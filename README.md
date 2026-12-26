# CrunchyCode Task 4 — Deploy Like a Team, Not a Person

A full-stack containerized application (`React + Vite` frontend, `Node.js + Express + Mongoose` backend, `MongoDB` database) with multi-stage Docker builds, local `docker-compose` parity, automated GitHub Actions PR verification, Staging-first continuous deployment, manual Production promotion, health/readiness probes, 5xx error-rate alerting, and an automated `< 5 minute` rollback workflow documented in [`RUNBOOK.md`](./RUNBOOK.md).

---

## Repository Structure

```text
crunchy-fullstack-eng-t4-kishore043/
├── .github/workflows/
│   ├── ci.yml              # PR gates: lint, test, multi-stage build, size budget, secret check
│   ├── cd-pipeline.yml     # Merge to main -> Staging deploy -> Manual Production promotion
│   └── rollback.yml        # Manual emergency rollback to any immutable GHCR commit SHA
├── backend/
│   ├── src/                # Express 5 API, /health, /ready, /metrics, CRUD, error-rate alerter
│   ├── tests/              # Health, readiness, error-rate alerting, and CRUD tests
│   ├── Dockerfile          # Multi-stage node:22-alpine (< 200 MB budget, non-root user)
│   └── .dockerignore
├── frontend/
│   ├── src/                # React + Vite release dashboard
│   ├── tests/              # Unit test
│   ├── nginx.conf          # Nginx config with /healthz & SPA fallback
│   ├── Dockerfile          # Multi-stage node build -> nginx:1.27-alpine (< 60 MB budget)
│   └── .dockerignore
├── scripts/
│   └── verify-deploy.mjs   # Polls /health and /ready after Staging/Prod deploys or rollbacks
├── docker-compose.yml      # Local parity stack: mongo:7 + backend + frontend
├── render.yaml             # Render Staging & Production service blueprint
├── RUNBOOK.md              # Operational handover, rollback drill log, troubleshooting, escalation
└── package.json            # Root convenience scripts
```

---

## Quick Start (Local)

### 1. Run with Docker Compose (Local Parity)
```bash
docker compose up --build -d
```
- Frontend: `http://localhost:8080`
- Backend API & Health: `http://localhost:5000/health`, `http://localhost:5000/ready`, `http://localhost:5000/metrics`

### 2. Run Lint, Tests & Production Build Without Docker
```bash
npm --prefix backend install
npm --prefix frontend install
npm run lint
npm test
npm run build:frontend
```

---

## Cloud Setup Checklist (GitHub + Render + Uptime Monitor)

1. **Create GitHub Repository** named `crunchy-fullstack-eng-t4-kishore043` and push `main`.
2. **Enable Branch Protection on `main`** (`Settings -> Branches`):
   - Require pull request before merging.
   - Require status checks to pass: `Backend Lint, Test & Docker Build` and `Frontend Lint, Test, Build & Docker Budget`.
3. **Create GitHub Environments** (`Settings -> Environments`):
   - `staging`: add secrets `RENDER_STAGING_BACKEND_HOOK`, `RENDER_STAGING_FRONTEND_HOOK` and vars `STAGING_BACKEND_URL`, `STAGING_FRONTEND_URL`, `STAGING_API_URL`.
   - `production`: enable **Required reviewers** (manual promotion gate!) and add secrets `RENDER_PROD_BACKEND_HOOK`, `RENDER_PROD_FRONTEND_HOOK` and vars `PROD_BACKEND_URL`, `PROD_FRONTEND_URL`.
4. **Provision Services on Render** using [`render.yaml`](./render.yaml) and add `MONGODB_URI`, `CORS_ORIGIN`, and `ALERT_WEBHOOK_URL` in Render's Secret Store.
5. **Configure UptimeRobot / BetterStack** to monitor `<BACKEND_URL>/health` and `<BACKEND_URL>/ready`.
6. **Rehearse Staging Rollback** following [`RUNBOOK.md`](./RUNBOOK.md#5-rehearsed-rollback-drill-staging) and record the timed duration.
