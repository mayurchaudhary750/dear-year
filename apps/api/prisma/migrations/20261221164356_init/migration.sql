-- CreateEnum
CREATE TYPE "tracking_year_status" AS ENUM ('PLANNED', 'ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "module_key" AS ENUM ('habits', 'goals', 'journal', 'mood', 'fitness', 'finance', 'learning', 'countdowns', 'wrapped', 'sharing');

-- CreateEnum
CREATE TYPE "habit_type" AS ENUM ('BOOLEAN', 'QUANTITATIVE');

-- CreateEnum
CREATE TYPE "habit_polarity" AS ENUM ('BUILD', 'QUIT');

-- CreateEnum
CREATE TYPE "habit_schedule_kind" AS ENUM ('DAILY', 'WEEKDAYS', 'WEEKLY_COUNT', 'INTERVAL');

-- CreateEnum
CREATE TYPE "habit_status" AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "habit_log_status" AS ENUM ('COMPLETED', 'PARTIAL', 'SKIPPED', 'MISSED');

-- CreateEnum
CREATE TYPE "goal_timeframe" AS ENUM ('ANNUAL', 'QUARTERLY', 'MONTHLY', 'CUSTOM', 'MULTI_YEAR');

-- CreateEnum
CREATE TYPE "goal_progress_mode" AS ENUM ('MILESTONE', 'NUMERIC', 'HABIT_LINKED', 'MANUAL');

-- CreateEnum
CREATE TYPE "goal_status" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'AT_RISK', 'COMPLETED', 'PAUSED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "token_purpose" AS ENUM ('EMAIL_VERIFY', 'PASSWORD_RESET');

-- CreateEnum
CREATE TYPE "journal_entry_type" AS ENUM ('JOURNAL', 'MEMORY', 'GRATITUDE', 'REFLECTION');

-- CreateEnum
CREATE TYPE "media_purpose" AS ENUM ('JOURNAL_ATTACHMENT', 'AVATAR');

-- CreateEnum
CREATE TYPE "media_status" AS ENUM ('PENDING_UPLOAD', 'PROCESSING', 'READY', 'FAILED', 'DELETED');

-- CreateEnum
CREATE TYPE "finance_account_type" AS ENUM ('CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD', 'INVESTMENT', 'WALLET', 'OTHER');

-- CreateEnum
CREATE TYPE "finance_category_kind" AS ENUM ('INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "finance_tx_type" AS ENUM ('INCOME', 'EXPENSE', 'TRANSFER');

-- CreateEnum
CREATE TYPE "learning_item_type" AS ENUM ('BOOK', 'COURSE', 'ARTICLE', 'VIDEO', 'PODCAST', 'PROJECT', 'PAPER', 'OTHER');

-- CreateEnum
CREATE TYPE "learning_status" AS ENUM ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'PAUSED', 'DROPPED');

-- CreateEnum
CREATE TYPE "learning_progress_unit" AS ENUM ('PAGES', 'LESSONS', 'CHAPTERS', 'MINUTES', 'PERCENT', 'NONE');

-- CreateEnum
CREATE TYPE "countdown_recurrence" AS ENUM ('NONE', 'ANNUAL');

-- CreateEnum
CREATE TYPE "share_card_type" AS ENUM ('STARTER_PACK', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEAR_IN_PIXELS', 'GOAL_COMPLETION', 'WRAPPED');

-- CreateEnum
CREATE TYPE "share_card_format" AS ENUM ('STORY_9_16', 'SQUARE_1_1');

-- CreateEnum
CREATE TYPE "export_format" AS ENUM ('JSON', 'CSV_ZIP', 'FULL_ZIP');

-- CreateEnum
CREATE TYPE "export_status" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'EXPIRED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "password_hash" TEXT,
    "display_name" VARCHAR(100) NOT NULL,
    "handle" VARCHAR(40),
    "bio" VARCHAR(280),
    "email_verified_at" TIMESTAMPTZ(3),
    "onboarding_completed_at" TIMESTAMPTZ(3),
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "deletion_scheduled_for" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "refresh_token_hash" CHAR(64) NOT NULL,
    "user_agent" VARCHAR(512),
    "ip_hash" CHAR(64),
    "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "rotated_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" VARCHAR(30) NOT NULL,
    "provider_account_id" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" "token_purpose" NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "consumed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "event_type" VARCHAR(60) NOT NULL,
    "ip_hash" CHAR(64),
    "metadata_json" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "plan_key" VARCHAR(30) NOT NULL DEFAULT 'FREE',
    "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    "provider" VARCHAR(30),
    "provider_customer_id" VARCHAR(120),
    "provider_sub_id" VARCHAR(120),
    "current_period_end" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "user_id" UUID NOT NULL,
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC',
    "week_starts_on" SMALLINT NOT NULL DEFAULT 1,
    "date_format" VARCHAR(20) NOT NULL DEFAULT 'MMM_D_YYYY',
    "unit_system" VARCHAR(10) NOT NULL DEFAULT 'METRIC',
    "default_currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "active_tracking_year" SMALLINT NOT NULL DEFAULT 2027,
    "default_heatmap_metric" VARCHAR(20) NOT NULL DEFAULT 'ACTIVITY',
    "hide_finance_balances" BOOLEAN NOT NULL DEFAULT false,
    "reminder_enabled" BOOLEAN NOT NULL DEFAULT false,
    "reminder_local_time" VARCHAR(5),
    "onboarding_step" SMALLINT NOT NULL DEFAULT 0,
    "feb29_recurrence_policy" VARCHAR(10) NOT NULL DEFAULT 'FEB_28',
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "tracking_years" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "year" SMALLINT NOT NULL,
    "status" "tracking_year_status" NOT NULL DEFAULT 'ACTIVE',
    "intention" VARCHAR(280),
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tracking_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_module_preferences" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "tracking_year_id" UUID,
    "module_key" "module_key" NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_module_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "entry_date" DATE NOT NULL,
    "entry_year" SMALLINT NOT NULL,
    "highlight" VARCHAR(280),
    "intention" VARCHAR(280),
    "reflection" TEXT,
    "day_rating" SMALLINT,
    "checked_in_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "daily_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "habits" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(400),
    "category" VARCHAR(40) NOT NULL DEFAULT 'General',
    "habit_type" "habit_type" NOT NULL DEFAULT 'BOOLEAN',
    "polarity" "habit_polarity" NOT NULL DEFAULT 'BUILD',
    "target_value" DECIMAL(10,2),
    "target_unit" VARCHAR(24),
    "color_token" VARCHAR(24) NOT NULL DEFAULT 'sage',
    "icon" VARCHAR(40) NOT NULL DEFAULT 'check',
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "reminder_local_time" VARCHAR(5),
    "status" "habit_status" NOT NULL DEFAULT 'ACTIVE',
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "habits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "habit_schedules" (
    "id" UUID NOT NULL,
    "habit_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "effective_from" DATE NOT NULL,
    "schedule_kind" "habit_schedule_kind" NOT NULL,
    "weekdays_mask" SMALLINT,
    "times_per_week" SMALLINT,
    "interval_days" SMALLINT,
    "interval_anchor_date" DATE,
    "target_value_override" DECIMAL(10,2),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "habit_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "habit_status_periods" (
    "id" UUID NOT NULL,
    "habit_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "habit_status" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "reason" VARCHAR(160),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "habit_status_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "habit_logs" (
    "id" UUID NOT NULL,
    "habit_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "log_date" DATE NOT NULL,
    "status" "habit_log_status" NOT NULL,
    "value" DECIMAL(10,2),
    "target_snapshot" DECIMAL(10,2),
    "note" VARCHAR(280),
    "logged_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "habit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goals" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "tracking_year" SMALLINT NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "category" VARCHAR(40) NOT NULL DEFAULT 'Personal',
    "timeframe" "goal_timeframe" NOT NULL DEFAULT 'ANNUAL',
    "quarter" SMALLINT,
    "start_date" DATE NOT NULL,
    "target_date" DATE,
    "progress_mode" "goal_progress_mode" NOT NULL DEFAULT 'MILESTONE',
    "start_value" DECIMAL(14,2),
    "current_value" DECIMAL(14,2),
    "target_value" DECIMAL(14,2),
    "unit" VARCHAR(24),
    "manual_progress_pct" SMALLINT NOT NULL DEFAULT 0,
    "status" "goal_status" NOT NULL DEFAULT 'IN_PROGRESS',
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "color_token" VARCHAR(24) NOT NULL DEFAULT 'sage',
    "completed_at" TIMESTAMPTZ(3),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_milestones" (
    "id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "due_date" DATE,
    "weight" SMALLINT NOT NULL DEFAULT 1,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "completed_at" TIMESTAMPTZ(3),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "goal_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_habit_links" (
    "goal_id" UUID NOT NULL,
    "habit_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "target_completions" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "goal_habit_links_pkey" PRIMARY KEY ("goal_id","habit_id")
);

-- CreateTable
CREATE TABLE "goal_progress_logs" (
    "id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "log_date" DATE NOT NULL,
    "previous_value" DECIMAL(14,2),
    "new_value" DECIMAL(14,2),
    "progress_pct_snapshot" SMALLINT NOT NULL,
    "note" VARCHAR(400),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "goal_progress_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "entry_date" DATE NOT NULL,
    "entry_type" "journal_entry_type" NOT NULL DEFAULT 'JOURNAL',
    "title" VARCHAR(200),
    "body_markdown" TEXT NOT NULL DEFAULT '',
    "word_count" INTEGER NOT NULL DEFAULT 0,
    "mood_score" SMALLINT,
    "location_label" VARCHAR(120),
    "is_favorite" BOOLEAN NOT NULL DEFAULT false,
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tags" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entry_tags" (
    "journal_entry_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,

    CONSTRAINT "journal_entry_tags_pkey" PRIMARY KEY ("journal_entry_id","tag_id")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" "media_purpose" NOT NULL,
    "status" "media_status" NOT NULL DEFAULT 'PENDING_UPLOAD',
    "storage_driver" VARCHAR(16) NOT NULL,
    "storage_key" VARCHAR(512) NOT NULL,
    "thumb_key" VARCHAR(512),
    "mime_type" VARCHAR(64) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256_checksum" CHAR(64),
    "width" INTEGER,
    "height" INTEGER,
    "exif_stripped" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entry_media" (
    "journal_entry_id" UUID NOT NULL,
    "media_asset_id" UUID NOT NULL,
    "alt_text" VARCHAR(240),
    "caption" VARCHAR(280),
    "sort_order" SMALLINT NOT NULL DEFAULT 0,

    CONSTRAINT "journal_entry_media_pkey" PRIMARY KEY ("journal_entry_id","media_asset_id")
);

-- CreateTable
CREATE TABLE "mood_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "entry_date" DATE NOT NULL,
    "logged_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "score" SMALLINT NOT NULL,
    "energy" SMALLINT,
    "stress" SMALLINT,
    "factors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mood_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fitness_workouts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "workout_date" DATE NOT NULL,
    "started_at" TIMESTAMPTZ(3),
    "activity_type" VARCHAR(40) NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "distance_meters" INTEGER,
    "calories_kcal" INTEGER,
    "avg_heart_rate" SMALLINT,
    "rpe" SMALLINT,
    "exercises_json" JSONB,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fitness_workouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "body_weight_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "log_date" DATE NOT NULL,
    "weight_grams" INTEGER NOT NULL,
    "body_fat_pct" DECIMAL(4,1),
    "note" VARCHAR(280),
    "logged_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "body_weight_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wellness_daily_metrics" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "metric_date" DATE NOT NULL,
    "sleep_minutes" INTEGER,
    "sleep_quality" SMALLINT,
    "water_ml" INTEGER,
    "steps" INTEGER,
    "resting_hr" SMALLINT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "wellness_daily_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "account_type" "finance_account_type" NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "opening_balance_minor" BIGINT NOT NULL DEFAULT 0,
    "color_token" VARCHAR(24) NOT NULL DEFAULT 'sage',
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "finance_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_categories" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "kind" "finance_category_kind" NOT NULL,
    "icon" VARCHAR(40) NOT NULL DEFAULT 'circle',
    "color_token" VARCHAR(24) NOT NULL DEFAULT 'slate',
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "finance_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_transactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "category_id" UUID,
    "tx_type" "finance_tx_type" NOT NULL,
    "direction" SMALLINT NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "transfer_group_id" UUID,
    "tx_date" DATE NOT NULL,
    "payee" VARCHAR(120),
    "note" VARCHAR(400),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "finance_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_budgets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "year" SMALLINT NOT NULL,
    "month" SMALLINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "limit_minor" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "finance_budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_items" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "item_type" "learning_item_type" NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "author_or_source" VARCHAR(140),
    "url" VARCHAR(512),
    "status" "learning_status" NOT NULL DEFAULT 'PLANNED',
    "progress_unit" "learning_progress_unit" NOT NULL DEFAULT 'NONE',
    "progress_current" INTEGER NOT NULL DEFAULT 0,
    "progress_total" INTEGER,
    "started_date" DATE,
    "finished_date" DATE,
    "rating" SMALLINT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "learning_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "learning_item_id" UUID,
    "session_date" DATE NOT NULL,
    "topic" VARCHAR(140) NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "progress_delta" INTEGER,
    "focus_rating" SMALLINT,
    "summary" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "learning_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_notes" (
    "id" UUID NOT NULL,
    "learning_item_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "body_markdown" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "learning_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "countdown_events" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(400),
    "target_date" DATE NOT NULL,
    "target_local_time" VARCHAR(5),
    "category" VARCHAR(30) NOT NULL DEFAULT 'PERSONAL',
    "recurrence" "countdown_recurrence" NOT NULL DEFAULT 'NONE',
    "color_token" VARCHAR(24) NOT NULL DEFAULT 'sage',
    "icon" VARCHAR(40) NOT NULL DEFAULT 'calendar',
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "countdown_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wrapped_snapshots" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "year" SMALLINT NOT NULL,
    "is_finalized" BOOLEAN NOT NULL DEFAULT false,
    "payload_json" JSONB NOT NULL,
    "data_hash" CHAR(64) NOT NULL,
    "schema_version" SMALLINT NOT NULL DEFAULT 1,
    "generated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wrapped_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "share_cards" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "card_type" "share_card_type" NOT NULL,
    "format" "share_card_format" NOT NULL DEFAULT 'STORY_9_16',
    "tracking_year" SMALLINT NOT NULL,
    "reference_date" DATE,
    "reference_entity_id" UUID,
    "privacy_options_json" JSONB NOT NULL,
    "snapshot_json" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "share_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public_share_links" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "share_card_id" UUID,
    "token_hash" CHAR(64) NOT NULL,
    "token_prefix" VARCHAR(12) NOT NULL,
    "card_type" "share_card_type" NOT NULL,
    "format" "share_card_format" NOT NULL,
    "public_snapshot_json" JSONB NOT NULL,
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "public_share_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "export_jobs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "format" "export_format" NOT NULL,
    "status" "export_status" NOT NULL DEFAULT 'PENDING',
    "year_filter" SMALLINT,
    "storage_key" VARCHAR(512),
    "size_bytes" BIGINT,
    "error_code" VARCHAR(60),
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),
    "expires_at" TIMESTAMPTZ(3),

    CONSTRAINT "export_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_handle_key" ON "users"("handle");

-- CreateIndex
CREATE UNIQUE INDEX "auth_sessions_refresh_token_hash_key" ON "auth_sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "auth_sessions_user_id_revoked_at_expires_at_idx" ON "auth_sessions"("user_id", "revoked_at", "expires_at");

-- CreateIndex
CREATE INDEX "auth_sessions_family_id_idx" ON "auth_sessions"("family_id");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_accounts_provider_provider_account_id_key" ON "oauth_accounts"("provider", "provider_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_hash_key" ON "verification_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "verification_tokens_user_id_purpose_idx" ON "verification_tokens"("user_id", "purpose");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_event_type_created_at_idx" ON "audit_logs"("event_type", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_user_id_key" ON "subscriptions"("user_id");

-- CreateIndex
CREATE INDEX "tracking_years_user_id_status_idx" ON "tracking_years"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tracking_years_user_id_year_key" ON "tracking_years"("user_id", "year");

-- CreateIndex
CREATE INDEX "user_module_preferences_user_id_tracking_year_id_idx" ON "user_module_preferences"("user_id", "tracking_year_id");

-- CreateIndex
CREATE INDEX "daily_entries_user_id_entry_year_entry_date_idx" ON "daily_entries"("user_id", "entry_year", "entry_date");

-- CreateIndex
CREATE UNIQUE INDEX "daily_entries_user_id_entry_date_key" ON "daily_entries"("user_id", "entry_date");

-- CreateIndex
CREATE INDEX "habits_user_id_status_sort_order_idx" ON "habits"("user_id", "status", "sort_order");

-- CreateIndex
CREATE INDEX "habits_user_id_start_date_end_date_idx" ON "habits"("user_id", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "habit_schedules_habit_id_effective_from_idx" ON "habit_schedules"("habit_id", "effective_from" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "habit_schedules_habit_id_effective_from_key" ON "habit_schedules"("habit_id", "effective_from");

-- CreateIndex
CREATE INDEX "habit_status_periods_habit_id_start_date_end_date_idx" ON "habit_status_periods"("habit_id", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "habit_logs_user_id_log_date_idx" ON "habit_logs"("user_id", "log_date");

-- CreateIndex
CREATE INDEX "habit_logs_habit_id_log_date_idx" ON "habit_logs"("habit_id", "log_date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "habit_logs_habit_id_log_date_key" ON "habit_logs"("habit_id", "log_date");

-- CreateIndex
CREATE INDEX "goals_user_id_tracking_year_status_idx" ON "goals"("user_id", "tracking_year", "status");

-- CreateIndex
CREATE INDEX "goals_user_id_is_pinned_idx" ON "goals"("user_id", "is_pinned");

-- CreateIndex
CREATE INDEX "goal_milestones_goal_id_sort_order_idx" ON "goal_milestones"("goal_id", "sort_order");

-- CreateIndex
CREATE INDEX "goal_progress_logs_goal_id_log_date_created_at_idx" ON "goal_progress_logs"("goal_id", "log_date" DESC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "journal_entries_user_id_entry_date_idx" ON "journal_entries"("user_id", "entry_date" DESC);

-- CreateIndex
CREATE INDEX "journal_entries_user_id_is_favorite_entry_date_idx" ON "journal_entries"("user_id", "is_favorite", "entry_date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "tags_user_id_slug_key" ON "tags"("user_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_storage_key_key" ON "media_assets"("storage_key");

-- CreateIndex
CREATE INDEX "media_assets_user_id_status_created_at_idx" ON "media_assets"("user_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "mood_logs_user_id_entry_date_idx" ON "mood_logs"("user_id", "entry_date" DESC);

-- CreateIndex
CREATE INDEX "fitness_workouts_user_id_workout_date_idx" ON "fitness_workouts"("user_id", "workout_date" DESC);

-- CreateIndex
CREATE INDEX "body_weight_logs_user_id_log_date_idx" ON "body_weight_logs"("user_id", "log_date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "wellness_daily_metrics_user_id_metric_date_key" ON "wellness_daily_metrics"("user_id", "metric_date");

-- CreateIndex
CREATE INDEX "finance_accounts_user_id_is_archived_sort_order_idx" ON "finance_accounts"("user_id", "is_archived", "sort_order");

-- CreateIndex
CREATE INDEX "finance_categories_user_id_kind_is_archived_idx" ON "finance_categories"("user_id", "kind", "is_archived");

-- CreateIndex
CREATE INDEX "finance_transactions_user_id_tx_date_created_at_idx" ON "finance_transactions"("user_id", "tx_date" DESC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "finance_transactions_account_id_tx_date_idx" ON "finance_transactions"("account_id", "tx_date" DESC);

-- CreateIndex
CREATE INDEX "finance_transactions_user_id_currency_tx_date_idx" ON "finance_transactions"("user_id", "currency", "tx_date");

-- CreateIndex
CREATE UNIQUE INDEX "finance_budgets_user_id_category_id_year_month_currency_key" ON "finance_budgets"("user_id", "category_id", "year", "month", "currency");

-- CreateIndex
CREATE INDEX "learning_items_user_id_status_updated_at_idx" ON "learning_items"("user_id", "status", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "learning_sessions_user_id_session_date_idx" ON "learning_sessions"("user_id", "session_date" DESC);

-- CreateIndex
CREATE INDEX "learning_sessions_learning_item_id_session_date_idx" ON "learning_sessions"("learning_item_id", "session_date" DESC);

-- CreateIndex
CREATE INDEX "learning_notes_learning_item_id_created_at_idx" ON "learning_notes"("learning_item_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "countdown_events_user_id_is_pinned_target_date_idx" ON "countdown_events"("user_id", "is_pinned", "target_date");

-- CreateIndex
CREATE UNIQUE INDEX "wrapped_snapshots_user_id_year_key" ON "wrapped_snapshots"("user_id", "year");

-- CreateIndex
CREATE INDEX "share_cards_user_id_created_at_idx" ON "share_cards"("user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "public_share_links_token_hash_key" ON "public_share_links"("token_hash");

-- CreateIndex
CREATE INDEX "public_share_links_user_id_revoked_at_created_at_idx" ON "public_share_links"("user_id", "revoked_at", "created_at" DESC);

-- CreateIndex
CREATE INDEX "export_jobs_user_id_requested_at_idx" ON "export_jobs"("user_id", "requested_at" DESC);

-- CreateIndex
CREATE INDEX "export_jobs_status_expires_at_idx" ON "export_jobs"("status", "expires_at");

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_accounts" ADD CONSTRAINT "oauth_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_tokens" ADD CONSTRAINT "verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracking_years" ADD CONSTRAINT "tracking_years_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_module_preferences" ADD CONSTRAINT "user_module_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_module_preferences" ADD CONSTRAINT "user_module_preferences_tracking_year_id_fkey" FOREIGN KEY ("tracking_year_id") REFERENCES "tracking_years"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_entries" ADD CONSTRAINT "daily_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "habits" ADD CONSTRAINT "habits_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "habit_schedules" ADD CONSTRAINT "habit_schedules_habit_id_fkey" FOREIGN KEY ("habit_id") REFERENCES "habits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "habit_schedules" ADD CONSTRAINT "habit_schedules_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "habit_status_periods" ADD CONSTRAINT "habit_status_periods_habit_id_fkey" FOREIGN KEY ("habit_id") REFERENCES "habits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "habit_status_periods" ADD CONSTRAINT "habit_status_periods_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "habit_logs" ADD CONSTRAINT "habit_logs_habit_id_fkey" FOREIGN KEY ("habit_id") REFERENCES "habits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "habit_logs" ADD CONSTRAINT "habit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_habit_links" ADD CONSTRAINT "goal_habit_links_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_habit_links" ADD CONSTRAINT "goal_habit_links_habit_id_fkey" FOREIGN KEY ("habit_id") REFERENCES "habits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_habit_links" ADD CONSTRAINT "goal_habit_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_progress_logs" ADD CONSTRAINT "goal_progress_logs_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_progress_logs" ADD CONSTRAINT "goal_progress_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tags" ADD CONSTRAINT "tags_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entry_tags" ADD CONSTRAINT "journal_entry_tags_journal_entry_id_fkey" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entry_tags" ADD CONSTRAINT "journal_entry_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entry_media" ADD CONSTRAINT "journal_entry_media_journal_entry_id_fkey" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_entry_media" ADD CONSTRAINT "journal_entry_media_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mood_logs" ADD CONSTRAINT "mood_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fitness_workouts" ADD CONSTRAINT "fitness_workouts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "body_weight_logs" ADD CONSTRAINT "body_weight_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wellness_daily_metrics" ADD CONSTRAINT "wellness_daily_metrics_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_accounts" ADD CONSTRAINT "finance_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_categories" ADD CONSTRAINT "finance_categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "finance_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "finance_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_budgets" ADD CONSTRAINT "finance_budgets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_budgets" ADD CONSTRAINT "finance_budgets_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "finance_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_items" ADD CONSTRAINT "learning_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_sessions" ADD CONSTRAINT "learning_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_sessions" ADD CONSTRAINT "learning_sessions_learning_item_id_fkey" FOREIGN KEY ("learning_item_id") REFERENCES "learning_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_notes" ADD CONSTRAINT "learning_notes_learning_item_id_fkey" FOREIGN KEY ("learning_item_id") REFERENCES "learning_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_notes" ADD CONSTRAINT "learning_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "countdown_events" ADD CONSTRAINT "countdown_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wrapped_snapshots" ADD CONSTRAINT "wrapped_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_cards" ADD CONSTRAINT "share_cards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_share_links" ADD CONSTRAINT "public_share_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_share_links" ADD CONSTRAINT "public_share_links_share_card_id_fkey" FOREIGN KEY ("share_card_id") REFERENCES "share_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Milestone 3A Supplementary SQL Constraints & Partial Unique Indexes
-- Run right after Prisma generates the base schema migration (or via prisma migrate deploy).

-- Case-insensitive unique email & optional handle
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_lower_key" ON "users" (LOWER("email"));
CREATE UNIQUE INDEX IF NOT EXISTS "users_handle_lower_key" ON "users" (LOWER("handle")) WHERE "handle" IS NOT NULL;

-- At most one default tracking year per user
CREATE UNIQUE INDEX IF NOT EXISTS "tracking_years_single_default_key" ON "tracking_years" ("user_id") WHERE "is_default" = true;

-- Global vs per-year unique module preferences
CREATE UNIQUE INDEX IF NOT EXISTS "user_module_prefs_global_key" ON "user_module_preferences" ("user_id", "module_key") WHERE "tracking_year_id" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "user_module_prefs_year_key" ON "user_module_preferences" ("user_id", "tracking_year_id", "module_key") WHERE "tracking_year_id" IS NOT NULL;

-- Domain CHECK constraints
ALTER TABLE "user_preferences"
  ADD CONSTRAINT "chk_pref_week_start" CHECK ("week_starts_on" IN (0, 1)),
  ADD CONSTRAINT "chk_pref_unit_system" CHECK ("unit_system" IN ('METRIC', 'IMPERIAL')),
  ADD CONSTRAINT "chk_pref_feb29_policy" CHECK ("feb29_recurrence_policy" IN ('FEB_28', 'MAR_01'));

ALTER TABLE "tracking_years"
  ADD CONSTRAINT "chk_tracking_year_bounds" CHECK ("year" BETWEEN 2000 AND 2100);

ALTER TABLE "daily_entries"
  ADD CONSTRAINT "chk_daily_entry_year_match" CHECK ("entry_year" = EXTRACT(YEAR FROM "entry_date")::smallint),
  ADD CONSTRAINT "chk_daily_entry_rating" CHECK ("day_rating" IS NULL OR "day_rating" BETWEEN 1 AND 5);

ALTER TABLE "habits"
  ADD CONSTRAINT "chk_habit_target_positive" CHECK ("target_value" IS NULL OR "target_value" > 0),
  ADD CONSTRAINT "chk_habit_date_range" CHECK ("end_date" IS NULL OR "end_date" >= "start_date");

ALTER TABLE "habit_schedules"
  ADD CONSTRAINT "chk_schedule_weekdays_mask" CHECK ("weekdays_mask" IS NULL OR "weekdays_mask" BETWEEN 1 AND 127),
  ADD CONSTRAINT "chk_schedule_times_per_week" CHECK ("times_per_week" IS NULL OR "times_per_week" BETWEEN 1 AND 7),
  ADD CONSTRAINT "chk_schedule_interval_days" CHECK ("interval_days" IS NULL OR "interval_days" BETWEEN 2 AND 366);

ALTER TABLE "habit_status_periods"
  ADD CONSTRAINT "chk_status_period_range" CHECK ("end_date" IS NULL OR "end_date" >= "start_date");

ALTER TABLE "habit_logs"
  ADD CONSTRAINT "chk_habit_log_value_nonneg" CHECK ("value" IS NULL OR "value" >= 0);

ALTER TABLE "goals"
  ADD CONSTRAINT "chk_goal_year_bounds" CHECK ("tracking_year" BETWEEN 2000 AND 2100),
  ADD CONSTRAINT "chk_goal_quarter" CHECK ("quarter" IS NULL OR "quarter" BETWEEN 1 AND 4),
  ADD CONSTRAINT "chk_goal_date_range" CHECK ("target_date" IS NULL OR "target_date" >= "start_date"),
  ADD CONSTRAINT "chk_goal_manual_pct" CHECK ("manual_progress_pct" BETWEEN 0 AND 100);

ALTER TABLE "goal_milestones"
  ADD CONSTRAINT "chk_milestone_weight_pos" CHECK ("weight" >= 1);

ALTER TABLE "goal_habit_links"
  ADD CONSTRAINT "chk_goal_habit_target_pos" CHECK ("target_completions" IS NULL OR "target_completions" > 0);

ALTER TABLE "goal_progress_logs"
  ADD CONSTRAINT "chk_goal_progress_pct" CHECK ("progress_pct_snapshot" BETWEEN 0 AND 100);


-- Milestone 3B Supplementary SQL Constraints & Indexes
-- Apply immediately after Prisma base migration for Milestone 3B tables.

-- Journal search vector (simple config avoids surprising non-English stemming)
ALTER TABLE "journal_entries"
  ADD COLUMN IF NOT EXISTS "search_vector" tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce("title", '')), 'A') ||
    setweight(to_tsvector('simple', coalesce("body_markdown", '')), 'B')
  ) STORED;

CREATE INDEX IF NOT EXISTS "journal_entries_search_gin_idx" ON "journal_entries" USING GIN ("search_vector");
CREATE INDEX IF NOT EXISTS "mood_logs_factors_gin_idx" ON "mood_logs" USING GIN ("factors");

-- Case-insensitive unique category names per user & kind
CREATE UNIQUE INDEX IF NOT EXISTS "finance_categories_user_kind_lower_name_key"
  ON "finance_categories" ("user_id", "kind", LOWER("name"));

-- Partial transfer group index
CREATE INDEX IF NOT EXISTS "finance_transactions_transfer_group_idx"
  ON "finance_transactions" ("transfer_group_id")
  WHERE "transfer_group_id" IS NOT NULL;

-- Domain CHECK constraints
ALTER TABLE "journal_entries"
  ADD CONSTRAINT "chk_journal_word_count_nonneg" CHECK ("word_count" >= 0),
  ADD CONSTRAINT "chk_journal_mood_score" CHECK ("mood_score" IS NULL OR "mood_score" BETWEEN 1 AND 5);

ALTER TABLE "media_assets"
  ADD CONSTRAINT "chk_media_size_bounds" CHECK ("size_bytes" > 0 AND "size_bytes" <= 10485760);

ALTER TABLE "mood_logs"
  ADD CONSTRAINT "chk_mood_score" CHECK ("score" BETWEEN 1 AND 5),
  ADD CONSTRAINT "chk_mood_energy" CHECK ("energy" IS NULL OR "energy" BETWEEN 1 AND 5),
  ADD CONSTRAINT "chk_mood_stress" CHECK ("stress" IS NULL OR "stress" BETWEEN 1 AND 5);

ALTER TABLE "fitness_workouts"
  ADD CONSTRAINT "chk_workout_duration" CHECK ("duration_minutes" BETWEEN 1 AND 1440),
  ADD CONSTRAINT "chk_workout_distance" CHECK ("distance_meters" IS NULL OR "distance_meters" >= 0),
  ADD CONSTRAINT "chk_workout_calories" CHECK ("calories_kcal" IS NULL OR "calories_kcal" >= 0),
  ADD CONSTRAINT "chk_workout_hr" CHECK ("avg_heart_rate" IS NULL OR "avg_heart_rate" BETWEEN 30 AND 240),
  ADD CONSTRAINT "chk_workout_rpe" CHECK ("rpe" IS NULL OR "rpe" BETWEEN 1 AND 10);

ALTER TABLE "body_weight_logs"
  ADD CONSTRAINT "chk_weight_grams_bounds" CHECK ("weight_grams" BETWEEN 10000 AND 500000),
  ADD CONSTRAINT "chk_body_fat_pct" CHECK ("body_fat_pct" IS NULL OR "body_fat_pct" BETWEEN 2 AND 70);

ALTER TABLE "wellness_daily_metrics"
  ADD CONSTRAINT "chk_sleep_minutes" CHECK ("sleep_minutes" IS NULL OR "sleep_minutes" BETWEEN 0 AND 1440),
  ADD CONSTRAINT "chk_sleep_quality" CHECK ("sleep_quality" IS NULL OR "sleep_quality" BETWEEN 1 AND 5),
  ADD CONSTRAINT "chk_water_ml" CHECK ("water_ml" IS NULL OR "water_ml" >= 0),
  ADD CONSTRAINT "chk_steps" CHECK ("steps" IS NULL OR "steps" >= 0),
  ADD CONSTRAINT "chk_resting_hr" CHECK ("resting_hr" IS NULL OR "resting_hr" BETWEEN 30 AND 200);

ALTER TABLE "finance_transactions"
  ADD CONSTRAINT "chk_finance_direction" CHECK ("direction" IN (-1, 1)),
  ADD CONSTRAINT "chk_finance_amount_pos" CHECK ("amount_minor" > 0),
  ADD CONSTRAINT "chk_finance_transfer_shape" CHECK (
    ("tx_type" = 'TRANSFER' AND "transfer_group_id" IS NOT NULL AND "category_id" IS NULL)
    OR ("tx_type" <> 'TRANSFER' AND "transfer_group_id" IS NULL)
  ),
  ADD CONSTRAINT "chk_finance_direction_type" CHECK (
    ("tx_type" = 'INCOME' AND "direction" = 1)
    OR ("tx_type" = 'EXPENSE' AND "direction" = -1)
    OR "tx_type" = 'TRANSFER'
  );

ALTER TABLE "finance_budgets"
  ADD CONSTRAINT "chk_budget_year" CHECK ("year" BETWEEN 2000 AND 2100),
  ADD CONSTRAINT "chk_budget_month" CHECK ("month" BETWEEN 1 AND 12),
  ADD CONSTRAINT "chk_budget_limit_pos" CHECK ("limit_minor" > 0);

ALTER TABLE "learning_items"
  ADD CONSTRAINT "chk_learning_progress_cur" CHECK ("progress_current" >= 0),
  ADD CONSTRAINT "chk_learning_progress_tot" CHECK ("progress_total" IS NULL OR "progress_total" > 0),
  ADD CONSTRAINT "chk_learning_dates" CHECK ("finished_date" IS NULL OR "started_date" IS NULL OR "finished_date" >= "started_date"),
  ADD CONSTRAINT "chk_learning_rating" CHECK ("rating" IS NULL OR "rating" BETWEEN 1 AND 5);

ALTER TABLE "learning_sessions"
  ADD CONSTRAINT "chk_learning_session_dur" CHECK ("duration_minutes" BETWEEN 1 AND 1440),
  ADD CONSTRAINT "chk_learning_session_delta" CHECK ("progress_delta" IS NULL OR "progress_delta" >= 0),
  ADD CONSTRAINT "chk_learning_session_focus" CHECK ("focus_rating" IS NULL OR "focus_rating" BETWEEN 1 AND 5);

ALTER TABLE "wrapped_snapshots"
  ADD CONSTRAINT "chk_wrapped_year" CHECK ("year" BETWEEN 2000 AND 2100);

ALTER TABLE "public_share_links"
  ADD CONSTRAINT "chk_share_view_count_nonneg" CHECK ("view_count" >= 0);
