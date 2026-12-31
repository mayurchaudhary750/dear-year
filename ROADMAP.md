# ROADMAP.md — Phased Delivery Plan & Milestones

> **Status:** Draft v1.0 — Awaiting Review  
> **Guiding Rule:** Work in small, reviewable phases. Stop at every **Review Gate** before advancing. Never mark unfinished work complete.

---

## Phase Overview

```mermaid
flowchart LR
  P1["Phase 1<br/>Specs & Architecture<br/>(Prompt 1)"] --> P2A["Phase 2A<br/>Workspace + Design System<br/>Landing / Onboarding / Dashboard"]
  P2A --> P2B["Phase 2B<br/>Remaining UI Pages<br/>(Demo Fixtures)"]
  P2B --> P3A["Phase 3A<br/>DB Schema + Core API<br/>(Auth, Years, Daily, Habits, Goals)"]
  P3A --> P3B["Phase 3B<br/>Domain APIs + Output<br/>(Journal, Media, Wellness, Finance,<br/>Learning, Analytics, Exports)"]
  P3B --> P4["Phase 4<br/>Full-Stack Integration<br/>(Remove Fixtures in App)"]
  P4 --> P5["Phase 5<br/>Share Cards &<br/>2027 Wrapped Studio"]
  P5 --> P6["Phase 6<br/>QA, Security Audit &<br/>Production Launch"]
```

---

## Phase 1 — Product Architecture & Specification (Prompt 1) *(Current Phase)*

- **Deliverables:**
  - `PRD.md` — Product vision, personas, multi-year rules, 14 modules, complete route structure, module dependencies, risks & missing requirements.
  - `PROJECT.md` — Monorepo layout, engineering rules, dependency graph, date/TZ/leap-year contract, security, testing, observability, ADRs.
  - `DATABASE.md` — PostgreSQL + Prisma schema, ER diagram, enums, constraints, indexes, transactions, deletion/backup policy.
  - `API.md` — REST v1 contract, envelopes, error schema, rate limiting, full endpoint catalog, payload examples, authorization matrix.
  - `DESIGN.md` — WCAG-verified color tokens, typography, spacing, motion, navigation shell, component inventory, 19-page layout specs, share-card visual system.
  - `ROADMAP.md` — This delivery plan.
- **Exit Criteria:** User reviews docs and resolves the open decisions checklist in Section 7.
- **STOP — Review Gate 1.**

---

## Phase 2 — Monorepo Foundation, Design System & Frontend (Prompt 2)

### Milestone 2A — Foundation + Core Showcase *(First Prompt 2 Review Gate)*
- Initialize `pnpm` monorepo (`apps/web`, `apps/api` scaffold, `packages/shared-types`, `packages/validation`, `packages/config`).
- Implement pure `date-math` kernel + unit tests (`2026`, `2027`, `2028` leap year, `2100`, timezones, DST).
- Build `DESIGN.md` CSS tokens, typography (`Geist` / `Inter`), shadcn/ui primitives, and reusable domain components (`AnnualHeatmap`, `YearProgressBanner`, `StatCard`, `EmptyState`, `ErrorState`, `ConfirmDialog`, `SamplePreviewBanner`).
- Build responsive App Shell (desktop sidebar + mobile bottom navigation).
- Deliver **clearly labeled demo-fixture versions** of:
  - Public Landing Page (`/`)
  - Onboarding (`/onboarding`)
  - Annual Dashboard (`/dashboard`)
- **STOP — Review Gate 2A** (visual & UX review before scaling to all pages).

### Milestone 2B — Complete Frontend Surface
- Marketing: Features (`/features`), Pricing (`/pricing`), Privacy/Terms stubs.
- Auth: Login, Signup, Forgot/Reset Password, Verify Email.
- App pages: Annual Calendar, Daily Detail (`/days/[date]`), Habits (+ detail), Goals (+ detail), Journal (+ editor/detail), Wellness (Mood, Fitness, Weight), Finance (Overview, Ledger, Budgets, Accounts), Learning (+ detail/sessions), Countdowns, Analytics, Wrapped, Share Studio shell, Settings tabs.
- Verify loading skeletons, empty states, error states, mobile responsiveness, and keyboard navigation across every page.
- **STOP — Review Gate 2B.**

---

## Phase 3 — Database & NestJS Backend (Prompt 3)

Implement **one bounded module at a time**, writing unit + real-Postgres integration tests before advancing.

### Milestone 3A — Core Spine
1. NestJS bootstrap: env Zod validation, `pino` logger w/ redaction, ProblemDetails filter, Helmet, CORS, CSRF, rate limiting, Swagger (`/api/docs`), health probes.
2. Prisma schema + SQL migration with all `CHECK` constraints and partial unique indexes.
3. **Auth & Sessions** (Argon2id, HttpOnly rotating cookies, reuse detection, verify/reset flows, session list/revoke, audit logs).
4. **Users, Preferences & Onboarding** (IANA TZ validation, units, currency, account deletion skeleton).
5. **Tracking Years & Module Preferences** (`2027` default, dynamic year creation, rollover, archive guard).
6. **Daily Entries & Calendar Spine**.
7. **Habits, Effective-Dated Schedules, Pauses & Logs** (complete streak/due/skip/pause math + cross-year tests).
8. **Goals, Milestones, Habit Links & Progress Logs**.
- **STOP — Review Gate 3A.**

### Milestone 3B — Rich Domains, Aggregation & Sovereignty
9. **Media Assets** (two-step upload intent, magic-byte validation, `sharp` EXIF stripping, thumbnails, Local + S3 adapter, short-lived signed URLs).
10. **Journal, Tags & Memories** (full-text `tsvector` search, "On This Day").
11. **Mood Logs & Summary**.
12. **Fitness Workouts, Body Weight & Daily Wellness Metrics**.
13. **Personal Finance** (integer minor units, atomic double-leg transfers, per-currency summaries, budgets).
14. **Learning Items, Sessions & Notes** (atomic progress increments).
15. **Countdowns & Events** (annual recurrence + `Feb 29` policy).
16. **Dashboard Aggregator & Analytics Engine** (benchmark annual queries against p95 < 250ms target).
17. **Wrapped Snapshot Generator, Share Links & Data Exports** (`JSON`, `CSV_ZIP`, `FULL_ZIP`).
- Cross-user IDOR integration test sweep covering every `:id` route.
- **STOP — Review Gate 3B.**

---

## Phase 4 — Frontend & Backend Integration (Prompt 4)

- Build typed `api-client.ts` (cookie credentials, automatic single-flight `/auth/refresh`, `X-CSRF-Token`, typed ProblemDetails error mapping).
- Connect feature API modules (`apps/web/src/features/<mod>/api.ts`) + React Query / TanStack Query (or clean cache layer) to live NestJS endpoints.
- Remove demo fixture usage from **all** authenticated production screens (keep `SamplePreviewBanner` strictly on public marketing page previews if retained).
- Enforce Next.js middleware / server-side route protection for `(app)` and `(onboarding)`.
- Verify frontend & backend validation match identically via `packages/validation`.
- E2E Playwright test verifying full journey:
  `Register → Login → Onboarding → Dashboard → Daily check-in → Habit log → Goal update → Journal entry → Mood/Workout → Finance tx & transfer → Learning session → Analytics → Logout`.
- **STOP — Review Gate 4.**

---

## Phase 5 — Instagram Share Cards & 2027 Wrapped Studio (Prompt 5)

- Build unified reusable declarative card templates powering both live React preview and crisp `1080×1920` (Story) + `1080×1080` (Square) PNG generation for all 7 cards:
  1. Starter Pack
  2. Daily Achievement
  3. Weekly Progress
  4. Monthly Report
  5. Year-in-Pixels Poster
  6. Goal Completion
  7. Year Wrapped
- Wire real user data with explicit privacy redaction toggles (finance & weight excluded by default).
- Verify graceful low-data layouts (1 day, 3 days, 1 month, full 365/366-day year).
- Implement opt-in snapshot-backed `/s/[token]` public page with `noindex`, expiration, instant revocation, and zero private leakage.
- Verify visual quality on real desktop & mobile dimensions (IG Story safe zones!).
- **STOP — Review Gate 5.**

---

## Phase 6 — QA, Security Review & Production Readiness (Prompt 6)

- **Functional Verification:** Auth, authorization, date/TZ/DST/leap-year matrix (`2027`, `2028`, `2100`), habit recurrence & streaks, goal progress, media uploads, finance integer math & transfers, analytics accuracy, sharing permissions, data export completeness, account deletion purge.
- **Security Audit:** IDOR sweep, broken access control, auth/session fixation & refresh reuse, SQL injection review (raw SQL audit), XSS (journal Markdown + share cards), CSRF, file upload bypass attempts (SVG/polyglot/oversized), sensitive-data-in-logs scan, `pnpm audit`.
- **Accessibility & Responsive Audit:** Playwright + `axe` zero critical/serious issues, keyboard traversal, screen reader check, mobile viewport pass (360px–430px).
- **Production Readiness:** Env var validation, forward-only migration dry-run, DB backup & restore drill, logging/monitoring/Sentry scrubbing, CI pipeline green, production builds verified, deployment runbook.
- **Deliverable:** Written QA & Security Report listing (1) Bugs found, (2) Security issues, (3) Performance issues, (4) Missing features, (5) Fixed issues, (6) Remaining blockers.
- **Do NOT declare production-ready until zero critical/high blockers remain.**
- **STOP — Launch Approval Gate 6.**

---

## Post-V1 Backlog (Deferred Intentionally)

- Dark mode palette (tokens already prepared in `DESIGN.md`).
- Google / Apple OAuth sign-in.
- CSV bank import & recurring finance transaction templates.
- Automated email / Web Push daily check-in reminders.
- PWA installability & offline draft queue.
- Stripe billing integration for Plus tier.
- Optional AI reflection assistant (strictly opt-in, privacy-preserving).
- Collaborative/shared goals or household finance workspaces.

---

## Open Decisions Checklist (Approved Defaults — Gate 1 Passed)

- [x] **Auth:** Email/password with Argon2id + HttpOnly rotating cookies for V1 (`oauth_accounts` schema ready for post-V1 Google/Apple OAuth).
- [x] **Email provider:** Provider-agnostic adapter (console/Mailpit in dev; Resend/Postmark/SES pluggable in prod).
- [x] **Object storage:** Provider-agnostic adapter (local filesystem in dev; S3/R2/MinIO in prod).
- [x] **Share card PNG rendering:** Server-side Satori + Resvg for pixel-perfect Instagram PNGs alongside matching live React preview.
- [x] **Pricing page:** Free launch-beta placeholder copy in V1 (Stripe deferred).
- [x] **Finance extras:** Manual ledger only in V1 (CSV import & recurring deferred to V1.1).
- [x] **Notifications:** Store reminder preference only in V1 (delivery post-V1).
- [x] **Account deletion:** Immediate session/link revocation with 7-day cancelable grace option or immediate hard purge.
- [x] **Multi-currency:** Strict per-currency grouping in V1.
- [x] **Theme:** Light warm-white theme only for V1 launch (dark mode tokens ready for V1.1).
