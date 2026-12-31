import { Body, Controller, Delete, Get, HttpStatus, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { isValidLocalDate, parseLocalDate } from '@life-tracker/shared-types';
import { createMoodLogSchema, updateMoodLogSchema } from '@life-tracker/validation';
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

@ApiTags('mood')
@Controller('mood-logs')
@UseGuards(AuthGuard)
export class MoodController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') fromRaw?: unknown,
    @Query('to') toRaw?: unknown,
    @Query('cursor') cursorRaw?: unknown,
    @Query('limit') limitRaw?: unknown,
  ) {
    const from = parseOptionalStringQuery(fromRaw, 'from');
    const to = parseOptionalStringQuery(toRaw, 'to');
    const limit = clampLimit(typeof limitRaw === 'string' ? limitRaw : undefined);
    const cursor = decodeCursor(cursorRaw);
    const cursorTime = cursor?.t && !Number.isNaN(Date.parse(cursor.t)) ? new Date(cursor.t) : null;
    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (from && isValidLocalDate(from)) dateFilter.gte = localStringToDbDate(from);
    if (to && isValidLocalDate(to)) dateFilter.lte = localStringToDbDate(to);
    const rows = await this.prisma.moodLog.findMany({
      where: {
        userId: user.id,
        ...(Object.keys(dateFilter).length > 0 ? { entryDate: dateFilter } : {}),
        ...(cursor && isValidLocalDate(cursor.d)
          ? {
              OR: cursorTime
                ? [
                    { entryDate: { lt: localStringToDbDate(cursor.d) } },
                    { entryDate: localStringToDbDate(cursor.d), loggedAt: { lt: cursorTime } },
                    { entryDate: localStringToDbDate(cursor.d), loggedAt: cursorTime, id: { lt: cursor.id } },
                  ]
                : [
                    { entryDate: { lt: localStringToDbDate(cursor.d) } },
                    { entryDate: localStringToDbDate(cursor.d), id: { lt: cursor.id } },
                  ],
            }
          : {}),
      },
      orderBy: [{ entryDate: 'desc' }, { loggedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    return {
      data: page.map((m) => ({ ...m, entryDate: dbDateToLocalString(m.entryDate) })),
      pageInfo: {
        nextCursor:
          hasMore && last
            ? encodeCursor({ d: dbDateToLocalString(last.entryDate), id: last.id, t: last.loggedAt.toISOString() })
            : null,
        hasMore,
        limit,
      },
    };
  }

  @Get('summary')
  async summary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') fromRaw?: unknown,
    @Query('to') toRaw?: unknown,
  ) {
    const from = parseOptionalStringQuery(fromRaw, 'from');
    const to = parseOptionalStringQuery(toRaw, 'to');
    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (from && isValidLocalDate(from)) dateFilter.gte = localStringToDbDate(from);
    if (to && isValidLocalDate(to)) dateFilter.lte = localStringToDbDate(to);
    const logs = await this.prisma.moodLog.findMany({
      where: {
        userId: user.id,
        ...(Object.keys(dateFilter).length > 0 ? { entryDate: dateFilter } : {}),
      },
    });
    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const factorBuckets = new Map<string, { sum: number; count: number }>();
    let totalScore = 0;

    for (const l of logs) {
      totalScore += l.score;
      distribution[l.score] = (distribution[l.score] ?? 0) + 1;
      for (const f of l.factors) {
        const cur = factorBuckets.get(f) ?? { sum: 0, count: 0 };
        factorBuckets.set(f, { sum: cur.sum + l.score, count: cur.count + 1 });
      }
    }

    return {
      sampleSize: logs.length,
      averageScore: logs.length ? Math.round((totalScore / logs.length) * 100) / 100 : null,
      distribution,
      factorAverages: Array.from(factorBuckets.entries())
        .map(([factor, v]) => ({
          factor,
          sampleSize: v.count,
          avgScore: Math.round((v.sum / v.count) * 100) / 100,
          meetsMinimumSample: v.count >= 3,
        }))
        .sort((a, b) => b.sampleSize - a.sampleSize),
      disclaimer: 'Observational patterns, not causation or clinical advice.',
    };
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createMoodLogSchema)) body: z.infer<typeof createMoodLogSchema>,
  ) {
    await assertYearWritable(this.prisma, user.id, parseLocalDate(body.entryDate).year);
    const row = await this.prisma.moodLog.create({
      data: {
        userId: user.id,
        entryDate: localStringToDbDate(body.entryDate),
        loggedAt: body.loggedAt ? new Date(body.loggedAt) : new Date(),
        score: body.score,
        energy: body.energy ?? null,
        stress: body.stress ?? null,
        factors: body.factors,
        note: body.note ?? null,
      },
    });
    return { ...row, entryDate: dbDateToLocalString(row.entryDate) };
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateMoodLogSchema)) body: z.infer<typeof updateMoodLogSchema>,
  ) {
    const existing = await this.prisma.moodLog.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Mood log not found.');
    await assertYearWritable(this.prisma, user.id, parseLocalDate(dbDateToLocalString(existing.entryDate)).year);
    if (body.entryDate) await assertYearWritable(this.prisma, user.id, parseLocalDate(body.entryDate).year);
    const row = await this.prisma.moodLog.update({
      where: { id },
      data: {
        ...(body.entryDate !== undefined ? { entryDate: localStringToDbDate(body.entryDate) } : {}),
        ...(body.loggedAt !== undefined ? { loggedAt: new Date(body.loggedAt) } : {}),
        ...(body.score !== undefined ? { score: body.score } : {}),
        ...(body.energy !== undefined ? { energy: body.energy } : {}),
        ...(body.stress !== undefined ? { stress: body.stress } : {}),
        ...(body.factors !== undefined ? { factors: body.factors } : {}),
        ...(body.note !== undefined ? { note: body.note } : {}),
      },
    });
    return { ...row, entryDate: dbDateToLocalString(row.entryDate) };
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const existing = await this.prisma.moodLog.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Mood log not found.');
    await assertYearWritable(this.prisma, user.id, parseLocalDate(dbDateToLocalString(existing.entryDate)).year);
    await this.prisma.moodLog.delete({ where: { id } });
    return { deleted: true };
  }
}
