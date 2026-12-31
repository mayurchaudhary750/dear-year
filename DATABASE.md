# DATABASE.md — PostgreSQL & Prisma Data Specification

> **Status:** Draft v1.0 — Awaiting Review  
> **Database:** PostgreSQL 16+  
> **ORM:** Prisma  
> **Naming:** Tables & columns `snake_case` in PostgreSQL via `@map` / `@@map`; Prisma models `PascalCase` and fields `camelCase`.

---

## 1. Global Schema Conventions

1. **Primary Keys:** `UUID` (`@db.Uuid`, generated as UUIDv7 or `gen_random_uuid()` default in Postgres). Prevents sequential ID enumeration attacks.
2. **Calendar Dates:** PostgreSQL `DATE` (`@db.Date`) for every human tracking date (`entry_date`, `log_date`, `workout_date`, `tx_date`, `session_date`, `target_date`). Never store tracking dates as UTC timestamps.
3. **Instants / Timestamps:** PostgreSQL `TIMESTAMPTZ(3)` (`@db.Timestamptz(3)`) in UTC for `created_at`, `updated_at`, `logged_at`, `started_at`, `completed_at`, `expires_at`, `revoked_at`.
4. **Money:** PostgreSQL `BIGINT` minor integer units (`amount_minor`, `opening_balance_minor`, `limit_minor`) + `CHAR(3)` ISO-4217 currency code (`USD`, `INR`, `EUR`, `JPY`, etc.) + currency exponent map in `packages/shared-types` (e.g., `JPY` = 0, `USD`/`INR`/`EUR` = 2, `KWD` = 3).
5. **Physical Measurements:** Canonical metric storage (`weight_grams` `INTEGER` or `weight_kg` `NUMERIC(6,2)`, `distance_meters` `INTEGER`, `water_ml` `INTEGER`, `duration_seconds` or `duration_minutes` `INTEGER`). Converted at API/UI edge according to `user_preferences.unit_system`.
6. **Multi-Tenant Ownership:** Every user-owned table carries `user_id UUID NOT NULL` referencing `users(id) ON DELETE CASCADE` (either directly or verified via strict FK ownership; direct `user_id` is included on high-query tables for fast indexed scoping and defense-in-depth against IDOR).
7. **Soft vs Hard Delete:**
   - Reversible lifecycle entities (`habits`, `goals`, `finance_accounts`, `finance_categories`, `tracking_years`) use status/archive flags (`archived_at` / `status`), preserving history.
   - Transactional records (`journal_entries`, `mood_logs`, `fitness_workouts`, `finance_transactions`, `learning_sessions`, `countdown_events`) hard delete on user request (or optionally trash/soft-delete for journal if desired — V1 uses hard delete with UI confirmation dialog).
   - Deleting a `users` row cascades cleanly across all personal records and triggers an async storage purge job for `media_assets.storage_key` and `export_jobs.storage_key`.
8. **Constraints:** Prisma manages structural tables/FKs/indexes; SQL-level `CHECK` constraints and partial unique indexes are explicitly added inside Prisma SQL migration files and listed below.

---

## 2. Core Entity-Relationship Diagram

```mermaid
erDiagram
  users ||--|| user_preferences : has
  users ||--o{ auth_sessions : owns
  users ||--o{ oauth_accounts : links
  users ||--o{ tracking_years : configures
  tracking_years ||--o{ user_module_preferences : overrides
  users ||--o{ daily_entries : logs
  users ||--o{ habits : owns
  habits ||--o{ habit_schedules : versions
  habits ||--o{ habit_status_periods : pauses
  habits ||--o{ habit_logs : records
  users ||--o{ goals : sets
  goals ||--o{ goal_milestones : breaks_into
  goals ||--o{ goal_habit_links : links
  habits ||--o{ goal_habit_links : supports
  goals ||--o{ goal_progress_logs : updates
  users ||--o{ journal_entries : writes
  users ||--o{ tags : defines
  journal_entries ||--o{ journal_entry_tags : tagged
  tags ||--o{ journal_entry_tags : applied_to
  users ||--o{ media_assets : uploads
  journal_entries ||--o{ journal_entry_media : attaches
  media_assets ||--o{ journal_entry_media : used_in
  users ||--o{ mood_logs : tracks
  users ||--o{ fitness_workouts : logs
  users ||--o{ body_weight_logs : measures
  users ||--o{ wellness_daily_metrics : logs
  users ||--o{ finance_accounts : owns
  users ||--o{ finance_categories : defines
  finance_accounts ||--o{ finance_transactions : contains
  finance_categories ||--o{ finance_transactions : classifies
  finance_categories ||--o{ finance_budgets : budgets
  users ||--o{ learning_items : tracks
  learning_items ||--o{ learning_sessions : logs
  learning_items ||--o{ learning_notes : captures
  users ||--o{ countdown_events : schedules
  users ||--o{ wrapped_snapshots : generates
  users ||--o{ share_cards : builds
  users ||--o{ public_share_links : publishes
  users ||--o{ export_jobs : requests
```

---

## 3. Enum Types (PostgreSQL Enums)

| Enum | Values |
| --- | --- |
| `tracking_year_status` | `PLANNED`, `ACTIVE`, `ARCHIVED` |
| `module_key` | `habits`, `goals`, `journal`, `mood`, `fitness`, `finance`, `learning`, `countdowns`, `wrapped`, `sharing` |
| `habit_type` | `BOOLEAN`, `QUANTITATIVE` |
| `habit_polarity` | `BUILD`, `QUIT` |
| `habit_schedule_kind` | `DAILY`, `WEEKDAYS`, `WEEKLY_COUNT`, `INTERVAL` |
| `habit_status` | `ACTIVE`, `PAUSED`, `ARCHIVED` |
| `habit_log_status` | `COMPLETED`, `PARTIAL`, `SKIPPED`, `MISSED` |
| `goal_timeframe` | `ANNUAL`, `QUARTERLY`, `MONTHLY`, `CUSTOM`, `MULTI_YEAR` |
| `goal_progress_mode` | `MILESTONE`, `NUMERIC`, `HABIT_LINKED`, `MANUAL` |
| `goal_status` | `NOT_STARTED`, `IN_PROGRESS`, `AT_RISK`, `COMPLETED`, `PAUSED`, `ABANDONED` |
| `journal_entry_type` | `JOURNAL`, `MEMORY`, `GRATITUDE`, `REFLECTION` |
| `media_purpose` | `JOURNAL_ATTACHMENT`, `AVATAR` |
| `media_status` | `PENDING_UPLOAD`, `PROCESSING`, `READY`, `FAILED`, `DELETED` |
| `finance_account_type` | `CHECKING`, `SAVINGS`, `CASH`, `CREDIT_CARD`, `INVESTMENT`, `WALLET`, `OTHER` |
| `finance_category_kind` | `INCOME`, `EXPENSE` |
| `finance_tx_type` | `INCOME`, `EXPENSE`, `TRANSFER` |
| `learning_item_type` | `BOOK`, `COURSE`, `ARTICLE`, `VIDEO`, `PODCAST`, `PROJECT`, `PAPER`, `OTHER` |
| `learning_status` | `PLANNED`, `IN_PROGRESS`, `COMPLETED`, `PAUSED`, `DROPPED` |
| `learning_progress_unit` | `PAGES`, `LESSONS`, `CHAPTERS`, `MINUTES`, `PERCENT`, `NONE` |
| `countdown_recurrence` | `NONE`, `ANNUAL` |
| `share_card_type` | `STARTER_PACK`, `DAILY`, `WEEKLY`, `MONTHLY`, `YEAR_IN_PIXELS`, `GOAL_COMPLETION`, `WRAPPED` |
| `share_card_format` | `STORY_9_16`, `SQUARE_1_1` |
| `export_format` | `JSON`, `CSV_ZIP`, `FULL_ZIP` |
| `export_status` | `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `EXPIRED` |
| `token_purpose` | `EMAIL_VERIFY`, `PASSWORD_RESET` |

---

## 4. Table-by-Table Specification

### 4.1 Identity, Auth & Auditing

#### `users`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `email` | `VARCHAR(320)` | `NOT NULL`, unique index on `LOWER(email)` | Normalized trimmed lowercase |
| `password_hash` | `TEXT` | `NULL` | Nullable only if OAuth-only user later; Argon2id PHC string |
| `display_name` | `VARCHAR(100)` | `NOT NULL` | Shown in app; opt-in on share cards |
| `handle` | `VARCHAR(40)` | `NULL`, unique index on `LOWER(handle)` | Optional public handle |
| `bio` | `VARCHAR(280)` | `NULL` | Short bio / life note |
| `avatar_media_id` | `UUID` | `NULL`, FK → `media_assets(id) ON DELETE SET NULL` | Private signed URL |
| `email_verified_at` | `TIMESTAMPTZ(3)` | `NULL` | |
| `onboarding_completed_at` | `TIMESTAMPTZ(3)` | `NULL` | Resumable step tracked in `user_preferences` |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'ACTIVE'` | `ACTIVE`, `PENDING_DELETE`, `SUSPENDED` |
| `deletion_scheduled_for` | `TIMESTAMPTZ(3)` | `NULL` | Optional grace window |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

#### `auth_sessions`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | Session identifier |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `family_id` | `UUID` | `NOT NULL` | Detects refresh-token reuse |
| `refresh_token_hash` | `CHAR(64)` | `NOT NULL UNIQUE` | SHA-256 hex of opaque random token |
| `user_agent` | `VARCHAR(512)` | `NULL` | Truncated for active sessions UI |
| `ip_hash` | `CHAR(64)` | `NULL` | Privacy-preserving HMAC of IP |
| `last_used_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |
| `expires_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | e.g., 30 days sliding/absolute cap |
| `rotated_at` | `TIMESTAMPTZ(3)` | `NULL` | Set when replaced; reuse triggers family revoke |
| `revoked_at` | `TIMESTAMPTZ(3)` | `NULL` | |
| `created_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Indexes: `(user_id, revoked_at, expires_at)`, `(family_id)`.

#### `oauth_accounts` *(schema-ready for post-V1 Google/Apple OAuth)*
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `provider` | `VARCHAR(30)` | `NOT NULL` |
| `provider_account_id` | `VARCHAR(255)` | `NOT NULL` |
| `created_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

Unique: `(provider, provider_account_id)`.

#### `verification_tokens`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `purpose` | `token_purpose` | `NOT NULL` | `EMAIL_VERIFY` / `PASSWORD_RESET` |
| `token_hash` | `CHAR(64)` | `NOT NULL UNIQUE` | Never store raw tokens |
| `expires_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | 24h verify / 1h reset |
| `consumed_at` | `TIMESTAMPTZ(3)` | `NULL` | Single-use |
| `created_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

#### `audit_logs` *(security events only; no private journal/finance content)*
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NULL`, FK → `users(id) ON DELETE SET NULL` |
| `event_type` | `VARCHAR(60)` | `NOT NULL` (e.g., `auth.login`, `auth.password_changed`, `share.link_created`, `export.requested`, `account.delete_requested`) |
| `ip_hash` | `CHAR(64)` | `NULL` |
| `metadata_json` | `JSONB` | `NOT NULL DEFAULT '{}'` (strictly non-sensitive IDs/counts) |
| `created_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

Index: `(user_id, created_at DESC)`, `(event_type, created_at DESC)`.

#### `subscriptions` *(billing-ready for future paid tier; default FREE)*
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NOT NULL UNIQUE`, FK → `users(id) ON DELETE CASCADE` |
| `plan_key` | `VARCHAR(30)` | `NOT NULL DEFAULT 'FREE'` |
| `status` | `VARCHAR(30)` | `NOT NULL DEFAULT 'ACTIVE'` |
| `provider` | `VARCHAR(30)` | `NULL` |
| `provider_customer_id` | `VARCHAR(120)` | `NULL` |
| `provider_sub_id` | `VARCHAR(120)` | `NULL` |
| `current_period_end` | `TIMESTAMPTZ(3)` | `NULL` |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

---

### 4.2 Preferences, Tracking Years & Module Toggles

#### `user_preferences`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `user_id` | `UUID` | PK, FK → `users(id) ON DELETE CASCADE` | 1:1 with `users` |
| `timezone` | `VARCHAR(64)` | `NOT NULL DEFAULT 'UTC'` | Validated IANA TZ identifier |
| `week_starts_on` | `SMALLINT` | `NOT NULL DEFAULT 1` | `CHECK (week_starts_on IN (0, 1))` (0=Sun, 1=Mon) |
| `date_format` | `VARCHAR(20)` | `NOT NULL DEFAULT 'MMM_D_YYYY'` | Display format enum string |
| `unit_system` | `VARCHAR(10)` | `NOT NULL DEFAULT 'METRIC'` | `CHECK (unit_system IN ('METRIC', 'IMPERIAL'))` |
| `default_currency` | `CHAR(3)` | `NOT NULL DEFAULT 'USD'` | ISO-4217 uppercase |
| `active_tracking_year` | `SMALLINT` | `NOT NULL DEFAULT 2027` | Current selected year in UI |
| `default_heatmap_metric` | `VARCHAR(20)` | `NOT NULL DEFAULT 'ACTIVITY'` | `ACTIVITY` / `HABITS` / `MOOD` / `JOURNAL` |
| `hide_finance_balances` | `BOOLEAN` | `NOT NULL DEFAULT false` | Screenshot privacy toggle |
| `reminder_enabled` | `BOOLEAN` | `NOT NULL DEFAULT false` | Future notifications |
| `reminder_local_time` | `TIME` | `NULL` | Local wall-clock `HH:mm` |
| `onboarding_step` | `SMALLINT` | `NOT NULL DEFAULT 0` | Resumable step tracker |
| `feb29_recurrence_policy` | `VARCHAR(10)` | `NOT NULL DEFAULT 'FEB_28'` | `FEB_28` or `MAR_01` |
| `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

#### `tracking_years`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `year` | `SMALLINT` | `NOT NULL` | `CHECK (year BETWEEN 2000 AND 2100)` |
| `status` | `tracking_year_status` | `NOT NULL DEFAULT 'ACTIVE'` | `PLANNED`, `ACTIVE`, `ARCHIVED` |
| `intention` | `VARCHAR(280)` | `NULL` | Annual theme / motto |
| `is_default` | `BOOLEAN` | `NOT NULL DEFAULT false` | Partial unique index ensuring ≤ 1 default per user |
| `archived_at` | `TIMESTAMPTZ(3)` | `NULL` | |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Unique: `(user_id, year)`. Partial unique index: `UNIQUE (user_id) WHERE is_default = true`.  
*Note:* Calendar length (`365` vs `366`) is **always derived** from `year`, never stored redundantly so it can never go out of sync!

#### `user_module_preferences`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `tracking_year_id` | `UUID` | `NULL`, FK → `tracking_years(id) ON DELETE CASCADE` | `NULL` = global default; non-null = per-year override |
| `module_key` | `module_key` | `NOT NULL` | |
| `is_enabled` | `BOOLEAN` | `NOT NULL DEFAULT true` | Disabling never deletes data |
| `sort_order` | `SMALLINT` | `NOT NULL DEFAULT 0` | Sidebar customization |
| `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Partial unique indexes:
- `UNIQUE (user_id, module_key) WHERE tracking_year_id IS NULL`
- `UNIQUE (user_id, tracking_year_id, module_key) WHERE tracking_year_id IS NOT NULL`

---

### 4.3 Daily Spine

#### `daily_entries`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `entry_date` | `DATE` | `NOT NULL` | Local calendar date |
| `entry_year` | `SMALLINT` | `NOT NULL` | `GENERATED ALWAYS AS (EXTRACT(YEAR FROM entry_date)::smallint) STORED` (or app-validated `CHECK (entry_year = EXTRACT(YEAR FROM entry_date))`) |
| `highlight` | `VARCHAR(280)` | `NULL` | One-line highlight of the day |
| `intention` | `VARCHAR(280)` | `NULL` | Morning focus/intention |
| `reflection` | `TEXT` | `NULL` | Short evening check-in note |
| `day_rating` | `SMALLINT` | `NULL` | `CHECK (day_rating BETWEEN 1 AND 5)` |
| `checked_in_at` | `TIMESTAMPTZ(3)` | `NULL` | Explicit check-in completion instant |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Unique: `(user_id, entry_date)`. Index: `(user_id, entry_year, entry_date)`.

---

### 4.4 Habits & Effective-Dated Schedules

#### `habits`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `title` | `VARCHAR(120)` | `NOT NULL` | |
| `description` | `VARCHAR(400)` | `NULL` | |
| `category` | `VARCHAR(40)` | `NOT NULL DEFAULT 'General'` | |
| `habit_type` | `habit_type` | `NOT NULL DEFAULT 'BOOLEAN'` | |
| `polarity` | `habit_polarity` | `NOT NULL DEFAULT 'BUILD'` | |
| `target_value` | `NUMERIC(10,2)` | `NULL` | Required if `QUANTITATIVE`; `CHECK (target_value IS NULL OR target_value > 0)` |
| `target_unit` | `VARCHAR(24)` | `NULL` | e.g., `ml`, `min`, `pages` |
| `color_token` | `VARCHAR(24)` | `NOT NULL DEFAULT 'sage'` | Muted token allowlist |
| `icon` | `VARCHAR(40)` | `NOT NULL DEFAULT 'check'` | Lucide icon name |
| `start_date` | `DATE` | `NOT NULL` | Earliest date habit can be due |
| `end_date` | `DATE` | `NULL` | `CHECK (end_date IS NULL OR end_date >= start_date)` |
| `reminder_local_time` | `TIME` | `NULL` | Optional local wall clock |
| `status` | `habit_status` | `NOT NULL DEFAULT 'ACTIVE'` | |
| `is_pinned` | `BOOLEAN` | `NOT NULL DEFAULT false` | Featured on dashboard |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` | |
| `archived_at` | `TIMESTAMPTZ(3)` | `NULL` | |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Indexes: `(user_id, status, sort_order)`, `(user_id, start_date, end_date)`.

#### `habit_schedules` *(versioned so edits never rewrite history!)*
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `habit_id` | `UUID` | `NOT NULL`, FK → `habits(id) ON DELETE CASCADE` | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | Denormalized ownership guard |
| `effective_from` | `DATE` | `NOT NULL` | Schedule applies from this date until next version |
| `schedule_kind` | `habit_schedule_kind` | `NOT NULL` | `DAILY` / `WEEKDAYS` / `WEEKLY_COUNT` / `INTERVAL` |
| `weekdays_mask` | `SMALLINT` | `NULL` | Bitmask Mon=1..Sun=64 (`CHECK (weekdays_mask IS NULL OR weekdays_mask BETWEEN 1 AND 127)`) |
| `times_per_week` | `SMALLINT` | `NULL` | `CHECK (times_per_week IS NULL OR times_per_week BETWEEN 1 AND 7)` |
| `interval_days` | `SMALLINT` | `NULL` | `CHECK (interval_days IS NULL OR interval_days BETWEEN 2 AND 366)` |
| `interval_anchor_date` | `DATE` | `NULL` | Anchor for `INTERVAL` modulo calculation |
| `target_value_override` | `NUMERIC(10,2)` | `NULL` | Optional target change effective same date |
| `created_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Unique: `(habit_id, effective_from)`. Index: `(habit_id, effective_from DESC)`.

#### `habit_status_periods` *(pause / inactive windows)*
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `habit_id` | `UUID` | `NOT NULL`, FK → `habits(id) ON DELETE CASCADE` | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `status` | `habit_status` | `NOT NULL` | `PAUSED` or `ARCHIVED` |
| `start_date` | `DATE` | `NOT NULL` | Inclusive |
| `end_date` | `DATE` | `NULL` | Inclusive; `NULL` = ongoing pause |
| `reason` | `VARCHAR(160)` | `NULL` | e.g., Travel, Injury |
| `created_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Constraint: `CHECK (end_date IS NULL OR end_date >= start_date)`. Index: `(habit_id, start_date, end_date)`.

#### `habit_logs`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `habit_id` | `UUID` | `NOT NULL`, FK → `habits(id) ON DELETE CASCADE` | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `log_date` | `DATE` | `NOT NULL` | Local calendar date |
| `status` | `habit_log_status` | `NOT NULL` | `COMPLETED`, `PARTIAL`, `SKIPPED`, `MISSED` |
| `value` | `NUMERIC(10,2)` | `NULL` | `CHECK (value IS NULL OR value >= 0)` |
| `target_snapshot` | `NUMERIC(10,2)` | `NULL` | Captures target at log time for stable history |
| `note` | `VARCHAR(280)` | `NULL` | |
| `logged_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | UTC instant |
| `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Unique: `(habit_id, log_date)`. Indexes: `(user_id, log_date)`, `(habit_id, log_date DESC)`.

---

### 4.5 Goals & Milestones

#### `goals`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `tracking_year` | `SMALLINT` | `NOT NULL` | Primary year (`CHECK (tracking_year BETWEEN 2000 AND 2100)`) |
| `title` | `VARCHAR(160)` | `NOT NULL` | |
| `description` | `TEXT` | `NULL` | |
| `category` | `VARCHAR(40)` | `NOT NULL DEFAULT 'Personal'` | |
| `timeframe` | `goal_timeframe` | `NOT NULL DEFAULT 'ANNUAL'` | |
| `quarter` | `SMALLINT` | `NULL` | `CHECK (quarter IS NULL OR quarter BETWEEN 1 AND 4)` |
| `start_date` | `DATE` | `NOT NULL` | |
| `target_date` | `DATE` | `NULL` | `CHECK (target_date IS NULL OR target_date >= start_date)` |
| `progress_mode` | `goal_progress_mode` | `NOT NULL DEFAULT 'MILESTONE'` | |
| `start_value` | `NUMERIC(14,2)` | `NULL` | Used for `NUMERIC` mode (allows decreasing goals!) |
| `current_value` | `NUMERIC(14,2)` | `NULL` | |
| `target_value` | `NUMERIC(14,2)` | `NULL` | |
| `unit` | `VARCHAR(24)` | `NULL` | e.g., `km`, `USD`, `books` |
| `manual_progress_pct` | `SMALLINT` | `NOT NULL DEFAULT 0` | `CHECK (manual_progress_pct BETWEEN 0 AND 100)` |
| `status` | `goal_status` | `NOT NULL DEFAULT 'IN_PROGRESS'` | |
| `is_pinned` | `BOOLEAN` | `NOT NULL DEFAULT false` | Featured on dashboard |
| `color_token` | `VARCHAR(24)` | `NOT NULL DEFAULT 'sage'` | |
| `completed_at` | `TIMESTAMPTZ(3)` | `NULL` | |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` | |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Indexes: `(user_id, tracking_year, status)`, `(user_id, is_pinned)`.

#### `goal_milestones`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `goal_id` | `UUID` | `NOT NULL`, FK → `goals(id) ON DELETE CASCADE` |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `title` | `VARCHAR(160)` | `NOT NULL` |
| `due_date` | `DATE` | `NULL` |
| `weight` | `SMALLINT` | `NOT NULL DEFAULT 1` (`CHECK (weight >= 1)`) |
| `is_completed` | `BOOLEAN` | `NOT NULL DEFAULT false` |
| `completed_at` | `TIMESTAMPTZ(3)` | `NULL` |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

Index: `(goal_id, sort_order)`.

#### `goal_habit_links`
| Column | Type | Constraints |
| --- | --- | --- |
| `goal_id` | `UUID` | PK part 1, FK → `goals(id) ON DELETE CASCADE` |
| `habit_id` | `UUID` | PK part 2, FK → `habits(id) ON DELETE CASCADE` |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `target_completions` | `INTEGER` | `NULL` (`CHECK (target_completions IS NULL OR target_completions > 0)`) |
| `created_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

#### `goal_progress_logs`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `goal_id` | `UUID` | `NOT NULL`, FK → `goals(id) ON DELETE CASCADE` |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `log_date` | `DATE` | `NOT NULL` |
| `previous_value` | `NUMERIC(14,2)` | `NULL` |
| `new_value` | `NUMERIC(14,2)` | `NULL` |
| `progress_pct_snapshot` | `SMALLINT` | `NOT NULL` (`CHECK (progress_pct_snapshot BETWEEN 0 AND 100)`) |
| `note` | `VARCHAR(400)` | `NULL` |
| `created_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

Index: `(goal_id, log_date DESC, created_at DESC)`.

---

### 4.6 Journal, Tags & Media Assets

#### `journal_entries`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `entry_date` | `DATE` | `NOT NULL` | Local calendar date |
| `entry_type` | `journal_entry_type` | `NOT NULL DEFAULT 'JOURNAL'` | |
| `title` | `VARCHAR(200)` | `NULL` | |
| `body_markdown` | `TEXT` | `NOT NULL DEFAULT ''` | Rendered sanitized (no raw HTML) |
| `word_count` | `INTEGER` | `NOT NULL DEFAULT 0` | Computed server-side for Wrapped/Analytics |
| `mood_score` | `SMALLINT` | `NULL` | Optional inline mood `CHECK (mood_score IS NULL OR mood_score BETWEEN 1 AND 5)` |
| `location_label` | `VARCHAR(120)` | `NULL` | Plain user text only (no hidden GPS) |
| `is_favorite` | `BOOLEAN` | `NOT NULL DEFAULT false` | Starred "Memory" |
| `is_pinned` | `BOOLEAN` | `NOT NULL DEFAULT false` | |
| `search_vector` | `TSVECTOR` | Generated / trigger | Weighted `title` + `body_markdown` GIN index |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Indexes: `(user_id, entry_date DESC)`, `(user_id, is_favorite, entry_date DESC)`, `GIN (search_vector)`.

#### `tags`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `name` | `VARCHAR(50)` | `NOT NULL` |
| `slug` | `VARCHAR(60)` | `NOT NULL` |
| `created_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

Unique: `(user_id, slug)`.

#### `journal_entry_tags`
Composite PK `(journal_entry_id, tag_id)` with FKs cascading on delete.

#### `media_assets`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `purpose` | `media_purpose` | `NOT NULL` | `JOURNAL_ATTACHMENT` / `AVATAR` |
| `status` | `media_status` | `NOT NULL DEFAULT 'PENDING_UPLOAD'` | |
| `storage_driver` | `VARCHAR(16)` | `NOT NULL` | `local` / `s3` |
| `storage_key` | `VARCHAR(512)` | `NOT NULL UNIQUE` | Opaque random key (`u/<userId>/<uuid>.webp`) |
| `thumb_key` | `VARCHAR(512)` | `NULL` | Resized thumbnail key |
| `mime_type` | `VARCHAR(64)` | `NOT NULL` | Verified server-side (`image/jpeg`, `image/png`, `image/webp`) |
| `size_bytes` | `INTEGER` | `NOT NULL` | `CHECK (size_bytes > 0 AND size_bytes <= 10485760)` |
| `sha256_checksum` | `CHAR(64)` | `NULL` | Verified post-upload |
| `width` / `height` | `INTEGER` | `NULL` | Extracted by `sharp` |
| `exif_stripped` | `BOOLEAN` | `NOT NULL DEFAULT false` | Must be `true` before `READY` |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Indexes: `(user_id, status, created_at DESC)`.

#### `journal_entry_media`
| Column | Type | Constraints |
| --- | --- | --- |
| `journal_entry_id` | `UUID` | PK part 1, FK → `journal_entries(id) ON DELETE CASCADE` |
| `media_asset_id` | `UUID` | PK part 2, FK → `media_assets(id) ON DELETE CASCADE` |
| `alt_text` | `VARCHAR(240)` | `NULL` |
| `caption` | `VARCHAR(280)` | `NULL` |
| `sort_order` | `SMALLINT` | `NOT NULL DEFAULT 0` |

---

### 4.7 Wellness (Mood, Fitness & Body Metrics)

#### `mood_logs`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `entry_date` | `DATE` | `NOT NULL` | Local calendar date |
| `logged_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | UTC instant (supports multiple logs/day) |
| `score` | `SMALLINT` | `NOT NULL` | `CHECK (score BETWEEN 1 AND 5)` |
| `energy` | `SMALLINT` | `NULL` | `CHECK (energy IS NULL OR energy BETWEEN 1 AND 5)` |
| `stress` | `SMALLINT` | `NULL` | `CHECK (stress IS NULL OR stress BETWEEN 1 AND 5)` |
| `factors` | `TEXT[]` | `NOT NULL DEFAULT '{}'` | Validated bounded tags (max 10) |
| `note` | `VARCHAR(500)` | `NULL` | |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Indexes: `(user_id, entry_date DESC)`, `GIN (factors)`.

#### `fitness_workouts`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `workout_date` | `DATE` | `NOT NULL` | Local calendar date |
| `started_at` | `TIMESTAMPTZ(3)` | `NULL` | Optional UTC timestamp |
| `activity_type` | `VARCHAR(40)` | `NOT NULL` | `RUN`, `WALK`, `STRENGTH`, `CYCLING`, `SWIM`, `YOGA`, etc. |
| `title` | `VARCHAR(140)` | `NOT NULL` | |
| `duration_minutes` | `INTEGER` | `NOT NULL` | `CHECK (duration_minutes BETWEEN 1 AND 1440)` |
| `distance_meters` | `INTEGER` | `NULL` | `CHECK (distance_meters IS NULL OR distance_meters >= 0)` |
| `calories_kcal` | `INTEGER` | `NULL` | `CHECK (calories_kcal IS NULL OR calories_kcal >= 0)` |
| `avg_heart_rate` | `SMALLINT` | `NULL` | `CHECK (avg_heart_rate IS NULL OR avg_heart_rate BETWEEN 30 AND 240)` |
| `rpe` | `SMALLINT` | `NULL` | `CHECK (rpe IS NULL OR rpe BETWEEN 1 AND 10)` |
| `exercises_json` | `JSONB` | `NULL` | Optional structured sets/reps/weight (Zod-validated) |
| `notes` | `TEXT` | `NULL` | |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Index: `(user_id, workout_date DESC)`.

#### `body_weight_logs`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `log_date` | `DATE` | `NOT NULL` | |
| `weight_grams` | `INTEGER` | `NOT NULL` | `CHECK (weight_grams BETWEEN 10000 AND 500000)` (10–500 kg) |
| `body_fat_pct` | `NUMERIC(4,1)` | `NULL` | `CHECK (body_fat_pct IS NULL OR body_fat_pct BETWEEN 2 AND 70)` |
| `note` | `VARCHAR(280)` | `NULL` | |
| `logged_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Index: `(user_id, log_date DESC)`.

#### `wellness_daily_metrics`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `metric_date` | `DATE` | `NOT NULL` | |
| `sleep_minutes` | `INTEGER` | `NULL` | `CHECK (sleep_minutes IS NULL OR sleep_minutes BETWEEN 0 AND 1440)` |
| `sleep_quality` | `SMALLINT` | `NULL` | `CHECK (sleep_quality IS NULL OR sleep_quality BETWEEN 1 AND 5)` |
| `water_ml` | `INTEGER` | `NULL` | `CHECK (water_ml IS NULL OR water_ml >= 0)` |
| `steps` | `INTEGER` | `NULL` | `CHECK (steps IS NULL OR steps >= 0)` |
| `resting_hr` | `SMALLINT` | `NULL` | `CHECK (resting_hr IS NULL OR resting_hr BETWEEN 30 AND 200)` |
| `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Unique: `(user_id, metric_date)`.

---

### 4.8 Personal Finance

#### `finance_accounts`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `name` | `VARCHAR(80)` | `NOT NULL` | |
| `account_type` | `finance_account_type` | `NOT NULL` | |
| `currency` | `CHAR(3)` | `NOT NULL` | ISO-4217 uppercase |
| `opening_balance_minor` | `BIGINT` | `NOT NULL DEFAULT 0` | Signed (credit cards may start negative) |
| `color_token` | `VARCHAR(24)` | `NOT NULL DEFAULT 'sage'` | |
| `is_archived` | `BOOLEAN` | `NOT NULL DEFAULT false` | |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` | |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Index: `(user_id, is_archived, sort_order)`.

#### `finance_categories`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `name` | `VARCHAR(60)` | `NOT NULL` |
| `kind` | `finance_category_kind` | `NOT NULL` (`INCOME` / `EXPENSE`) |
| `icon` | `VARCHAR(40)` | `NOT NULL DEFAULT 'circle'` |
| `color_token` | `VARCHAR(24)` | `NOT NULL DEFAULT 'slate'` |
| `is_archived` | `BOOLEAN` | `NOT NULL DEFAULT false` |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` |

Unique: `(user_id, kind, LOWER(name))`.

#### `finance_transactions`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `account_id` | `UUID` | `NOT NULL`, FK → `finance_accounts(id) ON DELETE RESTRICT` | Account must be archived instead of orphaned |
| `category_id` | `UUID` | `NULL`, FK → `finance_categories(id) ON DELETE RESTRICT` | Must be `NULL` for `TRANSFER` |
| `tx_type` | `finance_tx_type` | `NOT NULL` | `INCOME`, `EXPENSE`, `TRANSFER` |
| `direction` | `SMALLINT` | `NOT NULL` | `CHECK (direction IN (-1, 1))` (`+1` inflow, `-1` outflow) |
| `amount_minor` | `BIGINT` | `NOT NULL` | `CHECK (amount_minor > 0)` |
| `currency` | `CHAR(3)` | `NOT NULL` | Must match `account.currency` (enforced in service transaction) |
| `transfer_group_id` | `UUID` | `NULL` | Links the outflow leg (`-1`) and inflow leg (`+1`) of a transfer! |
| `tx_date` | `DATE` | `NOT NULL` | Local calendar date |
| `payee` | `VARCHAR(120)` | `NULL` | Merchant / source |
| `note` | `VARCHAR(400)` | `NULL` | |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Checks:
- `CHECK ((tx_type = 'TRANSFER' AND transfer_group_id IS NOT NULL AND category_id IS NULL) OR (tx_type <> 'TRANSFER' AND transfer_group_id IS NULL))`
- `CHECK ((tx_type = 'INCOME' AND direction = 1) OR (tx_type = 'EXPENSE' AND direction = -1) OR tx_type = 'TRANSFER')`

Indexes: `(user_id, tx_date DESC, created_at DESC)`, `(account_id, tx_date DESC)`, `(user_id, currency, tx_date)`, `(transfer_group_id)` partial where not null.

*Note on balances:* `balance_minor = opening_balance_minor + SUM(direction * amount_minor)`. Transfers create two rows inside one Prisma transaction sharing `transfer_group_id` (`-1` on source, `+1` on destination). Analytics filters `tx_type <> 'TRANSFER'` so transfers never inflate income/expenses! Cross-currency transfers (if ever enabled) store both accounts' own currency amounts explicitly.

#### `finance_budgets`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `category_id` | `UUID` | `NOT NULL`, FK → `finance_categories(id) ON DELETE CASCADE` |
| `year` | `SMALLINT` | `NOT NULL` (`CHECK (year BETWEEN 2000 AND 2100)`) |
| `month` | `SMALLINT` | `NOT NULL` (`CHECK (month BETWEEN 1 AND 12)`) |
| `currency` | `CHAR(3)` | `NOT NULL` |
| `limit_minor` | `BIGINT` | `NOT NULL` (`CHECK (limit_minor > 0)`) |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

Unique: `(user_id, category_id, year, month, currency)`.

---

### 4.9 Learning

#### `learning_items`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `item_type` | `learning_item_type` | `NOT NULL` |
| `title` | `VARCHAR(200)` | `NOT NULL` |
| `author_or_source` | `VARCHAR(140)` | `NULL` |
| `url` | `VARCHAR(512)` | `NULL` (validated `http`/`https`) |
| `status` | `learning_status` | `NOT NULL DEFAULT 'PLANNED'` |
| `progress_unit` | `learning_progress_unit` | `NOT NULL DEFAULT 'NONE'` |
| `progress_current` | `INTEGER` | `NOT NULL DEFAULT 0` (`CHECK (progress_current >= 0)`) |
| `progress_total` | `INTEGER` | `NULL` (`CHECK (progress_total IS NULL OR progress_total > 0)`) |
| `started_date` | `DATE` | `NULL` |
| `finished_date` | `DATE` | `NULL` (`CHECK (finished_date IS NULL OR started_date IS NULL OR finished_date >= started_date)`) |
| `rating` | `SMALLINT` | `NULL` (`CHECK (rating IS NULL OR rating BETWEEN 1 AND 5)`) |
| `tags` | `TEXT[]` | `NOT NULL DEFAULT '{}'` |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

Index: `(user_id, status, updated_at DESC)`.

#### `learning_sessions`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `learning_item_id` | `UUID` | `NULL`, FK → `learning_items(id) ON DELETE SET NULL` |
| `session_date` | `DATE` | `NOT NULL` |
| `topic` | `VARCHAR(140)` | `NOT NULL` |
| `duration_minutes` | `INTEGER` | `NOT NULL` (`CHECK (duration_minutes BETWEEN 1 AND 1440)`) |
| `progress_delta` | `INTEGER` | `NULL` (`CHECK (progress_delta IS NULL OR progress_delta >= 0)`) |
| `focus_rating` | `SMALLINT` | `NULL` (`CHECK (focus_rating IS NULL OR focus_rating BETWEEN 1 AND 5)`) |
| `summary` | `VARCHAR(500)` | `NULL` |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

Index: `(user_id, session_date DESC)`, `(learning_item_id, session_date DESC)`.

#### `learning_notes`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `learning_item_id` | `UUID` | `NOT NULL`, FK → `learning_items(id) ON DELETE CASCADE` |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `body_markdown` | `TEXT` | `NOT NULL` |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

---

### 4.10 Countdowns & Events

#### `countdown_events`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `title` | `VARCHAR(120)` | `NOT NULL` | |
| `description` | `VARCHAR(400)` | `NULL` | |
| `target_date` | `DATE` | `NOT NULL` | Base event date |
| `target_local_time` | `TIME` | `NULL` | Optional display time |
| `category` | `VARCHAR(30)` | `NOT NULL DEFAULT 'PERSONAL'` | |
| `recurrence` | `countdown_recurrence` | `NOT NULL DEFAULT 'NONE'` | `NONE` / `ANNUAL` |
| `color_token` | `VARCHAR(24)` | `NOT NULL DEFAULT 'sage'` | |
| `icon` | `VARCHAR(40)` | `NOT NULL DEFAULT 'calendar'` | |
| `is_pinned` | `BOOLEAN` | `NOT NULL DEFAULT false` | Shown on dashboard |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Index: `(user_id, is_pinned, target_date)`.

---

### 4.11 Wrapped, Share Cards, Public Links & Exports

#### `wrapped_snapshots`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `year` | `SMALLINT` | `NOT NULL` | |
| `is_finalized` | `BOOLEAN` | `NOT NULL DEFAULT false` | `false` = "So Far" mid-year preview |
| `payload_json` | `JSONB` | `NOT NULL` | Schema-versioned slide payload |
| `data_hash` | `CHAR(64)` | `NOT NULL` | Detects staleness when underlying logs change |
| `schema_version` | `SMALLINT` | `NOT NULL DEFAULT 1` | |
| `generated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Unique: `(user_id, year)`.

#### `share_cards` *(saved drafts / rendered preferences)*
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` |
| `card_type` | `share_card_type` | `NOT NULL` |
| `format` | `share_card_format` | `NOT NULL DEFAULT 'STORY_9_16'` |
| `tracking_year` | `SMALLINT` | `NOT NULL` |
| `reference_date` | `DATE` | `NULL` (for daily/weekly/monthly cards) |
| `reference_entity_id` | `UUID` | `NULL` (e.g., `goal_id` for goal completion) |
| `privacy_options_json` | `JSONB` | `NOT NULL` (explicit booleans: `showName`, `showExactCounts`, `showFinance`, `showReflection`) |
| `snapshot_json` | `JSONB` | `NOT NULL` (sanitized card data only — never raw private fields) |
| `created_at` / `updated_at` | `TIMESTAMPTZ(3)` | `NOT NULL` |

Index: `(user_id, created_at DESC)`.

#### `public_share_links` *(opt-in only; snapshot-isolated)*
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `share_card_id` | `UUID` | `NULL`, FK → `share_cards(id) ON DELETE SET NULL` | Snapshot lives below even if card draft deleted |
| `token_hash` | `CHAR(64)` | `NOT NULL UNIQUE` | SHA-256 of 256-bit base64url token (token returned once on creation!) |
| `token_prefix` | `VARCHAR(12)` | `NOT NULL` | For management UI display only |
| `card_type` | `share_card_type` | `NOT NULL` | |
| `format` | `share_card_format` | `NOT NULL` | |
| `public_snapshot_json` | `JSONB` | `NOT NULL` | Redacted allowlisted fields only |
| `view_count` | `INTEGER` | `NOT NULL DEFAULT 0` | Aggregate counter; zero visitor PII stored |
| `expires_at` | `TIMESTAMPTZ(3)` | `NULL` | `NULL` = until revoked |
| `revoked_at` | `TIMESTAMPTZ(3)` | `NULL` | Instant kill-switch |
| `created_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |

Index: `(user_id, revoked_at, created_at DESC)`.

#### `export_jobs`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | `NOT NULL`, FK → `users(id) ON DELETE CASCADE` | |
| `format` | `export_format` | `NOT NULL` | `JSON` / `CSV_ZIP` / `FULL_ZIP` |
| `status` | `export_status` | `NOT NULL DEFAULT 'PENDING'` | |
| `year_filter` | `SMALLINT` | `NULL` | `NULL` = all years |
| `storage_key` | `VARCHAR(512)` | `NULL` | Private artifact key |
| `size_bytes` | `BIGINT` | `NULL` | |
| `error_code` | `VARCHAR(60)` | `NULL` | Non-sensitive error tag |
| `requested_at` | `TIMESTAMPTZ(3)` | `NOT NULL` | |
| `completed_at` | `TIMESTAMPTZ(3)` | `NULL` | |
| `expires_at` | `TIMESTAMPTZ(3)` | `NULL` | Auto-purge after 24–72h |

Index: `(user_id, requested_at DESC)`, `(status, expires_at)`.

---

## 5. Optional Performance Read-Model (Deferred Until Benchmarked)

Do **not** create `analytics_daily_snapshots` on day one unless query benchmarks justify it. With proper composite indexes (`(user_id, entry_date)`), a single user's 366-day year holds < 5,000 rows across all tables — PostgreSQL aggregates that in single-digit milliseconds. If p95 exceeds 250ms under load testing, add a rebuildable `analytics_daily_snapshots` cache table keyed by `(user_id, entry_date)`.

---

## 6. Transaction Boundaries

Operations that **MUST** execute inside `prisma.$transaction`:

1. **User Registration:** Create `users` + `user_preferences` + default `tracking_years` (`2027`) + default `user_module_preferences` + initial `auth_sessions` row.
2. **Refresh Token Rotation:** Mark old session `rotated_at`, verify not already rotated (else revoke entire `family_id`), insert new `auth_sessions` row.
3. **Create Habit:** Insert `habits` + initial `habit_schedules` row (`effective_from = habit.start_date`).
4. **Update Habit Schedule:** Close/insert new `habit_schedules` row for `effective_from` without altering past rows.
5. **Pause / Resume Habit:** Update `habits.status` + insert/close `habit_status_periods` row.
6. **Finance Transfer (Create / Update / Delete):** Insert/update/delete both paired legs sharing `transfer_group_id` atomically after validating both accounts belong to `user_id`.
7. **Goal Milestone Toggle / Numeric Progress Update:** Update milestone/value + recompute `goals.completed_at` + insert `goal_progress_logs` entry.
8. **Learning Session with `progress_delta`:** Insert session + increment `learning_items.progress_current` atomically.
9. **Create Public Share Link:** Verify ownership + construct allowlisted redacted snapshot + insert `public_share_links` + write `audit_logs` entry.
10. **Year Rollover:** Create new `tracking_years` row + optionally clone active habits (with fresh `habit_schedules` effective Jan 1) and/or module overrides.

---

## 7. Pagination & Indexing Strategy

- **Cursor-based pagination** (`createdAt`/`logDate` + `id` tie-breaker encoded as opaque base64url cursor) for chronological feeds (`journal_entries`, `finance_transactions`, `habit_logs`, `learning_sessions`, `fitness_workouts`). Prevents duplicates/skips during live writes.
- **Bounded response arrays** for calendar/heatmap endpoints (max 366 days per call) and dashboard widgets.
- **Full-text search** on `journal_entries` via Postgres `tsvector` + `GIN` index (`simple` or `english` config — configurable; `simple` avoids surprising non-English stemming).

---

## 8. Backup, Restore & GDPR Deletion Policy

- **Automated Daily Backups + WAL PITR** in production (encrypted at rest, separate failure domain).
- **Restore Drill:** Verified before launch into an isolated staging DB.
- **Export Completeness:** `export_jobs` serializes every table owned by `user_id` except `password_hash`, `auth_sessions`, and `verification_tokens`.
- **Account Deletion:** Revokes all sessions & public share links immediately, deletes DB user row (cascading all relational records), and enqueues storage deletion of every `media_assets` & `export_jobs` object key.
