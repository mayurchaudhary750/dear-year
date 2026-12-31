# DEPLOYMENT.md — Production Deployment & Operations Guide

> **Status:** Draft v1.0 — Pre-Launch Readiness Guide  
> **Note:** Review remaining blockers in the Prompt 6 QA & Security Report before opening public production traffic.

---

## 1. Architecture Topology

```text
Internet (HTTPS / TLS 1.3)
  └── Reverse Proxy / Load Balancer (Caddy / Nginx / Cloudflare / Fly / Railway)
        ├── /*         ──► Next.js (`apps/web`, port 3000)
        │                    └── /api/v1/* proxied via `API_PROXY_TARGET` (same-origin CSRF cookies)
        └── (Internal) ──► NestJS API (`apps/api`, port 4000)
                             ├── PostgreSQL 16+ (private network, SSL required)
                             ├── Redis 7+ (optional via `REDIS_URL` for distributed rate limiting)
                             └── S3/R2 bucket (`STORAGE_DRIVER=s3`) or persistent volume (`STORAGE_LOCAL_DIR`)
```

Keep `apps/web` and `apps/api` behind the same public origin via Next.js `/api/v1/*` rewrites or reverse-proxy path routing so `HttpOnly` session cookies and the `lt_csrf` double-submit cookie remain strictly same-origin.

---

## 2. Environment Variables (Validated at Boot)

All backend variables are validated by Zod in [env.schema.ts](apps/api/src/common/env.schema.ts). Invalid or missing production settings abort startup immediately.

| Variable | Required in Prod | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables strict cookie, HTTPS, and secret checks |
| `PORT` | `4000` | API bind port |
| `TRUST_PROXY` | e.g. `1` | Exact reverse-proxy hop count so `req.ip` & rate limits work per client |
| `WEB_ORIGIN` | `https://...` | Must use `https://` in production; used for CORS + CSRF `Origin` allowlist |
| `API_BASE_URL` | `https://...` | Must use `https://` in production |
| `PUBLIC_APP_URL` | `https://...` | Must use `https://` in production; prefix for `/s/<token>` URLs |
| `NEXT_PUBLIC_API_BASE_URL` | `/api/v1` | Keep same-origin relative path for proxy & CSRF cookies |
| `NEXT_PUBLIC_APP_URL` | `https://...` | Non-secret canonical web URL |
| `API_PROXY_TARGET` | `http://api:4000` | Internal upstream URL for Next.js `/api/v1/*` rewrite |
| `DATABASE_URL` | PostgreSQL URI | Use TLS (`?sslmode=require`) in production |
| `DATABASE_DIRECT_URL` | PostgreSQL URI | Non-pooled connection for migrations when using PgBouncer |
| `AUTH_SESSION_SECRET` | 32+ random bytes | Generate via `openssl rand -hex 32`; placeholder strings rejected in prod |
| `COOKIE_SECURE` | `true` | **Mandatory** in production (enforced by boot validator) |
| `COOKIE_DOMAIN` | Optional | Leave unset for host-only cookies (recommended with same-origin proxy) |
| `ARGON2_MEMORY_KB` | `65536` | 64 MiB Argon2id memory cost |
| `ENABLE_SWAGGER` | `false` | Leave disabled in production (unauthenticated UI otherwise) |
| `STORAGE_DRIVER` | `s3` or `local` | Supports AWS S3, Cloudflare R2, MinIO, Backblaze B2 via SigV4 (`s3`) or persistent disk (`local`) |
| `STORAGE_LOCAL_DIR` | When `STORAGE_DRIVER=local` | Mount persistent disk & include in backups |
| `S3_ENDPOINT` / `S3_BUCKET` / `S3_REGION` / `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | When `STORAGE_DRIVER=s3` | All required & validated at boot when `STORAGE_DRIVER=s3` |
| `REDIS_URL` | Recommended in multi-instance prod | `redis://` or `rediss://` distributed `ThrottlerStorage` (falls back to bounded local map if unreachable) |
| `EMAIL_DRIVER` | `resend` (or `smtp`/`console`) | `resend` requires `RESEND_API_KEY`; `smtp` requires `SMTP_HOST` + `SMTP_PORT`; `EMAIL_FROM` sets sender |
| `SENTRY_DSN` | Optional | Enables zero-dependency Sentry Envelope reporting for unhandled 5xx errors (PII/token-scrubbed) |
| `MEDIA_MAX_BYTES` | `10485760` | 10 MiB max (matches DB `CHECK` constraint; decoded/re-encoded via `sharp`) |

> Node 22+ supports native env loading: `node --env-file=.env apps/api/dist/main.js`. Never commit `.env`.

---

## 3. Database Migrations

1. Apply forward-only migrations before shifting traffic:
   ```bash
   apps/api/node_modules/.bin/prisma migrate deploy --schema apps/api/prisma/schema.prisma
   ```
2. The initial migration (`apps/api/prisma/migrations/20261221164356_init/migration.sql`) already bundles:
   - All tables, enums, foreign keys, and base indexes
   - Partial unique indexes (`users_email_lower_key`, `tracking_years_single_default_key`, module preference uniqueness)
   - Domain `CHECK` constraints across dates, ratings, habit intervals, weights, workouts, finance direction/transfers, budgets, learning, and share view counts
   - Generated `journal_entries.search_vector` `tsvector` + GIN indexes
3. **Never** edit an already-applied migration. Always use `prisma migrate dev --name <desc>` locally and `prisma migrate deploy` in CI/CD.

---

## 4. Backup Strategy & Restore Drill

### Automated daily backup (example cron / managed PITR)
Enable managed PITR (7–30 day retention) on PostgreSQL, or schedule encrypted daily `pg_dump` backups alongside `STORAGE_LOCAL_DIR` snapshots:

```bash
# Database dump (compressed custom format)
pg_dump --format=custom --no-owner --no-privileges "$DATABASE_DIRECT_URL" > "backups/life_tracker_$(date -u +%Y%m%dT%H%M%SZ).dump"

# Media & export volume snapshot
tar -czf "backups/storage_$(date -u +%Y%m%dT%H%M%SZ).tar.gz" -C /var/lib/life-tracker storage
```

Store encrypted copies off-host (e.g., encrypted S3/R2 bucket with lifecycle retention) and restrict IAM access to backup writer only.

### Quarterly restore drill (required before launch)
1. Provision an empty scratch PostgreSQL 16 instance.
2. Run: `pg_restore --clean --if-exists --no-owner --dbname="$RESTORE_DB_URL" backups/life_tracker_<ts>.dump`.
3. Confirm row counts (`users`, `habit_logs`, `finance_transactions`, `journal_entries`) and verify `SELECT 1` + `/api/v1/health/ready` against the restored database.
4. Record restore duration (RTO) and backup age (RPO).

---

## 5. Health Checks, Logging & Monitoring

- **Liveness probe:** `GET /api/v1/health/live` (HTTP `200`, process running)
- **Readiness probe:** `GET /api/v1/health/ready` (HTTP `200`, executes `SELECT 1` against Postgres)
- **Request tracing:** Every API response returns `meta.requestId` / `X-Request-Id`.
- **Log safety:** `structured-logger.ts` emits single-line redacted JSON logs (escaping-safe scrubbing of cookies, `authorization`, passwords, tokens, and query strings); `ApiExceptionFilter` never emits stack traces, SQL, or request bodies to clients.
- **Error tracking:** Opt-in `SENTRY_DSN` enables zero-dependency Sentry Envelope reporting for unhandled 5xx errors (`error-tracker.ts`) with secret/query scrubbing and 5s timeout.
- **Background cleanup:** `CleanupService` runs hourly (`.unref()`) to expire old archive files, reap stuck `PROCESSING` exports (>15 min), and remove stale `.quarantine` media uploads atomically.
- **Recommended external monitoring:** Add Prometheus/uptime alerting on `/api/v1/health/ready`, HTTP 5xx rate, Postgres connections, storage usage, and export failure rate.

---

## 6. Local Verification Commands

```bash
# Typecheck + unit tests + build
pnpm --filter @life-tracker/shared-types build
pnpm --filter @life-tracker/validation build
pnpm -r typecheck
pnpm -r test
pnpm --filter @life-tracker/api build
pnpm --filter @life-tracker/web build

# Live integration, leap-year, INR finance, privacy & IDOR suite
node apps/api/test/integration-smoke.mjs

# Lightweight HTTP load & latency benchmark (p50/p95/p99, RPS, 429s)
node apps/api/test/load-bench.mjs
```

---

## 7. Real-Time Metrics, Slow-Request Anomaly Logs & Alerting

- **Metrics endpoint:** `GET /api/v1/health/metrics` returns uptime, bounded 500-sample `p50`/`p95`/`p99` latency, request totals (`2xx`/`3xx`/`4xx`/`429`/`5xx`), `slowRequests`, `errorRatePct`, and RSS `memoryMb`.
  - In `production`, this endpoint returns `404` unless `METRICS_TOKEN` (≥ 16 chars) is set; when set, callers must send `Authorization: Bearer <METRICS_TOKEN>` (constant-time comparison).
- **Slow-request anomaly warnings:** Any HTTP request taking ≥ `SLOW_REQUEST_THRESHOLD_MS` (default `2000` ms) emits a structured `warn` log with `context: "HTTP_SLOW_ANOMALY"` and `thresholdMs`.
- **Recommended external alert rules (poll every 60s):**
  - `GET /api/v1/health/ready` fails 2 consecutive checks → **Page / High**
  - `requests.errorRatePct > 1%` over 5 min → **Page / High**
  - `latencyMs.p95 > 1000` ms over 10 min → **Warn / Medium**
  - `requests.slowRequests` increases by ≥ 5 in 5 min → **Warn / Medium**
  - Spike in `requests.status429` (> 20/min) → **Warn** (bot/abuse or client retry loop)

---

## 8. Global Ops Kill Switches (Instant Feature Flags)

Flip these env vars and restart the API container to disable risky or abused write paths immediately without altering code or user data (endpoints return `503 FEATURE_DISABLED`):

| Env Var | Default | Controls |
| --- | --- | --- |
| `ALLOW_SIGNUPS` | `true` | `POST /api/v1/auth/register` |
| `ENABLE_EXPORTS` | `true` | `POST /api/v1/exports` |
| `ENABLE_PUBLIC_SHARES` | `true` | `POST /api/v1/shares/links` |

Current flag states are surfaced safely in `GET /api/v1/meta/capabilities` (`data.features`).

---

## 9. Credential & Secret Rotation Schedule

| Secret | Cadence | Rotation Notes |
| --- | --- | --- |
| `AUTH_SESSION_SECRET` | Every 90 days (or immediately on incident) | Rotating invalidates active access tokens & signed media URLs; coordinate during low-traffic window |
| `DATABASE_URL` / DB password | Every 180 days | Create secondary role/password, switch API, verify `/health/ready`, revoke old role |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Every 90 days | Issue new bucket-scoped key pair, deploy, verify upload + download, revoke old pair |
| `RESEND_API_KEY` / SMTP creds | Every 180 days | Verify `forgot-password` / `verify-email` test delivery after cutover |
| `METRICS_TOKEN` | Every 180 days | Update scraper + API env together |

---

## 10. Cloud Budget Alerts & Environment Isolation

- **Environment separation:** Keep completely isolated credentials, Postgres databases, S3 buckets, and `AUTH_SESSION_SECRET` values across `development`, `staging` (recommended mirror before prod deploys), and `production`.
- **Budget alerts (configure on day 1 of cloud provisioning):** Set billing alerts at **50%**, **80%**, and **100%** of expected monthly spend on hosting, PostgreSQL, S3/R2 storage & egress, Redis, and Resend email.
- **Future AI guardrails (not active today — zero LLM calls in codebase):** Before adding any AI feature, require Zod-validated JSON output, prompt version control, PII scrubbing pre-prompt, explicit per-user rate/cost caps, timeout limits, adversarial evaluation tests, and an env kill switch (`ENABLE_AI_FEATURES=false`).

---

## 11. Incident Postmortem Template

After any `P0`/`P1` outage or data/security incident, record a short markdown note:
1. **Summary & Severity** (duration, affected routes/users, user impact).
2. **Timeline (UTC)** (detection, mitigation / kill switch, resolution).
3. **Root Cause & Contributing Factors** (include `requestId` samples and logs).
4. **Preventive Actions** (regression test added, alert threshold tuned, owner, due date).
