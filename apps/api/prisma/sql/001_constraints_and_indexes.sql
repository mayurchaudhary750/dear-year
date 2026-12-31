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
