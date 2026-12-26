# Operational Runbook — Crunchy Release Board (Task 4)

**Service:** `crunchy-t4-backend` & `crunchy-t4-frontend`  
**Owner:** Kishore T (`kishore-043`)  
**Target Rollback SLA:** `< 5 minutes` from incident detection to verified healthy recovery  

---

## 1. Architecture & Environments

| Environment | Purpose | Trigger | URL | Database |
|---|---|---|---|---|
| **Local** | Developer parity stack | `docker compose up --build` | `http://localhost:8080` (UI), `:5000` (API) | `mongo:7` container |
| **Staging** | Pre-release verification & chaos drills | Automatic on merge to `main` | `<STAGING_FRONTEND_URL>` / `<STAGING_BACKEND_URL>` | Staging MongoDB Atlas DB |
| **Production** | Live user traffic | Manual approval after Staging passes | `<PROD_FRONTEND_URL>` / `<PROD_BACKEND_URL>` | Production MongoDB Atlas DB |

### Container Image Budgets (Enforced in CI)
- **Backend (`backend/Dockerfile`):** Multi-stage `node:22-alpine` (`deps` -> `runner` as non-root `node` user) — **Budget: `< 200 MB`**
- **Frontend (`frontend/Dockerfile`):** Multi-stage `node:22-alpine` build -> `nginx:1.27-alpine` runtime — **Budget: `< 60 MB`**

---

## 2. Secrets Management & Rotation Policy

**Rule:** Secrets are **never** committed to Git (`.env` is gitignored) and **never** baked into Docker images (`.dockerignore` blocks `.env*`; CI explicitly asserts `/app/.env` does not exist inside the built image).

### Secret Locations
1. **GitHub Repository -> Settings -> Environments (`staging` & `production`):**
   - `RENDER_STAGING_BACKEND_HOOK`, `RENDER_STAGING_FRONTEND_HOOK`
   - `RENDER_PROD_BACKEND_HOOK`, `RENDER_PROD_FRONTEND_HOOK`
   - Environment Variables: `STAGING_BACKEND_URL`, `STAGING_FRONTEND_URL`, `STAGING_API_URL`, `PROD_BACKEND_URL`, `PROD_FRONTEND_URL`
2. **Render Dashboard -> Service -> Environment (Secret Store):**
   - `MONGODB_URI` (separate credentials for Staging vs Production)
   - `CORS_ORIGIN`
   - `ALERT_WEBHOOK_URL` (Discord/Slack/BetterStack incoming webhook)

### Secret Rotation Procedure
1. Generate a new database password or webhook URL in MongoDB Atlas / Alert provider.
2. Update `MONGODB_URI` or `ALERT_WEBHOOK_URL` in Render's **Environment** tab for `staging` first, verify `/ready` returns `200`, then update `production`.
3. Revoke the old database user/secret only after both services report healthy on `/ready`.

---

## 3. How to Deploy

### Standard Change Flow (PR -> Staging -> Production)
1. **Create a Pull Request** targeting `main`.
   - `.github/workflows/ci.yml` automatically runs backend lint, backend tests (against `mongo:7`), frontend lint, frontend tests, Vite production build, multi-stage Docker builds, image size budget checks, and `.env` leakage checks.
   - Branch protection on `main` blocks merging if any check is red.
2. **Merge PR to `main` -> Automated Staging Deploy:**
   - `.github/workflows/cd-pipeline.yml` runs `verify-and-build`, pushes immutable SHA-tagged images (`ghcr.io/<owner>/crunchy-t4-backend:<sha>`) to GHCR, triggers the Render Staging deploy hooks, and runs `scripts/verify-deploy.mjs` against `<STAGING_BACKEND_URL>/health` and `/ready`.
3. **Manual Promotion -> Production:**
   - Once Staging is verified green, open the workflow run in GitHub Actions, click **Review deployments**, select `production`, and click **Approve and deploy**.
   - GitHub Actions promotes the exact tested `<sha>` image to `:production` and triggers Render Production deploy hooks + health verification.

---

## 4. How to Roll Back (Target: < 5 Minutes)

Use this immediately if Staging or Production fails `/health`, `/ready`, or triggers a 5xx error-rate alert after a deploy.

### Option A: Automated GitHub Actions Rollback (Preferred — Immutable SHA)
1. Identify the last known-good commit SHA from **GitHub Actions -> CD Pipeline** (or `git log --oneline -n 10`).
2. Go to **GitHub -> Actions -> `Emergency Rollback (< 5 min SLA)` -> Run workflow**.
3. Fill in:
   - `environment`: `staging` or `production`
   - `target_sha`: full 40-char commit SHA of the last good build
   - `reason`: short incident description (e.g., `Broken /health probe in commit abc1234`)
4. Approve the environment gate if rolling back `production`.
5. The workflow re-tags the known-good GHCR image, triggers Render redeploy, and polls `/health` + `/ready` until `200 OK`, printing total elapsed seconds.

### Option B: Render Dashboard One-Click Rollback (Fastest UI Fallback)
1. Open the affected service in **Render Dashboard -> Events**.
2. Locate the previous healthy deploy entry and click **Rollback to this deploy**.
3. Verify `GET <SERVICE_URL>/health` and `GET <SERVICE_URL>/ready` return `200 OK`.

---

## 5. Rehearsed Rollback Drill (Staging)

### How to Execute the Drill
1. Record start state: verify Staging `/health` returns `200 OK` and note the known-good commit SHA (`GOOD_SHA`).
2. Introduce a deliberately broken commit on a branch and merge to Staging (e.g., temporarily make `/health` return `503` or set `SIMULATE_UNHEALTHY=true` in Render Staging env):
   - Observe Render health check failing and restarting the unhealthy container, and `cd-pipeline.yml` failing `verify-deploy.mjs`.
   - Observe UptimeRobot / BetterStack firing a downtime alert.
3. Start stopwatch (`T0`) and trigger `.github/workflows/rollback.yml` with `environment=staging` and `target_sha=<GOOD_SHA>` (or Render Rollback).
4. Stop stopwatch (`T1`) once `GET <STAGING_BACKEND_URL>/health` and `/ready` return `200 OK` and uptime monitor recovers.

### Timed Rollback Record
| Field | Value |
|---|---|
| **Date / UTC Time** | _[Record after running live Staging drill]_ |
| **Environment** | `staging` |
| **Broken SHA / Cause** | _[e.g., deliberate `/health` 503 failure]_ |
| **Restored Known-Good SHA** | _[Record `GOOD_SHA`]_ |
| **Detection Time** | _[e.g., `0m 35s` via CI verify + UptimeRobot]_ |
| **Rollback Execution Time (`T1 - T0`)** | _[Must be `< 5m 00s`]_ |
| **Verification** | `GET /health` -> `200`, `GET /ready` -> `200` |

---

## 6. Troubleshooting: What to Check When It's Slow or Unhealthy

1. **Check Liveness & Readiness Probes:**
   - `curl -i <BACKEND_URL>/health` -> If `503`, container health flag or process failed; Render will auto-restart.
   - `curl -i <BACKEND_URL>/ready` -> If `503` with `database: "disconnected"`, the process is alive but MongoDB Atlas connectivity is broken.
2. **Check Error-Rate & Latency Telemetry:**
   - `curl <BACKEND_URL>/metrics` -> Inspect `errorRatePct`, `serverErrors5xx`, `avgLatencyMs`, and `alertsTriggered`.
3. **Inspect Structured Logs (Pino):**
   - Open **Render Dashboard -> Logs** and filter by `"level":50` (error) or `"requestId"` from the failing HTTP `X-Request-ID` response header.
4. **Database & Network Checks:**
   - Verify MongoDB Atlas cluster status and Network Access IP allowlist.
   - Confirm `MONGODB_URI` in Render Secret Store matches the target environment's cluster.
5. **Recent Deploy Correlation:**
   - Compare `gitSha` returned by `GET /health` against recent commits. If the regression started immediately after a deploy, **roll back first, debug second**.

---

## 7. Monitoring & Alerting Configuration

### External Uptime Monitor (UptimeRobot / BetterStack Free Tier)
1. Create HTTP(S) monitor #1: `GET <PROD_BACKEND_URL>/health` (interval: `5 min` on UptimeRobot free / `3 min` on BetterStack).
2. Create HTTP(S) monitor #2: `GET <PROD_BACKEND_URL>/ready` (catches database outages even if Node process stays up).
3. Create HTTP(S) monitor #3: `GET <STAGING_BACKEND_URL>/health` (catches broken staging builds).
4. Attach alert contacts: email + Slack/Discord webhook.

### Application 5xx Error-Rate Alerting
- `backend/src/utils/metrics.js` tracks every response status code.
- If `totalRequests >= ERROR_RATE_MIN_REQUESTS` (default `10`) and 5xx percentage `>= ERROR_RATE_THRESHOLD_PCT` (default `5%`), it logs a structured `ALERT` and sends a JSON POST to `ALERT_WEBHOOK_URL` (with a 5-minute cooldown).

---

## 8. Escalation & Who to Call

| Role | Primary Contact | Backup | When to Page |
|---|---|---|---|
| **On-Call Engineer / Service Owner** | Kishore T (`@kishore-043`) | Team Lead | Any Production `/health` or `/ready` down `> 2 min`, or 5xx rate `> 5%` |
| **Database / Infra Admin** | MongoDB Atlas Console / Render Support | On-Call Engineer | `GET /ready` reports `database: "disconnected"` after verifying credentials |
| **Release Manager** | Repo Maintainer | On-Call Engineer | Manual `production` promotion approval or emergency rollback authorization |
