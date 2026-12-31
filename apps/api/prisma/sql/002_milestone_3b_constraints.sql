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
