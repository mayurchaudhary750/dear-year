import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  addDays,
  daysInMonth,
  daysInYear,
  formatLocalDate,
  getAllDatesInYear,
  getTodayInTimezone,
  isValidLocalDate,
  parseLocalDate,
} from '@life-tracker/shared-types';
import { createShareLinkSchema, shareCardPreviewSchema } from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { generateOpaqueToken, sha256Hex } from '../../common/crypto';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { getEnv } from '../../common/env.schema';
import { dbDateToLocalString, localStringToDbDate } from '../../common/pagination';
import { UuidParamPipe } from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';
import { computeCurrencySummaries } from '../finance/finance-ledger.calculator';
import { buildRedactedShareSnapshot } from './share-redactor';

@ApiTags('sharing')
@Controller()
export class SharingController {
  constructor(private readonly prisma: PrismaService) {}

  private async assembleSnapshot(
    userId: string,
    displayName: string,
    timezone: string,
    input: z.infer<typeof shareCardPreviewSchema>,
  ) {
    const year = input.trackingYear;
    const totalDays = daysInYear(year);
    const refDate =
      input.referenceDate && isValidLocalDate(input.referenceDate)
        ? input.referenceDate
        : getTodayInTimezone(timezone);
    const start = localStringToDbDate(`${year}-01-01`);
    const end = localStringToDbDate(`${year}-12-31`);

    const [
      trackingYearRow,
      habitLogs,
      activeHabitsCount,
      goals,
      journalEntries,
      learningSessions,
      dailyEntries,
      moodLogs,
      workouts,
      dailyHighlight,
      txs,
      wrappedRow,
    ] = await Promise.all([
      this.prisma.trackingYear.findUnique({ where: { userId_year: { userId, year } } }),
      this.prisma.habitLog.findMany({
        where: { userId, status: 'COMPLETED', logDate: { gte: start, lte: end } },
        select: { logDate: true },
      }),
      this.prisma.habit.count({ where: { userId, status: 'ACTIVE' } }),
      this.prisma.goal.findMany({
        where: { userId, trackingYear: year },
        include: { milestones: true },
        orderBy: [{ completedAt: 'desc' }, { updatedAt: 'desc' }],
      }),
      this.prisma.journalEntry.findMany({
        where: { userId, entryDate: { gte: start, lte: end } },
        select: { entryDate: true },
      }),
      this.prisma.learningSession.findMany({
        where: { userId, sessionDate: { gte: start, lte: end } },
        select: { sessionDate: true, durationMinutes: true },
      }),
      this.prisma.dailyEntry.findMany({
        where: { userId, entryDate: { gte: start, lte: end } },
        select: { entryDate: true, highlight: true, intention: true, reflection: true, dayRating: true, checkedInAt: true },
      }),
      this.prisma.moodLog.findMany({
        where: { userId, entryDate: { gte: start, lte: end } },
        select: { entryDate: true },
      }),
      this.prisma.fitnessWorkout.findMany({
        where: { userId, workoutDate: { gte: start, lte: end } },
        select: { workoutDate: true },
      }),
      input.privacy.showReflection
        ? this.prisma.dailyEntry.findFirst({
            where: { userId, entryYear: year, highlight: { not: null } },
            orderBy: { entryDate: 'desc' },
          })
        : Promise.resolve(null),
      input.privacy.showFinance
        ? this.prisma.financeTransaction.findMany({
            where: { userId, txDate: { gte: start, lte: end } },
            select: { txType: true, direction: true, amountMinor: true, currency: true, categoryId: true },
          })
        : Promise.resolve([]),
      input.cardType === 'WRAPPED'
        ? this.prisma.wrappedSnapshot.findUnique({ where: { userId_year: { userId, year } } })
        : Promise.resolve(null),
    ]);

    const activeDates = new Set<string>();
    const habitByDate = new Map<string, number>();
    for (const h of habitLogs) {
      const ds = dbDateToLocalString(h.logDate);
      activeDates.add(ds);
      habitByDate.set(ds, (habitByDate.get(ds) ?? 0) + 1);
    }
    for (const j of journalEntries) activeDates.add(dbDateToLocalString(j.entryDate));
    for (const l of learningSessions) activeDates.add(dbDateToLocalString(l.sessionDate));
    for (const d of dailyEntries) {
      if (d.checkedInAt || d.highlight || d.intention || d.reflection || d.dayRating != null) {
        activeDates.add(dbDateToLocalString(d.entryDate));
      }
    }
    for (const m of moodLogs) activeDates.add(dbDateToLocalString(m.entryDate));
    for (const w of workouts) activeDates.add(dbDateToLocalString(w.workoutDate));

    const learningHours = Math.round((learningSessions.reduce((s, x) => s + x.durationMinutes, 0) / 60) * 10) / 10;
    const goalsCompleted = goals.filter((g) => g.status === 'COMPLETED').length;
    const lowDataMode = activeDates.size < 7;
    const financeFirst = computeCurrencySummaries(txs)[0];

    let eyebrow = `${year} · ${input.cardType.replace(/_/g, ' ')}`;
    let headline = 'Make every day count.';
    let privateHeadline: string | undefined = trackingYearRow?.intention ?? undefined;
    let subtitle = lowDataMode
      ? 'A calm beginning — every great archive starts with one honest week.'
      : `${year} progress snapshot`;
    let privateSubtitle: string | undefined = lowDataMode
      ? undefined
      : `${activeDates.size} active days recorded across ${totalDays} days.`;
    let primaryStatLabel = `${activeDates.size} / ${totalDays}`;
    let primaryStatCaption = 'days logged this year';
    let highlights = [
      { label: 'Habits', value: `${habitLogs.length}` },
      { label: 'Goals done', value: `${goalsCompleted}` },
      { label: 'Journal', value: `${journalEntries.length}` },
      { label: 'Learning', value: `${learningHours}h` },
    ];
    let pixelLevels: number[] | undefined;
    let stripLevels: number[] | undefined;

    if (input.cardType === 'STARTER_PACK') {
      eyebrow = `${year} Starter Pack`;
      headline = 'Setting a calm direction.';
      privateHeadline = trackingYearRow?.intention ?? undefined;
      subtitle = `${year} · calm intentional tracking`;
      privateSubtitle = `${goals.length} focus goals · ${activeHabitsCount} active habits`;
      primaryStatLabel = `${totalDays} days`;
      primaryStatCaption = totalDays === 366 ? 'ahead · leap year' : 'ahead to make count';
      highlights = [
        { label: 'Focus goals', value: `${goals.length}` },
        { label: 'Starter habits', value: `${activeHabitsCount}` },
      ];
    } else if (input.cardType === 'DAILY') {
      let done = habitByDate.get(refDate) ?? 0;
      if (refDate.slice(0, 4) !== String(year)) {
        done = await this.prisma.habitLog.count({
          where: { userId, status: 'COMPLETED', logDate: localStringToDbDate(refDate) },
        });
      }
      eyebrow = `Daily · ${refDate.slice(0, 4)}`;
      headline = done > 0 ? 'Another honest day logged.' : 'Space left for today.';
      privateHeadline = undefined;
      subtitle = `${refDate.slice(0, 4)} · steady beats perfect.`;
      privateSubtitle = `Daily snapshot · ${refDate}`;
      primaryStatLabel = `${done}`;
      primaryStatCaption = 'habits completed';
    } else if (input.cardType === 'WEEKLY') {
      const wkDates = Array.from({ length: 7 }, (_, i) => addDays(refDate, i - 6));
      const wkMin = wkDates[0]!;
      const wkMax = wkDates[6]!;
      if (wkMin.slice(0, 4) !== String(year)) {
        const extraHabits = await this.prisma.habitLog.findMany({
          where: {
            userId,
            status: 'COMPLETED',
            logDate: { gte: localStringToDbDate(wkMin), lte: localStringToDbDate(wkMax) },
          },
          select: { logDate: true },
        });
        const extraMap = new Map<string, number>();
        for (const h of extraHabits) {
          const ds = dbDateToLocalString(h.logDate);
          extraMap.set(ds, (extraMap.get(ds) ?? 0) + 1);
        }
        stripLevels = wkDates.map((d) => Math.min(4, extraMap.get(d) ?? 0));
      } else {
        stripLevels = wkDates.map((d) => Math.min(4, habitByDate.get(d) ?? 0));
      }
      const wkSum = stripLevels.reduce((a, b) => a + b, 0);
      eyebrow = 'Weekly Progress';
      headline = wkSum > 0 ? 'Quiet weekly rhythm.' : 'Fresh week ahead.';
      privateHeadline = undefined;
      subtitle = '7-day progress snapshot';
      privateSubtitle = `7-day snapshot ending ${refDate}`;
      primaryStatLabel = `${wkSum}`;
      primaryStatCaption = 'completions in 7 days';
    } else if (input.cardType === 'MONTHLY') {
      const refParsed = parseLocalDate(refDate);
      const month = refParsed.year === year ? refParsed.month : 1;
      const countDays = daysInMonth(year, month);
      stripLevels = Array.from({ length: countDays }, (_, i) =>
        Math.min(4, habitByDate.get(formatLocalDate(year, month, i + 1)) ?? 0),
      );
      const monthSum = stripLevels.filter((v) => v > 0).length;
      eyebrow = `Monthly Report · ${year}-${String(month).padStart(2, '0')}`;
      headline = monthSum > 0 ? 'Consistency over intensity.' : 'A quiet month.';
      privateHeadline = undefined;
      subtitle = `Monthly rhythm · ${year}`;
      privateSubtitle = `${monthSum} of ${countDays} days active`;
      primaryStatLabel = `${monthSum} / ${countDays}`;
      primaryStatCaption = 'active days in month';
    } else if (input.cardType === 'YEAR_IN_PIXELS') {
      pixelLevels = getAllDatesInYear(year).map((d) => Math.min(4, habitByDate.get(d) ?? 0));
      eyebrow = `Year-in-Pixels · ${year}`;
      headline = lowDataMode ? 'Your year is taking shape.' : 'Every cell holds a day.';
      privateHeadline = undefined;
      subtitle = `${totalDays}-day matrix · muted sage intensity`;
      privateSubtitle = undefined;
      primaryStatLabel = `${activeDates.size}`;
      primaryStatCaption = `logged of ${totalDays} days`;
    } else if (input.cardType === 'GOAL_COMPLETION') {
      let chosen = input.referenceEntityId
        ? goals.find((g) => g.id === input.referenceEntityId) ?? null
        : (goals.find((g) => g.status === 'COMPLETED') ?? goals[0] ?? null);
      if (input.referenceEntityId && !chosen) {
        chosen = await this.prisma.goal.findFirst({
          where: { id: input.referenceEntityId, userId },
          include: { milestones: true },
        });
        if (!chosen) {
          throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Referenced goal not found.');
        }
      }
      eyebrow = 'Goal Milestone';
      headline = 'Milestone reached.';
      privateHeadline = chosen?.title ?? undefined;
      subtitle = `${year} milestone progress`;
      privateSubtitle = chosen ? `${chosen.category} · ${chosen.timeframe}` : `${goalsCompleted} completed in ${year}`;
      primaryStatLabel = chosen?.status === 'COMPLETED' ? '100%' : `${goalsCompleted}`;
      primaryStatCaption = chosen?.status === 'COMPLETED' ? 'completed' : 'goals achieved';
      if (chosen) {
        highlights = [
          { label: 'Milestones', value: `${chosen.milestones.filter((m) => m.isCompleted).length}/${chosen.milestones.length}` },
          { label: 'Category', value: chosen.category },
        ];
      }
    } else if (input.cardType === 'WRAPPED' && wrappedRow?.payloadJson && typeof wrappedRow.payloadJson === 'object') {
      const wp = wrappedRow.payloadJson as {
        daysLogged?: number;
        totalDays?: number;
        totalDaysInYear?: number;
        habitCompletions?: number;
        goalsCompleted?: number;
        journalEntries?: number;
        learningHours?: number;
      };
      const wDays = typeof wp.daysLogged === 'number' ? wp.daysLogged : activeDates.size;
      const wTotal =
        typeof wp.totalDaysInYear === 'number'
          ? wp.totalDaysInYear
          : typeof wp.totalDays === 'number'
            ? wp.totalDays
            : totalDays;
      eyebrow = `${year} Wrapped`;
      headline = 'Your year in quiet numbers.';
      privateSubtitle = `${wDays} active days recorded across ${wTotal} days.`;
      primaryStatLabel = `${wDays} / ${wTotal}`;
      primaryStatCaption = 'days logged in wrapped snapshot';
      highlights = [
        { label: 'Habits', value: `${wp.habitCompletions ?? habitLogs.length}` },
        { label: 'Goals done', value: `${wp.goalsCompleted ?? goalsCompleted}` },
        { label: 'Journal', value: `${wp.journalEntries ?? journalEntries.length}` },
        { label: 'Learning', value: `${wp.learningHours ?? learningHours}h` },
      ];
    }

    return buildRedactedShareSnapshot(
      {
        trackingYear: year,
        cardType: input.cardType,
        displayName,
        eyebrow,
        headline,
        privateHeadline,
        subtitle,
        privateSubtitle,
        primaryStatLabel,
        primaryStatCaption,
        lowDataMode,
        daysLogged: activeDates.size,
        habitCompletions: habitLogs.length,
        goalsCompleted,
        journalEntries: journalEntries.length,
        learningHours,
        highlights,
        pixelLevels,
        stripLevels,
        reflectionSnippet: dailyHighlight?.highlight ?? undefined,
        financeSavingsRatePct: financeFirst?.savingsRatePct ?? null,
        financeCurrency: financeFirst?.currency ?? null,
      },
      input.privacy,
    );
  }

  @Post('shares/cards/preview')
  @UseGuards(AuthGuard)
  preview(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(shareCardPreviewSchema)) body: z.infer<typeof shareCardPreviewSchema>,
  ) {
    return this.assembleSnapshot(user.id, user.displayName, user.timezone, body);
  }

  @Get('shares/cards')
  @UseGuards(AuthGuard)
  listCards(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.shareCard.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('shares/cards')
  @UseGuards(AuthGuard)
  async saveCard(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(shareCardPreviewSchema)) body: z.infer<typeof shareCardPreviewSchema>,
  ) {
    const snapshot = await this.assembleSnapshot(user.id, user.displayName, user.timezone, body);
    return this.prisma.shareCard.create({
      data: {
        userId: user.id,
        cardType: body.cardType,
        format: body.format,
        trackingYear: body.trackingYear,
        referenceDate: body.referenceDate ? localStringToDbDate(body.referenceDate) : null,
        referenceEntityId: body.referenceEntityId ?? null,
        privacyOptionsJson: body.privacy,
        snapshotJson: snapshot as object,
      },
    });
  }

  @Delete('shares/cards/:id')
  @UseGuards(AuthGuard)
  async deleteCard(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const res = await this.prisma.shareCard.deleteMany({ where: { id, userId: user.id } });
    if (res.count === 0) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Share card not found.');
    return { deleted: true };
  }

  @Get('shares/links')
  @UseGuards(AuthGuard)
  listLinks(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.publicShareLink.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        tokenPrefix: true,
        cardType: true,
        format: true,
        viewCount: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('shares/links')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async createLink(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createShareLinkSchema)) body: z.infer<typeof createShareLinkSchema>,
  ) {
    if (!getEnv().ENABLE_PUBLIC_SHARES) {
      throw new ApiException(
        'FEATURE_DISABLED',
        HttpStatus.SERVICE_UNAVAILABLE,
        'Public share link creation is temporarily paused.',
      );
    }
    if (body.shareCardId) {
      const ownedCard = await this.prisma.shareCard.findFirst({
        where: { id: body.shareCardId, userId: user.id },
        select: { id: true },
      });
      if (!ownedCard) {
        throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Share card not found.');
      }
    }
    const snapshot = await this.assembleSnapshot(user.id, user.displayName, user.timezone, body);
    const rawToken = generateOpaqueToken(32); // 256-bit opaque token
    const expiresAt = body.expiresInDays
      ? new Date(Date.now() + body.expiresInDays * 86_400_000)
      : null;

    const link = await this.prisma.$transaction(async (tx) => {
      const row = await tx.publicShareLink.create({
        data: {
          userId: user.id,
          shareCardId: body.shareCardId ?? null,
          tokenHash: sha256Hex(rawToken),
          tokenPrefix: rawToken.slice(0, 8),
          cardType: body.cardType,
          format: body.format,
          publicSnapshotJson: snapshot as object,
          expiresAt,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: user.id,
          eventType: 'share.link_created',
          metadataJson: { linkId: row.id, cardType: row.cardType },
        },
      });
      return row;
    });

    // Raw token is returned ONCE on creation; only SHA-256 hash is persisted!
    return {
      id: link.id,
      url: `${getEnv().PUBLIC_APP_URL}/s/${rawToken}`,
      tokenPrefix: link.tokenPrefix,
      expiresAt: link.expiresAt,
      createdAt: link.createdAt,
    };
  }

  @Delete('shares/links/:id')
  @UseGuards(AuthGuard)
  async revokeLink(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const res = await this.prisma.publicShareLink.updateMany({
      where: { id, userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (res.count === 0) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Active share link not found.');
    return { revoked: true };
  }

  @Get('public/shares/:token')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  async readPublic(@Param('token') token: string, @Res({ passthrough: true }) res: Response) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!token || token.length < 20) {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Share link not found.');
    }
    const link = await this.prisma.publicShareLink.findUnique({
      where: { tokenHash: sha256Hex(token) },
    });
    if (!link) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Share link not found.');
    if (link.revokedAt || (link.expiresAt && link.expiresAt <= new Date())) {
      throw new ApiException('EXPIRED', HttpStatus.GONE, 'This share link has expired or been revoked.');
    }

    await this.prisma.publicShareLink.update({
      where: { id: link.id },
      data: { viewCount: { increment: 1 } },
    });

    return {
      cardType: link.cardType,
      format: link.format,
      snapshot: link.publicSnapshotJson,
      createdAt: link.createdAt,
    };
  }
}
