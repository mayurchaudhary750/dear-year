# API.md — REST API Specification (v1)

> **Status:** Draft v1.0 — Awaiting Review  
> **Base Path:** `/api/v1`  
> **OpenAPI / Swagger:** Auto-generated via `@nestjs/swagger` at `/api/docs` (enabled in dev/staging; disabled or protected in production).  
> **Content Type:** `application/json; charset=utf-8` (except file downloads/streams).

---

## 1. Global Conventions

### 1.1 Data Formatting
- **Calendar dates:** `"YYYY-MM-DD"` (plain string, never ISO timestamp).
- **Instants / Timestamps:** UTC ISO-8601 `"YYYY-MM-DDTHH:mm:ss.sssZ"`.
- **Money:** Integer minor units (`amountMinor: 1299`) + ISO-4217 `currency: "USD"`. Never floats.
- **Measurements:** Canonical metric in API payloads (`weightGrams`, `distanceMeters`, `waterMl`, `durationMinutes`). Frontend formats per `unitSystem`.
- **IDs:** UUID strings.
- **Null vs omitted on `PATCH`:** Omitted = unchanged; `null` = explicitly clear nullable field.

### 1.2 Standard Response Envelopes

**Single Resource:**
```json
{
  "data": { "id": "uuid", "..." : "..." },
  "meta": { "requestId": "req_01j..." }
}
```

**Cursor-Paginated Collection:**
```json
{
  "data": [ { "id": "uuid" } ],
  "pageInfo": {
    "nextCursor": "eyJkIjoiMjAyNy0wMS0xNCIsImlkIjoiLi4uIn0",
    "hasMore": true,
    "limit": 25
  },
  "meta": { "requestId": "req_01j..." }
}
```
Default `limit = 25`, max `limit = 100`.

### 1.3 Standard Error Response (RFC 9457-aligned)

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "status": 422,
    "message": "One or more fields are invalid.",
    "details": [
      { "field": "targetDate", "message": "Must be on or after startDate." }
    ],
    "requestId": "req_01j...",
    "timestamp": "2027-01-14T16:30:00.000Z"
  }
}
```

**Canonical Error Codes:**
`VALIDATION_ERROR` (422), `BAD_REQUEST` (400), `UNAUTHENTICATED` (401), `SESSION_EXPIRED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `PAYLOAD_TOO_LARGE` (413), `UNSUPPORTED_MEDIA_TYPE` (415), `RATE_LIMITED` (429), `YEAR_ARCHIVED` (409), `INTERNAL_ERROR` (500).

> **IDOR Defense:** Looking up another user's private resource by UUID always returns `404 NOT_FOUND` (never `403`, which would confirm the ID exists).

### 1.4 Security Headers, Cookies & Rate Limiting

- **Session Cookies (set by API):**
  - `lt_access` — `HttpOnly`, `Secure` (prod), `SameSite=Lax`, `Path=/`, short TTL (15m).
  - `lt_refresh` — `HttpOnly`, `Secure` (prod), `SameSite=Lax`, `Path=/api/v1/auth`, rotating TTL (30d).
  - `lt_csrf` — non-HttpOnly readable double-submit token echoed as `X-CSRF-Token` on mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`), paired with server `Origin` allowlist verification.
- **Correlation Header:** Client may send `X-Request-Id`; API always echoes `X-Request-Id`.
- **Rate Limit Headers:** `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After` (on `429`).

| Tier | Limit (Default Starting Budget) | Routes |
| --- | --- | --- |
| Strict Auth | 5–10 req / min / IP+email | `/auth/login`, `/auth/register`, `/auth/password/forgot`, `/auth/password/reset` |
| Public Share | 60 req / min / IP | `/public/shares/:token` |
| Heavy / IO | 10 req / min / user | `/media/upload-intents`, `/exports`, `/wrapped/:year/generate`, `/shares/cards/render` |
| Standard API | 120 req / min / user | All other authenticated routes |

---

## 2. Endpoint Catalog

Legend: **Auth** = `Public` | `User` (authenticated session) | `Token` (opaque token in URL/body).

### 2.1 Health & Meta

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health/live` | Public | Liveness probe |
| `GET` | `/health/ready` | Public | Readiness probe (DB check) |
| `GET` | `/meta/capabilities` | Public | Supported tracking year bounds, default launch year (`2027`), upload limits, ISO currency exponents |

### 2.2 Authentication (`/auth`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Register account, bootstrap `user_preferences`, default `2027` year, module defaults, issue cookies |
| `POST` | `/auth/login` | Public | Verify Argon2id password, create session family, issue cookies |
| `POST` | `/auth/refresh` | Cookie | Rotate refresh token & reissue access cookie (reuse revokes session family) |
| `POST` | `/auth/logout` | User | Revoke current session, clear cookies |
| `GET` | `/auth/me` | User | Current user summary, preferences, onboarding status, active year |
| `POST` | `/auth/verify-email/request` | User | Send/re-send verification token email |
| `POST` | `/auth/verify-email/confirm` | Token | Confirm email verification token |
| `POST` | `/auth/password/forgot` | Public | Always returns `200 OK` generic message (anti-enumeration) |
| `POST` | `/auth/password/reset` | Token | Reset password via token & revoke all sessions |
| `POST` | `/auth/password/change` | User | Change password (requires `currentPassword`), revokes other sessions |
| `GET` | `/auth/sessions` | User | List active sessions (safe device/UA/lastUsedAt metadata; no hashes) |
| `DELETE` | `/auth/sessions/:sessionId` | User | Revoke a specific session |
| `POST` | `/auth/sessions/revoke-others` | User | Revoke all sessions except current |

### 2.3 Users & Preferences (`/users`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/users/me` | User | Full profile + preferences |
| `PATCH` | `/users/me` | User | Update `displayName`, `handle`, `bio`, `avatarMediaId` |
| `GET` | `/users/me/preferences` | User | Read timezone, units, currency, weekStart, activeYear, privacy flags |
| `PATCH` | `/users/me/preferences` | User | Update preferences (validates IANA timezone & ISO currency) |
| `PATCH` | `/users/me/onboarding` | User | Save onboarding step progress or mark `completed: true` |
| `DELETE` | `/users/me` | User | Re-authenticated account deletion (requires `currentPassword` + confirmation phrase) |

### 2.4 Tracking Years & Module Preferences

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/years` | User | List user's tracking years with derived `daysInYear`, status, summary counts |
| `POST` | `/years` | User | Create tracking year (supports optional `copyHabitsFromYear`, `copyModulesFromYear`) |
| `GET` | `/years/:year` | User | Year details & derived progress (`dayOfYear`, `daysCompleted`, `daysRemaining`, `completionPct`) |
| `PATCH` | `/years/:year` | User | Update `intention`, `status` (`ACTIVE`/`PLANNED`/`ARCHIVED`), `isDefault` |
| `GET` | `/modules` | User | Global module preferences |
| `PATCH` | `/modules` | User | Bulk update global module enablement & sort order |
| `GET` | `/years/:year/modules` | User | Effective module flags for `:year` (global merged with year overrides) |
| `PATCH` | `/years/:year/modules` | User | Set per-year module overrides |

### 2.5 Dashboard Aggregator

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/dashboard?year=2027&date=YYYY-MM-DD` | User | Single composite response tailored to enabled modules: date context, year progress, heatmap series, today's habits, pinned active goals, primary streak, recent memories, pinned countdowns, monthly performance series. *Respects user TZ when `date` omitted.* |

### 2.6 Calendar & Daily Entries

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/calendar/:year?metric=ACTIVITY` | User | Returns all `365` or `366` days for `:year` (`metric`: `ACTIVITY` \| `HABITS` \| `MOOD` \| `JOURNAL` \| `FITNESS` \| `FINANCE` \| `LEARNING`) |
| `GET` | `/calendar/:year/:month` | User | Month summary grid with daily counts & countdown markers |
| `GET` | `/days/:date` | User | Complete unified daily view (`dailyEntry`, scheduled habits + logs, mood logs, journal entries w/ signed media thumbs, workouts, weight, daily wellness metrics, finance txs, learning sessions, countdowns matching date) |
| `PUT` | `/days/:date` | User | Upsert `daily_entries` (`highlight`, `intention`, `reflection`, `dayRating`, `markCheckedIn`) |

### 2.7 Habits & Schedules (`/habits`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/habits?status=ACTIVE&year=2027&date=YYYY-MM-DD` | User | List habits with effective schedule & optional log state for `date` |
| `POST` | `/habits` | User | Create habit + initial `habit_schedules` version atomically |
| `GET` | `/habits/:id` | User | Habit detail, schedule history, status periods, current/longest streak |
| `PATCH` | `/habits/:id` | User | Update metadata (`title`, `icon`, `colorToken`, `isPinned`, `sortOrder`, etc.) |
| `DELETE` | `/habits/:id` | User | Archive by default (`?permanent=true` hard-deletes with logs) |
| `POST` | `/habits/:id/schedules` | User | Append effective-dated schedule version (`effectiveFrom` ≥ habit `startDate`) |
| `POST` | `/habits/:id/pause` | User | Pause habit over `startDate..endDate` (optional reason) |
| `POST` | `/habits/:id/resume` | User | Close open pause period & mark `ACTIVE` |
| `GET` | `/habits/:id/logs?from=YYYY-MM-DD&to=YYYY-MM-DD` | User | Habit log series + derived due/missed/paused states |
| `PUT` | `/habits/:id/logs/:date` | User | Upsert single habit log (`COMPLETED`, `PARTIAL`, `SKIPPED`, `MISSED`, `value`, `note`) |
| `DELETE` | `/habits/:id/logs/:date` | User | Clear log (reverts day to unlogged) |
| `POST` | `/habit-logs/bulk` | User | Batch check-in multiple habits for a single `logDate` (atomic transaction) |
| `GET` | `/habits/:id/stats?year=2027` | User | `currentStreak`, `longestStreak`, `completionRate`, due/completed/skipped/paused counts, monthly breakdown |

### 2.8 Goals & Milestones (`/goals`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/goals?year=2027&status=&category=&timeframe=` | User | List goals with computed `progressPct` and milestone counts |
| `POST` | `/goals` | User | Create goal (optional initial milestones & habit links) |
| `GET` | `/goals/:id` | User | Goal detail, milestones, linked habits, recent progress logs |
| `PATCH` | `/goals/:id` | User | Update goal fields / status |
| `DELETE` | `/goals/:id` | User | Delete goal |
| `POST` | `/goals/:id/milestones` | User | Add milestone |
| `PATCH` | `/goals/:id/milestones/:milestoneId` | User | Edit / toggle completion (recomputes goal progress in transaction) |
| `DELETE` | `/goals/:id/milestones/:milestoneId` | User | Delete milestone |
| `POST` | `/goals/:id/progress` | User | Log numeric or manual progress update |
| `PUT` | `/goals/:id/habits` | User | Replace linked habit IDs (verifies user ownership of every `habitId`) |

### 2.9 Journal, Tags & Media

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/journal?year=&month=&tag=&type=&favorite=&hasMedia=&q=&cursor=&limit=` | User | Search/filter journal entries (cursor-paginated) |
| `POST` | `/journal` | User | Create entry (attaches tags + verified `READY` media owned by user) |
| `GET` | `/journal/memories?date=YYYY-MM-DD` | User | Starred memories + "On This Day" entries from prior years |
| `GET` | `/journal/:id` | User | Entry detail with short-lived signed URLs for attached media |
| `PATCH` | `/journal/:id` | User | Update entry, tags, media attachments, favorite/pin |
| `DELETE` | `/journal/:id` | User | Delete entry |
| `GET` | `/tags` | User | List user tags with entry counts |
| `POST` | `/tags` | User | Create tag |
| `PATCH` | `/tags/:id` / `DELETE` `/tags/:id` | User | Rename / delete tag |
| `POST` | `/media/upload-intents` | User | Validate MIME/size/quota, create `PENDING_UPLOAD` row, return presigned upload URL or upload token |
| `POST` | `/media/:id/complete` | User | Verify uploaded bytes (magic bytes), strip EXIF via `sharp`, create thumb, mark `READY` |
| `GET` | `/media/:id/url` | User | Issue fresh short-lived signed read URL (owner-checked) |
| `DELETE` | `/media/:id` | User | Delete media asset & purge object storage |

### 2.10 Mood, Fitness & Wellness

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/mood-logs?from=&to=&cursor=` | User | List mood check-ins |
| `POST` | `/mood-logs` | User | Create mood check-in (`score` 1–5, optional `energy`, `stress`, `factors`, `note`) |
| `PATCH` | `/mood-logs/:id` / `DELETE` `/mood-logs/:id` | User | Edit / delete mood log |
| `GET` | `/mood-logs/summary?from=&to=` | User | Distribution, average, top factors with sample counts (`n`) |
| `GET` | `/fitness/workouts?from=&to=&type=&cursor=` | User | List workouts |
| `POST` | `/fitness/workouts` | User | Create workout |
| `GET` / `PATCH` / `DELETE` | `/fitness/workouts/:id` | User | Read / update / delete workout |
| `GET` | `/fitness/weight?from=&to=` | User | Weight history + 7-day rolling average series |
| `POST` | `/fitness/weight` | User | Log weight (`weightGrams` or converted input validated) |
| `PATCH` / `DELETE` | `/fitness/weight/:id` | User | Edit / delete weight log |
| `GET` | `/fitness/daily-metrics/:date` | User | Daily sleep, water, steps, resting HR |
| `PUT` | `/fitness/daily-metrics/:date` | User | Upsert daily wellness metrics |

### 2.11 Personal Finance (`/finance`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/finance/accounts?includeArchived=false` | User | List accounts with computed live `balanceMinor` |
| `POST` | `/finance/accounts` | User | Create account |
| `PATCH` | `/finance/accounts/:id` | User | Update / archive account |
| `GET` | `/finance/categories?kind=` | User | List income/expense categories |
| `POST` | `/finance/categories` | User | Create category |
| `PATCH` | `/finance/categories/:id` | User | Rename / archive category |
| `GET` | `/finance/transactions?from=&to=&accountId=&categoryId=&type=&currency=&q=&cursor=&limit=` | User | Filtered cursor-paginated ledger |
| `POST` | `/finance/transactions` | User | Create `INCOME` or `EXPENSE` transaction |
| `PATCH` / `DELETE` | `/finance/transactions/:id` | User | Edit / delete single transaction (transfers edited via `/finance/transfers`) |
| `POST` | `/finance/transfers` | User | Create paired atomic transfer between two user-owned accounts |
| `DELETE` | `/finance/transfers/:transferGroupId` | User | Delete both legs of a transfer atomically |
| `GET` | `/finance/budgets?year=2027&month=1` | User | Budgets with spent/remaining/% used (grouped by currency) |
| `PUT` | `/finance/budgets` | User | Upsert monthly budget limit for category + currency |
| `DELETE` | `/finance/budgets/:id` | User | Delete budget |
| `GET` | `/finance/summary?year=2027&month=` | User | Per-currency income, expense, net cashflow, savings rate, category breakdown |

### 2.12 Learning (`/learning`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/learning/items?status=&type=&q=&cursor=` | User | List learning items |
| `POST` | `/learning/items` | User | Create item |
| `GET` / `PATCH` / `DELETE` | `/learning/items/:id` | User | Read (incl. notes & session totals) / update / delete |
| `POST` | `/learning/items/:id/notes` | User | Add note |
| `PATCH` / `DELETE` | `/learning/items/:id/notes/:noteId` | User | Edit / delete note |
| `GET` | `/learning/sessions?from=&to=&itemId=&cursor=` | User | List study sessions |
| `POST` | `/learning/sessions` | User | Log session (atomically increments item progress if `progressDelta` given) |
| `PATCH` / `DELETE` | `/learning/sessions/:id` | User | Edit / delete session |
| `GET` | `/learning/summary?year=2027` | User | Hours by month/type, completed count, streak |

### 2.13 Countdowns (`/countdowns`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/countdowns?year=2027&pinnedOnly=false` | User | List events with server-computed `daysRemaining` / `daysSince` in user TZ |
| `POST` | `/countdowns` | User | Create countdown/event |
| `PATCH` / `DELETE` | `/countdowns/:id` | User | Update / delete countdown |

### 2.14 Analytics (`/analytics`)

All endpoints accept `?year=2027` or `?from=YYYY-MM-DD&to=YYYY-MM-DD` (max range: 2 years per query). Every aggregate includes `sampleSize` (`n`) so small datasets are honestly labeled.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/analytics/overview` | User | Year progress, logged days, streaks, module engagement summary |
| `GET` | `/analytics/habits` | User | Trend, weekday consistency, per-habit completion rates |
| `GET` | `/analytics/goals` | User | Distribution by status & category, milestone completion cadence |
| `GET` | `/analytics/wellness` | User | Mood distribution/factors, workout volume, weight rolling avg |
| `GET` | `/analytics/finance` | User | Per-currency monthly cashflow, savings rate, category bars |
| `GET` | `/analytics/learning` | User | Monthly study hours, completed items by type |
| `GET` | `/analytics/monthly` | User | Side-by-side monthly performance matrix across enabled modules |

### 2.15 Wrapped (`/wrapped`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/wrapped/:year` | User | Fetch latest `wrapped_snapshots` row (`isStale` flag if `dataHash` changed) |
| `POST` | `/wrapped/:year/generate` | User | Recompute & store snapshot for `:year` (respects `includeFinance` explicit boolean, default `false`) |

### 2.16 Share Cards & Opt-In Public Links

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/shares/cards/preview` | User | Build sanitized preview payload for any of the 7 card types + format + privacy toggles |
| `POST` | `/shares/cards` | User | Save share card draft/snapshot |
| `GET` | `/shares/cards` | User | List user's saved share cards |
| `DELETE` | `/shares/cards/:id` | User | Delete saved card draft |
| `POST` | `/shares/cards/render` | User | Server-render PNG (`1080×1920` or `1080×1080`) with `Content-Type: image/png` *(see ADR-005)* |
| `GET` | `/shares/links` | User | List user's public share links (with `viewCount`, `expiresAt`, `revokedAt`) |
| `POST` | `/shares/links` | User | Explicitly opt-in to create public share URL; returns raw URL token **once** |
| `DELETE` | `/shares/links/:id` | User | Revoke public share link immediately |
| `GET` | `/public/shares/:token` | Public | Returns redacted `public_snapshot_json` if active & unexpired; increments `view_count`; sets `X-Robots-Tag: noindex, nofollow` |

### 2.17 Data Exports (`/exports`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/exports` | User | List export jobs & status |
| `POST` | `/exports` | User | Queue export (`format`: `JSON` \| `CSV_ZIP` \| `FULL_ZIP`, optional `yearFilter`) |
| `GET` | `/exports/:id` | User | Check job status & expiry |
| `GET` | `/exports/:id/download` | User | Authenticated stream / short-lived signed download URL (`410 GONE` if expired) |

---

## 3. Representative Payload Examples

### 3.1 `PUT /api/v1/habits/:id/logs/2027-01-14`
**Request:**
```json
{
  "status": "PARTIAL",
  "value": 1800,
  "note": "Refill bottle before dinner."
}
```
**Response (`200 OK`):**
```json
{
  "data": {
    "id": "b6d1e6b6-2f51-4e6f-a0b8-0f5d4db2a1c4",
    "habitId": "9a7d2e11-8c34-4f12-b012-1a2b3c4d5e6f",
    "logDate": "2027-01-14",
    "status": "PARTIAL",
    "value": 1800,
    "targetSnapshot": 2500,
    "note": "Refill bottle before dinner.",
    "loggedAt": "2027-01-14T16:30:12.410Z",
    "stats": {
      "currentStreak": 6,
      "longestStreak": 11
    }
  },
  "meta": { "requestId": "req_01j..." }
}
```

### 3.2 `POST /api/v1/finance/transfers`
**Request:**
```json
{
  "fromAccountId": "11111111-1111-4111-8111-111111111111",
  "toAccountId": "22222222-2222-4222-8222-222222222222",
  "amountMinor": 50000,
  "txDate": "2027-01-15",
  "note": "Monthly savings transfer"
}
```
**Response (`201 Created`):**
```json
{
  "data": {
    "transferGroupId": "33333333-3333-4333-8333-333333333333",
    "currency": "USD",
    "amountMinor": 50000,
    "txDate": "2027-01-15",
    "outflowTransactionId": "44444444-4444-4444-8444-444444444444",
    "inflowTransactionId": "55555555-5555-4555-8555-555555555555"
  },
  "meta": { "requestId": "req_01j..." }
}
```

### 3.3 `POST /api/v1/shares/links`
**Request:**
```json
{
  "cardType": "MONTHLY",
  "format": "STORY_9_16",
  "trackingYear": 2027,
  "referenceDate": "2027-01-01",
  "expiresInDays": 30,
  "privacy": {
    "showDisplayName": false,
    "showExactCounts": true,
    "showReflection": false,
    "showFinance": false
  }
}
```
**Response (`201 Created`):**
```json
{
  "data": {
    "id": "66666666-6666-4666-8666-666666666666",
    "url": "https://app.example.com/s/k8P2mR...",
    "tokenPrefix": "k8P2mR",
    "expiresAt": "2027-02-14T16:30:00.000Z",
    "createdAt": "2027-01-15T16:30:00.000Z"
  },
  "meta": { "requestId": "req_01j..." }
}
```
*(Notice: the full raw token is returned only once on creation; only `tokenHash` is persisted.)*

---

## 4. Authorization Matrix

| Resource | Owner | Other Authenticated User | Unauthenticated Guest |
| --- | --- | --- | --- |
| Public marketing / `/meta/capabilities` | Read | Read | Read |
| Own profile, years, logs, analytics, wrapped, exports | Full CRUD | `404` | `401` |
| Private `media_assets` & signed URL endpoint | Read/Delete | `404` | `401` |
| Opt-in `/public/shares/:token` (unrevoked & unexpired) | Read | Read | Read (redacted snapshot only) |
| Revoked/expired `/public/shares/:token` | `404`/`410` | `404`/`410` | `404`/`410` |
| Disabled optional module write | Allowed *(data preserved)* or UI hidden | `404` | `401` |
| Archived tracking year write | `409 YEAR_ARCHIVED` *(unarchive first)* | `404` | `401` |
