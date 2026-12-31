# Product Requirements Document (PRD) — 2027 Life Tracker

> **Status:** Draft v1.0 — Awaiting Review (No implementation code written yet)  
> **Product Name:** 2027 Life Tracker  
> **Tagline:** *Make every day count.*  
> **Default Launch Year:** `2027` (multi-year architecture; supports arbitrary calendar years including leap years)

---

## 1. Executive Summary & Vision

**2027 Life Tracker** is a calm, private, minimalist personal Life OS where people plan, record, and reflect on their entire year across habits, goals, journal memories, mood, fitness, personal finances, learning, and meaningful countdowns.

Instead of splitting daily life across five disconnected apps or overwhelming users with loud gamification, 2027 Life Tracker unifies everything around a single honest primitive: **the calendar day**. Every day carries a local calendar date (`YYYY-MM-DD`) inside a user-configured **tracking year**, and every module enriches that timeline without forcing users to adopt features they do not need.

### Design & Product Principles

1. **Multi-year by design:** 2027 is the default launch year, never a hardcoded constant. Users can track 2026, 2027, 2028 (366 days), and beyond, switch years seamlessly, and view read-only or editable archives.
2. **Modular and calm:** Every tracking module (fitness, finance, learning, mood, journal, etc.) can be toggled on or off per user and per tracking year so the interface stays uncluttered.
3. **Honest data only:** Dashboards, analytics, Wrapped, and share cards never fabricate stats. Empty states guide users gracefully, and low-data summaries still look dignified.
4. **Timezone-safe dates:** A day belongs to the user's intended local calendar date, never shifting due to UTC offsets or travel unless the user explicitly reassigns timezone rules.
5. **Privacy-first by default:** All personal records and media are private. Public sharing is strictly opt-in, scoped to explicit fields, snapshot-based, revocable, and never leaks underlying private entries.
6. **Minimalist, durable craft:** Warm white canvas, near-black typography, muted green accent, subtle hairline borders, generous whitespace, and restrained motion. Zero confetti, aggressive streak guilt, or cluttered gamification.

---

## 2. Target Personas & Jobs to Be Done

| Persona | Primary Motivation | Most-Used Modules | Key Friction to Avoid |
| --- | --- | --- | --- |
| **Student** | Balance study consistency, exam countdowns, sleep/mood, budget, and reading goals | Calendar, Habits, Learning, Countdowns, Mood, Finance (simple) | Too many mandatory fields; complex accounting jargon |
| **Working Professional** | Build sustainable routines alongside career goals, fitness, net savings, and calm reflection | Dashboard, Habits, Goals, Fitness, Finance, Journal, Analytics | Slow daily check-in; noisy notifications; untrustworthy streak math |
| **Creator / Builder** | Track shipping milestones, daily creative output, inspirations/memories, and share clean progress artifacts | Goals, Habits, Journal + Media, Learning, Analytics, Share Cards & Wrapped | Ugly share templates; accidental exposure of private notes/income |
| **General User** | Capture a year of life meaningfully — small wins, moods, trips, countdowns, and a year-end retrospective | Annual Calendar, Daily Detail, Journal & Memories, Mood, Countdowns, Wrapped | Steep learning curve; rigid schedules; broken UI when skipping weeks |

### Core Jobs to Be Done (JTBD)

- *"When I open my app each morning or evening, I want to log today in under 60 seconds and immediately see how my year is unfolding."*
- *"When I miss a day or pause a habit while traveling or sick, I want my records and streaks to stay truthful rather than punishing me or corrupting my completion rate."*
- *"When I look back at any day of the year, I want to see the whole context—habits, mood, journal memory, workout, spending, and study time—in one place."*
- *"When I hit a milestone or finish a month/year, I want to export or share a tasteful, minimalist summary card on Instagram without leaking private numbers."*
- *"When the calendar flips to next year (e.g., 2028, a leap year), I want my history preserved and a fresh year ready without losing ongoing habits or multi-year goals."*

---

## 3. Scope, Launch Tiers & Non-Goals

### V1 Scope (Launch-Ready Core)

- Public marketing site: Landing, Features, Pricing (free-tier launch + billing-ready plan structure).
- Secure authentication, session management, email verification flow, and guided onboarding.
- Multi-year tracking engine with `2027` default year, dynamic `365`/`366`-day calculation, year switcher, and archive mode.
- All 14 product modules (listed in Section 5) integrated end-to-end with PostgreSQL + NestJS + Next.js.
- Reusable share-card generator supporting 7 card types in `1080×1920` (Story) and `1080×1080` (Square) with PNG download and opt-in public share links.
- Full user data export (JSON/CSV) and account deletion.

### Non-Goals for V1 (Explicitly Deferred)

- Live bank aggregation (e.g., Plaid/Open Banking) — manual & CSV import only in V1.
- Automatic wearable/HealthKit/Strava sync.
- Multi-user shared workspaces, household budgets, or social feeds/followers inside the app.
- AI coaching, automated journaling prompts, or LLM-generated summaries.
- Offline-first CRDT sync / native iOS & Android apps (web is mobile-first responsive; PWA deferred to post-V1).
- Double-entry business accounting, tax filing, or live FX market conversion feeds.

---

## 4. Multi-Year & Calendar Semantics (Cross-Cutting Contract)

1. **Dynamic Year Length:** Never hardcode `365`. Always compute via Gregorian calendar rules (`2027` → 365 days; `2028` → 366 days).
2. **Arbitrary Supported Range:** Users can create tracking years within a sane bounded range (e.g., `2000`–`2100`, configurable via server config). Default year during onboarding is `2027` (or current year if later, selectable explicitly).
3. **Calendar-Day Integrity:** Every daily record uses a calendar `DATE` (`YYYY-MM-DD`). Timestamps (`createdAt`, `updatedAt`, workout start time, session timestamps) are stored in UTC.
4. **Timezone Changes:** Changing the user's IANA timezone only affects what "today" resolves to going forward and how timestamps are displayed; historical `DATE` rows are never retroactively shifted.
5. **Cross-Year Continuity:**
   - Habits may optionally carry over when initializing a new tracking year.
   - Streaks evaluate across year boundaries (e.g., Dec 29, 2027 → Jan 2, 2028) when the habit exists in both years.
   - Goals belong to a primary `trackingYear` (default), with optional `startDate`/`targetDate` spanning beyond a single year (or marked `isMultiYear` for rollover).
   - Countdowns support one-off dates (past or future) and annual recurring dates (e.g., birthdays, anniversaries).
6. **Year States:** Each user's tracking year is `ACTIVE`, `ARCHIVED` (read-only view, unlockable), or `PLANNED` (e.g., pre-creating 2028 in December 2027).

---

## 5. Product Modules & Detailed Requirements

Each module has an identifier (`moduleKey`) matching database/API module preference toggles. **Core modules** (`dashboard`, `calendar`, `settings`) are always enabled; **Optional modules** can be toggled on/off without deleting historical data.

### M1. Annual Dashboard (`dashboard` — Core)

- **Purpose:** Calm daily command center uniting time awareness, today's actions, and recent context.
- **Required Elements:**
  - Current local date (e.g., *Sunday, January 3, 2027*) formatted using user locale/timezone.
  - Current tracking year, day number (e.g., *Day 3 of 365* or *Day 60 of 366*), days completed, days remaining.
  - Year completion progress bar/indicator (0–100%, computed from local date relative to selected year: past year = 100%, future year = 0%).
  - Annual calendar heatmap (365/366 clickable cells colored by a configurable signal: composite activity, habits completion %, mood, or journal presence).
  - Today's scheduled habits with inline check-in (boolean toggle or quantitative increment/input).
  - Active goals snapshot (top pinned/active goals with numeric/milestone progress bar).
  - Current streak card (configurable: overall active-day streak or primary habit streak, clearly labeled).
  - Recent journal memories (up to 3 latest entries or starred memories with safe snippet previews).
  - Monthly performance summary (Recharts bar/area comparing completion or key signals across months of the selected year).
  - Quick actions (`Log daily check-in`, `Add habit`, `Write journal`, `Log mood`, `Add transaction`, `Log workout`, `Log study session`).
- **Acceptance Criteria:**
  - If the user has zero logged data, cards render structured empty states with CTA links — never fabricated numbers.
  - Switching the active tracking year updates every metric deterministically.
  - Modules disabled by the user are omitted from the dashboard widgets and quick actions (with a subtle link in Settings to re-enable).

### M2. 365/366-Day Calendar & Daily Detail (`calendar` — Core)

- **Purpose:** Spatial visualization of the entire year plus a unified daily log view.
- **Functional Requirements:**
  - **Annual Calendar View (`/calendar`):**
    - Full-year grid (months or continuous week-columns heatmap, toggleable between *Year Heatmap* and *Month-by-Month* layout).
    - Filter overlay selector: All Activity, Habits, Mood, Journal, Fitness, Finance Spend, Learning.
    - Keyboard-accessible day cells with ARIA labels (e.g., `"January 14, 2027: 4 of 5 habits completed, mood 4 of 5, 1 journal entry"`).
    - Leap day (`Feb 29`) renders automatically in leap years (e.g., 2028) and never appears in non-leap years.
    - Year selector allowing navigation across user's tracking years.
  - **Daily Detail Page (`/days/[date]`):**
    - Unified timeline for a single `YYYY-MM-DD`: daily note/reflection, intention/highlight of the day, day rating (optional 1–5), habits scheduled on that date, mood logs, journal entries & photos, workouts/weight/wellness metrics, finance transactions, learning sessions, countdowns matching that date.
    - Previous/next day navigation (works across year boundaries) + "Jump to today" button.
    - Support backfilling past days and pre-planning future intentions (while preventing impossible future "completed" assumptions where appropriate).
    - Explicit indicator when a day is unlogged ("No check-in yet") vs logged empty reflection.

### M3. Habit Tracker (`habits` — Optional, Default On)

- **Purpose:** Build and measure sustainable daily, weekly, and custom routines with accurate historical math.
- **Functional Requirements:**
  - **Habit types:**
    - `BOOLEAN`: done / not done.
    - `QUANTITATIVE`: numeric target with unit (e.g., `2500 ml`, `30 min`, `10 pages`, `8000 steps`). Supports partial progress (`value / target`).
  - **Polarity:** `BUILD` (positive habit to do) and `QUIT` / `AVOID` (habit to abstain from, e.g., no sugar).
  - **Schedules (versioned with `effectiveFrom`):**
    - Daily.
    - Specific weekdays (e.g., Mon/Wed/Fri).
    - X times per week (flexible target, e.g., 4x/week).
    - Every N days (interval, e.g., every 2 days starting from anchor date).
    - *Critical rule:* Editing a schedule creates a new schedule version starting on `effectiveFrom` so historical completion rates are not rewritten!
  - **Habit lifecycle states:** `ACTIVE`, `PAUSED` (with date range + optional reason), `ARCHIVED`.
  - **Log statuses:** `COMPLETED`, `PARTIAL` (quantitative below target), `SKIPPED` (excused — excluded from streak breaks and denominator when marked explicitly), `MISSED` (derived, or explicit), `UNLOGGED`.
  - **Streak calculation rules:**
    - Scheduled days only count toward streak continuity (non-scheduled days, paused ranges, and explicitly `SKIPPED` days preserve the streak without inflating streak count).
    - `X times per week` habits calculate weekly streaks (consecutive weeks meeting target) alongside total days completed.
    - Unlogged past scheduled days break a streak unless excused via `SKIPPED` or covered by a pause period.
    - Returns both `currentStreak` and `longestStreak` plus `completionRate` (completed ÷ due days, excluding paused/skipped/future days).
  - **Habit metadata:** Title, short description, category, color token (from restrained muted palette), icon (Lucide name), reminder time (optional local `HH:mm` stored for future notifications), sort order, pinned-to-dashboard flag, linked goals.
  - **Bulk actions:** Quick check-in for a date across all habits; reorder; pause/resume; archive/restore.

### M4. Goal Tracker (`goals` — Optional, Default On)

- **Purpose:** Connect long-term direction to tangible milestones and daily habits.
- **Functional Requirements:**
  - **Goal categories:** Health, Career, Finance, Learning, Personal, Creative, Relationships, Other.
  - **Timeframes:** Annual, Quarterly (Q1–Q4), Monthly, Custom Date Range, Multi-year.
  - **Progress tracking modes:**
    - `MILESTONE`: % computed from completed milestones (with optional milestone weights).
    - `NUMERIC`: start value → current value → target value + unit (supports both increasing goals like "Save $10,000" and decreasing goals like "Reduce debt from $5,000 to $0").
    - `HABIT_LINKED`: auto-computes progress from linked habits' completions/counts inside the goal window.
    - `MANUAL`: explicit 0–100% slider with timestamped progress note.
  - **Statuses:** `NOT_STARTED`, `IN_PROGRESS`, `AT_RISK` (optional user-set or rule-hinted), `COMPLETED`, `PAUSED`, `ABANDONED`.
  - **Milestones:** Ordered checklist items with optional due date, weight, completion timestamp, and notes.
  - **Progress logs:** Timestamped journal-like updates explaining progress changes.
  - **Goal completion event:** Recording `completedAt` unlocks the **Goal Completion** share card cleanly (without forced confetti).

### M5. Journal & Memories (`journal` — Optional, Default On)

- **Purpose:** Quiet writing space and photo memory archive anchored to calendar days.
- **Functional Requirements:**
  - Multiple entries allowed per day (e.g., morning note + evening reflection).
  - Entry types: `JOURNAL`, `MEMORY`, `GRATITUDE`, `REFLECTION` (weekly/monthly/annual).
  - Content format: clean Markdown / structured plain text (sanitized rendering to prevent XSS; optional rich-text toolbar producing safe Markdown).
  - Metadata: title (optional), `entryDate` (`DATE`), mood link (optional), tags (user-managed reusable tags), location label (optional plain text, never forced GPS), `isFavorite` (starred memory), `isPinned`.
  - **Media attachments:**
    - Images (`JPEG`, `PNG`, `WebP`, `HEIC` converted or validated server-side to safe formats).
    - Max file size (e.g., 10 MB per image) and max attachments per entry (e.g., 10).
    - Stored privately in object storage (S3/R2-compatible) with short-lived signed URLs for display; never public bucket URLs.
    - Alt text support for accessibility; image reordering and captions.
  - **Search & Filtering:** Full-text search across title/body, filter by year, month, date range, tag, entry type, favorites ("Memories"), or entries with photos.
  - **"On This Day" / Memories view:** Surfaces starred memories and entries from the same month/day in prior tracking years when multi-year data exists.

### M6. Mood Tracker (`wellness` — Mood sub-module, Optional, Default On)

- **Purpose:** Capture emotional patterns with minimal friction and zero clinical overclaiming.
- **Functional Requirements:**
  - Scale: `1` to `5` (calm minimalist labels: *Low*, *Heavy*, *Steady*, *Good*, *Great* — customizable/localized copy, restrained muted color tokens).
  - Optional secondary dimensions: Energy (`1`–`5`), Stress (`1`–`5`).
  - Context tags / factors (e.g., *Sleep*, *Work*, *Exercise*, *Social*, *Rest*, *Travel*, *Health*, *Nature*, plus custom tags).
  - Optional short note (up to 500 chars).
  - Supports multiple check-ins per day (with `loggedAt` UTC timestamp + `entryDate` local `DATE`) — daily summary uses arithmetic average rounded cleanly and also exposes entry count & range.
  - Visualized in Analytics and Calendar as Year-in-Pixels mood matrix, distribution bar chart, and mood-by-factor correlation hints (descriptive, never claiming medical causation).
  - *Note:* Presented alongside Fitness & Body Weight under the **Wellness** route (`/wellness`) with separate sub-tabs and independent module toggles (`mood`, `fitness`).

### M7. Fitness & Body Weight Tracker (`fitness` — Wellness sub-module, Optional, Default On)

- **Purpose:** Track movement consistency, workouts, body metrics, and gentle daily health basics.
- **Functional Requirements:**
  - **Workouts:** Activity type (Running, Walking, Strength, Cycling, Swimming, Yoga, Mobility, Sports, HIIT, Other/Custom), title, `workoutDate` (`DATE`), optional `startedAt` (UTC), duration (minutes), distance (stored canonically in meters, displayed in km/mi), calories (optional kcal), average heart rate (optional), perceived effort/RPE (`1`–`10`), notes.
  - **Structured workout sets (optional lightweight support):** JSON/structured exercise list (name, sets, reps, weight) for strength workouts without forcing complex gym-app forms on casual users.
  - **Body weight logs:** `logDate` (`DATE`), weight stored canonically in grams or `NUMERIC(6,2)` kg (displayed in user preference `kg` or `lb`), optional body fat % (optional), note. Trend chart supports 7-day rolling average (honestly marked as requiring ≥ 3 logs).
  - **Daily wellness metrics (optional):** Sleep duration (minutes), sleep quality (`1`–`5`), water intake (ml/oz), steps count, resting heart rate.
  - **Units preference:** Metric (`kg`, `km`, `ml`) vs Imperial (`lb`, `mi`, `oz`) converted purely at display/input boundaries; canonical storage stays metric.

### M8. Personal Finance Tracker (`finance` — Optional, Default On)

- **Purpose:** Clear personal awareness of cashflow, savings rate, budgets, and spending habits without pretending to be enterprise accounting.
- **Functional Requirements:**
  - **Accounts:** Name, type (`CHECKING`, `SAVINGS`, `CASH`, `CREDIT_CARD`, `INVESTMENT`, `WALLET`, `OTHER`), ISO-4217 currency code (e.g., `USD`, `INR`, `EUR`, `GBP`), opening balance (integer minor units, e.g., cents/paise), archived flag, display order.
  - **Categories:** Income & Expense categories (sensible defaults seeded on enable/onboarding; user can create/rename/archive custom categories with muted color + icon).
  - **Transactions:**
    - `INCOME`, `EXPENSE`, or `TRANSFER` (paired between source & destination account so transfers never double-count as income or expense!).
    - Fields: `txDate` (`DATE`), `amountMinor` (`BIGINT` positive integer in account currency minor units), `currency`, `accountId`, `categoryId` (null for transfers), `merchant`/`payee`, `note`, `tags` (optional), `isRecurringTemplateRef` (optional future-ready flag).
    - **CSV Import (nice-to-have / V1.1 candidate — see Open Questions):** Flagged in Section 9.
  - **Multi-currency safety rule:** Never blindly sum transactions across different currencies (e.g., USD + INR). Summaries group by currency by default unless the user explicitly configures a display FX policy in a future release.
  - **Budgets:** Monthly category budget limits (per `(year, month, categoryId, currency)`), showing Spent, Remaining, and % Used.
  - **Derived summaries:** Account balance = opening balance + inflows − outflows ± transfers (computed via integer arithmetic in Postgres, zero float drift). Monthly income, expense, net cashflow, and savings rate (when income > 0).
  - **Privacy toggle:** Optional "Hide balances" eye toggle persisted locally/in preferences for screenshot safety. Finance figures are **never** included on share cards unless explicitly opted in.

### M9. Learning Tracker (`learning` — Optional, Default On)

- **Purpose:** Track intellectual inputs and deep study time over the year.
- **Functional Requirements:**
  - **Learning items:** Type (`BOOK`, `COURSE`, `ARTICLE`, `VIDEO`, `PODCAST`, `PROJECT`, `PAPER`, `OTHER`), title, author/instructor/source, URL (validated `http`/`https` only), status (`PLANNED`, `IN_PROGRESS`, `COMPLETED`, `PAUSED`, `DROPPED`), progress unit (`PAGES`, `LESSONS`, `CHAPTERS`, `MINUTES`, `PERCENT`, `NONE`), `progressCurrent`, `progressTotal`, start/finish dates (`DATE`), rating (`1`–`5`), tags, key takeaways/review notes.
  - **Learning sessions:** `sessionDate` (`DATE`), linked `learningItemId` (optional for ad-hoc study), topic, duration (minutes), progress delta (optional), focus rating (`1`–`5`), summary note. Updating a session's progress delta optionally increments the parent item's `progressCurrent` atomically inside a DB transaction.
  - **Summaries:** Books/courses completed in year, total learning hours by month & category, active reading/study queue, session streak.

### M10. Countdowns & Events (`countdowns` — Optional, Default On)

- **Purpose:** Keep meaningful milestones, trips, launches, exams, and anniversaries visible.
- **Functional Requirements:**
  - Event title, description/note, `targetDate` (`DATE`), optional `targetTime` (`HH:mm` in user timezone for display), category (`PERSONAL`, `TRAVEL`, `CAREER`, `EXAM`, `HEALTH`, `FINANCE`, `LAUNCH`, `MILESTONE`, `OTHER`), recurrence (`NONE`, `ANNUAL`), `isPinned` (surfaces on dashboard), color token, icon.
  - Accurate countdown math based on user's local calendar date: `X days left`, `Today`, or `X days since` (count-up for past events / anniversaries).
  - Annual recurrence properly handles `Feb 29` in non-leap years (configurable rule: observe on `Feb 28` or `Mar 1` — documented default `Feb 28`).
  - Integrated into the Annual Calendar and Daily Detail page.

### M11. Analytics (`analytics` — Core/Auto-enabled with active modules)

- **Purpose:** Surface honest longitudinal patterns across enabled modules.
- **Functional Requirements:**
  - Time range selector: Selected Year (default), Quarter, Month, Last 7/30/90 days, Custom range.
  - **Overview:** Year completion, logged days count, active streaks, module engagement summary.
  - **Habits Analytics:** Completion rate trend (line/area), per-habit leaderboard (neutral, non-shaming), weekday consistency bar chart (Mon–Sun), missed/skipped breakdown.
  - **Goals Analytics:** Progress distribution by status and category, milestones completed over time.
  - **Wellness Analytics:** Mood distribution & trend, energy/stress overlay, mood-by-tag averages (minimum sample threshold e.g., n ≥ 3 labeled clearly), workouts per week, total active minutes/distance, body weight trend with rolling average.
  - **Finance Analytics:** Monthly income vs expense vs net, category breakdown (horizontal bars — clearer than noisy pie charts), budget adherence, savings rate trend (grouped by currency).
  - **Learning Analytics:** Total hours by month and type, completed items timeline, top topics/tags.
  - **Cross-Module View:** Side-by-side comparison (e.g., *Active habit % vs Avg mood by month*) with explicit note: *"Observational patterns, not causation."*
  - **Small-data honesty:** Every chart shows sample size (`n`) and displays an informative empty/insufficient-data state when below minimum threshold.

### M12. Year-End Wrapped (`wrapped` — Optional, Default On)

- **Purpose:** Editorial, serene annual retrospective inspired by minimalist print magazines—not flashy neon slides.
- **Functional Requirements:**
  - Generated for any tracking year (previewable mid-year as "So Far" mode, finalized once year ends or on demand).
  - **Slide Deck (dynamically includes only modules with actual data):**
    1. Cover: Year + User display name (opt-in) + tagline + days logged out of 365/366.
    2. Consistency: Longest streak, best month, total habit completions, most reliable habit.
    3. Year-in-Pixels: Compact annual heatmap poster (habits or mood).
    4. Goals & Milestones: Goals achieved, milestones checked off, featured goal highlight.
    5. Memories & Writing: Total journal entries, total words written, photos captured, favorite month.
    6. Wellness Snapshot: Total workouts, active hours, distance (if logged), average mood & top mood tags (sensitive weight numbers excluded by default unless opted in).
    7. Learning Journey: Total study hours, items completed, featured completed book/course.
    8. Finance Highlights *(opt-in only, disabled by default for shareable Wrapped)*: Savings rate %, transactions logged — raw currency balances hidden unless user explicitly enables them.
    9. Closing Poster: Summary archetype (calm neutral descriptor based on tracked module balance, never judgmental) + CTA to download or share.
  - **Graceful Low-Data Mode:** Works attractively with as few as 1–5 logged days (focuses on intention, days started, first logged memory, and "year in progress").
  - **Regeneration & Snapshots:** Generating Wrapped stores a versioned snapshot (`wrapped_snapshots`) with a `computedAt` timestamp and `dataHash`, so users can refresh when new logs are added.

### M13. Social Sharing & Share Cards (`sharing` — Optional, Default On)

- **Purpose:** Let users share minimalist, publication-quality visual cards safely.
- **Required 7 Card Templates:**
  1. **2027 Starter Pack** (dynamic year title): Selected focus goals, starter habits, chosen tagline/intention.
  2. **Daily Achievement Card:** Date, day number (`Day X / 365`), completed habits count, mood dot, optional short reflection snippet.
  3. **Weekly Progress Card:** 7-day strip, habits completion %, workouts, study hours, highlight.
  4. **Monthly Report:** Month calendar grid, top habit, completions, entries, learning hours, optional mood trend.
  5. **Year-in-Pixels Poster:** Full 365/366-day dot/cell matrix colored by mood or habit intensity + legend + minimal stat footer.
  6. **Goal Completion Card:** Goal title, timeframe, milestones completed, days taken, category badge.
  7. **Year Wrapped Poster:** Editorial condensed summary of the Wrapped snapshot.
- **Formats:**
  - Instagram Story: `1080 × 1920` px (with safe zones avoiding IG top/bottom UI chrome).
  - Square Post: `1080 × 1080` px.
- **Controls & Privacy:**
  - Live interactive preview before download.
  - Explicit field toggles per card (e.g., Show name? Show exact counts? Show reflection snippet? Hide finance? Hide weight?).
  - One-click PNG download (high-DPI crisp typography, muted green accent, subtle `2027 Life Tracker` wordmark).
  - **Opt-in Public Share URLs (`/s/[token]`):** Disabled by default. When created, stores an immutable sanitized payload snapshot (never live DB joins to private tables), optional expiration (`7d`, `30d`, `90d`, `never`), instant revoke button, `noindex`/`nofollow` meta tags by default, and view counter (non-PII aggregate only).

### M14. User Settings & Data Exports (`settings` — Core)

- **Purpose:** Complete user sovereignty over preferences, modules, security, and personal data.
- **Functional Requirements:**
  - **Profile:** Display name, username/handle (optional, unique, used only if opted into display on share cards), avatar (private upload or initials), short bio/annual intention.
  - **Locale & Preferences:** IANA timezone selector (with search & current offset preview), week start (`Monday` / `Sunday`), date format (`MMM D, YYYY` / `DD MMM YYYY` / `YYYY-MM-DD`), units (`Metric` / `Imperial`), default currency (ISO-4217), privacy blur toggle for finance balances.
  - **Tracking Years Management:** Create new tracking year (e.g., 2026, 2028), set default launch year, carry over habits/accounts wizard, archive/unarchive year.
  - **Modules Management:** Enable/disable optional modules globally or override per tracking year. Disabling never deletes data.
  - **Security:** Change password, list active sessions & revoke individual/all other sessions, email verification status, account deletion flow (requires explicit confirmation + password/re-auth, schedules/executes cascading hard delete).
  - **Notifications (schema-ready; delivery optional/post-V1):** Daily check-in reminder time preference stored; email/push transport flagged as open decision.
  - **Data Exports:**
    - Asynchronous export job supporting `JSON` (complete structured archive, human-readable + schema versioned) and `CSV` bundle (ZIP with per-module CSV files), plus optional inclusion of journal media originals (`ZIP`).
    - Export status tracking (`PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `EXPIRED`) and short-lived authenticated download link (auto-deleted after 24–72h).
    - Exports include a clear manifest file detailing year range, schema version, and UTC generation timestamp.

---

## 6. Public Marketing, Auth & Onboarding Flows

- **Landing Page (`/`):** Hero with tagline *"Make every day count."*, calm interactive/clearly labeled preview fixture (explicitly marked *"Sample preview"*), value pillars, module showcase, privacy stance, minimalist pricing teaser, FAQ, footer.
- **Features Page (`/features`):** Deep walkthrough of all 14 modules, multi-year architecture, privacy & exports, share card examples.
- **Pricing Page (`/pricing`):** Transparent plans (e.g., *Free / Core* vs *Plus / Annual* — placeholder pricing TBD by product owner, marked cleanly; no fake testimonials or fabricated user counts).
- **Login (`/login`), Signup (`/signup`), Password Reset (`/forgot-password`, `/reset-password`), Email Verification (`/verify-email`):** Accessible forms, clear validation, rate-limited, no account enumeration on forgot-password.
- **Onboarding (`/onboarding` — multi-step, resumable):**
  1. Welcome & profile name + IANA timezone auto-detect (editable) + week start / units / default currency.
  2. Choose tracking year (`2027` default, option to pick current/other year) + set a 1-sentence annual intention.
  3. Toggle modules to enable (presets: *Balanced*, *Minimal*, *Student*, *Creator*, *Custom*).
  4. Optional starter setup: pick 1–3 starter habits and/or 1 first goal (skippable!).
  5. Optional preview of **Starter Pack** share card or jump straight to Dashboard.

---

## 7. Complete Application Route Structure

All authenticated app routes respect the active tracking year via query param (`?year=2027`) or persisted user active-year preference (making URLs shareable within the user's session and clean to bookmark).

### 7.1 Public Marketing Routes (`(marketing)` route group)

| Route | Purpose | Auth |
| --- | --- | --- |
| `/` | Public landing page | Public |
| `/features` | Detailed module & capability overview | Public |
| `/pricing` | Plans, comparison matrix, FAQ | Public |
| `/privacy` | Privacy policy & data ownership summary | Public |
| `/terms` | Terms of service | Public |

### 7.2 Authentication Routes (`(auth)` route group)

| Route | Purpose | Auth |
| --- | --- | --- |
| `/login` | Sign in with email & password | Guest (redirects to `/dashboard` if signed in) |
| `/signup` | Create account | Guest |
| `/forgot-password` | Request password reset email | Guest |
| `/reset-password` | Complete password reset via token | Public (token-gated) |
| `/verify-email` | Verify email address via token | Public (token-gated) |

### 7.3 Onboarding Route (`(onboarding)` route group)

| Route | Purpose | Auth |
| --- | --- | --- |
| `/onboarding` | Resumable 4–5 step setup wizard | Authenticated (redirects away once completed unless `?revisit=1`) |

### 7.4 Authenticated App Routes (`(app)` route group — Sidebar + Mobile Bottom Nav)

| Route | Purpose | Module Key |
| --- | --- | --- |
| `/dashboard` | Annual dashboard & today's command center | `dashboard` (core) |
| `/calendar` | 365/366-day annual heatmap & month grid | `calendar` (core) |
| `/days/[date]` | Unified daily detail page (`YYYY-MM-DD`) | `calendar` (core) |
| `/habits` | Habit list, today check-in, weekly view, stats | `habits` |
| `/habits/[habitId]` | Habit detail, history calendar, schedule versions, streaks | `habits` |
| `/goals` | Goals board/list, filters by quarter/category/status | `goals` |
| `/goals/[goalId]` | Goal detail, milestones, linked habits, progress log | `goals` |
| `/journal` | Journal timeline, search, filters, tags, memories tab | `journal` |
| `/journal/new` | Create journal/memory entry (distraction-free editor) | `journal` |
| `/journal/[entryId]` | Read/edit entry, media gallery, link to day | `journal` |
| `/wellness` | Unified Wellness hub (Mood, Fitness, Weight tabs) | `mood` / `fitness` |
| `/wellness/mood` | Mood log history, tags, check-in drawer | `mood` |
| `/wellness/fitness` | Workouts log, activity stats, weekly volume | `fitness` |
| `/wellness/weight` | Body weight & daily wellness metrics (sleep/water/steps) | `fitness` |
| `/finance` | Finance overview, balances, cashflow, quick add | `finance` |
| `/finance/transactions` | Searchable ledger, filters, transfers | `finance` |
| `/finance/budgets` | Monthly category budgets & adherence | `finance` |
| `/finance/accounts` | Accounts & category management | `finance` |
| `/learning` | Learning library/queue & active items | `learning` |
| `/learning/[itemId]` | Learning item detail, sessions, notes | `learning` |
| `/learning/sessions` | Chronological study/reading sessions log | `learning` |
| `/countdowns` | Upcoming, pinned, recurring, and past events | `countdowns` |
| `/analytics` | Cross-module analytics hub (tabbed per module) | `analytics` |
| `/wrapped` | Annual Wrapped selector & preview | `wrapped` |
| `/wrapped/[year]` | Interactive Year-end Wrapped deck for `:year` | `wrapped` |
| `/share` | Share card studio (7 templates, preview, PNG export, link manager) | `sharing` |
| `/settings` | Redirects to `/settings/profile` or tabbed overview | `settings` (core) |
| `/settings/profile` | Profile, handle, avatar, annual intention | `settings` |
| `/settings/preferences` | Timezone, week start, date format, units, currency | `settings` |
| `/settings/years` | Multi-year management, create/archive/rollover | `settings` |
| `/settings/modules` | Enable/disable optional modules per year | `settings` |
| `/settings/security` | Password, active sessions, email verification, delete account | `settings` |
| `/settings/data` | Exports history, trigger JSON/CSV/media ZIP export | `settings` |
| `/settings/shares` | Audit & revoke active public share links | `sharing` |

### 7.5 Opt-In Public Share Route

| Route | Purpose | Auth |
| --- | --- | --- |
| `/s/[token]` | Read-only rendered public share card snapshot (`noindex`, revocable, expirable) | Public (opaque token-gated) |

### 7.6 System Routes

| Route | Purpose |
| --- | --- |
| `/404` (`not-found.tsx`) | Branded warm-white 404 page |
| `/500` (`error.tsx` / `global-error.tsx`) | Resilient error boundary with retry & request ID |
| `/offline` (future PWA) | Graceful offline notice (post-V1) |

---

## 8. Module Dependencies Matrix

| Layer | Module | Depends On | Depended On By |
| --- | --- | --- | --- |
| **L0: Foundation** | Auth & Users | DB, Crypto/Argon2id, Email adapter | All authenticated modules |
| **L0: Foundation** | Date/Calendar Kernel (`shared-types`) | Pure functions (IANA TZ, Gregorian leap rules) | All date-scoped modules |
| **L1: Core Config** | Tracking Years & Preferences | Auth & Users, Date Kernel | Daily Entries, Habits, Goals, Journal, Wellness, Finance, Learning, Countdowns, Dashboard, Analytics, Wrapped |
| **L1: Core Config** | Module Preferences | Tracking Years, Auth & Users | Navigation, Dashboard, Analytics, Wrapped |
| **L1: Core Storage** | Media Assets (private object store) | Auth & Users, Storage adapter | Journal & Memories, Profile Avatar |
| **L2: Spine** | Daily Entries | Users, Tracking Years, Date Kernel | Calendar, Daily Detail, Dashboard, Analytics, Wrapped |
| **L3: Domain** | Habits (`habits`, schedules, pauses, logs) | Users, Date Kernel, Tracking Years | Daily Detail, Goals (habit-linked), Dashboard, Analytics, Wrapped, Share Cards |
| **L3: Domain** | Goals (`goals`, milestones, progress) | Users, Tracking Years, optional Habits | Dashboard, Analytics, Wrapped, Share Cards (Goal Completion) |
| **L3: Domain** | Journal & Memories | Users, Daily Entries (date anchor), Tags, Media Assets | Daily Detail, Dashboard (memories), Analytics, Wrapped, Share Cards |
| **L3: Domain** | Mood | Users, Date Kernel | Calendar (heatmap), Daily Detail, Journal (optional link), Analytics, Wrapped, Share Cards (Year-in-Pixels) |
| **L3: Domain** | Fitness & Weight | Users, Date Kernel, Unit preferences | Daily Detail, Analytics, Wrapped |
| **L3: Domain** | Finance | Users, Currency/Unit preferences | Daily Detail, Analytics, Wrapped (opt-in only) |
| **L3: Domain** | Learning | Users, Date Kernel | Daily Detail, Analytics, Wrapped |
| **L3: Domain** | Countdowns | Users, Date Kernel | Calendar, Daily Detail, Dashboard (pinned) |
| **L4: Aggregation** | Dashboard Aggregator | Tracking Years, Module Prefs, Daily, Habits, Goals, Journal, Countdowns, Analytics | `/dashboard` |
| **L4: Aggregation** | Analytics Engine | All enabled L3 modules + Date Kernel | `/analytics`, Wrapped, Share Cards |
| **L5: Output** | Wrapped Generator | Analytics, All enabled L3 modules, Tracking Years | `/wrapped/[year]`, Share Cards |
| **L5: Output** | Social Sharing & Public Links | Wrapped, Analytics, Daily/Goals/Habits/Mood snapshots | `/share`, `/s/[token]` |
| **L5: Output** | Data Export Engine | All user-owned tables + Media Assets | `/settings/data` |

*(Visual dependency diagram is maintained in [PROJECT.md](file:///Users/mayurchaudhari/Documents/projects/2027-life-tracker/PROJECT.md#L129-L219).)*

---

## 9. Technical Risks, Ambiguities & Missing Requirements

### 9.1 Technical Risks & Mitigations

| Risk | Impact | Likelihood | Mitigation |
| --- | --- | --- | --- |
| **Timezone / DST drift corrupts daily dates** (e.g., logging at 00:30 IST saves as previous UTC date) | High | High | Store all tracking dates as Postgres `DATE`, derive user-local `today` strictly on client/server using user's IANA TZ, add automated unit tests across UTC−12, UTC, IST (+05:30), UTC+14, and DST transition days. |
| **Retroactive schedule edits break historical habit rates** | High | Medium | Use effective-dated `habit_schedules` table (`effective_from` `DATE`). Editing cadence inserts a new version rather than overwriting history. |
| **Leap year bugs (`2028-02-29`) & cross-year streaks** | High | Medium | Zero hardcoded `365` constants; centralized `date-math` library tested on `2026`, `2027`, `2028`, `2029`, `2100` (non-leap century!), and Dec 31 → Jan 1 streaks. |
| **IDOR / Private record exposure (especially media & share URLs)** | Critical | Medium | Mandatory `userId` ownership scoping in every service query, private storage buckets + short-lived signed URLs, opaque 256-bit tokens for `/s/[token]` backed by immutable redacted snapshots, automated cross-user authz tests. |
| **Floating-point errors in Finance calculations** | High | Medium | Store monetary amounts as `BIGINT` minor units (cents/paise) with explicit ISO-4217 currency & exponent metadata. Never use `FLOAT` or aggregate across mixed currencies. |
| **Client-side share card rendering inconsistencies (fonts, mobile Safari canvas taint, OOM)** | Medium | High | Use deterministic HTML/SVG → Canvas/PNG pipeline (`html-to-image` / Satori server-side option evaluated in ADR-005), self-hosted fonts loaded before capture, CORS-safe/same-origin images, explicit `1080×1920` / `1080×1080` export scaling. |
| **Slow annual Dashboard / Analytics queries on large multi-year accounts** | Medium | Medium | Targeted composite indexes `(user_id, entry_date)`, single aggregated backend endpoint (`/dashboard`), optional `analytics_daily_snapshots` cache table if query benchmarks exceed budget (p95 > 250ms). |
| **Unsafe image uploads (XSS via SVG, spoofed MIME, huge files)** | High | Medium | Reject SVG uploads; validate magic bytes server-side; re-encode/strip EXIF (GPS!) via `sharp` before final storage; enforce byte limits and presigned upload quotas. |

### 9.2 Missing Requirements & Open Decisions (For User Review)

Before beginning Prompt 2 / Prompt 3 implementation, please confirm these open decisions:

1. **Authentication strategy & OAuth:** V1 ships email + password (Argon2id) + HttpOnly session/refresh cookies. Do you also want **Google / Apple OAuth** in V1, or defer OAuth to post-V1?
2. **Email delivery provider:** Password reset, email verification, and async export-ready notifications need an SMTP/API provider (e.g., Resend, Postmark, SES). Preferred provider? (Local dev uses console/Mailpit stub.)
3. **Media storage backend:** Local filesystem adapter for dev + S3-compatible object storage (Cloudflare R2 / AWS S3 / MinIO) for staging/prod. Acceptable?
4. **Share-card rendering engine:** Client-side rendering (fast, zero server CPU, potential font quirk on older Safari) vs **server-side Satori/Resvg (`@vercel/og`-style PNG endpoint)** for pixel-identical Instagram exports. Recommendation: **Server-side Satori + Resvg for PNG export** with matching HTML/CSS live preview (or shared React template) — confirm preference.
5. **Pricing tiers & billing:** Should `/pricing` be informational/free-beta ("Free during 2027 launch") until monetization rules are decided, or integrate Stripe subscriptions later?
6. **Finance CSV import & recurring transactions:** Should V1 include CSV import and recurring bills/subscriptions, or keep Finance purely manual in V1 and ship CSV/recurring in V1.1?
7. **Notifications & Reminders:** Habit/daily check-in reminders require scheduled workers (cron/queue) + web push or email. Confirm whether V1 only stores reminder preferences or also ships email/web-push delivery.
8. **Data retention on account deletion:** Immediate hard delete vs 14-day/30-day soft-delete grace window before permanent purge? (Default proposal: immediate soft-lock + token revocation, 7-day cancelable grace window or instant purge toggle.)
9. **Multi-currency reporting:** Group strictly per currency in V1 (safest, zero FX API dependency) vs optional user-entered manual FX rates?
10. **Dark mode:** Prompt specifies warm white background, near-black typography, muted green accent. Proposal: Light theme only for V1 launch quality; design tokens structured to support optional dark mode cleanly in V1.1.

---

## 10. Success Metrics (Post-Launch KPIs)

- **Activation:** % of new signups completing onboarding and logging ≥ 1 habit/journal/mood entry within 24 hours.
- **Retention:** D7, D30, and M3 active tracking retention (days with ≥ 1 real log).
- **Daily Check-in Speed:** Median time to complete daily check-in (< 60 seconds target).
- **Reliability & Performance:** API p95 latency < 250ms for dashboard & calendar endpoints; 0 timezone date-shift bugs; 0 cross-user data leaks.
- **Organic Growth:** Share card previews → PNG downloads → opt-in share link clicks (privacy-safe aggregate counters only).
