import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  OPTIONAL_MODULES,
  computeYearProgress,
  diffDays,
  getAllDatesInYear,
  getTodayInTimezone,
  isValidLocalDate,
  resolveAnnualEventDate,
  type Feb29RecurrencePolicy,
} from '@life-tracker/shared-types';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { dbDateToLocalString, localStringToDbDate } from '../../common/pagination';
import { parseOptionalStringQuery, parseYearQuery } from '../../common/query-validators';
import { PrismaService } from '../../database/prisma.service';
import { computeGoalProgressPct } from '../goals/goal-progress.calculator';
import { HabitsService } from '../habits/habits.service';

@ApiTags('dashboard')
@Controller('dashboard')
@UseGuards(AuthGuard)
export class DashboardController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly habitsService: HabitsService,
  ) {}

  @Get()
  async getDashboard(
    @CurrentUser() user: AuthenticatedUser,
    @Query('year') yearParam?: unknown,
    @Query('date') dateParamRaw?: unknown,
  ) {
    const dateParam = parseOptionalStringQuery(dateParamRaw, 'date');
    const todayLocal =
      dateParam && isValidLocalDate(dateParam) ? dateParam : getTodayInTimezone(user.timezone);
    const pref = await this.prisma.userPreference.findUnique({ where: { userId: user.id } });
    const fallbackYear = pref?.activeTrackingYear || Number(todayLocal.slice(0, 4));
    const activeYear = parseYearQuery(yearParam, fallbackYear);
    const policy = (pref?.feb29RecurrencePolicy === 'MAR_01' ? 'MAR_01' : 'FEB_28') as Feb29RecurrencePolicy;

    const ty = await this.prisma.trackingYear.findUnique({
      where: { userId_year: { userId: user.id, year: activeYear } },
    });

    const [globalMods, yearMods] = await Promise.all([
      this.prisma.userModulePreference.findMany({ where: { userId: user.id, trackingYearId: null } }),
      ty
        ? this.prisma.userModulePreference.findMany({ where: { userId: user.id, trackingYearId: ty.id } })
        : Promise.resolve([]),
    ]);
    const enabled = new Set<string>(
      globalMods.length > 0
        ? globalMods.filter((m) => m.isEnabled).map((m) => m.moduleKey)
        : OPTIONAL_MODULES.filter((m) => m.defaultEnabled).map((m) => m.key),
    );
    for (const o of yearMods) {
      if (o.isEnabled) enabled.add(o.moduleKey);
      else enabled.delete(o.moduleKey);
    }

    const start = localStringToDbDate(`${activeYear}-01-01`);
    const end = localStringToDbDate(`${activeYear}-12-31`);

    const [
      dailyEntries,
      habitLogs,
      moodLogs,
      journalDates,
      recentMemories,
      habitsToday,
      activeGoals,
      activeGoalsCount,
      countdowns,
    ] = await Promise.all([
      this.prisma.dailyEntry.findMany({
        where: { userId: user.id, entryDate: { gte: start, lte: end } },
        select: { entryDate: true, highlight: true, intention: true, reflection: true, dayRating: true, checkedInAt: true },
      }),
      this.prisma.habitLog.findMany({
        where: { userId: user.id, logDate: { gte: start, lte: end } },
        select: { logDate: true, status: true },
      }),
      enabled.has('mood')
        ? this.prisma.moodLog.findMany({
            where: { userId: user.id, entryDate: { gte: start, lte: end } },
            select: { entryDate: true, score: true },
          })
        : Promise.resolve([]),
      enabled.has('journal')
        ? this.prisma.journalEntry.findMany({
            where: { userId: user.id, entryDate: { gte: start, lte: end } },
            select: { entryDate: true },
          })
        : Promise.resolve([]),
      enabled.has('journal')
        ? this.prisma.journalEntry.findMany({
            where: { userId: user.id, entryDate: { gte: start, lte: end } },
            select: {
              id: true,
              entryDate: true,
              entryType: true,
              title: true,
              bodyMarkdown: true,
              isFavorite: true,
              moodScore: true,
            },
            orderBy: [{ isFavorite: 'desc' }, { entryDate: 'desc' }],
            take: 3,
          })
        : Promise.resolve([]),
      enabled.has('habits')
        ? this.habitsService.list(user.id, user.timezone, { status: 'ACTIVE', date: todayLocal })
        : Promise.resolve([]),
      enabled.has('goals')
        ? this.prisma.goal.findMany({
            where: { userId: user.id, trackingYear: activeYear, status: { in: ['IN_PROGRESS', 'AT_RISK', 'NOT_STARTED'] } },
            include: { milestones: true, habitLinks: true },
            orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
            take: 3,
          })
        : Promise.resolve([]),
      enabled.has('goals')
        ? this.prisma.goal.count({
            where: { userId: user.id, trackingYear: activeYear, status: { in: ['IN_PROGRESS', 'AT_RISK', 'NOT_STARTED'] } },
          })
        : Promise.resolve(0),
      enabled.has('countdowns')
        ? this.prisma.countdownEvent.findMany({
            where: { userId: user.id, isPinned: true },
          })
        : Promise.resolve([]),
    ]);

    // Bound HABIT_LINKED completion counts to each goal's own [startDate, targetDate] window.
    const activeGoalsWithProgress = await Promise.all(
      activeGoals.map(async (g) => {
        const linkedHabits = await Promise.all(
          g.habitLinks.map(async (hl) => {
            const count = await this.prisma.habitLog.count({
              where: {
                userId: user.id,
                habitId: hl.habitId,
                status: 'COMPLETED',
                logDate: {
                  gte: g.startDate,
                  ...(g.targetDate ? { lte: g.targetDate } : {}),
                },
              },
            });
            return { completions: count, targetCompletions: hl.targetCompletions };
          }),
        );
        return {
          ...g,
          startDate: dbDateToLocalString(g.startDate),
          targetDate: g.targetDate ? dbDateToLocalString(g.targetDate) : null,
          progressPct: computeGoalProgressPct({
            progressMode: g.progressMode,
            startValue: g.startValue ? g.startValue.toNumber() : null,
            currentValue: g.currentValue ? g.currentValue.toNumber() : null,
            targetValue: g.targetValue ? g.targetValue.toNumber() : null,
            manualProgressPct: g.manualProgressPct,
            milestones: g.milestones.map((m) => ({ weight: m.weight, isCompleted: m.isCompleted })),
            linkedHabits,
          }),
        };
      }),
    );

    const loggedDates = new Set<string>();
    dailyEntries.forEach((d) => {
      if (d.checkedInAt || d.highlight || d.intention || d.reflection || d.dayRating != null) {
        loggedDates.add(dbDateToLocalString(d.entryDate));
      }
    });
    habitLogs.forEach((l) => loggedDates.add(dbDateToLocalString(l.logDate)));
    moodLogs.forEach((m) => loggedDates.add(dbDateToLocalString(m.entryDate)));
    journalDates.forEach((j) => loggedDates.add(dbDateToLocalString(j.entryDate)));

    const habitsCompletedByDate = new Map<string, number>();
    for (const l of habitLogs) {
      if (l.status === 'COMPLETED') {
        const k = dbDateToLocalString(l.logDate);
        habitsCompletedByDate.set(k, (habitsCompletedByDate.get(k) ?? 0) + 1);
      }
    }
    const moodAvgByDate = new Map<string, number>();
    const moodBuckets = new Map<string, { sum: number; count: number }>();
    for (const m of moodLogs) {
      const k = dbDateToLocalString(m.entryDate);
      const cur = moodBuckets.get(k) ?? { sum: 0, count: 0 };
      moodBuckets.set(k, { sum: cur.sum + m.score, count: cur.count + 1 });
    }
    moodBuckets.forEach((v, k) => moodAvgByDate.set(k, Math.round((v.sum / v.count) * 10) / 10));

    const journalCountByDate = new Map<string, number>();
    for (const j of journalDates) {
      const k = dbDateToLocalString(j.entryDate);
      journalCountByDate.set(k, (journalCountByDate.get(k) ?? 0) + 1);
    }

    const dates = getAllDatesInYear(activeYear);
    const heatmap = dates.map((date) => ({
      date,
      hasActivity: loggedDates.has(date),
      habitsCompleted: habitsCompletedByDate.get(date) ?? 0,
      moodAvg: moodAvgByDate.get(date) ?? null,
      journalCount: journalCountByDate.get(date) ?? 0,
    }));

    const todaysHabits = habitsToday.filter(
      (h) => h.startDate <= todayLocal && (!h.endDate || h.endDate >= todayLocal),
    );
    const upcomingHabits = habitsToday
      .filter((h) => h.startDate > todayLocal)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    return {
      todayLocal,
      activeYear,
      yearIntention: ty?.intention ?? null,
      yearProgress: computeYearProgress(activeYear, todayLocal),
      enabledModules: Array.from(enabled),
      daysLoggedCount: loggedDates.size,
      heatmap,
      todaysHabits,
      upcomingHabitsCount: upcomingHabits.length,
      nextHabitStartDate: upcomingHabits[0]?.startDate ?? null,
      activeGoals: activeGoalsWithProgress,
      activeGoalsCount,
      recentMemories: recentMemories.map((j) => ({
        id: j.id,
        entryDate: dbDateToLocalString(j.entryDate),
        entryType: j.entryType,
        title: j.title,
        excerpt: j.bodyMarkdown.slice(0, 180),
        isFavorite: j.isFavorite,
        moodScore: j.moodScore,
      })),
      pinnedCountdowns: countdowns
        .map((c) => {
          const base = dbDateToLocalString(c.targetDate);
          const eff = c.recurrence === 'ANNUAL' ? resolveAnnualEventDate(base, activeYear, policy) : base;
          return {
            id: c.id,
            title: c.title,
            category: c.category,
            targetDate: base,
            effectiveDate: eff,
            daysDelta: diffDays(todayLocal, eff),
          };
        })
        .sort((a, b) => {
          const aUp = a.daysDelta >= 0 ? 0 : 1;
          const bUp = b.daysDelta >= 0 ? 0 : 1;
          if (aUp !== bUp) return aUp - bUp;
          return aUp === 0 ? a.daysDelta - b.daysDelta : b.daysDelta - a.daysDelta;
        })
        .slice(0, 3),
    };
  }
}
