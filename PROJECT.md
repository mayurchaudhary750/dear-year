# PROJECT.md — Architectural Rules & Engineering Standards

> **Mandatory Reading:** Read this file before modifying code in any phase.  
> **Status:** Draft v1.0 — Awaiting Review  
> **Default Launch Year:** `2027` (never hardcoded; driven by `tracking_years` + user preferences)

---

## 1. Tech Stack

| Layer | Technology | Rationale |
| --- | --- | --- |
| **Package Manager & Monorepo** | `pnpm` workspaces (+ optional Turborepo task runner) | Fast, deterministic lockfile, strict phantom-dependency isolation |
| **Language** | TypeScript (strict mode everywhere) | Single language end-to-end; compile-time contracts |
| **Frontend** | Next.js (App Router), React | SSR for public marketing & `/s/[token]`, clean nested layouts, optimized fonts & assets |
| **Styling & Components** | Tailwind CSS + shadcn/ui (Radix primitives) + Lucide icons | Accessible, customizable minimalist system; zero heavyweight UI bloat |
| **Charts** | Recharts | Composable SVG charts, responsive containers, easy custom styling to match design tokens |
| **Backend** | NestJS (modular REST API) | Clear DI container, modules, guards, interceptors, OpenAPI/Swagger first-class |
| **Database & ORM** | PostgreSQL 16+ with Prisma ORM | Strong relational integrity, native `DATE`/`TIMESTAMPTZ`/`BIGINT`/`CHECK` support |
| **Password Hashing** | Argon2id (`@node-rs/argon2` or `argon2`) | Memory-hard, modern OWASP recommendation |
| **Validation** | Shared Zod schemas (`packages/validation`) + NestJS validation pipes | Single source of truth so frontend and backend validation agree |
| **Media Processing** | `sharp` (server-side verification, resize, EXIF strip) | Prevents malicious SVG/spoofed payloads & strips GPS metadata |
| **Share Card Export** | Satori + Resvg (`@resvg/resvg-js`) or browser-safe fallback *(see ADR-005)* | Crisp, deterministic `1080×1920` and `1080×1080` PNGs with embedded fonts |
| **Testing** | Vitest (shared/web unit), Jest/Vitest (NestJS unit + integration w/ Postgres), Playwright (E2E) | Fast feedback plus real database & browser verification |
| **API Docs** | `@nestjs/swagger` (OpenAPI 3.1) | Always-synced API contract + Swagger UI disabled/protected in prod |

---

## 2. Monorepo Structure

```text
2027-life-tracker/
├── apps/
│   ├── web/                          # Next.js App Router frontend
│   │   ├── public/                   # Static brand assets (favicon, og image, self-hosted fallback assets)
│   │   ├── src/
│   │   │   ├── app/                  # Route groups: (marketing), (auth), (onboarding), (app), s/[token]
│   │   │   ├── components/
│   │   │   │   ├── ui/               # shadcn/ui primitives (Button, Dialog, Input, Skeleton, etc.)
│   │   │   │   ├── layout/           # AppSidebar, MobileBottomNav, YearSwitcher, PageHeader
│   │   │   │   ├── charts/           # Recharts wrappers styled with DESIGN.md tokens
│   │   │   │   └── shared/           # EmptyState, ErrorState, ConfirmDialog, StatCard, AnnualHeatmap
│   │   │   ├── features/             # Feature-sliced UI + hooks + API queries (one folder per module)
│   │   │   │   ├── auth/
│   │   │   │   ├── onboarding/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── calendar/
│   │   │   │   ├── habits/
│   │   │   │   ├── goals/
│   │   │   │   ├── journal/
│   │   │   │   ├── wellness/
│   │   │   │   ├── finance/
│   │   │   │   ├── learning/
│   │   │   │   ├── countdowns/
│   │   │   │   ├── analytics/
│   │   │   │   ├── wrapped/
│   │   │   │   ├── sharing/
│   │   │   │   └── settings/
│   │   │   ├── lib/                  # apiClient, auth helpers, formatting, cn(), fixtures (demo-only!)
│   │   │   └── styles/               # globals.css with CSS variables from DESIGN.md
│   │   └── package.json
│   └── api/                          # NestJS backend API
│       ├── prisma/
│       │   ├── schema.prisma
│       │   ├── migrations/           # Immutable SQL migrations (incl. CHECK constraints & partial indexes)
│       │   └── seed.ts               # Development-only idempotent seed (clearly gated by NODE_ENV)
│       ├── src/
│       │   ├── common/               # Config validation, exceptions, ProblemDetails filter, guards, interceptors, logger
│       │   ├── database/             # PrismaModule, PrismaService, transaction helpers
│       │   ├── health/
│       │   ├── modules/              # One NestJS module per bounded context
│       │   │   ├── auth/
│       │   │   ├── users/
│       │   │   ├── years/
│       │   │   ├── modules-config/
│       │   │   ├── daily-entries/
│       │   │   ├── habits/
│       │   │   ├── goals/
│       │   │   ├── journal/
│       │   │   ├── media/
│       │   │   ├── mood/
│       │   │   ├── fitness/
│       │   │   ├── finance/
│       │   │   ├── learning/
│       │   │   ├── countdowns/
│       │   │   ├── dashboard/
│       │   │   ├── analytics/
│       │   │   ├── wrapped/
│       │   │   ├── sharing/
│       │   │   └── exports/
│       │   ├── infrastructure/       # Storage adapter (Local/S3/R2), Email adapter (Console/Resend), Queue/Jobs
│       │   ├── app.module.ts
│       │   └── main.ts
│       ├── test/                     # Integration & E2E API test suites (real Postgres test DB)
│       └── package.json
├── packages/
│   ├── shared-types/                 # Domain DTOs, enums, API response envelopes, date-math kernel (pure TS)
│   ├── validation/                   # Shared Zod schemas (dates, currencies, auth, habits, goals, etc.)
│   └── config/                       # Shared eslint, tsconfig.base.json, prettier presets
├── docs/                             # (Optional future home for ADRs/runbooks; root specs stay at top level)
├── PRD.md
├── PROJECT.md
├── DATABASE.md
├── API.md
├── DESIGN.md
├── ROADMAP.md
├── pnpm-workspace.yaml
├── package.json
└── .env.example                      # Documented keys only — NEVER real secrets
```

---

## 3. Non-Negotiable Architectural Rules

1. **Strict TypeScript:** `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `exactOptionalPropertyTypes` where compatible. No `any` in domain code without an explicit comment justifying why.
2. **Feature-Sliced Frontend Data Fetching:** Random UI components MUST NOT call `fetch` directly. All requests go through `apps/web/src/lib/api-client.ts` wrapped by feature hooks/modules inside `apps/web/src/features/<module>/api.ts`.
3. **Demo Fixtures Isolation:** Sample data used during Prompt 2 visual design lives strictly under `apps/web/src/lib/demo-fixtures/` with a visible `"Sample preview"` badge whenever rendered. Production authenticated screens NEVER fall back to fabricated metrics.
4. **Thin Controllers, Fat Domain Services:** NestJS controllers parse/validate input, pull `currentUser`, call a service, and map output DTOs. Business logic, invariants, streaks, and transactions live in services (and pure domain calculators for unit testability).
5. **User Ownership on Every Query:** Every private read/write/delete MUST scope by `userId` from the authenticated session — never trust a `userId` sent by the client. Cross-table foreign keys (e.g., attaching a `categoryId` to a `transaction`, or a `habitId` to a `goal`) MUST verify that the referenced record belongs to the same `userId`.
6. **Prisma First; Raw SQL Only With Justification:** Standard CRUD and joins use Prisma. Raw SQL (`$queryRaw` with tagged template literals — NEVER `$queryRawUnsafe`) is permitted only for measurable needs such as window functions, heavy annual heatmap aggregations, or PostgreSQL-specific functions, and must be parameterized and covered by integration tests.
7. **Single Source of Truth for Validation:** Field limits, regexes, enum sets, and cross-field rules (e.g., `targetDate >= startDate`, `amountMinor > 0`) live in `packages/validation` and are enforced on both frontend forms and backend API pipes.
8. **No Hardcoded Years:** `2027` is read from `DEFAULT_LAUNCH_YEAR` config/constant only as the default suggestion during onboarding. Calendar math, routes, charts, Wrapped, and share cards accept `year` dynamically.
9. **Modular Components:** No monolithic page files. Target < 250–300 lines per component; extract reusable cards, dialogs, drawers, forms, and hooks.
10. **Clean Dependency Direction:** Lower layers never import from higher layers (see Section 4).

---

## 4. Module Dependency Graph

```mermaid
flowchart TD
  subgraph L0["Layer 0 — Foundation"]
    DATE["Date & Calendar Kernel<br/>(packages/shared-types)"]
    VAL["Shared Validation<br/>(packages/validation)"]
    AUTH["Auth & Users"]
    INFRA["Infra Adapters<br/>(DB, Storage, Email, Logger)"]
  end

  subgraph L1["Layer 1 — User Context & Storage"]
    YEARS["Tracking Years"]
    MODS["Module Preferences"]
    MEDIA["Media Assets"]
  end

  subgraph L2["Layer 2 — Daily Spine"]
    DAILY["Daily Entries"]
  end

  subgraph L3["Layer 3 — Domain Modules"]
    HABITS["Habits & Schedules"]
    GOALS["Goals & Milestones"]
    JOURNAL["Journal & Memories"]
    MOOD["Mood"]
    FITNESS["Fitness & Weight"]
    FINANCE["Finance"]
    LEARNING["Learning"]
    COUNT["Countdowns"]
  end

  subgraph L4["Layer 4 — Aggregation"]
    DASH["Dashboard Aggregator"]
    ANALYTICS["Analytics Engine"]
  end

  subgraph L5["Layer 5 — Output & Sovereignty"]
    WRAPPED["Wrapped Generator"]
    SHARE["Social Sharing & Public Links"]
    EXPORT["Data Exports"]
  end

  AUTH --> INFRA
  YEARS --> AUTH
  YEARS --> DATE
  MODS --> YEARS
  MEDIA --> AUTH
  MEDIA --> INFRA

  DAILY --> YEARS
  DAILY --> DATE

  HABITS --> YEARS
  HABITS --> DATE
  GOALS --> YEARS
  GOALS --> HABITS
  JOURNAL --> DAILY
  JOURNAL --> MEDIA
  MOOD --> DATE
  FITNESS --> DATE
  FINANCE --> AUTH
  LEARNING --> DATE
  COUNT --> DATE

  DASH --> MODS
  DASH --> DAILY
  DASH --> HABITS
  DASH --> GOALS
  DASH --> JOURNAL
  DASH --> COUNT
  DASH --> ANALYTICS

  ANALYTICS --> HABITS
  ANALYTICS --> GOALS
  ANALYTICS --> JOURNAL
  ANALYTICS --> MOOD
  ANALYTICS --> FITNESS
  ANALYTICS --> FINANCE
  ANALYTICS --> LEARNING
  ANALYTICS --> DATE

  WRAPPED --> ANALYTICS
  WRAPPED --> YEARS
  SHARE --> WRAPPED
  SHARE --> ANALYTICS
  SHARE --> DAILY
  SHARE --> GOALS
  EXPORT --> MEDIA
  EXPORT --> INFRA
```

**Layer Rule:** No circular imports between NestJS modules (`forwardRef` is banned; extract shared pure helpers into `packages/shared-types` or a dedicated read service instead).

---

## 5. Date, Timezone & Leap-Year Engineering Contract

This is the single most common bug class in life-tracking apps. Every developer must follow these rules strictly:

1. **Two Distinct Temporal Types:**
   - **Calendar Date (`LocalDateString`):** Format `YYYY-MM-DD`, stored in PostgreSQL as `DATE`, serialized in JSON as plain `"2027-01-14"` (never `"2027-01-14T00:00:00.000Z"`!). Represents a human day regardless of timezone.
   - **Instant (`Timestamp`):** Stored in PostgreSQL as `TIMESTAMPTZ(3)` in UTC, serialized as ISO-8601 `"2027-01-14T16:37:00.000Z"`. Used for `createdAt`, `updatedAt`, `loggedAt`, `startedAt`, `expiresAt`.
2. **Prohibited Patterns:**
   - Never call `new Date("2027-01-14")` in JS and then read `.getDate()` / `.getMonth()` in local TZ (shifts day backwards in negative UTC offsets!).
   - Never compute "today" on the server using server local time or raw `new Date().toISOString().slice(0, 10)` when responding to a user whose IANA timezone differs from UTC.
   - Never hardcode `365` days or `52` weeks in progress/heatmap loops.
3. **Pure Date Kernel (`packages/shared-types/src/date-math.ts`):**
   - `isLeapYear(year)` → `(y % 4 === 0 && y % 100 !== 0) || y % 400 === 0`
   - `daysInYear(year)` → `366` for leap years (`2028`), `365` otherwise (`2027`, `2100`)
   - `daysInMonth(year, month)` → exact Gregorian days
   - `getTodayInTimezone(tz, nowUtc)` → uses `Intl.DateTimeFormat('en-CA', { timeZone: tz, year:'numeric', month:'2-digit', day:'2-digit' })`
   - `dayOfYear(dateStr)` → `1..365/366` pure integer arithmetic
   - `addDays(dateStr, n)`, `diffDays(a, b)`, `isoWeekday(dateStr)`, `startOfWeek(dateStr, weekStartsOn)` → pure Gregorian integer math (Julian Day Number / `Date.UTC` using only UTC getters) — immune to host timezone and DST jumps!
   - `resolveAnnualEventDate(targetDate, year, feb29Policy = 'FEB_28')`
4. **Habit Pause, Skip & Missing-Day Rules:**
   - A habit is **due** on `date` iff: `date >= habit.startDate`, (`habit.endDate == null || date <= habit.endDate`), `date` is not inside any `habit_status_periods` (`PAUSED` / `ARCHIVED`), and the active `habit_schedules` version effective on `date` schedules that day.
   - **Paused days:** Excluded from both numerator and denominator of completion rate; streaks pause across them without breaking or incrementing.
   - **Explicitly `SKIPPED` logs:** Excused; excluded from denominator and preserve streaks.
   - **Unlogged past due days (`date < todayInUserTz`):** Treated as `MISSED`; count in denominator and break daily streaks.
   - **Today (`date === todayInUserTz`):** If today is unlogged, streak *carried from yesterday* stays visible (shown as active-at-risk / "log today to extend") rather than prematurely resetting to `0` at 00:01 AM!
   - **Future days (`date > todayInUserTz`):** Never counted as missed or in completion denominators.
5. **Cross-Year Streaks:**
   - When computing streaks for `habitId`, walk backward across `date` continuously through Dec 31 → Jan 1 boundaries as long as `habit.startDate <= date`, bounded conservatively (e.g., max habit lifetime).

---

## 6. Security Architecture

1. **Authentication & Sessions:**
   - Passwords hashed with **Argon2id** (tuned parameters, minimum 64 MiB memory in prod, configurable via env for fast unit tests).
   - **Opaque rotating refresh token** + **short-lived access token (15 min)** (or server-backed opaque session cookie — see ADR-001; recommended: **short-lived JWT access token OR opaque DB-backed session token stored in `HttpOnly`, `Secure`, `SameSite=Lax` cookies**, hashed at rest with SHA-256 in `auth_sessions` so instant session revocation works).
   - Refresh token rotation with reuse detection: presenting an already-rotated refresh token revokes the entire session family.
   - Anti-enumeration: `/auth/forgot-password` always returns `200 OK` generic message; `/auth/login` uses generic `"Invalid email or password"`.
2. **CSRF Protection:**
   - `SameSite=Lax` cookies + strict `Origin`/`Referer` allowlist verification on state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) + `X-CSRF-Token` double-submit or custom header check.
3. **CORS:**
   - Explicit origin allowlist from env (`WEB_ORIGIN`). Never `origin: '*'` with `credentials: true`.
4. **Rate Limiting (`@nestjs/throttler`):**
   - Tight limits on `/auth/*`, `/public/shares/:token`, `/media/upload-intents`, `/exports`.
   - Standard per-IP / per-user budget on authenticated CRUD endpoints.
   - Production uses Redis-backed store if multi-instance, in-memory store acceptable only for single-instance dev/early MVP.
5. **Input Validation & Output Safety:**
   - Global validation strips unknown properties (`whitelist` / strict Zod `.strict()`).
   - Content Security Policy (CSP), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS via Helmet + Next.js headers.
   - Journal Markdown rendered via safe sanitizer (no raw HTML allowed; links restricted to `http:` / `https:` / `mailto:`).
6. **File Upload Security:**
   - Two-step flow: `POST /media/upload-intents` validates declared MIME & quota → uploads to quarantine/private bucket key → `POST /media/:id/complete` verifies actual magic bytes, rejects SVG/HTML/executables, re-encodes via `sharp` stripping EXIF/GPS, writes final canonical object & thumbnails, marks `READY`.
   - Private bucket only; downloads via short-lived signed URLs (5–15 min) or authenticated proxy streaming with `Content-Disposition` and `nosniff`.
7. **Secrets & Logging:**
   - Zero secrets in git or client bundles (`NEXT_PUBLIC_*` only for non-secret URLs/feature flags).
   - Structured JSON logs (`pino`) with automatic redaction of `authorization`, `cookie`, `password`, `token`, `email` (where unnecessary), financial amounts, and journal body text.
   - Every response includes `X-Request-Id` for tracing without exposing stack traces in production.

---

## 7. Testing Strategy & Quality Gates

| Suite | Scope | Tool | Target |
| --- | --- | --- | --- |
| **Pure Unit Tests** | Date/leap-year math, habit recurrence & streak engine, goal progress calculators, finance integer ledger & balance math, currency formatting | Vitest | ≥ 90% branch coverage on domain kernels |
| **API Service Unit Tests** | NestJS services with mocked boundaries / validators | Jest or Vitest | All core business branches |
| **API Integration Tests** | Real PostgreSQL (Docker/test schema), migrations, constraints, auth flows, cross-user IDOR attempts, transactions, pagination | Supertest + Test DB | Every module tested before advancing |
| **Frontend Component Tests** | Key interactive widgets (habit check-in, mood picker, heatmap keyboard nav, forms, empty/error states) | Vitest + Testing Library | Critical UI behaviors |
| **E2E Smoke & Core Journey** | Register → Verify (stub) → Login → Onboarding → Dashboard → Daily check-in → Habit log → Journal → Finance → Analytics → Share card preview → Logout | Playwright | Full journey green in CI |
| **Accessibility Check** | Automated `axe` scans on core routes + manual keyboard audit | Playwright + `@axe-core/playwright` | Zero critical/serious violations |

**Mandatory Edge-Case Matrix:**
- Non-leap year `2027` (365 days), leap year `2028` (366 days, `Feb 29` present), century non-leap `2100`.
- Timezones: `Pacific/Honolulu` (UTC−10), `America/New_York` (DST transitions), `UTC`, `Asia/Kolkata` (UTC+05:30), `Pacific/Kiritimati` (UTC+14).
- Cross-year streak from `2027-12-30` to `2028-01-03`.
- Mid-year habit schedule edit & pause period overlapping unlogged days.
- Finance transfer excluded from income/expense totals; mixed currency never summed.
- Cross-user IDOR attempt on every `:id` route (returns `404` or `403`, never leaks existence/data).

---

## 8. Environment Variables & Configuration

All environment variables are validated at boot using a Zod schema (`apps/api/src/common/env.schema.ts` and `apps/web/src/lib/env.ts`). Missing or malformed required vars fail startup fast with a clear non-secret error message.

Core server variables (documented in `.env.example`):
- `NODE_ENV`, `PORT`, `APP_VERSION`, `WEB_ORIGIN`, `API_BASE_URL`
- `DATABASE_URL`, `DATABASE_DIRECT_URL` (for migrations if pooling is used)
- `AUTH_SESSION_SECRET` / `AUTH_ACCESS_SECRET` (≥ 32 random bytes), `COOKIE_DOMAIN`, `COOKIE_SECURE`, `ARGON2_MEMORY_KB`
- `STORAGE_DRIVER` (`local` | `s3`), `STORAGE_LOCAL_DIR`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `MEDIA_MAX_BYTES`, `MEDIA_SIGNED_URL_TTL_SECONDS`
- `EMAIL_DRIVER` (`console` | `resend` | `smtp`), `EMAIL_FROM`, `RESEND_API_KEY` / SMTP vars
- `REDIS_URL` *(optional for distributed rate limiting / export queue)*
- `SENTRY_DSN` *(optional error tracking)*, `LOG_LEVEL`
- `DEFAULT_LAUNCH_YEAR=2027`, `MIN_TRACKING_YEAR=2000`, `MAX_TRACKING_YEAR=2100`

---

## 9. Observability, Backups & CI/CD

- **Health Endpoints:** `/api/v1/health/live` (process up) and `/api/v1/health/ready` (DB connectivity + storage check).
- **Logging & Tracing:** Structured `pino` JSON logs with `requestId`, `userId` (hashed/UUID only, never email/PII), route, status, duration.
- **Error Tracking:** Sentry SDK hook (opt-in via `SENTRY_DSN`) with `beforeSend` scrubber stripping cookies, auth headers, and request body fields for journal/finance.
- **Database Backups:** Automated daily `pg_dump` / managed PITR (e.g., 7–30 day retention), encrypted at rest, with documented restore drill tested before production launch.
- **CI Pipeline (GitHub Actions):**
  1. `pnpm install --frozen-lockfile`
  2. Lint (`eslint`) + Format check (`prettier`)
  3. Typecheck across all packages (`pnpm -r typecheck`)
  4. Unit tests (`packages/*`, `apps/web`, `apps/api`)
  5. Postgres service container → `prisma migrate deploy` → API integration tests
  6. Production builds (`apps/web`, `apps/api`)
  7. Playwright E2E smoke test + dependency audit (`pnpm audit --audit-level=high`)
- **Migration Discipline:** Never edit an already-applied migration. Forward-only migrations, expand-and-contract pattern for breaking schema changes.

---

## 10. Architecture Decision Records (ADRs)

| ID | Decision | Chosen Option | Alternatives Considered | Rationale |
| --- | --- | --- | --- | --- |
| **ADR-001** | Auth mechanism | DB-backed opaque rotating refresh cookie + short-lived access session cookie (SHA-256 hashed in Postgres) | Stateless JWT only; localStorage tokens | Immune to XSS token theft (HttpOnly), allows instant session revocation & multi-device listing, zero external auth vendor lock-in |
| **ADR-002** | Validation sharing | Shared Zod schemas in `packages/validation` powering React Hook Form + NestJS Zod pipe | Duplicate `class-validator` + Yup/Zod | Guarantees frontend and backend validation stay 100% synchronized with one definition |
| **ADR-003** | Money storage | `BIGINT` minor integer units + ISO-4217 currency code + scale lookup | `FLOAT`, `DOUBLE`, `DECIMAL` JS strings | Zero IEEE-754 rounding drift; fast Postgres integer aggregates |
| **ADR-004** | Historical habit edits | Effective-dated `habit_schedules` + `habit_status_periods` | Single mutable schedule column on `habits` | Preserves truthful historical completion percentages and streaks when schedules change |
| **ADR-005** | Share card rendering | Dual-ready: shared declarative card spec rendered live in React preview + deterministic server-side Satori/Resvg PNG endpoint (pending review confirmation) | Client-only `html2canvas` | Eliminates mobile Safari font/canvas taint bugs, protects typography fidelity at `1080×1920`, and keeps templates single-source |
| **ADR-006** | Public share links | Snapshot-based redacted payload in `public_share_links` with 256-bit opaque token | Live queries against user tables | Impossible for future private edits or bugs to leak into an old shared URL; instant revoke & expiry |
| **ADR-007** | UI primitives location | `apps/web/src/components/ui` (standard shadcn/ui) | Separate `packages/ui` workspace package | Single web app in V1; avoids unnecessary build/transpile complexity while keeping migration path open if mobile/marketing splits later |
