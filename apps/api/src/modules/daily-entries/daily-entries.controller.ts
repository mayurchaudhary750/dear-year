import { Body, Controller, Get, HttpStatus, Param, ParseIntPipe, Put, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  daysInMonth,
  formatLocalDate,
  getAllDatesInYear,
  isValidLocalDate,
  parseLocalDate,
  resolveAnnualEventDate,
  type Feb29RecurrencePolicy,
} from '@life-tracker/shared-types';
import { upsertDailyEntrySchema } from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { dbDateToLocalString, localStringToDbDate } from '../../common/pagination';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('calendar-daily')
@Controller()
@UseGuards(AuthGuard)
export class DailyEntriesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('calendar/:year')
  async getYearCalendar(@CurrentUser() user: AuthenticatedUser, @Param('year', ParseIntPipe) year: number) {
    if (year < 2000 || year > 2100) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Year out of supported range.');
    }
    const start = localStringToDbDate(`${year}-01-01`);
    const end = localStringToDbDate(`${year}-12-31`);

    const [dailyEntries, habitLogs] = await Promise.all([
      this.prisma.dailyEntry.findMany({
        where: { userId: user.id, entryDate: { gte: start, lte: end } },
      }),
      this.prisma.habitLog.groupBy({
        by: ['logDate', 'status'],
        where: { userId: user.id, logDate: { gte: start, lte: end } },
        _count: { _all: true },
      }),
    ]);

    const dailyMap = new Map(dailyEntries.map((d) => [dbDateToLocalString(d.entryDate), d]));
    const completedMap = new Map<string, number>();
    for (const row of habitLogs) {
      if (row.status === 'COMPLETED') {
        const key = dbDateToLocalString(row.logDate);
        completedMap.set(key, (completedMap.get(key) ?? 0) + row._count._all);
      }
    }

    const dates = getAllDatesInYear(year);
    return {
      year,
      totalDays: dates.length,
      days: dates.map((date) => {
        const entry = dailyMap.get(date);
        return {
          date,
          hasCheckIn: Boolean(
            entry?.checkedInAt ||
              entry?.highlight ||
              entry?.intention ||
              entry?.reflection ||
              entry?.dayRating != null,
          ),
          dayRating: entry?.dayRating ?? null,
          habitsCompleted: completedMap.get(date) ?? 0,
        };
      }),
    };
  }

  @Get('calendar/:year/:month')
  async getMonthCalendar(
    @CurrentUser() user: AuthenticatedUser,
    @Param('year', ParseIntPipe) year: number,
    @Param('month', ParseIntPipe) month: number,
  ) {
    if (year < 2000 || year > 2100 || month < 1 || month > 12) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Invalid year or month.');
    }
    const total = daysInMonth(year, month);
    const start = localStringToDbDate(formatLocalDate(year, month, 1));
    const end = localStringToDbDate(formatLocalDate(year, month, total));
    const entries = await this.prisma.dailyEntry.findMany({
      where: { userId: user.id, entryDate: { gte: start, lte: end } },
      orderBy: { entryDate: 'asc' },
    });
    return {
      year,
      month,
      daysInMonth: total,
      entries: entries.map((e) => ({ ...e, entryDate: dbDateToLocalString(e.entryDate) })),
    };
  }

  @Get('days/:date')
  async getDay(@CurrentUser() user: AuthenticatedUser, @Param('date') date: string) {
    if (!isValidLocalDate(date)) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Invalid YYYY-MM-DD calendar date.');
    }
    const dbDate = localStringToDbDate(date);
    const { year: targetYear } = parseLocalDate(date);
    const [
      dailyEntry,
      habitLogs,
      moodLogs,
      journalEntries,
      workouts,
      weightLogs,
      wellnessMetrics,
      financeTransactions,
      learningSessions,
      allCountdowns,
      pref,
    ] = await Promise.all([
      this.prisma.dailyEntry.findUnique({
        where: { userId_entryDate: { userId: user.id, entryDate: dbDate } },
      }),
      this.prisma.habitLog.findMany({
        where: { userId: user.id, logDate: dbDate },
        include: { habit: { select: { id: true, title: true, habitType: true, targetValue: true, targetUnit: true } } },
      }),
      this.prisma.moodLog.findMany({ where: { userId: user.id, entryDate: dbDate }, orderBy: { loggedAt: 'asc' } }),
      this.prisma.journalEntry.findMany({ where: { userId: user.id, entryDate: dbDate }, orderBy: { createdAt: 'asc' } }),
      this.prisma.fitnessWorkout.findMany({ where: { userId: user.id, workoutDate: dbDate } }),
      this.prisma.bodyWeightLog.findMany({ where: { userId: user.id, logDate: dbDate } }),
      this.prisma.wellnessDailyMetric.findUnique({
        where: { userId_metricDate: { userId: user.id, metricDate: dbDate } },
      }),
      this.prisma.financeTransaction.findMany({
        where: { userId: user.id, txDate: dbDate },
        include: {
          account: { select: { id: true, name: true, currency: true } },
          category: { select: { id: true, name: true } },
        },
      }),
      this.prisma.learningSession.findMany({ where: { userId: user.id, sessionDate: dbDate } }),
      this.prisma.countdownEvent.findMany({
        where: {
          userId: user.id,
          OR: [{ targetDate: dbDate }, { recurrence: 'ANNUAL' }],
        },
      }),
      this.prisma.userPreference.findUnique({
        where: { userId: user.id },
        select: { feb29RecurrencePolicy: true },
      }),
    ]);

    const policy = (pref?.feb29RecurrencePolicy === 'MAR_01' ? 'MAR_01' : 'FEB_28') as Feb29RecurrencePolicy;
    const countdowns = allCountdowns.filter((c) => {
      const base = dbDateToLocalString(c.targetDate);
      if (base === date) return true;
      return c.recurrence === 'ANNUAL' && resolveAnnualEventDate(base, targetYear, policy) === date;
    });

    return {
      date,
      dailyEntry: dailyEntry ? { ...dailyEntry, entryDate: dbDateToLocalString(dailyEntry.entryDate) } : null,
      habitLogs: habitLogs.map((l) => ({ ...l, logDate: dbDateToLocalString(l.logDate) })),
      moodLogs: moodLogs.map((m) => ({ ...m, entryDate: dbDateToLocalString(m.entryDate) })),
      journalEntries: journalEntries.map((j) => ({ ...j, entryDate: dbDateToLocalString(j.entryDate) })),
      workouts: workouts.map((w) => ({ ...w, workoutDate: dbDateToLocalString(w.workoutDate) })),
      weightLogs: weightLogs.map((w) => ({ ...w, logDate: dbDateToLocalString(w.logDate) })),
      wellnessMetrics: wellnessMetrics ? { ...wellnessMetrics, metricDate: dbDateToLocalString(wellnessMetrics.metricDate) } : null,
      financeTransactions: financeTransactions.map((t) => ({
        ...t,
        txDate: dbDateToLocalString(t.txDate),
        amountMinor: t.amountMinor.toString(),
      })),
      learningSessions: learningSessions.map((s) => ({ ...s, sessionDate: dbDateToLocalString(s.sessionDate) })),
      countdowns: countdowns.map((c) => ({ ...c, targetDate: dbDateToLocalString(c.targetDate) })),
    };
  }

  @Put('days/:date')
  async upsertDay(
    @CurrentUser() user: AuthenticatedUser,
    @Param('date') date: string,
    @Body(new ZodValidationPipe(upsertDailyEntrySchema)) body: z.infer<typeof upsertDailyEntrySchema>,
  ) {
    if (!isValidLocalDate(date)) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Invalid YYYY-MM-DD calendar date.');
    }
    const { year } = parseLocalDate(date);
    const trackingYear = await this.prisma.trackingYear.findUnique({
      where: { userId_year: { userId: user.id, year } },
    });
    if (trackingYear?.status === 'ARCHIVED') {
      throw new ApiException('YEAR_ARCHIVED', HttpStatus.CONFLICT, `Tracking year ${year} is archived.`);
    }

    const dbDate = localStringToDbDate(date);
    const row = await this.prisma.dailyEntry.upsert({
      where: { userId_entryDate: { userId: user.id, entryDate: dbDate } },
      create: {
        userId: user.id,
        entryDate: dbDate,
        entryYear: year,
        highlight: body.highlight ?? null,
        intention: body.intention ?? null,
        reflection: body.reflection ?? null,
        dayRating: body.dayRating ?? null,
        checkedInAt: body.markCheckedIn ? new Date() : null,
      },
      update: {
        ...(body.highlight !== undefined ? { highlight: body.highlight } : {}),
        ...(body.intention !== undefined ? { intention: body.intention } : {}),
        ...(body.reflection !== undefined ? { reflection: body.reflection } : {}),
        ...(body.dayRating !== undefined ? { dayRating: body.dayRating } : {}),
        ...(body.markCheckedIn ? { checkedInAt: new Date() } : {}),
      },
    });
    return { ...row, entryDate: dbDateToLocalString(row.entryDate) };
  }
}
