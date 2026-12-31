# DESIGN.md — Design System & UI/UX Specification

> **Status:** Draft v1.0 — Awaiting Review  
> **Brand:** 2027 Life Tracker — *"Make every day count."*  
> **Aesthetic:** Quiet luxury, Apple-inspired clarity, tactile paper warmth, restrained sage/forest green accent.

---

## 1. Visual Philosophy

**Do:**
- Warm white canvas (`#FAF9F7`) paired with crisp pure white cards (`#FFFFFF`) and delicate `1px` neutral borders (`#E6E4DF`).
- High-contrast near-black ink (`#171715`) with calm secondary gray hierarchy.
- Muted botanical/forest green (`#2F5D46`) reserved purposefully for primary actions, active progress, focus rings, and completed states.
- Generous negative space, clear section headers, tabular numerals (`tabular-nums`) for all dates, streaks, metrics, and currency.
- Subtle, purposeful transitions (120–240ms) honoring `prefers-reduced-motion`.

**Do NOT:**
- Heavy drop shadows or glowing neon accents.
- Multi-stop loud gradients or glassmorphism clutter.
- Confetti bursts, flashing badges, cartoon mascots, or shaming red "broken streak" banners.
- Walls of metrics stuffed above the fold — group logically with calm visual rhythm.

---

## 2. Color Tokens (WCAG 2.1 AA/AAA Verified)

Light theme is the V1 launch default. All tokens are emitted as CSS custom properties (`--bg-canvas`, `--accent`, etc.) so an optional dark theme can be added cleanly in V1.1.

### 2.1 Core Surfaces & Ink

| Token | CSS Variable | Hex | Role | Verified Contrast |
| --- | --- | --- | --- | --- |
| Canvas | `--bg-canvas` | `#FAF9F7` | Primary page background (warm white) | — |
| Surface | `--bg-surface` | `#FFFFFF` | Cards, dialogs, inputs, sheets | — |
| Surface Subtle | `--bg-subtle` | `#F3F1ED` | Sidebar hover, empty cells, pill tracks | — |
| Surface Recessed | `--bg-muted` | `#ECEAE4` | Skeleton base, inactive segments | — |
| Border Hairline | `--border-subtle` | `#E6E4DF` | Default card & divider borders | — |
| Border Strong | `--border-strong` | `#D1CEC6` | Input borders, hovered cards | — |
| Ink Primary | `--text-primary` | `#171715` | Headings, body, key numbers | **17.06:1** on Canvas / **17.95:1** on Surface (AAA) |
| Ink Secondary | `--text-secondary` | `#575650` | Labels, descriptions, subtitles | **7.00:1** on Canvas (AAA) |
| Ink Muted | `--text-muted` | `#6B6A63` | Timestamps, captions, helper text | **5.16:1** on Canvas / **5.43:1** on Surface (AA+) |

### 2.2 Accent & Semantic Tokens

| Token | CSS Variable | Hex | Role | Verified Contrast |
| --- | --- | --- | --- | --- |
| Accent Primary | `--accent` | `#2F5D46` | Primary CTAs, active nav, completed dots | **7.57:1** w/ `#FFFFFF` text (AAA); **7.19:1** on Canvas (AAA) |
| Accent Hover | `--accent-hover` | `#244937` | Pressed/hover primary CTA | — |
| Accent Mid | `--accent-mid` | `#4A7A61` | Secondary chart series, partial progress | **4.94:1** on Surface (AA) |
| Accent Soft | `--accent-soft` | `#EAF1EC` | Active pill background, subtle highlight | **8.78:1** w/ `#244937` text (AAA) |
| Danger | `--danger` | `#A1352F` | Destructive actions, errors | **6.85:1** on Surface (AA+) |
| Danger Soft | `--danger-soft` | `#F9ECEB` | Error banner background | **7.43:1** w/ `#8A2B26` text (AAA) |
| Warning | `--warning` | `#8A5A12` | Caution states, archived year notice | **5.91:1** on Surface (AA+) |
| Warning Soft | `--warning-soft` | `#FBF4E6` | Caution banner fill | **6.93:1** w/ `#754B0D` text (AA+) |
| Info | `--info` | `#2E5778` | Neutral informational state, sample badge | **7.63:1** on Surface (AAA) |
| Info Soft | `--info-soft` | `#ECF2F7` | Sample preview / info pill fill | **8.75:1** w/ `#254661` text (AAA) |

### 2.3 Heatmap Intensity Ramp (5 Muted Levels + Empty)

| Level | Hex | Meaning (Activity / Habits) |
| --- | --- | --- |
| Empty / Future | `#F1EFEA` | No log / unscheduled / future |
| Level 1 | `#DDE8E0` | Light (1–25%) |
| Level 2 | `#B2CEBC` | Moderate (26–50%) |
| Level 3 | `#6D9E81` | Strong (51–75%) |
| Level 4 | `#2F5D46` | Full / Complete (76–100%) |
| Paused / Skipped | `#E6E4DF` (diagonal hatch or dot) | Excused — visually distinct without looking "failed" |

### 2.4 Mood Scale Palette (Subtle Earth/Sage Ramp, Never Garish Traffic Lights)

| Score | Label | Dot/Cell Fill |
| --- | --- | --- |
| 1 | Low | `#C9B8B4` (muted clay) |
| 2 | Heavy | `#DDD4CA` (warm taupe) |
| 3 | Steady | `#E4E3DD` (soft stone) |
| 4 | Good | `#B2CEBC` (light sage) |
| 5 | Great | `#2F5D46` (forest green) |

*(Every dot/cell is paired with a text label, tooltip, or ARIA text so color is never the sole carrier of meaning.)*

---

## 3. Typography

- **Primary Sans:** `Geist` (or `Inter` via `next/font/google`, zero layout shift).
- **Mono / Tabular Data (optional accents):** `Geist Mono` for share-card metadata, request IDs, and date codes.
- **Numeric Rule:** Apply `font-variant-numeric: tabular-nums` to all KPIs, calendar day numbers, streak counts, timers, budgets, and currency columns.

| Role | Size | Weight | Line Height | Tracking | Usage |
| --- | --- | --- | --- | --- | --- |
| Display | `clamp(2.25rem, 4vw, 3.5rem)` | 600 | 1.08 | `-0.03em` | Marketing hero, Wrapped cover |
| H1 / Page Title | `1.75rem` (28px) | 600 | 1.2 | `-0.025em` | App page headers (`Dashboard`, `Habits`) |
| H2 / Section | `1.125rem` (18px) | 600 | 1.35 | `-0.015em` | Card group headings, marketing sections |
| H3 / Card Title | `0.9375rem` (15px) | 600 | 1.4 | `-0.01em` | Individual card titles |
| KPI Value | `1.75rem`–`2.25rem` | 600 | 1.15 | `-0.02em` | Year %, streak count, totals |
| Body | `0.875rem` (14px) | 400 | 1.55 | `0` | Default UI text, forms, table cells |
| Journal Prose | `1rem` (16px) | 400 | 1.7 | `0` | Reading & writing journal entries (`max-w-[68ch]`) |
| Caption / Meta | `0.75rem` (12px) | 500 | 1.4 | `+0.01em` | Labels, weekday initials, footnotes |
| Micro Eyebrow | `0.6875rem` (11px) | 600 | 1.2 | `+0.06em` | Uppercase section eyebrows (sparingly) |

---

## 4. Spacing, Radii, Elevation & Breakpoints

- **Spacing Grid:** 4px base (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96`).
- **Card Padding:** `20px`–`24px` desktop, `16px` mobile.
- **Page Horizontal Padding:** `16px` mobile, `24px` tablet, `32px` desktop. Max content width `1280px` inside app shell (`1120px` for marketing, `760px` for journal editor / onboarding).
- **Border Radius:**
  - Heatmap cell: `3px`–`4px`
  - Input / Button / Small chip: `8px`–`10px`
  - Standard Card: `14px`–`16px`
  - Dialog / Sheet / Share Frame: `18px`–`20px`
  - Pill / Avatar: `9999px`
- **Elevation:** Flat-first! Hairline `1px solid var(--border-subtle)` borders define depth. Only floating menus, tooltips, popovers, and dialogs receive a whisper-soft shadow (`0 8px 30px rgba(23, 23, 21, 0.06)`).
- **Responsive Breakpoints:**
  - Mobile: `< 768px` (single column, bottom navigation bar, drawers instead of wide dialogs)
  - Tablet: `768px`–`1023px` (2-column grids, collapsible rail)
  - Desktop: `≥ 1024px` (fixed 240px left sidebar, 12-column content grid)
  - Wide: `≥ 1280px` (full 365/366-day heatmap visible with zero horizontal scrolling!)

---

## 5. Iconography & Motion

- **Icons:** `lucide-react` exclusively. Stroke width `1.6`, sizes `16px` (inline/meta), `18px` (nav/buttons), `20px`–`22px` (empty states / card icons).
- **Motion:**
  - Micro-interactions (hover, tab underline, toggle): `140ms cubic-bezier(0.2, 0.8, 0.2, 1)`.
  - Drawers/dialogs/view transitions: `200–240ms cubic-bezier(0.16, 1, 0.3, 1)`.
  - Wrapped slide changes: gentle fade + `8px` vertical settle.
  - All animations respect `@media (prefers-reduced-motion: reduce)`.

---

## 6. Navigation Shell

### Desktop (`≥ 1024px`)
- **Left Sidebar (`240px`, warm tinted surface `#F5F4F0`, right hairline border):**
  - Brand mark + wordmark (`2027 Life Tracker`, year updates dynamically from active year).
  - Compact **Year Switcher** (`2027 ▾` with quick option to create/manage years).
  - Primary Group: `Dashboard`, `Calendar`, `Habits`, `Goals`.
  - Life Group (auto-filtered by enabled modules): `Journal`, `Wellness`, `Finance`, `Learning`, `Countdowns`.
  - Reflect Group: `Analytics`, `Wrapped`, `Share Cards`.
  - Footer: `Quick Capture (⌘K)` trigger, `Settings`, user profile row with avatar/initials.

### Mobile (`< 768px`)
- **Top Sticky Header (`56px`):** Active page title, compact Year pill (`2027`), Quick Add (`+`) button.
- **Bottom Navigation Bar (`64px` + `safe-area-inset-bottom`):**
  1. `Home` (`/dashboard`)
  2. `Calendar` (`/calendar`)
  3. `Habits` (`/habits`)
  4. `Journal` (`/journal`) *(or first enabled module)*
  5. `More` (opens clean bottom sheet listing Goals, Wellness, Finance, Learning, Countdowns, Analytics, Wrapped, Share Cards, Settings)
- Touch targets strictly ≥ `44 × 44 px`.

---

## 7. Reusable Component Inventory

### Primitives (`apps/web/src/components/ui` — shadcn/ui)
`Button`, `Input`, `Textarea`, `Select`, `Combobox` (searchable TZ/currency), `Checkbox`, `Switch`, `RadioGroup`, `Tabs`, `Dialog`, `Sheet` (mobile drawer), `Popover`, `DropdownMenu`, `Tooltip`, `Badge`, `Calendar` (date picker), `Skeleton`, `Toast` (Sonner), `Separator`, `Progress`, `Slider`.

### Domain Shared Components (`apps/web/src/components/shared`)
- `PageHeader` (title, subtitle, optional contextual actions, year badge)
- `StatCard` (label, tabular value, optional delta/caption, subtle icon, loading skeleton variant)
- `YearProgressBanner` (current date, day X of 365/366, completed/remaining, calm hairline progress bar)
- `AnnualHeatmap` (365/366-day interactive grid with legend, metric switcher, keyboard arrow navigation, hover tooltip, mobile horizontal scroll container with month markers)
- `HabitCheckRow` (checkbox or quantitative stepper, schedule chip, quiet streak count, skip/pause menu)
- `GoalProgressCard` (title, category chip, progress mode label, progress bar, next milestone preview)
- `MoodScalePicker` (5 calm circular options with text labels underneath)
- `EmptyState` (minimal line icon, short human headline, 1-line explanation, single primary CTA)
- `ErrorState` (calm error card, retry action, optional `requestId` reference)
- `ConfirmDialog` (accessible confirmation for archive/delete/revoke actions)
- `SamplePreviewBanner` (subtle info banner shown **only** when demo fixtures render)
- `CurrencyAmount` (tabular formatted integer minor units honoring `hideFinanceBalances` blur toggle)
- `ShareCardFrame` (reusable aspect-locked `9:16` / `1:1` layout container for all 7 templates)

---

## 8. Page-by-Page Design Specification (All 19 Pages)

1. **Public Landing Page (`/`):**
   - Clean top nav (`Features`, `Pricing`, `Log in`, `Get started` pill button).
   - Spacious centered hero: subtle year pill (`2027 · Now open`), headline *"Make every day count."*, 2-line calm subtitle, primary CTA (`Start your 2027`), secondary link (`Explore features`).
   - Product showcase frame displaying a clearly labeled **`Sample preview`** miniature Dashboard + Annual Heatmap.
   - 3 quiet value pillars (*Modular by design*, *Built for real calendars*, *Private by default*).
   - Bento preview of key modules (Habits, Journal, Wellness, Finance, Learning, Wrapped).
   - Minimalist privacy & data export guarantee section + calm FAQ accordion + footer.
2. **Features Page (`/features`):**
   - Sticky anchor index; alternating calm editorial blocks covering all 14 modules, multi-year/leap-year accuracy, and share-card privacy controls.
3. **Pricing Page (`/pricing`):**
   - Monthly/Annual toggle (ready when billing enabled), 2 clean side-by-side plan cards (Core Free vs Plus — clearly marked launch preview until finalized), calm comparison table, honest FAQ.
4. **Login (`/login`) & Signup (`/signup`):**
   - Centered warm-white card (`max-w-[420px]`), brand mark, accessible form with inline Zod errors, password visibility toggle, clear link between Login/Signup/Forgot Password. Zero marketing noise.
5. **Onboarding (`/onboarding`):**
   - Calm centered step layout (`max-w-[600px]`) with subtle top progress bar (`Step 1 of 4`), Back/Skip/Continue controls, resumable state:
     - Step 1: Name, IANA timezone (auto-detected), week start, units, currency.
     - Step 2: Tracking year picker (`2027` default) + optional annual intention.
     - Step 3: Module preset cards (*Balanced*, *Minimal*, *Student*, *Creator*) + individual toggles.
     - Step 4: Optional starter habits/goal + CTA to open Dashboard (or view Starter Pack card).
6. **Dashboard (`/dashboard`):**
   - **Top Header:** Greeting + exact local date (*"Sunday, January 3, 2027"*) + subtle quick-action bar (`Check in`, `Add habit`, `Write journal`, `Log mood`, `+ More`).
   - **Row 1 — Time Progress Hero Strip:** Year & Day number (`2027 · Day 3 of 365`), `Days completed` (`2`), `Days remaining` (`362`), `Year completion` (`0.8%`), calm full-width hairline progress bar.
   - **Row 2 — Annual Calendar Heatmap Card:** Full 365/366-day matrix, metric pill switcher (`Activity`, `Habits`, `Mood`, `Journal`), click any cell → `/days/[date]`.
   - **Row 3 — Two-column Action Grid (Desktop 7 / 5 split):**
     - Left: **Today's Habits** (inline toggle/increment, progress fraction `3 / 5`, link to `/habits`).
     - Right: **Current Streak** stat card + **Pinned Countdowns** micro-list.
   - **Row 4 — Two-column Progress & Memory Grid (6 / 6 split):**
     - Left: **Active Goals** (top 3 pinned/active with milestone/numeric bars).
     - Right: **Recent Journal Memories** (up to 3 clean entries with date, snippet, optional thumbnail).
   - **Row 5 — Monthly Performance Chart Card:** Clean Recharts muted-green bar/line chart spanning Jan–Dec of active year with module metric selector.
   - *Rule:* If zero real logs exist, cards show welcoming EmptyStates — never fake metrics.
7. **Annual Calendar (`/calendar`):**
   - View toggle (`Heatmap` | `Months`), overlay selector (`Activity`, `Habits`, `Mood`, `Journal`, `Fitness`, `Finance`, `Learning`), year selector, clickable legend. Month view renders crisp 12-card grid (3×4 desktop, 2×6 tablet, 1-col mobile) clearly highlighting today and pinned countdown dots.
8. **Daily Detail Page (`/days/[date]`):**
   - Top bar with `← Previous day`, date headline + `Day X of 365/366`, `Next day →`, `Jump to today`.
   - Quick daily check-in card (intention, highlight, 1–5 day rating, reflection).
   - Clean vertical accordion/card stack for each enabled module's entries on that date (Habits due/logged, Mood check-ins, Journal entries & photos, Workouts/Weight/Wellness, Finance transactions, Learning sessions, Countdowns) — each with an inline `+ Add` action.
9. **Habits (`/habits` & `/habits/[habitId]`):**
   - Segmented tabs (`Today`, `Weekly Grid`, `All Habits`, `Archived`). Clean inline row toggles, drag-handle/reorder, quantitative popover input, `Pause`/`Skip` options. Detail page shows effective schedule history, full-year consistency grid, streak cards, and edit-schedule dialog explaining *"Changes apply from selected date forward."*
10. **Goals (`/goals` & `/goals/[goalId]`):**
    - Filters by timeframe (`All`, `Annual`, `Q1–Q4`, `Multi-year`), category, status. Clean card grid with thin progress bar and next milestone subtitle. Detail page includes weighted milestone checklist, linked habits strip, numeric progress log timeline, and `Create completion card` button when completed.
11. **Journal (`/journal`, `/journal/new`, `/journal/[entryId]`):**
    - Two-pane feel or clean list with tabs (`Timeline`, `Memories`, `On This Day`), search bar, tag/month/type/photo filter chips. Distraction-free editor (`max-w-[68ch]`), date picker, mood selector, gentle markdown toolbar, drag-and-drop photo uploader with alt-text & caption inputs.
12. **Wellness (`/wellness`, `/wellness/mood`, `/wellness/fitness`, `/wellness/weight`):**
    - Unified top tabs: `Overview`, `Mood`, `Fitness`, `Weight & Basics`. Mood tab has 1-tap check-in card + factor pills + distribution chart. Fitness tab lists workouts with weekly active-time summary + clean add-workout drawer. Weight tab pairs rolling-average trend chart with daily sleep/water/steps quick inputs.
13. **Finance (`/finance`, `/finance/transactions`, `/finance/budgets`, `/finance/accounts`):**
    - Top header includes privacy `Hide balances` eye toggle + currency badge (never merges mixed currencies!). Overview shows Net Cashflow, Income, Expenses, Savings Rate cards, category horizontal bar chart, account balance list, and recent ledger rows. Dedicated tabs for searchable ledger, monthly budgets, and accounts/categories.
14. **Learning (`/learning`, `/learning/[itemId]`, `/learning/sessions`):**
    - Filter tabs (`Active`, `Queue`, `Completed`, `All`) + item type chips. Clean progress bars (pages/lessons/minutes) with quick `+ Log session` drawer that updates item progress inline.
15. **Countdowns (`/countdowns`):**
    - Calm editorial cards displaying large tabular countdown numbers (`42 days left`, `Today`, `12 days since`), pinned toggle, annual recurrence badge, filter for `Upcoming` / `Pinned` / `Past`.
16. **Analytics (`/analytics`):**
    - Sticky time-range + module tab bar (`Overview`, `Habits`, `Goals`, `Wellness`, `Finance`, `Learning`). Clean Recharts visualizations with hairline grids, zero chartjunk, sample size footnotes (`n = 18 logged days`), and honest *"Observational patterns, not causation"* caption on cross-module comparisons.
17. **Wrapped (`/wrapped` & `/wrapped/[year]`):**
    - Year selector + `Generate / Refresh` trigger + explicit `Include finance highlights` unchecked toggle. Full-viewport calm editorial slide viewer (← / → arrows, keyboard support, progress hairline at top, subtle fade transitions) + final button to open Share Studio. Works handsomely in low-data "Year in progress" state.
18. **Share Studio (`/share`):**
    - Left/top controls: choose template (all 7 cards), format (`Story 1080×1920` | `Square 1080×1080`), timeframe/entity, privacy toggles (`Show name`, `Show exact counts`, `Show reflection`, `Include finance`). Right/center live scaled preview (`ShareCardFrame`), `Download PNG` primary button, `Create public link` opt-in dialog (with expiry dropdown + explicit privacy warning).
19. **Settings (`/settings/*`):**
    - Clean two-column desktop layout (sub-nav list left, single-column form cards right) covering `Profile`, `Preferences`, `Tracking Years`, `Modules`, `Security`, `Data & Exports`, and `Public Share Links` management.

---

## 9. Share Card & Wrapped Visual System

All 7 cards share a unified **Swiss/editorial print aesthetic**:
- Background: warm off-white `#FAF9F7` with subtle `#E6E4DF` inner hairline frame.
- Accent: `#2F5D46` muted green for key hero stat, active matrix cells, and small corner dot.
- Wordmark footer: tiny tracked label `2027 LIFE TRACKER · MAKE EVERY DAY COUNT` (year reflects card's `trackingYear`).
- **Safe Zones:**
  - `1080 × 1920` (Instagram Story): `180px` top margin, `220px` bottom margin, `72px` horizontal padding — guarantees zero overlap with IG profile header or reply bar.
  - `1080 × 1080` (Square): `80px` uniform padding.
- **Low-Data Dignity:** When a user has < 7 logged days, templates gracefully emphasize qualitative anchors (*"Day 1 started"*, chosen intention, pinned goals, or starter habit focus) rather than showing awkward `0` grids.

| Template | Key Elements | Optional Redacted Fields |
| --- | --- | --- |
| **1. Starter Pack** | Year title, annual intention, up to 3 focus goals, up to 5 starter habits | Display name |
| **2. Daily Achievement** | Date, `Day X / Y`, completed habits count, mood dot, subtle line | Reflection snippet, exact counts |
| **3. Weekly Progress** | 7-day strip, habit %, workouts, study hours | Exact numeric counts |
| **4. Monthly Report** | Mini month grid, top habit, total check-ins, journal count, learning hours | Display name, mood average |
| **5. Year-in-Pixels** | Compact 365/366 dot matrix (month labels), legend, days logged footer | Exact mood labels |
| **6. Goal Completion** | Goal title, category pill, timeframe, milestones completed, completion date | Display name, target amount |
| **7. Year Wrapped** | Editorial 4-stat summary grid + compact pixel band + neutral descriptor | Finance %, display name |

---

## 10. UX States & Accessibility Standards

- **Loading Skeletons:** Mirror exact card geometry using subtle `#ECEAE4` muted pulse (no jarring full-page spinners).
- **Empty States:** Honest, encouraging, 1 primary action (e.g., *"No habits scheduled yet — create your first calm daily routine."*).
- **Error States:** Clear plain-language message, Retry CTA, non-technical request reference ID for support.
- **Toasts:** Bottom-right desktop / top-center mobile, auto-dismiss `4s` (never auto-dismiss error requiring action), Undo button where reversible (e.g., archiving a habit or unchecking a log).
- **Accessibility (WCAG 2.1 AA):**
  - Full keyboard operability (`Tab`, `Enter`, `Space`, `Esc` in dialogs, arrow keys in `AnnualHeatmap` & Wrapped slides).
  - Visible `2px` `#2F5D46` focus ring with `2px` offset (`:focus-visible`).
  - Semantic landmarks (`<header>`, `<nav>`, `<main>`), single `<h1>` per page, proper `<label>`/`aria-describedby` bindings on all inputs.
  - Charts include screen-reader summary captions or toggleable accessible data tables.
  - Images require optional `alt_text` input and fall back cleanly when absent.
