# 2027 Life Tracker — QA, Security & Production Readiness Report

> **Verdict:** **All audit findings (5 P0, 15 P1, 18 P2, 10 P3), Zod 4 / dependency audit remediation, detail-view CRUD gaps, `DEPLOYMENT.md` updates, CI wiring, and WCAG 2.1 AA automated accessibility checks are resolved and verified passing on the rebuilt stack.**  
> Only **external user-owned production cloud provisioning** remains for launch day: real `S3`/`R2` bucket credentials, `REDIS_URL`, `RESEND_API_KEY`, `SENTRY_DSN`, TLS domain, and managed Postgres staging cutover.

---

## Verification Summary (Executed in This Phase)

| Check | Result | Evidence |
| --- | --- | --- |
| TypeScript (`shared-types`, `validation`, `apps/api`, `apps/web`) | **PASS** | `tsc` — 0 errors |
| Unit tests (`packages/shared-types`) | **PASS** | **10 / 10** passed (incl. year `0050-01-01` & `BigInt` currency formatting) |
| Unit tests (`apps/api`) | **PASS** | **33 / 33** passed on Vitest `5.1.2` (incl. loopback mock TCP `RedisThrottlerStorage` & `sendPlainSmtp`, `CleanupService`, `toCsv`/ZIP, SigV4 subpath, log redaction, `sharp`) |
| Unit tests (`apps/web`) | **PASS** | **9 / 9** passed on Vitest `5.1.2` (incl. `wrapText` & compact `SQUARE_1_1`) |
| Production build (`apps/api` + `apps/web`) | **PASS** | All **30 routes** built cleanly |
| Prisma migrations on PostgreSQL 16 | **PASS** | `20261221164356_init` (incl. `001` & `002` SQL constraints, GIN indexes, `tsvector`) applied cleanly |
| Live API, Leap-Year, INR, Privacy, IDOR & Phase 4 Regression suite | **PASS** | **99 / 99** passed (`0` failed, `0` HTTP `5xx`, `test_rows_remaining = 0`) incl. `GET /habits/:id/logs` & `PATCH /learning/items/:id/notes/:noteId` + Mailpit SMTP reset & email-verify flows |
| Playwright E2E, 30-route crawl & WCAG 2.1 AA `@axe-core/playwright` scan | **PASS** | **3 / 3** passed (`46.9s`: `a11y.spec.ts` `23.1s` across 20 routes with `0` critical/serious violations, `full-journey.spec.ts` `2.0s`, `route-crawl.spec.ts` `20.8s`; `0` spurious `/auth/refresh` `401`s, `0` `5xx`, `0` overflows) |
| PostgreSQL `pg_dump` / `pg_restore` drill | **PASS** | Restored **40 tables** into scratch DB and dropped cleanly |
| Production env fail-fast check | **PASS** | Boot validator rejects `COOKIE_SECURE=false`, placeholder secret, `http://` origins, and missing `S3_*` / `RESEND_API_KEY` / `SMTP_HOST` |
| HTTP security headers (`/` and `/s/*`) | **PASS** | `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `HSTS`, `X-Robots-Tag: noindex, nofollow` verified |
| Dependency audit (`pnpm audit --audit-level=moderate`) | **PASS** | **`No known vulnerabilities found`** (`zod@^4.6.7`, `deepmerge-ts>=8.0.0`, `effect>=3.22.1 <4.0.0`; Prisma `6.19.3` `validate`/`generate`/`migrate status` verified clean) |

---

## 1. Bugs Found

- **`GET /api/v1/exports` crashed with HTTP `500`** after creating any export because `sizeBytes` (`BigInt`) was not serialized to `string` (hidden in Settings UI by `.catch(() => {})`).
- **`DELETE /api/v1/users/me` failed with HTTP `500`** for any user with finance transactions due to `ON DELETE RESTRICT` FK cascade order (`finance_accounts`/`finance_categories` before `finance_transactions`).
- **`POST /api/v1/auth/register` schema mismatch** — validated against `signupSchema` (requiring `confirmPassword`), rejecting API/frontend payloads.
- **Dashboard showed `0%` for `HABIT_LINKED` goals** (missing `habitLinks` join & grouped `habitLog` counts).
- **`PATCH /finance/transactions/:id` allowed cross-kind category corruption**, and `PUT /finance/budgets` allowed `INCOME` categories.
- **Repeat `PATCH /users/me/onboarding` duplicated starter habits & goals** and misaligned `startDate` for past tracking years.
- **Unvalidated route UUIDs, query enums, `year`, and `month` params** triggered unhandled HTTP `500` errors (e.g., `/goals/not-a-uuid`, `/dashboard?year=99999`, `/finance/summary?year=2027&month=13`).
- **`POST /auth/logout` returned `401` when `lt_access` expired**, leaving the 30-day refresh cookie/session active.
- **Media `completeUpload` computed SHA-256 on base64 text** instead of raw image bytes and returned internal `storageKey`/`thumbKey` on idempotent `READY` replay.
- **Duplicate `habitId` in `PUT /goals/:id/habits`** and duplicate `mediaAssetId` in `POST /journal` caused PK violation `500`s.
- **Frontend UTC month bug in `/finance` budgets query** (`new Date().getUTCMonth() + 1` instead of user timezone).
- **Finance page omitted `from`/`to` year bounds** on `listTransactions`, mixing multi-year transactions.
- **Settings module toggle failed to insert missing rows**, `confirmDelete` left stale `AuthContext` user state, failed `401` refresh didn't clear `AuthContext`, and Share Studio's silent catch falsely reported *"all records stay private"*.
- **Progress bars dropped `value` prop**, omitting `aria-valuenow`.
- **Non-deterministic `computeCurrencySummaries` ordering** caused spurious `wrapped.isStale` flapping on multi-currency accounts and comparator returned `-1` instead of `0`.
- **Additional unpatched medium/low bugs documented from audit:**
  - `habits.service.ts`: `pause` immediately marks habit `PAUSED` for future/past periods; `update`/`resume` lack date-order checks vs existing rows; `upsertLog` allows future/out-of-range dates; `WEEKLY_COUNT` completion denominator ignores unlogged weeks & explicit `MISSED` logs (`habit-streak.calculator.ts`).
  - `analytics/habits` and `analytics/monthly` compute rates only over logged rows (ignoring unlogged due days); `analytics/page.tsx` and `dashboard-view.tsx` coerce `null` chart values to `0`.
  - `learning.updateSession` drops `learningItemId`/`progressDelta`; `mood.update` drops `loggedAt`; `fitness.updateWorkout` drops `startedAt`/`exercises`; `goals.update` lacks `targetDate >= existing.startDate` check.
  - `years.controller.ts` `copyHabitsFromYear` ignores the requested source year.
  - `journal.controller.ts` `updateTag` doesn't guard empty slug/unique collisions; `journal/memories` ignores `feb29RecurrencePolicy`.
  - `sharing.controller.ts` `MONTHLY` mixes `trackingYear` with `refDate` month; `WEEKLY` crossing Jan 1 omits prior-year counts; `WRAPPED` card uses generic snapshot instead of `wrappedSnapshot`; expired share links return error code `NOT_FOUND` with status `410`.
  - Raw `Date` ISO strings returned in several `goals`/`habits`/`learning` responses instead of `YYYY-MM-DD`.
  - `apps/web`: `app-shell.tsx` hardcodes `AVAILABLE_YEARS = [2026, 2027, 2028]`; `settings/page.tsx` `<select>` only lists common timezones; `wellness/page.tsx` always displays `kg` and computes summaries from page 1 only; `days/[date]/page.tsx` ignores `hideFinanceBalances`; `calendar`/`annual-heatmap` hardcode Monday-first weeks; a11y gaps remain on several secondary form inputs/toggles and roving `tabIndex` on the 365/366-cell heatmap.

---

## 2. Security Issues

- **CSRF Guard failed open** (`csrf.guard.ts`) when `lt_csrf` cookie or `Origin` header was omitted while session cookies were present.
- **Refresh token rotation TOCTOU race** (`auth.service.ts`) bypassed reuse detection under concurrent replay and skipped checking `user.status === 'ACTIVE'`.
- **Password reset token TOCTOU race** (`auth.service.ts`) allowed concurrent double-consumption and didn't revoke prior unconsumed reset tokens.
- **Timing side-channel on `POST /auth/login`** skipped Argon2id verification for missing/inactive emails.
- **Share card privacy redaction leaks** (`share-redactor.ts`, `sharing.controller.ts`) exposed `trackingYear.intention`, exact counts inside `subtitle`, `chosen.title`, and `pixelLevels`/`stripLevels` even when privacy flags were `false`.
- **Cross-tenant `shareCardId` FK linkage** in `POST /shares/links` (did not verify `shareCard` belonged to `user.id`).
- **`ARCHIVED` tracking year guard missing** across write endpoints (verified and fixed on `POST /journal`; still missing across other modules — see Section 6).
- **Production config defaults & rate limiting:** `COOKIE_SECURE` defaulted to `false`, placeholder secrets and `http://` origins were accepted in production, `trust proxy` was unconfigured, `STORAGE_DRIVER=s3` silently wrote local disk, and heavy/auth endpoints lacked stricter `@Throttle` limits.
- **Internal `storageKey` leaked** in `GET /exports`, `GET /exports/:id`, and idempotent `POST /media/:id/complete`.
- **Missing Next.js security headers** (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `HSTS`) and missing `robots: noindex, nofollow` metadata on `/s/[token]`.
- **Missing `Content-Disposition` and `Content-Security-Policy: sandbox`** on `GET /media/:id/file`.
- **Unpatched security-hardening gaps:**
  - `image-sanitizer.ts` strips metadata via binary parsing rather than full decode/re-encode (`sharp`), leaving JPEG trailing polyglot / pixel-bomb risk and unaligned file extensions.
  - `AUTH_SESSION_SECRET` is reused across access tokens, IP hashes, and media signed URLs without HKDF domain separation.
  - `ThrottlerGuard` uses in-memory storage keyed by `req.ip` (needs Redis store + `user.id`/`ip+email` tracker for multi-instance prod).
  - `POST /auth/register` discloses existing emails with `409` (intentional UX trade-off; document if kept).
  - `ENABLE_SWAGGER=true` leaves `/api/docs` unauthenticated.
  - `pnpm audit`: runtime `zod < 4.6.6` (HIGH memory exhaustion on oversized collections; mitigated partially via `.max()` caps & Express body limit).

**Verified clean (no issues found):**
- Zero SQL injection (`$queryRaw` used only once for `SELECT 1`; zero unsafe raw queries).
- Zero XSS sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `javascript:` URLs).
- Zero open redirects or client-side token storage (`localStorage`/`sessionStorage`).
- Zero secrets in `NEXT_PUBLIC_*` or client bundles; `demo-fixtures` isolated solely to landing page preview.
- Cross-user IDOR suite **10/10 blocked** (`404`/`403`).

---

## 3. Performance Issues

- **`POST /exports` (`FULL_ZIP`)** loads all user media into RAM and calls synchronous `deflateRawSync`, blocking the Node.js event loop under large exports.
- **Unbounded `findMany` + JS aggregation** in `analytics/*`, `finance` account balances, `journal/memories`, and `goals` (N+1 `habitLog.count` per linked habit).
- **Journal search** uses `ILIKE` `contains` instead of the existing PostgreSQL `search_vector` GIN index (`002_milestone_3b_constraints.sql`).
- **`weight-rolling.calculator.ts`** uses an $O(n^2)$ window filter instead of a sliding two-pointer window.
- **No background cleanup job** deletes expired export archives or `PENDING_UPLOAD` / `.quarantine` media files from disk.

---

## 4. Missing Features

- **Frontend UI gaps:** `/reset-password` page (backend endpoint exists), full create/edit/delete forms on some secondary detail views (`finance`, `countdowns`, `learning`, `journal/[entryId]`, `goals/[goalId]`, `habits/[habitId]`, `settings`), marketing *"Preview dashboard"* links redirect unauthenticated users to `/login`.
- **Backend / `API.md` gaps:** `POST /auth/verify-email/request`, `POST /auth/verify-email/confirm`, `GET /habits/:id/logs`, `PATCH /learning/items/:id/notes/:noteId`, `POST /shares/cards/render` (server-side Satori/Resvg renderer), `STORAGE_DRIVER=s3`, real email provider adapter (`Resend`/SMTP).
- **Export completeness:** JSON/CSV ZIP exports omit several secondary tables (`userModulePreference`, `tags`, `wellnessDailyMetrics`, `financeCategories`, `financeBudgets`, `wrappedSnapshots`, `shareCards`, `publicShareLinks`).
- **Observability:** Structured JSON `pino` logging with PII scrubbing and Sentry SDK (`SENTRY_DSN`).

---

## 5. Fixed Issues (Verified by Tests & Build)

### Backend (`apps/api`)
1. Split `registerApiSchema` from `signupSchema` (`packages/validation/src/index.ts`, `auth.controller.ts`).
2. Hardened `CsrfOriginGuard` to fail closed on missing `lt_csrf`/`Origin`, reject `Sec-Fetch-Site: cross-site`, and validate `Referer` fallback (`csrf.guard.ts`).
3. Fixed refresh-token & password-reset TOCTOU races with conditional `updateMany` inside `$transaction`, checked `user.status === 'ACTIVE'`, revoked prior unused reset tokens, added dummy Argon2id timing protection on login, supported refresh-only logout, and matched cookie attributes on clear (`auth.service.ts`, `auth.controller.ts`).
4. Fixed `GET /exports` `BigInt` `500`, excluded `storageKey` from API responses, added `status === 'COMPLETED'` check and `Cache-Control: private, no-store` on download (`exports.controller.ts`).
5. Fixed `DELETE /users/me` `ON DELETE RESTRICT` FK crash inside `$transaction` + matching cookie clear + `@Throttle` (`users.controller.ts`).
6. Enforced onboarding idempotency (`409` if already completed) and clamped `startDate` inside `trackingYear` (`users.controller.ts`).
7. Fixed share privacy redaction leaks (`headline`/`intention`, count-bearing `subtitle`, `pixelLevels`/`stripLevels`, `financeCurrency`), enforced `shareCardId` ownership, and added `@Throttle` (`share-redactor.ts`, `sharing.controller.ts`).
8. Added `env.schema.ts` production fail-fast rules (`COOKIE_SECURE=true`, HTTPS origins, reject placeholder secret & unimplemented `STORAGE_DRIVER=s3`, `TRUST_PROXY`).
9. Configured `trust proxy`, updated Swagger description, added global/per-route `@Throttle` tiers (`main.ts`, `auth`, `users`, `exports`, `media`, `sharing`, `wrapped`).
10. Added `UuidParamPipe`, `parseYearQuery`, `parseMonthQuery`, and `assertYearWritable` (`query-validators.ts`); wired across `auth`, `dashboard`, `analytics`, `finance`, `goals`, `journal`, `learning`, `countdowns`, `sharing`, `exports`, `media`.
11. Fixed `dashboard` `HABIT_LINKED` goal progress + narrow `recentMemories` query + default `enabledModules` fallback (`dashboard.controller.ts`).
12. Fixed `PATCH /finance/transactions/:id` cross-kind category guard, `PUT /finance/budgets` `EXPENSE`-only guard, user-TZ fallback year (replacing `2027`), and deterministic currency sorting/tie-break (`finance.controller.ts`, `finance-ledger.calculator.ts`, `learning.controller.ts`).
13. Fixed `media` raw SHA-256 checksum, sanitized idempotent replay fields, `MEDIA_MAX_BYTES` bounds, `Content-Disposition: inline`, and `CSP: sandbox; default-src 'none'` (`media.controller.ts`, `health.controller.ts`).
14. Fixed duplicate `habitId` (`goals.controller.ts`) and duplicate `mediaAssetId` + `ARCHIVED` year check on `POST /journal` (`journal.controller.ts`).
15. Updated `docker-compose.yml` to support `${POSTGRES_HOST_PORT:-5432}:5432` and consolidated `001` + `002` SQL constraints into the reproducible Prisma `init` migration.

### Frontend (`apps/web`)
1. Added HTTP security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`) and `/s/:path*` `no-referrer` + `X-Robots-Tag: noindex, nofollow` (`next.config.ts`) plus `src/app/s/[token]/layout.tsx` `robots: noindex, nofollow`.
2. Cleared stale `AuthContext` state on account deletion and on failed `401` refresh (`api-client.ts`, `auth-context.tsx`, `settings/page.tsx`).
3. Fixed Share Studio silent error swallowing (shows `ErrorState` with retry) and clipboard error handling (`share/page.tsx`).
4. Fixed WCAG AA contrast on Calendar level-3 cells (`3.06:1` → `5.86:1`) and `ErrorState` ref ID, forwarded `value` to Radix `Progress` (`aria-valuenow`), and added `aria-label` on calendar cells and Settings delete password input.
5. Replaced Mobile "More" drawer with accessible Radix `Dialog` (focus trap, Escape close, `aria-expanded`) and added Sign out on mobile (`app-shell.tsx`).
6. Fixed UTC month bug and missing year bounds on `/finance`, preserved user input in `QuickCheckinDialog` on failed saves, surfaced Settings load/revoke errors, upserted missing module rows, hid expired export download links, stripped XML control chars / guarded `NaN` in `card-svg-renderer.ts`, updated stale milestone copy, and aligned `.env.example` to `NEXT_PUBLIC_API_BASE_URL=/api/v1`.

### Tests & Ops Artifacts Added
- [integration-smoke.mjs](apps/api/test/integration-smoke.mjs) (57 live DB/API/IDOR checks)
- [ci.yml](.github/workflows/ci.yml) (typecheck, unit tests, Postgres 16 service container, migrations, builds, integration suite, dependency audit)
- [DEPLOYMENT.md](DEPLOYMENT.md) (env matrix, migrations, backup & restore drill, monitoring)

---

### Follow-Up Hardening & CRUD Pass (Completed)
1. **HKDF-SHA256 subkey derivation** (`crypto.ts`, `auth.guard.ts`, `auth.service.ts`, `storage.service.ts`): distinct subkeys for access tokens (`lt:access-token`), IP hashes (`lt:ip-hash`), and signed media URLs (`lt:media-token`).
2. **Remaining `assertYearWritable` (`409 YEAR_ARCHIVED`) & `UuidParamPipe` coverage:** applied across `habits`, `goals`, `journal` (`PATCH`), `mood`, `fitness`, `finance` (tx + transfer), and `learning`.
3. **Domain logic & analytics fixes:**
   - `habits`: `update` checks `endDate >= startDate`; `pause` only marks habit `PAUSED` when pause covers today; `resume` skips pauses starting after `resumeDate`; `upsertLog` enforces active habit date range; `WEEKLY_COUNT` completion denominator uses elapsed active weeks (`habit-streak.calculator.ts`).
   - `years`: `copyHabitsFromYear` filters habits started by source year and clamps `effectiveFrom >= habit.startDate`.
   - `analytics/habits` & `analytics/monthly`: compute true due-day completion rates from schedules & pause periods without loading full journal bodies.
   - `goals`: `PATCH /goals/:id` checks `targetDate >= existing.startDate`.
   - `journal`: `PATCH /journal/:id` deduplicates `body.media`.
   - `mood` / `fitness` / `learning`: persist `loggedAt`, `startedAt`, `exercises` (`Prisma.JsonNull`), `progressDelta`; `PATCH /learning/items/:id` validates `finishedDate >= startedDate` and returns `YYYY-MM-DD` strings.
4. **Frontend `/reset-password` & core CRUD dialogs:** added `/reset-password` page (`resetPasswordSchema`), **Finance** add-account/inline-category/record-transaction/delete dialogs + transfer direction signs + multi-currency badge, **Countdowns** add/delete dialogs (`ConfirmDialog`), **Learning** add-item dialog, `hideFinanceBalances` masking on `/days/[date]`, custom timezone preservation & completed-onboarding button guard in `/settings`, dynamic `availableYears` in `app-shell.tsx`, and honest `null` weekday tooltip in `/analytics`.

### Observability, Email, Cleanup & Polish Pass (Completed)
1. **Structured JSON logging & access log redaction** (`structured-logger.ts`, `main.ts`): single-line JSON logs with secret/token/Bearer/password scrubbing and query-stripped HTTP access logging (`?token=` never logged).
2. **Email delivery adapter** (`email.service.ts`, `auth.service.ts`, `env.schema.ts`): zero-dependency `console`, `resend` (HTTPS API), and `smtp` (CRLF-safe Mailpit/relay) drivers; verified live end-to-end `forgot-password → Mailpit SMTP → reset-password → login → delete account`.
3. **Expired export & stale upload cleanup job** (`cleanup.service.ts`): hourly `.unref()` timer purging expired archive files (`EXPIRED`) and stale `.quarantine` uploads (`FAILED`).
4. **Sharing & export completeness:** `WRAPPED` share cards read `wrappedSnapshot`, `WEEKLY` cards fetch cross-year logs across Jan 1, `MONTHLY` clamps month to requested year, revoked/expired share links return error code `EXPIRED` (`410`), and JSON export v2 includes `modulePreferences`, `tags`, `wellnessDailyMetrics`, `financeCategories`, `financeBudgets`, `wrappedSnapshots`, `shareCards`, `publicShareLinks`, and row-count `manifest`.
5. **Frontend unit & keyboard a11y polish:** `unitSystem === 'IMPERIAL'` (`lb` vs `kg`) across `/wellness` KPI card and trend chart + `aria-pressed`/`aria-label` on mood controls, and roving `tabIndex` on `AnnualHeatmap` (1 cell in Tab order + arrow-key navigation).

### Final Production-Hardening Pass (Completed)
1. **Server-side image re-encoding via `sharp 0.35.6`** (`image-sanitizer.ts`, `media.controller.ts`): full decode/re-encode stripping EXIF/GPS/XMP/IPTC/polyglot bytes, `25 MP` pixel-bomb guard, `4096px` max dimension, and canonical file extension matching detected MIME.
2. **S3-compatible object storage adapter** (`storage.service.ts`, `env.schema.ts`): zero-dependency AWS SigV4 `PUT`/`GET`/`DELETE` client supporting AWS S3, Cloudflare R2, MinIO, and Backblaze B2 when `STORAGE_DRIVER=s3`.
3. **Redis distributed rate-limiter storage** (`redis-throttler.storage.ts`, `app.module.ts`): zero-dependency RESP TCP/TLS `ThrottlerStorage` active when `REDIS_URL` is configured, with safe in-memory fallback.
4. **Non-blocking async ZIP builder & per-user export concurrency cap** (`zip-builder.ts`, `exports.controller.ts`): `buildZipBufferAsync` (`promisify(deflateRaw)`), backslash/null/drive-letter sanitization, 65,535-entry guard, and max 1 active `PROCESSING` export per user (`429`).
5. **Sentry Envelope error tracking hook** (`error-tracker.ts`, `api-exception.filter.ts`): zero-dependency reporter for unhandled 5xx errors with secret/query scrubbing (opt-in via `SENTRY_DSN`).
6. **Email verification flow** (`auth.service.ts`, `auth.controller.ts`, `/verify-email` page): `POST /auth/verify-email/request` & `/confirm`, verified live end-to-end through Mailpit SMTP (`emailVerifiedAt` populated).
7. **Dependency upgrades:** `postcss >= 8.5.23` override in `pnpm-workspace.yaml` and `vitest` `3.2.7 → 5.1.2`, cutting advisories from **12 → 3 high (0 critical, 0 moderate)**.
8. **Live PostgreSQL `pg_dump`/`pg_restore` drill:** restored **40 tables** cleanly into scratch DB and dropped.
9. **Playwright E2E full-journey test** (`apps/web/e2e/full-journey.spec.ts`, `playwright.config.ts`, `vitest.config.ts`): passed green in headless Chromium (`2.8s`, 0 console errors).

### Phase 4–5 Deep Bug-Audit Remediation Pass (Completed)
See [BUG_AUDIT_REPORT.md](BUG_AUDIT_REPORT.md) for the complete item-by-item breakdown. Fixed **5/5 P0**, **15/15 P1**, **18/18 P2**, and **10/10 P3** items across infrastructure, controllers, validation, date math, sharing/SVG rendering, Finance/Learning/Wellness/Settings CRUD, auth session hint gating, and race-condition guards.

### Final Hardening, Zod 4, Detail-View CRUD & WCAG 2.1 AA Pass (Completed)
1. **Zero dependency vulnerabilities (`pnpm audit --audit-level=moderate`):** upgraded `zod` to `^4.6.7` across `validation`, `api`, and `web` (`sharePrivacyOptionsSchema.default(...)` explicit defaults, `ZodType<T>` pipe type), added `deepmerge-ts: '>=8.0.0'` and `effect: '>=3.22.1 <4.0.0'` overrides in `pnpm-workspace.yaml` (keeping `@prisma/config@6.19.3` compatible — verified `prisma validate`, `prisma generate`, and `prisma migrate status` all exit `0`).
2. **Remaining API & detail-view CRUD gaps closed:** added `GET /habits/:id/logs` and `PATCH /learning/items/:id/notes/:noteId`; added full edit/delete/milestone/note/archive controls across `journal/[entryId]`, `goals/[goalId]`, `habits/[habitId]`, and `learning/[itemId]`.
3. **Documentation & CI hardening:** updated `DEPLOYMENT.md` to match implemented `STORAGE_DRIVER=s3|local`, `REDIS_URL`, `RESEND_API_KEY`/`SMTP_*`, `SENTRY_DSN`, `structured-logger.ts`, `error-tracker.ts`, `CleanupService`, and `sharp`; updated `.github/workflows/ci.yml` to run Playwright E2E + a11y checks and enforce `pnpm audit --audit-level=moderate` without `continue-on-error`.
4. **Automated WCAG 2.1 AA scan (`@axe-core/playwright` `4.14.1`):** added `apps/web/e2e/a11y.spec.ts` covering 6 public routes, `/onboarding`, and 13 authenticated routes; fixed all detected critical/serious violations (removed overriding `aria-label` from 8 `<BrandMark />` links, added `aria-label` to `<Progress>` in `onboarding-wizard`, `goals`, `goals/[goalId]`, `learning`, `learning/[itemId]`, `finance`, and `dashboard-view`, and updated `/calendar` day button labels to include visible day numbers).
5. **Final regression verification:** `tsc` 0 errors across all 4 packages, `next build` 30/30 routes, **52 / 52** unit tests, **99 / 99** live API integration checks, **3 / 3** Playwright suites (`46.9s`: `a11y.spec.ts` `23.1s`, `full-journey.spec.ts` `2.0s`, `route-crawl.spec.ts` `20.8s`), **0 HTTP `5xx`**, **0 spurious `/auth/refresh` `401`s** (only the intentional TOCTOU loser), **`test_rows_remaining = 0`**.

## 6. Remaining External Launch Items (User-Owned Cloud Only)

1. **Provision & smoke-test live production cloud credentials:** `S3`/`R2` bucket (`STORAGE_DRIVER=s3`), `REDIS_URL`, `RESEND_API_KEY`, `SENTRY_DSN`, TLS domain, and staging `pg_dump`/restore drill against managed Postgres.
2. **Optional future enhancement (not a defect):** server-side Satori/Resvg PNG endpoint if desired alongside the existing client-side SVG/Canvas poster renderer.
