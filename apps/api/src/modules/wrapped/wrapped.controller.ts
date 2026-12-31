import { Body, Controller, Get, HttpStatus, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { daysInYear } from '@life-tracker/shared-types';
import { generateWrappedSchema } from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { sha256Hex } from '../../common/crypto';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { dbDateToLocalString, localStringToDbDate } from '../../common/pagination';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';
import { computeCurrencySummaries } from '../finance/finance-ledger.calculator';

@ApiTags('wrapped')
@Controller('wrapped')
@UseGuards(AuthGuard)
export class WrappedController {
  constructor(private readonly prisma: PrismaService) {}

  private async computePayload(userId: string, year: number, includeFinance: boolean) {
    const start = localStringToDbDate(`${year}-01-01`);
    const end = localStringToDbDate(`${year}-12-31`);

    const [habitLogs, journals, moods, workouts, learningSessions, goalsCompleted, txs] =
      await Promise.all([
        this.prisma.habitLog.findMany({ where: { userId, status: 'COMPLETED', logDate: { gte: start, lte: end } } }),
        this.prisma.journalEntry.findMany({ where: { userId, entryDate: { gte: start, lte: end } } }),
        this.prisma.moodLog.findMany({ where: { userId, entryDate: { gte: start, lte: end } } }),
        this.prisma.fitnessWorkout.findMany({ where: { userId, workoutDate: { gte: start, lte: end } } }),
        this.prisma.learningSession.findMany({ where: { userId, sessionDate: { gte: start, lte: end } } }),
        this.prisma.goal.count({ where: { userId, trackingYear: year, status: 'COMPLETED' } }),
        includeFinance
          ? this.prisma.financeTransaction.findMany({
              where: { userId, txDate: { gte: start, lte: end } },
              select: { txType: true, direction: true, amountMinor: true, currency: true, categoryId: true },
            })
          : Promise.resolve([]),
      ]);

    const activeDates = new Set<string>();
    habitLogs.forEach((h) => activeDates.add(dbDateToLocalString(h.logDate)));
    journals.forEach((j) => activeDates.add(dbDateToLocalString(j.entryDate)));
    moods.forEach((m) => activeDates.add(dbDateToLocalString(m.entryDate)));
    workouts.forEach((w) => activeDates.add(dbDateToLocalString(w.workoutDate)));
    learningSessions.forEach((l) => activeDates.add(dbDateToLocalString(l.sessionDate)));

    const wordsWritten = journals.reduce((s, j) => s + j.wordCount, 0);
    const workoutMinutes = workouts.reduce((s, w) => s + w.durationMinutes, 0);
    const learningMinutes = learningSessions.reduce((s, l) => s + l.durationMinutes, 0);
    const avgMood = moods.length
      ? Math.round((moods.reduce((s, m) => s + m.score, 0) / moods.length) * 10) / 10
      : null;

    // Never include raw currency balances or sensitive body weight in Wrapped!
    const financeHighlight = includeFinance
      ? computeCurrencySummaries(txs).map((c) => ({
          currency: c.currency,
          savingsRatePct: c.savingsRatePct,
          transactionCount: c.transactionCount,
        }))
      : null;

    const payload = {
      year,
      totalDaysInYear: daysInYear(year),
      daysLogged: activeDates.size,
      lowDataMode: activeDates.size < 7,
      habitCompletions: habitLogs.length,
      goalsCompleted,
      journalEntries: journals.length,
      wordsWritten,
      moodLogs: moods.length,
      averageMood: avgMood,
      workouts: workouts.length,
      activeHours: Math.round((workoutMinutes / 60) * 10) / 10,
      learningHours: Math.round((learningMinutes / 60) * 10) / 10,
      ...(financeHighlight ? { financeHighlights: financeHighlight } : {}),
    };

    const dataHash = sha256Hex(JSON.stringify(payload));
    return { payload, dataHash };
  }

  @Get(':year')
  async getSnapshot(@CurrentUser() user: AuthenticatedUser, @Param('year', ParseIntPipe) year: number) {
    if (year < 2000 || year > 2100) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Year out of bounds.');
    }
    const snapshot = await this.prisma.wrappedSnapshot.findUnique({
      where: { userId_year: { userId: user.id, year } },
    });
    if (!snapshot) return null;

    const includeFinance = Boolean(
      snapshot.payloadJson && typeof snapshot.payloadJson === 'object' && 'financeHighlights' in snapshot.payloadJson,
    );
    const { dataHash } = await this.computePayload(user.id, year, includeFinance);
    return {
      ...snapshot,
      isStale: dataHash !== snapshot.dataHash,
    };
  }

  @Post(':year/generate')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async generate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('year', ParseIntPipe) year: number,
    @Body(new ZodValidationPipe(generateWrappedSchema)) body: z.infer<typeof generateWrappedSchema>,
  ) {
    if (year < 2000 || year > 2100) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Year out of bounds.');
    }
    const { payload, dataHash } = await this.computePayload(user.id, year, body.includeFinance);
    return this.prisma.wrappedSnapshot.upsert({
      where: { userId_year: { userId: user.id, year } },
      create: {
        userId: user.id,
        year,
        isFinalized: body.finalize,
        payloadJson: payload,
        dataHash,
        schemaVersion: 1,
      },
      update: {
        isFinalized: body.finalize,
        payloadJson: payload,
        dataHash,
        generatedAt: new Date(),
      },
    });
  }
}
