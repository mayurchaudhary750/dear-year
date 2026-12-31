import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { addDays, isValidLocalDate, parseLocalDate, type LocalDateString } from '@life-tracker/shared-types';
import {
  createWeightLogSchema,
  createWorkoutSchema,
  updateWeightLogSchema,
  updateWorkoutSchema,
  upsertWellnessDailyMetricsSchema,
} from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import {
  clampLimit,
  dbDateToLocalString,
  decodeCursor,
  encodeCursor,
  localStringToDbDate,
} from '../../common/pagination';
import { assertYearWritable, parseOptionalStringQuery, UuidParamPipe } from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';
import { computeRollingWeightAverage } from './weight-rolling.calculator';

@ApiTags('fitness')
@Controller('fitness')
@UseGuards(AuthGuard)
export class FitnessController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('workouts')
  async listWorkouts(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') fromRaw?: unknown,
    @Query('to') toRaw?: unknown,
    @Query('type') typeRaw?: unknown,
    @Query('cursor') cursorRaw?: unknown,
    @Query('limit') limitRaw?: unknown,
  ) {
    const from = parseOptionalStringQuery(fromRaw, 'from');
    const to = parseOptionalStringQuery(toRaw, 'to');
    const type = parseOptionalStringQuery(typeRaw, 'type');
    const limit = clampLimit(typeof limitRaw === 'string' ? limitRaw : undefined);
    const cursor = decodeCursor(cursorRaw);
    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (from && isValidLocalDate(from)) dateFilter.gte = localStringToDbDate(from);
    if (to && isValidLocalDate(to)) dateFilter.lte = localStringToDbDate(to);
    const rows = await this.prisma.fitnessWorkout.findMany({
      where: {
        userId: user.id,
        ...(type ? { activityType: type } : {}),
        ...(Object.keys(dateFilter).length > 0 ? { workoutDate: dateFilter } : {}),
        ...(cursor && isValidLocalDate(cursor.d)
          ? {
              OR: [
                { workoutDate: { lt: localStringToDbDate(cursor.d) } },
                { workoutDate: localStringToDbDate(cursor.d), id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ workoutDate: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    return {
      data: page.map((w) => ({ ...w, workoutDate: dbDateToLocalString(w.workoutDate) })),
      pageInfo: {
        nextCursor: hasMore && last ? encodeCursor({ d: dbDateToLocalString(last.workoutDate), id: last.id }) : null,
        hasMore,
        limit,
      },
    };
  }

  @Post('workouts')
  async createWorkout(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createWorkoutSchema)) body: z.infer<typeof createWorkoutSchema>,
  ) {
    await assertYearWritable(this.prisma, user.id, parseLocalDate(body.workoutDate).year);
    const row = await this.prisma.fitnessWorkout.create({
      data: {
        userId: user.id,
        workoutDate: localStringToDbDate(body.workoutDate),
        startedAt: body.startedAt ? new Date(body.startedAt) : null,
        activityType: body.activityType,
        title: body.title,
        durationMinutes: body.durationMinutes,
        distanceMeters: body.distanceMeters ?? null,
        caloriesKcal: body.caloriesKcal ?? null,
        avgHeartRate: body.avgHeartRate ?? null,
        rpe: body.rpe ?? null,
        exercisesJson: body.exercises ?? undefined,
        notes: body.notes ?? null,
      },
    });
    return { ...row, workoutDate: dbDateToLocalString(row.workoutDate) };
  }

  @Get('workouts/:id')
  async getWorkout(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const row = await this.prisma.fitnessWorkout.findFirst({ where: { id, userId: user.id } });
    if (!row) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Workout not found.');
    return { ...row, workoutDate: dbDateToLocalString(row.workoutDate) };
  }

  @Patch('workouts/:id')
  async updateWorkout(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateWorkoutSchema)) body: z.infer<typeof updateWorkoutSchema>,
  ) {
    const existing = await this.prisma.fitnessWorkout.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Workout not found.');
    await assertYearWritable(this.prisma, user.id, parseLocalDate(dbDateToLocalString(existing.workoutDate)).year);
    if (body.workoutDate) await assertYearWritable(this.prisma, user.id, parseLocalDate(body.workoutDate).year);
    const row = await this.prisma.fitnessWorkout.update({
      where: { id },
      data: {
        ...(body.workoutDate !== undefined ? { workoutDate: localStringToDbDate(body.workoutDate) } : {}),
        ...(body.startedAt !== undefined ? { startedAt: body.startedAt ? new Date(body.startedAt) : null } : {}),
        ...(body.activityType !== undefined ? { activityType: body.activityType } : {}),
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.durationMinutes !== undefined ? { durationMinutes: body.durationMinutes } : {}),
        ...(body.distanceMeters !== undefined ? { distanceMeters: body.distanceMeters } : {}),
        ...(body.caloriesKcal !== undefined ? { caloriesKcal: body.caloriesKcal } : {}),
        ...(body.avgHeartRate !== undefined ? { avgHeartRate: body.avgHeartRate } : {}),
        ...(body.rpe !== undefined ? { rpe: body.rpe } : {}),
        ...(body.exercises !== undefined ? { exercisesJson: body.exercises ?? Prisma.JsonNull } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
    });
    return { ...row, workoutDate: dbDateToLocalString(row.workoutDate) };
  }

  @Delete('workouts/:id')
  async deleteWorkout(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const existing = await this.prisma.fitnessWorkout.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Workout not found.');
    await assertYearWritable(this.prisma, user.id, parseLocalDate(dbDateToLocalString(existing.workoutDate)).year);
    await this.prisma.fitnessWorkout.delete({ where: { id } });
    return { deleted: true };
  }

  @Get('weight')
  async listWeight(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') fromRaw?: unknown,
    @Query('to') toRaw?: unknown,
  ) {
    const from = parseOptionalStringQuery(fromRaw, 'from');
    const to = parseOptionalStringQuery(toRaw, 'to');
    const validFrom = from && isValidLocalDate(from) ? (from as LocalDateString) : null;
    const validTo = to && isValidLocalDate(to) ? (to as LocalDateString) : null;
    const dateFilter: { gte?: Date; lte?: Date } = {};
    // Query 6 extra days before `from` so the 7-day rolling average is accurate at the window boundary.
    if (validFrom) dateFilter.gte = localStringToDbDate(addDays(validFrom, -6));
    if (validTo) dateFilter.lte = localStringToDbDate(validTo);

    const rows = await this.prisma.bodyWeightLog.findMany({
      where: {
        userId: user.id,
        ...(Object.keys(dateFilter).length > 0 ? { logDate: dateFilter } : {}),
      },
      orderBy: [{ logDate: 'asc' }, { loggedAt: 'asc' }],
    });
    const rolling = computeRollingWeightAverage(
      rows.map((r) => ({ logDate: dbDateToLocalString(r.logDate), weightGrams: r.weightGrams })),
    );

    return rows
      .map((r, idx) => {
        const dateStr = dbDateToLocalString(r.logDate);
        const calc = rolling[idx];
        return {
          ...r,
          logDate: dateStr,
          rolling7DayAvgGrams: calc?.rolling7DayAvgGrams ?? null,
          windowSampleSize: calc?.windowSampleSize ?? 1,
        };
      })
      .filter((r) => (!validFrom || r.logDate >= validFrom) && (!validTo || r.logDate <= validTo));
  }

  @Post('weight')
  async createWeight(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createWeightLogSchema)) body: z.infer<typeof createWeightLogSchema>,
  ) {
    await assertYearWritable(this.prisma, user.id, parseLocalDate(body.logDate).year);
    const row = await this.prisma.bodyWeightLog.create({
      data: {
        userId: user.id,
        logDate: localStringToDbDate(body.logDate),
        weightGrams: body.weightGrams,
        bodyFatPct: body.bodyFatPct ?? null,
        note: body.note ?? null,
      },
    });
    return { ...row, logDate: dbDateToLocalString(row.logDate) };
  }

  @Patch('weight/:id')
  async updateWeight(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateWeightLogSchema)) body: z.infer<typeof updateWeightLogSchema>,
  ) {
    const existing = await this.prisma.bodyWeightLog.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Weight log not found.');
    await assertYearWritable(this.prisma, user.id, parseLocalDate(dbDateToLocalString(existing.logDate)).year);
    if (body.logDate) await assertYearWritable(this.prisma, user.id, parseLocalDate(body.logDate).year);
    const row = await this.prisma.bodyWeightLog.update({
      where: { id },
      data: {
        ...(body.logDate !== undefined ? { logDate: localStringToDbDate(body.logDate) } : {}),
        ...(body.weightGrams !== undefined ? { weightGrams: body.weightGrams } : {}),
        ...(body.bodyFatPct !== undefined ? { bodyFatPct: body.bodyFatPct } : {}),
        ...(body.note !== undefined ? { note: body.note } : {}),
      },
    });
    return { ...row, logDate: dbDateToLocalString(row.logDate) };
  }

  @Delete('weight/:id')
  async deleteWeight(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const existing = await this.prisma.bodyWeightLog.findFirst({
      where: { id, userId: user.id },
      select: { id: true, logDate: true },
    });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Weight log not found.');
    await assertYearWritable(this.prisma, user.id, parseLocalDate(dbDateToLocalString(existing.logDate)).year);
    await this.prisma.bodyWeightLog.delete({ where: { id } });
    return { deleted: true };
  }

  @Get('daily-metrics/:date')
  async getDailyMetrics(@CurrentUser() user: AuthenticatedUser, @Param('date') date: string) {
    if (!isValidLocalDate(date)) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Invalid date.');
    }
    const row = await this.prisma.wellnessDailyMetric.findUnique({
      where: { userId_metricDate: { userId: user.id, metricDate: localStringToDbDate(date) } },
    });
    return row ? { ...row, metricDate: dbDateToLocalString(row.metricDate) } : null;
  }

  @Put('daily-metrics/:date')
  async upsertDailyMetrics(
    @CurrentUser() user: AuthenticatedUser,
    @Param('date') date: string,
    @Body(new ZodValidationPipe(upsertWellnessDailyMetricsSchema))
    body: z.infer<typeof upsertWellnessDailyMetricsSchema>,
  ) {
    if (!isValidLocalDate(date)) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Invalid date.');
    }
    await assertYearWritable(this.prisma, user.id, parseLocalDate(date).year);
    const dbDate = localStringToDbDate(date);
    const row = await this.prisma.wellnessDailyMetric.upsert({
      where: { userId_metricDate: { userId: user.id, metricDate: dbDate } },
      create: {
        userId: user.id,
        metricDate: dbDate,
        sleepMinutes: body.sleepMinutes ?? null,
        sleepQuality: body.sleepQuality ?? null,
        waterMl: body.waterMl ?? null,
        steps: body.steps ?? null,
        restingHr: body.restingHr ?? null,
      },
      update: body,
    });
    return { ...row, metricDate: dbDateToLocalString(row.metricDate) };
  }
}
