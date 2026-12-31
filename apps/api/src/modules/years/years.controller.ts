import { Body, Controller, Get, HttpStatus, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { computeYearProgress, daysInYear, getTodayInTimezone } from '@life-tracker/shared-types';
import { createTrackingYearSchema, updateTrackingYearSchema } from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { localStringToDbDate } from '../../common/pagination';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('years')
@Controller('years')
@UseGuards(AuthGuard)
export class YearsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser) {
    const todayLocal = getTodayInTimezone(user.timezone);
    const years = await this.prisma.trackingYear.findMany({
      where: { userId: user.id },
      orderBy: { year: 'asc' },
    });
    return years.map((y) => ({
      ...y,
      daysInYear: daysInYear(y.year),
      progress: computeYearProgress(y.year, todayLocal),
    }));
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTrackingYearSchema)) body: z.infer<typeof createTrackingYearSchema>,
  ) {
    const exists = await this.prisma.trackingYear.findUnique({
      where: { userId_year: { userId: user.id, year: body.year } },
    });
    if (exists) {
      throw new ApiException('CONFLICT', HttpStatus.CONFLICT, `Tracking year ${body.year} already exists.`);
    }

    let created;
    try {
      created = await this.prisma.$transaction(async (tx) => {
        if (body.isDefault) {
          await tx.trackingYear.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
        }
        const row = await tx.trackingYear.create({
          data: {
            userId: user.id,
            year: body.year,
            status: body.status,
            intention: body.intention ?? null,
            isDefault: body.isDefault ?? false,
            archivedAt: body.status === 'ARCHIVED' ? new Date() : null,
          },
        });

      if (body.copyModulesFromYear) {
        const sourceYear = await tx.trackingYear.findUnique({
          where: { userId_year: { userId: user.id, year: body.copyModulesFromYear } },
        });
        if (sourceYear) {
          const overrides = await tx.userModulePreference.findMany({
            where: { userId: user.id, trackingYearId: sourceYear.id },
          });
          if (overrides.length > 0) {
            await tx.userModulePreference.createMany({
              data: overrides.map((o) => ({
                userId: user.id,
                trackingYearId: row.id,
                moduleKey: o.moduleKey,
                isEnabled: o.isEnabled,
                sortOrder: o.sortOrder,
              })),
            });
          }
        }
      }

      if (body.copyHabitsFromYear) {
        const jan1Str = `${body.year}-01-01`;
        const sourceEnd = localStringToDbDate(`${body.copyHabitsFromYear}-12-31`);
        const activeHabits = await tx.habit.findMany({
          where: { userId: user.id, status: 'ACTIVE', startDate: { lte: sourceEnd } },
          include: { schedules: { orderBy: { effectiveFrom: 'desc' }, take: 1 } },
        });
        for (const h of activeHabits) {
          const latest = h.schedules[0];
          if (!latest) continue;
          const hStartStr = h.startDate.toISOString().slice(0, 10);
          const effectiveStr = hStartStr > jan1Str ? hStartStr : jan1Str;
          const effectiveDb = localStringToDbDate(effectiveStr);
          const hasSchedule = await tx.habitSchedule.findUnique({
            where: { habitId_effectiveFrom: { habitId: h.id, effectiveFrom: effectiveDb } },
          });
          if (!hasSchedule) {
            await tx.habitSchedule.create({
              data: {
                habitId: h.id,
                userId: user.id,
                effectiveFrom: effectiveDb,
                scheduleKind: latest.scheduleKind,
                weekdaysMask: latest.weekdaysMask,
                timesPerWeek: latest.timesPerWeek,
                intervalDays: latest.intervalDays,
                intervalAnchorDate: latest.intervalAnchorDate,
                targetValueOverride: latest.targetValueOverride,
              },
            });
          }
        }
      }
        return row;
      });
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') {
        throw new ApiException('CONFLICT', HttpStatus.CONFLICT, `Tracking year ${body.year} already exists.`);
      }
      throw err;
    }

    return {
      ...created,
      daysInYear: daysInYear(created.year),
      progress: computeYearProgress(created.year, getTodayInTimezone(user.timezone)),
    };
  }

  @Get(':year')
  async getOne(@CurrentUser() user: AuthenticatedUser, @Param('year', ParseIntPipe) year: number) {
    const row = await this.prisma.trackingYear.findUnique({
      where: { userId_year: { userId: user.id, year } },
    });
    if (!row) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Tracking year not found.');
    return {
      ...row,
      daysInYear: daysInYear(row.year),
      progress: computeYearProgress(row.year, getTodayInTimezone(user.timezone)),
    };
  }

  @Patch(':year')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('year', ParseIntPipe) year: number,
    @Body(new ZodValidationPipe(updateTrackingYearSchema)) body: z.infer<typeof updateTrackingYearSchema>,
  ) {
    const existing = await this.prisma.trackingYear.findUnique({
      where: { userId_year: { userId: user.id, year } },
    });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Tracking year not found.');

    return this.prisma.$transaction(async (tx) => {
      if (body.isDefault) {
        await tx.trackingYear.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
      }
      return tx.trackingYear.update({
        where: { id: existing.id },
        data: {
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(body.status === 'ARCHIVED' ? { archivedAt: new Date() } : {}),
          ...(body.status && body.status !== 'ARCHIVED' ? { archivedAt: null } : {}),
          ...(body.intention !== undefined ? { intention: body.intention } : {}),
          ...(body.isDefault !== undefined ? { isDefault: body.isDefault } : {}),
        },
      });
    });
  }
}
