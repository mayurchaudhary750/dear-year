import { HttpStatus, Injectable } from '@nestjs/common';
import { addDays, getTodayInTimezone, isValidLocalDate, type LocalDateString } from '@life-tracker/shared-types';
import {
  bulkHabitLogsSchema,
  createHabitSchema,
  habitScheduleInputSchema,
  pauseHabitSchema,
  updateHabitSchema,
  upsertHabitLogSchema,
} from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { dbDateToLocalString, localStringToDbDate } from '../../common/pagination';
import { assertYearWritable, parseEnumQuery, parseOptionalStringQuery } from '../../common/query-validators';
import { PrismaService } from '../../database/prisma.service';
import {
  computeHabitStats,
  getEffectiveSchedule,
  isDueOnDate,
  type HabitScheduleRule,
} from './habit-streak.calculator';

@Injectable()
export class HabitsService {
  constructor(private readonly prisma: PrismaService) {}

  private toScheduleRule(s: {
    effectiveFrom: Date;
    scheduleKind: 'DAILY' | 'WEEKDAYS' | 'WEEKLY_COUNT' | 'INTERVAL';
    weekdaysMask: number | null;
    timesPerWeek: number | null;
    intervalDays: number | null;
    intervalAnchorDate: Date | null;
    targetValueOverride: { toNumber: () => number } | null;
  }): HabitScheduleRule {
    return {
      effectiveFrom: dbDateToLocalString(s.effectiveFrom),
      scheduleKind: s.scheduleKind,
      weekdaysMask: s.weekdaysMask,
      timesPerWeek: s.timesPerWeek,
      intervalDays: s.intervalDays,
      intervalAnchorDate: s.intervalAnchorDate ? dbDateToLocalString(s.intervalAnchorDate) : null,
      targetValueOverride: s.targetValueOverride ? s.targetValueOverride.toNumber() : null,
    };
  }

  private async ensureOwnedHabit(userId: string, habitId: string) {
    const habit = await this.prisma.habit.findFirst({
      where: { id: habitId, userId },
      include: {
        schedules: { orderBy: { effectiveFrom: 'asc' } },
        statusPeriods: { orderBy: { startDate: 'asc' } },
      },
    });
    if (!habit) {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Habit not found.');
    }
    return habit;
  }

  async list(userId: string, timezone: string, query: { status?: unknown; date?: unknown }) {
    const status = parseEnumQuery(query.status, ['ACTIVE', 'PAUSED', 'ARCHIVED'] as const, 'status');
    const dateRaw = parseOptionalStringQuery(query.date, 'date');
    const targetDate =
      dateRaw && isValidLocalDate(dateRaw) ? dateRaw : getTodayInTimezone(timezone);
    const dbDate = localStringToDbDate(targetDate);

    const habits = await this.prisma.habit.findMany({
      where: {
        userId,
        ...(status ? { status } : {}),
      },
      include: {
        schedules: { orderBy: { effectiveFrom: 'asc' } },
        statusPeriods: true,
        logs: { where: { logDate: dbDate } },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    return habits.map((h) => {
      const rules = h.schedules.map((s) => this.toScheduleRule(s));
      const periods = h.statusPeriods.map((p) => ({
        startDate: dbDateToLocalString(p.startDate),
        endDate: p.endDate ? dbDateToLocalString(p.endDate) : null,
        status: p.status === 'ARCHIVED' ? ('ARCHIVED' as const) : ('PAUSED' as const),
      }));
      const effective = getEffectiveSchedule(rules, targetDate);
      const isDue = isDueOnDate(
        dbDateToLocalString(h.startDate),
        h.endDate ? dbDateToLocalString(h.endDate) : null,
        rules,
        periods,
        targetDate,
      );
      const log = h.logs[0];
      return {
        ...h,
        startDate: dbDateToLocalString(h.startDate),
        endDate: h.endDate ? dbDateToLocalString(h.endDate) : null,
        effectiveSchedule: effective,
        isDueOnDate: isDue,
        logOnDate: log ? { ...log, logDate: dbDateToLocalString(log.logDate) } : null,
      };
    });
  }

  async create(userId: string, body: z.infer<typeof createHabitSchema>) {
    await assertYearWritable(this.prisma, userId, Number(body.startDate.slice(0, 4)));
    const startDb = localStringToDbDate(body.startDate);
    return this.prisma.$transaction(async (tx) => {
      const habit = await tx.habit.create({
        data: {
          userId,
          title: body.title,
          description: body.description ?? null,
          category: body.category,
          habitType: body.habitType,
          polarity: body.polarity,
          targetValue: body.targetValue ?? null,
          targetUnit: body.targetUnit ?? null,
          colorToken: body.colorToken,
          icon: body.icon,
          startDate: startDb,
          endDate: body.endDate ? localStringToDbDate(body.endDate) : null,
          reminderLocalTime: body.reminderLocalTime ?? null,
          isPinned: body.isPinned,
        },
      });
      const schedule = await tx.habitSchedule.create({
        data: {
          habitId: habit.id,
          userId,
          effectiveFrom: startDb,
          scheduleKind: body.scheduleKind,
          weekdaysMask: body.weekdaysMask ?? null,
          timesPerWeek: body.timesPerWeek ?? null,
          intervalDays: body.intervalDays ?? null,
          intervalAnchorDate: body.intervalAnchorDate
            ? localStringToDbDate(body.intervalAnchorDate)
            : body.scheduleKind === 'INTERVAL'
              ? startDb
              : null,
        },
      });
      return {
        ...habit,
        startDate: dbDateToLocalString(habit.startDate),
        endDate: habit.endDate ? dbDateToLocalString(habit.endDate) : null,
        schedules: [
          {
            ...schedule,
            effectiveFrom: dbDateToLocalString(schedule.effectiveFrom),
            intervalAnchorDate: schedule.intervalAnchorDate ? dbDateToLocalString(schedule.intervalAnchorDate) : null,
          },
        ],
      };
    });
  }

  async getOne(userId: string, habitId: string, timezone: string) {
    const habit = await this.ensureOwnedHabit(userId, habitId);
    const todayLocal = getTodayInTimezone(timezone);
    const year = Number(todayLocal.slice(0, 4));
    const stats = await this.getStats(userId, habitId, year, timezone);
    return {
      ...habit,
      startDate: dbDateToLocalString(habit.startDate),
      endDate: habit.endDate ? dbDateToLocalString(habit.endDate) : null,
      schedules: habit.schedules.map((s) => this.toScheduleRule(s)),
      statusPeriods: habit.statusPeriods.map((p) => ({
        ...p,
        startDate: dbDateToLocalString(p.startDate),
        endDate: p.endDate ? dbDateToLocalString(p.endDate) : null,
      })),
      stats,
    };
  }

  async update(userId: string, habitId: string, body: z.infer<typeof updateHabitSchema>) {
    const habit = await this.ensureOwnedHabit(userId, habitId);
    const oldStartStr = dbDateToLocalString(habit.startDate);
    const effectiveStartStr = body.startDate ?? oldStartStr;
    const effectiveEndStr =
      body.endDate !== undefined
        ? body.endDate
        : habit.endDate
          ? dbDateToLocalString(habit.endDate)
          : null;

    if (body.startDate !== undefined) {
      await assertYearWritable(this.prisma, userId, Number(body.startDate.slice(0, 4)));
      if (body.startDate > oldStartStr) {
        const earliestLog = await this.prisma.habitLog.findFirst({
          where: { habitId, userId, logDate: { lt: localStringToDbDate(body.startDate) } },
          select: { logDate: true },
          orderBy: { logDate: 'asc' },
        });
        if (earliestLog) {
          throw new ApiException(
            'VALIDATION_ERROR',
            HttpStatus.UNPROCESSABLE_ENTITY,
            `startDate cannot be after existing log on ${dbDateToLocalString(earliestLog.logDate)}.`,
          );
        }
      }
    }
    if (effectiveEndStr && effectiveEndStr < effectiveStartStr) {
      throw new ApiException(
        'VALIDATION_ERROR',
        HttpStatus.UNPROCESSABLE_ENTITY,
        `endDate must be on or after habit startDate (${effectiveStartStr}).`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.habit.update({
        where: { id: habitId },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.category !== undefined ? { category: body.category } : {}),
          ...(body.colorToken !== undefined ? { colorToken: body.colorToken } : {}),
          ...(body.icon !== undefined ? { icon: body.icon } : {}),
          ...(body.startDate !== undefined ? { startDate: localStringToDbDate(body.startDate) } : {}),
          ...(body.endDate !== undefined ? { endDate: body.endDate ? localStringToDbDate(body.endDate) : null } : {}),
          ...(body.reminderLocalTime !== undefined ? { reminderLocalTime: body.reminderLocalTime } : {}),
          ...(body.isPinned !== undefined ? { isPinned: body.isPinned } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
        },
      });
      // Keep the initial schedule version anchored to the habit's startDate when startDate moves earlier or forward.
      if (body.startDate !== undefined && habit.schedules.length > 0) {
        const firstSched = habit.schedules[0]!;
        const collides = habit.schedules.some(
          (s, idx) => idx > 0 && dbDateToLocalString(s.effectiveFrom) === body.startDate,
        );
        if (dbDateToLocalString(firstSched.effectiveFrom) === oldStartStr && !collides) {
          await tx.habitSchedule.update({
            where: { id: firstSched.id },
            data: { effectiveFrom: localStringToDbDate(body.startDate) },
          });
        }
      }
      return row;
    });
    return {
      ...updated,
      startDate: dbDateToLocalString(updated.startDate),
      endDate: updated.endDate ? dbDateToLocalString(updated.endDate) : null,
    };
  }

  async remove(userId: string, habitId: string, permanent: boolean) {
    await this.ensureOwnedHabit(userId, habitId);
    if (permanent) {
      await this.prisma.habit.delete({ where: { id: habitId } });
      return { deleted: true, permanent: true };
    }
    await this.prisma.habit.update({
      where: { id: habitId },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });
    return { archived: true };
  }

  async addScheduleVersion(userId: string, habitId: string, body: z.infer<typeof habitScheduleInputSchema>) {
    const habit = await this.ensureOwnedHabit(userId, habitId);
    const startStr = dbDateToLocalString(habit.startDate);
    if (body.effectiveFrom < startStr) {
      throw new ApiException(
        'VALIDATION_ERROR',
        HttpStatus.UNPROCESSABLE_ENTITY,
        `effectiveFrom must be on or after habit startDate (${startStr}).`,
      );
    }
    const effDb = localStringToDbDate(body.effectiveFrom);
    const created = await this.prisma.habitSchedule.upsert({
      where: { habitId_effectiveFrom: { habitId, effectiveFrom: effDb } },
      create: {
        habitId,
        userId,
        effectiveFrom: effDb,
        scheduleKind: body.scheduleKind,
        weekdaysMask: body.weekdaysMask ?? null,
        timesPerWeek: body.timesPerWeek ?? null,
        intervalDays: body.intervalDays ?? null,
        intervalAnchorDate: body.intervalAnchorDate ? localStringToDbDate(body.intervalAnchorDate) : null,
        targetValueOverride: body.targetValueOverride ?? null,
      },
      update: {
        scheduleKind: body.scheduleKind,
        weekdaysMask: body.weekdaysMask ?? null,
        timesPerWeek: body.timesPerWeek ?? null,
        intervalDays: body.intervalDays ?? null,
        intervalAnchorDate: body.intervalAnchorDate ? localStringToDbDate(body.intervalAnchorDate) : null,
        targetValueOverride: body.targetValueOverride ?? null,
      },
    });
    return { ...created, effectiveFrom: dbDateToLocalString(created.effectiveFrom) };
  }

  async pause(
    userId: string,
    habitId: string,
    body: z.infer<typeof pauseHabitSchema>,
    timezone: string,
  ) {
    await assertYearWritable(this.prisma, userId, Number(body.startDate.slice(0, 4)));
    const habit = await this.ensureOwnedHabit(userId, habitId);
    if (habit.status === 'ARCHIVED') {
      throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Cannot pause an archived habit.');
    }
    const todayLocal = getTodayInTimezone(timezone);
    const coversToday = body.startDate <= todayLocal && (!body.endDate || body.endDate >= todayLocal);
    return this.prisma.$transaction(async (tx) => {
      const period = await tx.habitStatusPeriod.create({
        data: {
          habitId,
          userId,
          status: 'PAUSED',
          startDate: localStringToDbDate(body.startDate),
          endDate: body.endDate ? localStringToDbDate(body.endDate) : null,
          reason: body.reason ?? null,
        },
      });
      if (coversToday) {
        await tx.habit.update({ where: { id: habitId }, data: { status: 'PAUSED' } });
      }
      return {
        ...period,
        startDate: dbDateToLocalString(period.startDate),
        endDate: period.endDate ? dbDateToLocalString(period.endDate) : null,
      };
    });
  }

  async resume(userId: string, habitId: string, resumeDate: string) {
    const habit = await this.ensureOwnedHabit(userId, habitId);
    if (habit.status === 'ARCHIVED') {
      throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Cannot resume an archived habit.');
    }
    if (!isValidLocalDate(resumeDate)) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Invalid resumeDate.');
    }
    const dbDate = localStringToDbDate(resumeDate);
    // Resume date is active again, so pauses spanning resumeDate end the day BEFORE resumeDate.
    const prevDbDate = localStringToDbDate(addDays(resumeDate as LocalDateString, -1));
    await this.prisma.$transaction([
      // Remove pauses that start on or after resumeDate (no days remain paused before resumeDate).
      this.prisma.habitStatusPeriod.deleteMany({
        where: {
          habitId,
          userId,
          status: 'PAUSED',
          startDate: { gte: dbDate },
          OR: [{ endDate: null }, { endDate: { gte: dbDate } }],
        },
      }),
      // Truncate pauses (open-ended or finite) that started strictly before resumeDate and cover resumeDate.
      this.prisma.habitStatusPeriod.updateMany({
        where: {
          habitId,
          userId,
          status: 'PAUSED',
          startDate: { lt: dbDate },
          OR: [{ endDate: null }, { endDate: { gte: dbDate } }],
        },
        data: { endDate: prevDbDate },
      }),
      this.prisma.habit.updateMany({
        where: { id: habitId, userId, status: { not: 'ARCHIVED' } },
        data: { status: 'ACTIVE' },
      }),
    ]);
    return { resumed: true, resumeDate };
  }

  async upsertLog(
    userId: string,
    habitId: string,
    date: string,
    body: z.infer<typeof upsertHabitLogSchema>,
    timezone: string,
  ) {
    if (!isValidLocalDate(date)) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Invalid YYYY-MM-DD log date.');
    }
    const year = Number(date.slice(0, 4));
    await assertYearWritable(this.prisma, userId, year);
    const habit = await this.ensureOwnedHabit(userId, habitId);
    const startStr = dbDateToLocalString(habit.startDate);
    const endStr = habit.endDate ? dbDateToLocalString(habit.endDate) : null;
    if (date < startStr || (endStr && date > endStr)) {
      throw new ApiException(
        'VALIDATION_ERROR',
        HttpStatus.UNPROCESSABLE_ENTITY,
        `Log date must fall within the habit's active range (${startStr}${endStr ? ` to ${endStr}` : '+'}).`,
      );
    }
    const dbDate = localStringToDbDate(date);
    const rule = getEffectiveSchedule(
      habit.schedules.map((s) => this.toScheduleRule(s)),
      date,
    );
    const targetSnapshot = rule?.targetValueOverride ?? (habit.targetValue ? habit.targetValue.toNumber() : null);

    const log = await this.prisma.habitLog.upsert({
      where: { habitId_logDate: { habitId, logDate: dbDate } },
      create: {
        habitId,
        userId,
        logDate: dbDate,
        status: body.status,
        value: body.value ?? null,
        targetSnapshot,
        note: body.note ?? null,
      },
      update: {
        status: body.status,
        value: body.value ?? null,
        targetSnapshot,
        note: body.note ?? null,
        loggedAt: new Date(),
      },
    });
    const stats = await this.getStats(userId, habitId, year, timezone);
    return { ...log, logDate: dbDateToLocalString(log.logDate), stats };
  }

  async bulkUpsertLogs(userId: string, body: z.infer<typeof bulkHabitLogsSchema>) {
    await assertYearWritable(this.prisma, userId, Number(body.logDate.slice(0, 4)));
    const habitIds = Array.from(new Set(body.entries.map((e) => e.habitId)));
    const owned = await this.prisma.habit.findMany({
      where: { userId, id: { in: habitIds } },
      include: { schedules: { orderBy: { effectiveFrom: 'asc' } } },
    });
    if (owned.length !== habitIds.length) {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'One or more habits were not found.');
    }
    const habitMap = new Map(owned.map((h) => [h.id, h]));
    for (const h of owned) {
      const startStr = dbDateToLocalString(h.startDate);
      const endStr = h.endDate ? dbDateToLocalString(h.endDate) : null;
      if (body.logDate < startStr || (endStr && body.logDate > endStr)) {
        throw new ApiException(
          'VALIDATION_ERROR',
          HttpStatus.UNPROCESSABLE_ENTITY,
          `Log date must fall within habit "${h.title}" active range (${startStr}${endStr ? ` to ${endStr}` : '+'}).`,
        );
      }
    }
    const dbDate = localStringToDbDate(body.logDate);

    const rows = await this.prisma.$transaction(
      body.entries.map((e) => {
        const habit = habitMap.get(e.habitId)!;
        const rule = getEffectiveSchedule(
          habit.schedules.map((s) => this.toScheduleRule(s)),
          body.logDate,
        );
        const targetSnapshot = rule?.targetValueOverride ?? (habit.targetValue ? habit.targetValue.toNumber() : null);
        return this.prisma.habitLog.upsert({
          where: { habitId_logDate: { habitId: e.habitId, logDate: dbDate } },
          create: {
            habitId: e.habitId,
            userId,
            logDate: dbDate,
            status: e.status,
            value: e.value ?? null,
            targetSnapshot,
            note: e.note ?? null,
          },
          update: {
            status: e.status,
            value: e.value ?? null,
            targetSnapshot,
            note: e.note ?? null,
            loggedAt: new Date(),
          },
        });
      }),
    );
    return rows.map((l) => ({ ...l, logDate: dbDateToLocalString(l.logDate) }));
  }

  async getLogs(userId: string, habitId: string, query: { from?: unknown; to?: unknown }) {
    await this.ensureOwnedHabit(userId, habitId);
    const from = parseOptionalStringQuery(query.from, 'from');
    const to = parseOptionalStringQuery(query.to, 'to');
    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (from && isValidLocalDate(from)) dateFilter.gte = localStringToDbDate(from);
    if (to && isValidLocalDate(to)) dateFilter.lte = localStringToDbDate(to);
    const rows = await this.prisma.habitLog.findMany({
      where: {
        userId,
        habitId,
        ...(Object.keys(dateFilter).length > 0 ? { logDate: dateFilter } : {}),
      },
      orderBy: { logDate: 'desc' },
      take: 400,
    });
    return rows.map((l) => ({ ...l, logDate: dbDateToLocalString(l.logDate) }));
  }

  async deleteLog(userId: string, habitId: string, date: string) {
    if (!isValidLocalDate(date)) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Invalid date.');
    }
    await assertYearWritable(this.prisma, userId, Number(date.slice(0, 4)));
    await this.ensureOwnedHabit(userId, habitId);
    await this.prisma.habitLog.deleteMany({
      where: { habitId, userId, logDate: localStringToDbDate(date) },
    });
    return { deleted: true };
  }

  async getStats(userId: string, habitId: string, year: number, timezone: string) {
    const habit = await this.ensureOwnedHabit(userId, habitId);
    const logs = await this.prisma.habitLog.findMany({
      where: { habitId, userId },
      orderBy: { logDate: 'asc' },
    });
    const pref = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { weekStartsOn: true },
    });

    return computeHabitStats({
      startDate: dbDateToLocalString(habit.startDate),
      endDate: habit.endDate ? dbDateToLocalString(habit.endDate) : null,
      schedules: habit.schedules.map((s) => this.toScheduleRule(s)),
      statusPeriods: habit.statusPeriods.map((p) => ({
        startDate: dbDateToLocalString(p.startDate),
        endDate: p.endDate ? dbDateToLocalString(p.endDate) : null,
        status: p.status === 'ARCHIVED' ? 'ARCHIVED' : 'PAUSED',
      })),
      logs: logs.map((l) => ({
        logDate: dbDateToLocalString(l.logDate),
        status: l.status,
        value: l.value ? l.value.toNumber() : null,
      })),
      todayLocal: getTodayInTimezone(timezone),
      rangeStart: `${year}-01-01`,
      rangeEnd: `${year}-12-31`,
      weekStartsOn: pref?.weekStartsOn === 0 ? 0 : 1,
    });
  }
}
