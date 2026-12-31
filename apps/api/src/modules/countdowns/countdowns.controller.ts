import { Body, Controller, Delete, Get, HttpStatus, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  diffDays,
  getTodayInTimezone,
  resolveAnnualEventDate,
  type Feb29RecurrencePolicy,
} from '@life-tracker/shared-types';
import { createCountdownSchema, updateCountdownSchema } from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { dbDateToLocalString, localStringToDbDate } from '../../common/pagination';
import { parseOptionalStringQuery, parseYearQuery, UuidParamPipe } from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('countdowns')
@Controller('countdowns')
@UseGuards(AuthGuard)
export class CountdownsController {
  constructor(private readonly prisma: PrismaService) {}

  private decorateCountdown(
    ev: { targetDate: Date; recurrence: string; [k: string]: unknown },
    refYear: number,
    todayLocal: ReturnType<typeof getTodayInTimezone>,
    policy: Feb29RecurrencePolicy,
  ) {
    const baseDate = dbDateToLocalString(ev.targetDate);
    const effectiveDate =
      ev.recurrence === 'ANNUAL' ? resolveAnnualEventDate(baseDate, refYear, policy) : baseDate;
    const daysDelta = diffDays(todayLocal, effectiveDate);
    return {
      ...ev,
      targetDate: baseDate,
      effectiveDate,
      daysDelta,
      daysRemaining: daysDelta > 0 ? daysDelta : 0,
      daysSince: daysDelta < 0 ? Math.abs(daysDelta) : 0,
      isToday: daysDelta === 0,
    };
  }

  private async getUserPolicy(userId: string): Promise<Feb29RecurrencePolicy> {
    const pref = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { feb29RecurrencePolicy: true },
    });
    return pref?.feb29RecurrencePolicy === 'MAR_01' ? 'MAR_01' : 'FEB_28';
  }

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('year') yearRaw?: unknown,
    @Query('pinnedOnly') pinnedOnlyRaw?: unknown,
  ) {
    const todayLocal = getTodayInTimezone(user.timezone);
    const refYear = parseYearQuery(yearRaw, Number(todayLocal.slice(0, 4)));
    const pinnedOnly = parseOptionalStringQuery(pinnedOnlyRaw, 'pinnedOnly');
    const policy = await this.getUserPolicy(user.id);

    const rows = await this.prisma.countdownEvent.findMany({
      where: { userId: user.id, ...(pinnedOnly === 'true' ? { isPinned: true } : {}) },
      orderBy: [{ isPinned: 'desc' }, { targetDate: 'asc' }],
    });

    return rows.map((ev) => this.decorateCountdown(ev, refYear, todayLocal, policy));
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createCountdownSchema)) body: z.infer<typeof createCountdownSchema>,
  ) {
    const todayLocal = getTodayInTimezone(user.timezone);
    const policy = await this.getUserPolicy(user.id);
    const row = await this.prisma.countdownEvent.create({
      data: {
        userId: user.id,
        title: body.title,
        description: body.description ?? null,
        targetDate: localStringToDbDate(body.targetDate),
        targetLocalTime: body.targetLocalTime ?? null,
        category: body.category,
        recurrence: body.recurrence,
        colorToken: body.colorToken,
        icon: body.icon,
        isPinned: body.isPinned,
      },
    });
    return this.decorateCountdown(row, Number(todayLocal.slice(0, 4)), todayLocal, policy);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateCountdownSchema)) body: z.infer<typeof updateCountdownSchema>,
  ) {
    const existing = await this.prisma.countdownEvent.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Countdown not found.');
    const todayLocal = getTodayInTimezone(user.timezone);
    const policy = await this.getUserPolicy(user.id);
    const row = await this.prisma.countdownEvent.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.targetDate !== undefined ? { targetDate: localStringToDbDate(body.targetDate) } : {}),
        ...(body.targetLocalTime !== undefined ? { targetLocalTime: body.targetLocalTime } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.recurrence !== undefined ? { recurrence: body.recurrence } : {}),
        ...(body.colorToken !== undefined ? { colorToken: body.colorToken } : {}),
        ...(body.icon !== undefined ? { icon: body.icon } : {}),
        ...(body.isPinned !== undefined ? { isPinned: body.isPinned } : {}),
      },
    });
    return this.decorateCountdown(row, Number(todayLocal.slice(0, 4)), todayLocal, policy);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const res = await this.prisma.countdownEvent.deleteMany({ where: { id, userId: user.id } });
    if (res.count === 0) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Countdown not found.');
    return { deleted: true };
  }
}
