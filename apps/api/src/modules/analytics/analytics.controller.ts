import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { addDays, computeYearProgress, getAllDatesInYear, getTodayInTimezone, isoWeekday } from '@life-tracker/shared-types';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { dbDateToLocalString, localStringToDbDate } from '../../common/pagination';
import { parseYearQuery } from '../../common/query-validators';
import { PrismaService } from '../../database/prisma.service';
import { computeCurrencySummaries } from '../finance/finance-ledger.calculator';
import { computeRollingWeightAverage } from '../fitness/weight-rolling.calculator';
import {
  getEffectiveSchedule,
  isDueOnDate,
  isPausedOnDate,
  type HabitPausePeriod,
  type HabitScheduleRule,
} from '../habits/habit-streak.calculator';

@ApiTags('analytics')
@Controller('analytics')
@UseGuards(AuthGuard)
export class AnalyticsController {
  constructor(private readonly prisma: PrismaService) {}

  private yearBounds(yearParam: string | undefined, tz: string) {
    const todayLocal = getTodayInTimezone(tz);
    const year = parseYearQuery(yearParam, Number(todayLocal.slice(0, 4)));
    return {
      year,
      todayLocal,
      start: localStringToDbDate(`${year}-01-01`),
      end: localStringToDbDate(`${year}-12-31`),
    };
  }

  @Get('overview')
  async overview(@CurrentUser() user: AuthenticatedUser, @Query('year') yearParam?: string) {
    const { year, todayLocal, start, end } = this.yearBounds(yearParam, user.timezone);
    const [habitCompletions, journalCount, moodCount, workoutCount, learningSessions] = await Promise.all([
      this.prisma.habitLog.count({ where: { userId: user.id, status: 'COMPLETED', logDate: { gte: start, lte: end } } }),
      this.prisma.journalEntry.count({ where: { userId: user.id, entryDate: { gte: start, lte: end } } }),
      this.prisma.moodLog.count({ where: { userId: user.id, entryDate: { gte: start, lte: end } } }),
      this.prisma.fitnessWorkout.count({ where: { userId: user.id, workoutDate: { gte: start, lte: end } } }),
      this.prisma.learningSession.findMany({ where: { userId: user.id, sessionDate: { gte: start, lte: end } } }),
    ]);
    const learningMinutes = learningSessions.reduce((s, x) => s + x.durationMinutes, 0);
    return {
      year,
      yearProgress: computeYearProgress(year, todayLocal),
      habitCompletions,
      journalEntries: journalCount,
      moodLogs: moodCount,
      workouts: workoutCount,
      learningHours: Math.round((learningMinutes / 60) * 10) / 10,
      sampleNote: 'All totals reflect actual logged records only.',
    };
  }

  @Get('habits')
  async habits(@CurrentUser() user: AuthenticatedUser, @Query('year') yearParam?: string) {
    const { year, todayLocal, start, end } = this.yearBounds(yearParam, user.timezone);
    const [habits, logs] = await Promise.all([
      this.prisma.habit.findMany({
        where: {
          userId: user.id,
          startDate: { lte: end },
          OR: [{ endDate: null }, { endDate: { gte: start } }],
        },
        include: { schedules: true, statusPeriods: true },
      }),
      this.prisma.habitLog.findMany({
        where: { userId: user.id, logDate: { gte: start, lte: end } },
        select: { habitId: true, logDate: true, status: true },
      }),
    ]);

    const logStatus = new Map<string, string>();
    for (const l of logs) {
      logStatus.set(`${l.habitId}:${dbDateToLocalString(l.logDate)}`, l.status);
    }

    const byWeekday = [1, 2, 3, 4, 5, 6, 7].map((day) => ({ weekday: day, completed: 0, total: 0 }));
    const yearDates = getAllDatesInYear(year).filter((d) => d <= todayLocal);
    for (const h of habits) {
      const startStr = dbDateToLocalString(h.startDate);
      const rawEnd = h.endDate ? dbDateToLocalString(h.endDate) : null;
      const archivedStr =
        h.status === 'ARCHIVED' && h.archivedAt
          ? (h.archivedAt.toISOString().slice(0, 10) as `${number}-${string}-${string}`)
          : null;
      const endStr =
        rawEnd && archivedStr ? (rawEnd < archivedStr ? rawEnd : archivedStr) : rawEnd ?? archivedStr;
      const rules: HabitScheduleRule[] = h.schedules.map((s) => ({
        effectiveFrom: dbDateToLocalString(s.effectiveFrom),
        scheduleKind: s.scheduleKind,
        weekdaysMask: s.weekdaysMask,
        timesPerWeek: s.timesPerWeek,
        intervalDays: s.intervalDays,
        intervalAnchorDate: s.intervalAnchorDate ? dbDateToLocalString(s.intervalAnchorDate) : null,
        targetValueOverride: s.targetValueOverride ? s.targetValueOverride.toNumber() : null,
      }));
      const pauses: HabitPausePeriod[] = h.statusPeriods
        .filter((p) => p.status === 'PAUSED' || p.status === 'ARCHIVED')
        .map((p) => ({
          startDate: dbDateToLocalString(p.startDate),
          endDate: p.endDate ? dbDateToLocalString(p.endDate) : null,
          status: p.status as 'PAUSED' | 'ARCHIVED',
        }));
      for (const d of yearDates) {
        const eff = getEffectiveSchedule(rules, d);
        if (!eff || eff.scheduleKind === 'WEEKLY_COUNT') continue;
        if (!isDueOnDate(startStr, endStr, rules, pauses, d)) continue;
        const status = logStatus.get(`${h.id}:${d}`);
        if (status === 'SKIPPED') continue;
        if (!status && d === todayLocal) continue;
        const wd = isoWeekday(d);
        const bucket = byWeekday[wd - 1]!;
        bucket.total++;
        if (status === 'COMPLETED') bucket.completed++;
      }
    }

    return {
      year,
      sampleSize: logs.length,
      weekdayConsistency: byWeekday.map((b) => ({
        weekday: b.weekday,
        completed: b.completed,
        total: b.total,
        ratePct: b.total ? Math.round((b.completed / b.total) * 100) : null,
      })),
    };
  }

  @Get('goals')
  async goals(@CurrentUser() user: AuthenticatedUser, @Query('year') yearParam?: string) {
    const { year } = this.yearBounds(yearParam, user.timezone);
    const rows = await this.prisma.goal.findMany({ where: { userId: user.id, trackingYear: year } });
    const byStatus: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    for (const g of rows) {
      byStatus[g.status] = (byStatus[g.status] ?? 0) + 1;
      byCategory[g.category] = (byCategory[g.category] ?? 0) + 1;
    }
    return { year, sampleSize: rows.length, byStatus, byCategory };
  }

  @Get('wellness')
  async wellness(@CurrentUser() user: AuthenticatedUser, @Query('year') yearParam?: string) {
    const { year, start, end } = this.yearBounds(yearParam, user.timezone);
    const weightWindowStart = `${year}-01-01` as `${number}-${string}-${string}`;
    const weightQueryStart = localStringToDbDate(addDays(weightWindowStart, -6));
    const [moods, workouts, weights] = await Promise.all([
      this.prisma.moodLog.findMany({ where: { userId: user.id, entryDate: { gte: start, lte: end } } }),
      this.prisma.fitnessWorkout.findMany({ where: { userId: user.id, workoutDate: { gte: start, lte: end } } }),
      this.prisma.bodyWeightLog.findMany({
        where: { userId: user.id, logDate: { gte: weightQueryStart, lte: end } },
        orderBy: [{ logDate: 'asc' }, { loggedAt: 'asc' }],
      }),
    ]);
    const avgMood = moods.length ? Math.round((moods.reduce((s, m) => s + m.score, 0) / moods.length) * 100) / 100 : null;
    const totalWorkoutMin = workouts.reduce((s, w) => s + w.durationMinutes, 0);
    const weightSeries = computeRollingWeightAverage(
      weights.map((w) => ({ logDate: dbDateToLocalString(w.logDate), weightGrams: w.weightGrams })),
    ).filter((p) => p.logDate >= weightWindowStart);
    return {
      year,
      mood: { sampleSize: moods.length, averageScore: avgMood },
      fitness: { sampleSize: workouts.length, totalDurationMinutes: totalWorkoutMin },
      weight: {
        sampleSize: weightSeries.length,
        series: weightSeries,
      },
      disclaimer: 'Observational patterns, not causation.',
    };
  }

  @Get('finance')
  async finance(@CurrentUser() user: AuthenticatedUser, @Query('year') yearParam?: string) {
    const { year, start, end } = this.yearBounds(yearParam, user.timezone);
    const txs = await this.prisma.financeTransaction.findMany({
      where: { userId: user.id, txDate: { gte: start, lte: end } },
      select: { txType: true, direction: true, amountMinor: true, currency: true, categoryId: true },
    });
    return {
      year,
      sampleSize: txs.filter((t) => t.txType !== 'TRANSFER').length,
      currencies: computeCurrencySummaries(txs),
    };
  }

  @Get('learning')
  async learning(@CurrentUser() user: AuthenticatedUser, @Query('year') yearParam?: string) {
    const { year, start, end } = this.yearBounds(yearParam, user.timezone);
    const sessions = await this.prisma.learningSession.findMany({
      where: { userId: user.id, sessionDate: { gte: start, lte: end } },
    });
    const completed = await this.prisma.learningItem.count({
      where: { userId: user.id, status: 'COMPLETED', finishedDate: { gte: start, lte: end } },
    });
    return {
      year,
      sampleSize: sessions.length,
      totalMinutes: sessions.reduce((s, x) => s + x.durationMinutes, 0),
      completedItems: completed,
    };
  }

  @Get('monthly')
  async monthly(@CurrentUser() user: AuthenticatedUser, @Query('year') yearParam?: string) {
    const { year, todayLocal, start, end } = this.yearBounds(yearParam, user.timezone);
    const [habits, habitLogs, moods, journals, learning] = await Promise.all([
      this.prisma.habit.findMany({
        where: {
          userId: user.id,
          startDate: { lte: end },
          OR: [{ endDate: null }, { endDate: { gte: start } }],
        },
        include: { schedules: true, statusPeriods: true },
      }),
      this.prisma.habitLog.findMany({
        where: { userId: user.id, logDate: { gte: start, lte: end } },
        select: { habitId: true, logDate: true, status: true },
      }),
      this.prisma.moodLog.findMany({
        where: { userId: user.id, entryDate: { gte: start, lte: end } },
        select: { entryDate: true, score: true },
      }),
      this.prisma.journalEntry.findMany({
        where: { userId: user.id, entryDate: { gte: start, lte: end } },
        select: { entryDate: true },
      }),
      this.prisma.learningSession.findMany({
        where: { userId: user.id, sessionDate: { gte: start, lte: end } },
        select: { sessionDate: true, durationMinutes: true },
      }),
    ]);

    const months = Array.from({ length: 12 }, (_, idx) => ({
      month: idx + 1,
      habitsCompleted: 0,
      habitsDue: 0,
      moodSum: 0,
      moodCount: 0,
      journalEntries: 0,
      learningMinutes: 0,
    }));

    const logStatus = new Map<string, string>();
    for (const l of habitLogs) {
      logStatus.set(`${l.habitId}:${dbDateToLocalString(l.logDate)}`, l.status);
    }
    const yearDates = getAllDatesInYear(year).filter((d) => d <= todayLocal);
    for (const h of habits) {
      const startStr = dbDateToLocalString(h.startDate);
      const rawEnd = h.endDate ? dbDateToLocalString(h.endDate) : null;
      const archivedStr =
        h.status === 'ARCHIVED' && h.archivedAt
          ? (h.archivedAt.toISOString().slice(0, 10) as `${number}-${string}-${string}`)
          : null;
      const endStr =
        rawEnd && archivedStr ? (rawEnd < archivedStr ? rawEnd : archivedStr) : rawEnd ?? archivedStr;
      const rules: HabitScheduleRule[] = h.schedules.map((s) => ({
        effectiveFrom: dbDateToLocalString(s.effectiveFrom),
        scheduleKind: s.scheduleKind,
        weekdaysMask: s.weekdaysMask,
        timesPerWeek: s.timesPerWeek,
        intervalDays: s.intervalDays,
        intervalAnchorDate: s.intervalAnchorDate ? dbDateToLocalString(s.intervalAnchorDate) : null,
        targetValueOverride: s.targetValueOverride ? s.targetValueOverride.toNumber() : null,
      }));
      const pauses: HabitPausePeriod[] = h.statusPeriods
        .filter((p) => p.status === 'PAUSED' || p.status === 'ARCHIVED')
        .map((p) => ({
          startDate: dbDateToLocalString(p.startDate),
          endDate: p.endDate ? dbDateToLocalString(p.endDate) : null,
          status: p.status as 'PAUSED' | 'ARCHIVED',
        }));
      const weeklyBuckets = new Map<number, { activeDays: number; completed: number; target: number }>();
      for (const d of yearDates) {
        const eff = getEffectiveSchedule(rules, d);
        if (!eff) continue;
        if (eff.scheduleKind === 'WEEKLY_COUNT') {
          if (d < startStr || (endStr && d > endStr) || isPausedOnDate(pauses, d)) continue;
          const mIdx = Number(d.slice(5, 7)) - 1;
          const cur = weeklyBuckets.get(mIdx) ?? { activeDays: 0, completed: 0, target: eff.timesPerWeek ?? 1 };
          cur.activeDays++;
          cur.target = eff.timesPerWeek ?? cur.target;
          const status = logStatus.get(`${h.id}:${d}`);
          if (status === 'COMPLETED') cur.completed++;
          weeklyBuckets.set(mIdx, cur);
          continue;
        }
        if (!isDueOnDate(startStr, endStr, rules, pauses, d)) continue;
        const status = logStatus.get(`${h.id}:${d}`);
        if (status === 'SKIPPED') continue;
        if (!status && d === todayLocal) continue;
        const m = months[Number(d.slice(5, 7)) - 1]!;
        m.habitsDue++;
        if (status === 'COMPLETED') m.habitsCompleted++;
      }
      // Prorate WEEKLY_COUNT due counts by active days in each month rather than 7d/week.
      weeklyBuckets.forEach((wb, mIdx) => {
        const m = months[mIdx]!;
        const expected = Math.max(wb.completed, Math.ceil((wb.activeDays / 7) * wb.target));
        m.habitsDue += expected;
        m.habitsCompleted += wb.completed;
      });
    }
    for (const mo of moods) {
      const m = months[mo.entryDate.getUTCMonth()]!;
      m.moodSum += mo.score;
      m.moodCount++;
    }
    for (const j of journals) {
      months[j.entryDate.getUTCMonth()]!.journalEntries++;
    }
    for (const l of learning) {
      months[l.sessionDate.getUTCMonth()]!.learningMinutes += l.durationMinutes;
    }

    return {
      year,
      months: months.map((m) => ({
        month: m.month,
        habitsCompletionPct: m.habitsDue ? Math.round((m.habitsCompleted / m.habitsDue) * 100) : null,
        moodAvg: m.moodCount ? Math.round((m.moodSum / m.moodCount) * 10) / 10 : null,
        moodSampleSize: m.moodCount,
        journalEntries: m.journalEntries,
        learningHours: Math.round((m.learningMinutes / 60) * 10) / 10,
      })),
      disclaimer: 'Observational patterns, not causation.',
    };
  }
}
