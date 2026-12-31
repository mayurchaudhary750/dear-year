import { Body, Controller, Get, HttpStatus, Param, Post, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { createExportJobSchema } from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { getEnv } from '../../common/env.schema';
import { localStringToDbDate } from '../../common/pagination';
import { UuidParamPipe } from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';
import { PrivateStorageService } from '../../infrastructure/storage.service';
import { buildZipBufferAsync, toCsv, type ZipEntry } from '../../infrastructure/zip-builder';

const EXPORT_TTL_MS = 48 * 60 * 60 * 1000;
const STALE_PROCESSING_MS = 15 * 60 * 1000;

@ApiTags('exports')
@Controller('exports')
@UseGuards(AuthGuard)
export class ExportsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: PrivateStorageService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser) {
    const jobs = await this.prisma.exportJob.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        format: true,
        status: true,
        yearFilter: true,
        sizeBytes: true,
        errorCode: true,
        requestedAt: true,
        completedAt: true,
        expiresAt: true,
      },
      orderBy: { requestedAt: 'desc' },
      take: 25,
    });
    return jobs.map((j) => ({ ...j, sizeBytes: j.sizeBytes ? j.sizeBytes.toString() : null }));
  }

  @Get(':id')
  async getOne(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const job = await this.prisma.exportJob.findFirst({
      where: { id, userId: user.id },
      select: {
        id: true,
        format: true,
        status: true,
        yearFilter: true,
        sizeBytes: true,
        errorCode: true,
        requestedAt: true,
        completedAt: true,
        expiresAt: true,
      },
    });
    if (!job) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Export job not found.');
    return { ...job, sizeBytes: job.sizeBytes ? job.sizeBytes.toString() : null };
  }

  @Post()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createExportJobSchema)) body: z.infer<typeof createExportJobSchema>,
  ) {
    if (!getEnv().ENABLE_EXPORTS) {
      throw new ApiException(
        'FEATURE_DISABLED',
        HttpStatus.SERVICE_UNAVAILABLE,
        'Data exports are temporarily paused.',
      );
    }
    const staleCutoff = new Date(Date.now() - STALE_PROCESSING_MS);
    const job = await this.prisma.$transaction(async (tx) => {
      // Serialize concurrent export requests per user row so activeCount check cannot race.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`;
      await tx.exportJob.updateMany({
        where: { userId: user.id, status: 'PROCESSING', requestedAt: { lt: staleCutoff } },
        data: { status: 'FAILED', errorCode: 'EXPORT_STALE_TIMEOUT' },
      });
      const activeCount = await tx.exportJob.count({
        where: { userId: user.id, status: 'PROCESSING' },
      });
      if (activeCount >= 1) {
        throw new ApiException(
          'RATE_LIMITED',
          HttpStatus.TOO_MANY_REQUESTS,
          'An export is already in progress. Please wait for it to finish.',
        );
      }
      return tx.exportJob.create({
        data: {
          userId: user.id,
          format: body.format,
          status: 'PROCESSING',
          yearFilter: body.yearFilter ?? null,
        },
      });
    });

    const dateFilter = body.yearFilter
      ? { gte: localStringToDbDate(`${body.yearFilter}-01-01`), lte: localStringToDbDate(`${body.yearFilter}-12-31`) }
      : undefined;

    let storageKey: string | null = null;
    let storageWritten = false;
    try {
      // Explicitly exclude passwordHash, authSessions, verificationTokens, tokenHash & storageKey!
      const [
        profile,
        preferences,
        modulePreferences,
        trackingYears,
        dailyEntries,
        habits,
        habitLogs,
        goals,
        journalEntries,
        tags,
        moodLogs,
        workouts,
        weightLogs,
        wellnessDailyMetrics,
        financeAccounts,
        financeCategories,
        financeTransactions,
        financeBudgets,
        learningItems,
        learningSessions,
        countdowns,
        wrappedSnapshots,
        shareCards,
        publicShareLinks,
        mediaAssets,
      ] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: user.id },
          select: { id: true, email: true, displayName: true, handle: true, bio: true, createdAt: true },
        }),
        this.prisma.userPreference.findUnique({ where: { userId: user.id } }),
        this.prisma.userModulePreference.findMany({ where: { userId: user.id } }),
        this.prisma.trackingYear.findMany({ where: { userId: user.id } }),
        this.prisma.dailyEntry.findMany({ where: { userId: user.id, ...(dateFilter ? { entryDate: dateFilter } : {}) } }),
        this.prisma.habit.findMany({ where: { userId: user.id }, include: { schedules: true, statusPeriods: true } }),
        this.prisma.habitLog.findMany({ where: { userId: user.id, ...(dateFilter ? { logDate: dateFilter } : {}) } }),
        this.prisma.goal.findMany({
          where: { userId: user.id, ...(body.yearFilter ? { trackingYear: body.yearFilter } : {}) },
          include: { milestones: true, progressLogs: true, habitLinks: true },
        }),
        this.prisma.journalEntry.findMany({ where: { userId: user.id, ...(dateFilter ? { entryDate: dateFilter } : {}) } }),
        this.prisma.tag.findMany({ where: { userId: user.id } }),
        this.prisma.moodLog.findMany({ where: { userId: user.id, ...(dateFilter ? { entryDate: dateFilter } : {}) } }),
        this.prisma.fitnessWorkout.findMany({ where: { userId: user.id, ...(dateFilter ? { workoutDate: dateFilter } : {}) } }),
        this.prisma.bodyWeightLog.findMany({ where: { userId: user.id, ...(dateFilter ? { logDate: dateFilter } : {}) } }),
        this.prisma.wellnessDailyMetric.findMany({ where: { userId: user.id, ...(dateFilter ? { metricDate: dateFilter } : {}) } }),
        this.prisma.financeAccount.findMany({ where: { userId: user.id } }),
        this.prisma.financeCategory.findMany({ where: { userId: user.id } }),
        this.prisma.financeTransaction.findMany({ where: { userId: user.id, ...(dateFilter ? { txDate: dateFilter } : {}) } }),
        this.prisma.financeBudget.findMany({ where: { userId: user.id, ...(body.yearFilter ? { year: body.yearFilter } : {}) } }),
        this.prisma.learningItem.findMany({ where: { userId: user.id }, include: { notes: true } }),
        this.prisma.learningSession.findMany({ where: { userId: user.id, ...(dateFilter ? { sessionDate: dateFilter } : {}) } }),
        this.prisma.countdownEvent.findMany({ where: { userId: user.id } }),
        this.prisma.wrappedSnapshot.findMany({ where: { userId: user.id, ...(body.yearFilter ? { year: body.yearFilter } : {}) } }),
        this.prisma.shareCard.findMany({ where: { userId: user.id, ...(body.yearFilter ? { trackingYear: body.yearFilter } : {}) } }),
        this.prisma.publicShareLink.findMany({
          where: { userId: user.id },
          select: { id: true, tokenPrefix: true, cardType: true, format: true, viewCount: true, expiresAt: true, revokedAt: true, createdAt: true },
        }),
        body.format === 'FULL_ZIP'
          ? this.prisma.mediaAsset.findMany({ where: { userId: user.id, status: 'READY' } })
          : Promise.resolve([]),
      ]);

      const manifest = {
        schemaVersion: 2,
        exportedAt: new Date().toISOString(),
        yearFilter: body.yearFilter ?? 'ALL',
        format: body.format,
        counts: {
          dailyEntries: dailyEntries.length,
          habits: habits.length,
          habitLogs: habitLogs.length,
          goals: goals.length,
          journalEntries: journalEntries.length,
          moodLogs: moodLogs.length,
          workouts: workouts.length,
          weightLogs: weightLogs.length,
          wellnessDailyMetrics: wellnessDailyMetrics.length,
          financeTransactions: financeTransactions.length,
          learningSessions: learningSessions.length,
          countdowns: countdowns.length,
        },
      };

      const bigIntSafe = (_k: string, v: unknown) => (typeof v === 'bigint' ? v.toString() : v);
      let buffer: Buffer;
      let ext: string;

      if (body.format === 'JSON') {
        const archive = {
          manifest,
          profile,
          preferences,
          modulePreferences,
          trackingYears,
          dailyEntries,
          habits,
          habitLogs,
          goals,
          journalEntries,
          tags,
          moodLogs,
          workouts,
          weightLogs,
          wellnessDailyMetrics,
          financeAccounts,
          financeCategories,
          financeTransactions,
          financeBudgets,
          learningItems,
          learningSessions,
          countdowns,
          wrappedSnapshots,
          shareCards,
          publicShareLinks,
        };
        buffer = Buffer.from(JSON.stringify(archive, bigIntSafe, 2), 'utf8');
        ext = 'json';
      } else {
        const asRows = (v: unknown) => v as Array<Record<string, unknown>>;
        const entries: ZipEntry[] = [
          { name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2)) },
          { name: 'profile.csv', data: Buffer.from(toCsv(profile ? [profile as unknown as Record<string, unknown>] : [])) },
          { name: 'preferences.csv', data: Buffer.from(toCsv(preferences ? [preferences as unknown as Record<string, unknown>] : [])) },
          { name: 'module_preferences.csv', data: Buffer.from(toCsv(asRows(modulePreferences))) },
          { name: 'tracking_years.csv', data: Buffer.from(toCsv(asRows(trackingYears))) },
          { name: 'daily_entries.csv', data: Buffer.from(toCsv(asRows(dailyEntries))) },
          { name: 'habits.csv', data: Buffer.from(toCsv(asRows(habits))) },
          { name: 'habit_logs.csv', data: Buffer.from(toCsv(asRows(habitLogs))) },
          { name: 'goals.csv', data: Buffer.from(toCsv(asRows(goals))) },
          { name: 'journal_entries.csv', data: Buffer.from(toCsv(asRows(journalEntries))) },
          { name: 'tags.csv', data: Buffer.from(toCsv(asRows(tags))) },
          { name: 'mood_logs.csv', data: Buffer.from(toCsv(asRows(moodLogs))) },
          { name: 'fitness_workouts.csv', data: Buffer.from(toCsv(asRows(workouts))) },
          { name: 'weight_logs.csv', data: Buffer.from(toCsv(asRows(weightLogs))) },
          { name: 'wellness_daily_metrics.csv', data: Buffer.from(toCsv(asRows(wellnessDailyMetrics))) },
          { name: 'finance_accounts.csv', data: Buffer.from(toCsv(asRows(financeAccounts))) },
          { name: 'finance_categories.csv', data: Buffer.from(toCsv(asRows(financeCategories))) },
          { name: 'finance_transactions.csv', data: Buffer.from(toCsv(asRows(financeTransactions))) },
          { name: 'finance_budgets.csv', data: Buffer.from(toCsv(asRows(financeBudgets))) },
          { name: 'learning_items.csv', data: Buffer.from(toCsv(asRows(learningItems))) },
          { name: 'learning_sessions.csv', data: Buffer.from(toCsv(asRows(learningSessions))) },
          { name: 'countdowns.csv', data: Buffer.from(toCsv(asRows(countdowns))) },
          { name: 'wrapped_snapshots.csv', data: Buffer.from(toCsv(asRows(wrappedSnapshots))) },
          { name: 'share_cards.csv', data: Buffer.from(toCsv(asRows(shareCards))) },
          { name: 'public_share_links.csv', data: Buffer.from(toCsv(asRows(publicShareLinks))) },
        ];
        for (const asset of mediaAssets) {
          try {
            const bytes = await this.storage.getObject(asset.storageKey);
            const safeExt = asset.mimeType === 'image/png' ? 'png' : asset.mimeType === 'image/webp' ? 'webp' : 'jpg';
            entries.push({ name: `media/${asset.id}.${safeExt}`, data: bytes });
          } catch {
            // Skip missing object gracefully without aborting export.
          }
        }
        buffer = await buildZipBufferAsync(entries);
        ext = 'zip';
      }

      storageKey = `exports/${user.id}/${job.id}.${ext}`;
      await this.storage.putObject(storageKey, buffer);
      storageWritten = true;

      const completed = await this.prisma.exportJob.update({
        where: { id: job.id },
        data: {
          status: 'COMPLETED',
          storageKey,
          sizeBytes: BigInt(buffer.length),
          completedAt: new Date(),
          expiresAt: new Date(Date.now() + EXPORT_TTL_MS),
        },
      });
      await this.prisma.auditLog.create({
        data: { userId: user.id, eventType: 'export.completed', metadataJson: { exportId: job.id, format: body.format } },
      });
      return {
        id: completed.id,
        format: completed.format,
        status: completed.status,
        yearFilter: completed.yearFilter,
        sizeBytes: completed.sizeBytes?.toString() ?? null,
        requestedAt: completed.requestedAt,
        completedAt: completed.completedAt,
        expiresAt: completed.expiresAt,
      };
    } catch {
      if (storageWritten && storageKey) {
        await this.storage.deleteObject(storageKey).catch(() => undefined);
      }
      await this.prisma.exportJob
        .updateMany({
          where: { id: job.id, status: 'PROCESSING' },
          data: { status: 'FAILED', errorCode: 'EXPORT_GENERATION_FAILED' },
        })
        .catch(() => undefined);
      throw new ApiException('INTERNAL_ERROR', HttpStatus.INTERNAL_SERVER_ERROR, 'Failed to generate export archive.');
    }
  }

  @Get(':id/download')
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Res() res: Response,
  ) {
    const job = await this.prisma.exportJob.findFirst({ where: { id, userId: user.id } });
    if (!job || job.status !== 'COMPLETED' || !job.storageKey) {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Export file not found.');
    }
    if (job.expiresAt && job.expiresAt <= new Date()) {
      throw new ApiException('NOT_FOUND', HttpStatus.GONE, 'Export link has expired.');
    }
    let buf: Buffer;
    try {
      buf = await this.storage.getObject(job.storageKey);
    } catch {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Export file is no longer available.');
    }
    const isJson = job.format === 'JSON';
    res.setHeader('Content-Type', isJson ? 'application/json; charset=utf-8' : 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="life-tracker-export-${job.yearFilter ?? 'all'}.${isJson ? 'json' : 'zip'}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buf);
  }
}
