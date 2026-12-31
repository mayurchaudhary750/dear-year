import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { getTodayInTimezone, isValidLocalDate } from '@life-tracker/shared-types';
import {
  createLearningItemSchema,
  createLearningNoteSchema,
  createLearningSessionSchema,
  updateLearningItemSchema,
  updateLearningSessionSchema,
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
import {
  assertYearWritable,
  parseEnumQuery,
  parseOptionalStringQuery,
  parseOptionalUuidQuery,
  parseYearQuery,
  UuidParamPipe,
} from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('learning')
@Controller('learning')
@UseGuards(AuthGuard)
export class LearningController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('items')
  async listItems(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') statusRaw?: unknown,
    @Query('type') typeRaw?: unknown,
    @Query('q') qRaw?: unknown,
  ) {
    const status = parseEnumQuery(statusRaw, ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'PAUSED', 'DROPPED'] as const, 'status');
    const type = parseEnumQuery(
      typeRaw,
      ['BOOK', 'COURSE', 'ARTICLE', 'VIDEO', 'PODCAST', 'PROJECT', 'PAPER', 'OTHER'] as const,
      'type',
    );
    const q = parseOptionalStringQuery(qRaw, 'q');
    const items = await this.prisma.learningItem.findMany({
      where: {
        userId: user.id,
        ...(status ? { status } : {}),
        ...(type ? { itemType: type } : {}),
        ...(q?.trim() ? { title: { contains: q.trim(), mode: 'insensitive' } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
    return items.map((i) => ({
      ...i,
      startedDate: i.startedDate ? dbDateToLocalString(i.startedDate) : null,
      finishedDate: i.finishedDate ? dbDateToLocalString(i.finishedDate) : null,
    }));
  }

  @Post('items')
  async createItem(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createLearningItemSchema)) body: z.infer<typeof createLearningItemSchema>,
  ) {
    if (body.startedDate && body.finishedDate && body.finishedDate < body.startedDate) {
      throw new ApiException(
        'VALIDATION_ERROR',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'finishedDate must be on or after startedDate.',
      );
    }
    const row = await this.prisma.learningItem.create({
      data: {
        userId: user.id,
        itemType: body.itemType,
        title: body.title,
        authorOrSource: body.authorOrSource ?? null,
        url: body.url ?? null,
        status: body.status,
        progressUnit: body.progressUnit,
        progressCurrent: body.progressCurrent,
        progressTotal: body.progressTotal ?? null,
        startedDate: body.startedDate ? localStringToDbDate(body.startedDate) : null,
        finishedDate: body.finishedDate ? localStringToDbDate(body.finishedDate) : null,
        rating: body.rating ?? null,
        tags: body.tags,
      },
    });
    return {
      ...row,
      startedDate: row.startedDate ? dbDateToLocalString(row.startedDate) : null,
      finishedDate: row.finishedDate ? dbDateToLocalString(row.finishedDate) : null,
    };
  }

  @Get('items/:id')
  async getItem(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const item = await this.prisma.learningItem.findFirst({
      where: { id, userId: user.id },
      include: {
        notes: { orderBy: { createdAt: 'desc' } },
        sessions: { orderBy: { sessionDate: 'desc' }, take: 30 },
      },
    });
    if (!item) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Learning item not found.');
    return {
      ...item,
      startedDate: item.startedDate ? dbDateToLocalString(item.startedDate) : null,
      finishedDate: item.finishedDate ? dbDateToLocalString(item.finishedDate) : null,
      sessions: item.sessions.map((s) => ({ ...s, sessionDate: dbDateToLocalString(s.sessionDate) })),
    };
  }

  @Patch('items/:id')
  async updateItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateLearningItemSchema)) body: z.infer<typeof updateLearningItemSchema>,
  ) {
    const existing = await this.prisma.learningItem.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Learning item not found.');
    const nextStarted =
      body.startedDate !== undefined
        ? body.startedDate
        : existing.startedDate
          ? dbDateToLocalString(existing.startedDate)
          : null;
    const nextFinished =
      body.finishedDate !== undefined
        ? body.finishedDate
        : existing.finishedDate
          ? dbDateToLocalString(existing.finishedDate)
          : null;
    if (nextStarted && nextFinished && nextFinished < nextStarted) {
      throw new ApiException(
        'VALIDATION_ERROR',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'finishedDate must be on or after startedDate.',
      );
    }
    const updated = await this.prisma.learningItem.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.authorOrSource !== undefined ? { authorOrSource: body.authorOrSource } : {}),
        ...(body.url !== undefined ? { url: body.url } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.progressCurrent !== undefined ? { progressCurrent: body.progressCurrent } : {}),
        ...(body.progressTotal !== undefined ? { progressTotal: body.progressTotal } : {}),
        ...(body.startedDate !== undefined
          ? { startedDate: body.startedDate ? localStringToDbDate(body.startedDate) : null }
          : {}),
        ...(body.finishedDate !== undefined
          ? { finishedDate: body.finishedDate ? localStringToDbDate(body.finishedDate) : null }
          : {}),
        ...(body.rating !== undefined ? { rating: body.rating } : {}),
        ...(body.tags !== undefined ? { tags: body.tags } : {}),
      },
    });
    return {
      ...updated,
      startedDate: updated.startedDate ? dbDateToLocalString(updated.startedDate) : null,
      finishedDate: updated.finishedDate ? dbDateToLocalString(updated.finishedDate) : null,
    };
  }

  @Delete('items/:id')
  async deleteItem(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const res = await this.prisma.learningItem.deleteMany({ where: { id, userId: user.id } });
    if (res.count === 0) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Learning item not found.');
    return { deleted: true };
  }

  @Post('items/:id/notes')
  async addNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(createLearningNoteSchema)) body: { bodyMarkdown: string },
  ) {
    const item = await this.prisma.learningItem.findFirst({ where: { id, userId: user.id } });
    if (!item) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Learning item not found.');
    return this.prisma.learningNote.create({
      data: { learningItemId: id, userId: user.id, bodyMarkdown: body.bodyMarkdown },
    });
  }

  @Patch('items/:id/notes/:noteId')
  async updateNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Param('noteId', UuidParamPipe) noteId: string,
    @Body(new ZodValidationPipe(createLearningNoteSchema)) body: { bodyMarkdown: string },
  ) {
    const existing = await this.prisma.learningNote.findFirst({
      where: { id: noteId, learningItemId: id, userId: user.id },
    });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Note not found.');
    return this.prisma.learningNote.update({
      where: { id: noteId },
      data: { bodyMarkdown: body.bodyMarkdown },
    });
  }

  @Delete('items/:id/notes/:noteId')
  async deleteNote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Param('noteId', UuidParamPipe) noteId: string,
  ) {
    const res = await this.prisma.learningNote.deleteMany({
      where: { id: noteId, learningItemId: id, userId: user.id },
    });
    if (res.count === 0) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Note not found.');
    return { deleted: true };
  }

  @Get('sessions')
  async listSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Query('itemId') itemIdRaw?: unknown,
    @Query('from') fromRaw?: unknown,
    @Query('to') toRaw?: unknown,
    @Query('cursor') cursorRaw?: unknown,
    @Query('limit') limitRaw?: unknown,
  ) {
    const itemId = parseOptionalUuidQuery(itemIdRaw, 'itemId');
    const from = parseOptionalStringQuery(fromRaw, 'from');
    const to = parseOptionalStringQuery(toRaw, 'to');
    const limit = clampLimit(typeof limitRaw === 'string' ? limitRaw : undefined);
    const cursor = decodeCursor(cursorRaw);
    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (from && isValidLocalDate(from)) dateFilter.gte = localStringToDbDate(from);
    if (to && isValidLocalDate(to)) dateFilter.lte = localStringToDbDate(to);
    const rows = await this.prisma.learningSession.findMany({
      where: {
        userId: user.id,
        ...(itemId ? { learningItemId: itemId } : {}),
        ...(Object.keys(dateFilter).length > 0 ? { sessionDate: dateFilter } : {}),
        ...(cursor && isValidLocalDate(cursor.d)
          ? {
              OR: [
                { sessionDate: { lt: localStringToDbDate(cursor.d) } },
                { sessionDate: localStringToDbDate(cursor.d), id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ sessionDate: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    return {
      data: page.map((s) => ({ ...s, sessionDate: dbDateToLocalString(s.sessionDate) })),
      pageInfo: {
        nextCursor: hasMore && last ? encodeCursor({ d: dbDateToLocalString(last.sessionDate), id: last.id }) : null,
        hasMore,
        limit,
      },
    };
  }

  @Post('sessions')
  async createSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createLearningSessionSchema)) body: z.infer<typeof createLearningSessionSchema>,
  ) {
    await assertYearWritable(this.prisma, user.id, Number(body.sessionDate.slice(0, 4)));
    return this.prisma.$transaction(async (tx) => {
      let item = null;
      if (body.learningItemId) {
        item = await tx.learningItem.findFirst({ where: { id: body.learningItemId, userId: user.id } });
        if (!item) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Learning item not found.');
      }
      const session = await tx.learningSession.create({
        data: {
          userId: user.id,
          learningItemId: item?.id ?? null,
          sessionDate: localStringToDbDate(body.sessionDate),
          topic: body.topic,
          durationMinutes: body.durationMinutes,
          progressDelta: body.progressDelta ?? null,
          focusRating: body.focusRating ?? null,
          summary: body.summary ?? null,
        },
      });
      if (item && body.progressDelta && body.progressDelta > 0) {
        const rawNext = item.progressCurrent + body.progressDelta;
        const capped = item.progressTotal ? Math.min(item.progressTotal, rawNext) : rawNext;
        const hitGoal = Boolean(item.progressTotal && capped >= item.progressTotal);
        const nextStatus = hitGoal
          ? item.status === 'DROPPED'
            ? 'DROPPED'
            : 'COMPLETED'
          : item.status === 'PLANNED'
            ? 'IN_PROGRESS'
            : item.status;
        await tx.learningItem.update({
          where: { id: item.id },
          data: {
            progressCurrent: capped,
            status: nextStatus,
            ...(hitGoal && !item.finishedDate && nextStatus === 'COMPLETED'
              ? { finishedDate: localStringToDbDate(body.sessionDate) }
              : {}),
          },
        });
      }
      return { ...session, sessionDate: dbDateToLocalString(session.sessionDate) };
    });
  }

  @Patch('sessions/:id')
  async updateSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateLearningSessionSchema)) body: z.infer<typeof updateLearningSessionSchema>,
  ) {
    const existing = await this.prisma.learningSession.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Session not found.');
    await assertYearWritable(this.prisma, user.id, Number(dbDateToLocalString(existing.sessionDate).slice(0, 4)));
    if (body.sessionDate) await assertYearWritable(this.prisma, user.id, Number(body.sessionDate.slice(0, 4)));

    return this.prisma.$transaction(async (tx) => {
      const nextItemId = body.learningItemId !== undefined ? body.learningItemId : existing.learningItemId;
      const oldDelta = existing.progressDelta ?? 0;
      const nextDelta = body.progressDelta !== undefined ? (body.progressDelta ?? 0) : oldDelta;

      if (nextItemId && nextItemId !== existing.learningItemId) {
        const targetItem = await tx.learningItem.findFirst({ where: { id: nextItemId, userId: user.id } });
        if (!targetItem) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Learning item not found.');
      }

      const row = await tx.learningSession.update({
        where: { id },
        data: {
          ...(body.learningItemId !== undefined ? { learningItemId: body.learningItemId } : {}),
          ...(body.sessionDate !== undefined ? { sessionDate: localStringToDbDate(body.sessionDate) } : {}),
          ...(body.topic !== undefined ? { topic: body.topic } : {}),
          ...(body.durationMinutes !== undefined ? { durationMinutes: body.durationMinutes } : {}),
          ...(body.progressDelta !== undefined ? { progressDelta: body.progressDelta } : {}),
          ...(body.focusRating !== undefined ? { focusRating: body.focusRating } : {}),
          ...(body.summary !== undefined ? { summary: body.summary } : {}),
        },
      });

      if (existing.learningItemId === nextItemId) {
        const diff = nextDelta - oldDelta;
        if (existing.learningItemId && diff !== 0) {
          const item = await tx.learningItem.findUnique({ where: { id: existing.learningItemId } });
          if (item) {
            const rawNext = Math.max(0, item.progressCurrent + diff);
            const capped = item.progressTotal ? Math.min(item.progressTotal, rawNext) : rawNext;
            await tx.learningItem.update({
              where: { id: item.id },
              data: { progressCurrent: capped },
            });
          }
        }
      } else {
        if (existing.learningItemId && oldDelta > 0) {
          const oldItem = await tx.learningItem.findUnique({ where: { id: existing.learningItemId } });
          if (oldItem) {
            await tx.learningItem.update({
              where: { id: oldItem.id },
              data: { progressCurrent: Math.max(0, oldItem.progressCurrent - oldDelta) },
            });
          }
        }
        if (nextItemId && nextDelta > 0) {
          const newItem = await tx.learningItem.findUnique({ where: { id: nextItemId } });
          if (newItem) {
            const rawNext = newItem.progressCurrent + nextDelta;
            const capped = newItem.progressTotal ? Math.min(newItem.progressTotal, rawNext) : rawNext;
            await tx.learningItem.update({
              where: { id: newItem.id },
              data: { progressCurrent: capped },
            });
          }
        }
      }
      return { ...row, sessionDate: dbDateToLocalString(row.sessionDate) };
    });
  }

  @Delete('sessions/:id')
  async deleteSession(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const existing = await this.prisma.learningSession.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Session not found.');
    await assertYearWritable(this.prisma, user.id, Number(dbDateToLocalString(existing.sessionDate).slice(0, 4)));
    await this.prisma.$transaction(async (tx) => {
      await tx.learningSession.delete({ where: { id } });
      if (existing.learningItemId && existing.progressDelta && existing.progressDelta > 0) {
        const item = await tx.learningItem.findUnique({ where: { id: existing.learningItemId } });
        if (item) {
          await tx.learningItem.update({
            where: { id: item.id },
            data: { progressCurrent: Math.max(0, item.progressCurrent - existing.progressDelta) },
          });
        }
      }
    });
    return { deleted: true };
  }

  @Get('summary')
  async summary(@CurrentUser() user: AuthenticatedUser, @Query('year') yearStr?: string) {
    const fallbackYear = Number(getTodayInTimezone(user.timezone).slice(0, 4));
    const year = parseYearQuery(yearStr, fallbackYear);
    const start = localStringToDbDate(`${year}-01-01`);
    const end = localStringToDbDate(`${year}-12-31`);

    const [sessions, completedItems] = await Promise.all([
      this.prisma.learningSession.findMany({
        where: { userId: user.id, sessionDate: { gte: start, lte: end } },
      }),
      this.prisma.learningItem.count({
        where: { userId: user.id, status: 'COMPLETED', finishedDate: { gte: start, lte: end } },
      }),
    ]);

    const totalMinutes = sessions.reduce((s, x) => s + x.durationMinutes, 0);
    return {
      year,
      totalMinutes,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      sessionCount: sessions.length,
      completedItems,
    };
  }
}
