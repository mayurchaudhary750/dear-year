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
import { getTodayInTimezone, isValidLocalDate, parseLocalDate } from '@life-tracker/shared-types';
import {
  createJournalEntrySchema,
  createTagSchema,
  updateJournalEntrySchema,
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
  parseYearQuery,
  UuidParamPipe,
} from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';
import { getEnv } from '../../common/env.schema';
import { PrivateStorageService } from '../../infrastructure/storage.service';

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

@ApiTags('journal')
@Controller()
@UseGuards(AuthGuard)
export class JournalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: PrivateStorageService,
  ) {}

  private serializeEntry(entry: {
    entryDate: Date;
    media: Array<{ mediaAsset: { id: string; mimeType: string }; altText: string | null; caption: string | null; sortOrder: number }>;
    tags: Array<{ tag: { id: string; name: string; slug: string } }>;
    [key: string]: unknown;
  }) {
    const apiBase = getEnv().API_BASE_URL;
    return {
      ...entry,
      entryDate: dbDateToLocalString(entry.entryDate),
      tags: entry.tags.map((t) => t.tag),
      media: entry.media.map((m) => {
        const signed = this.storage.signActionToken(m.mediaAsset.id, 'read');
        return {
          mediaAssetId: m.mediaAsset.id,
          mimeType: m.mediaAsset.mimeType,
          altText: m.altText,
          caption: m.caption,
          sortOrder: m.sortOrder,
          url: `${apiBase}/api/v1/media/${m.mediaAsset.id}/file?token=${encodeURIComponent(signed.token)}`,
          expiresAt: signed.expiresAt,
        };
      }),
    };
  }

  private async verifyOwnershipOfRelations(
    userId: string,
    tagIds?: string[],
    mediaAssetIds?: string[],
  ) {
    if (tagIds?.length) {
      const unique = Array.from(new Set(tagIds));
      const found = await this.prisma.tag.count({ where: { userId, id: { in: unique } } });
      if (found !== unique.length) {
        throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'One or more tags were not found.');
      }
    }
    if (mediaAssetIds?.length) {
      const unique = Array.from(new Set(mediaAssetIds));
      const found = await this.prisma.mediaAsset.count({
        where: { userId, id: { in: unique }, status: 'READY' },
      });
      if (found !== unique.length) {
        throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'One or more ready media assets were not found.');
      }
    }
  }

  @Get('journal')
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('year') yearRaw?: unknown,
    @Query('type') typeRaw?: unknown,
    @Query('favorite') favoriteRaw?: unknown,
    @Query('tag') tagRaw?: unknown,
    @Query('hasMedia') hasMediaRaw?: unknown,
    @Query('q') qRaw?: unknown,
    @Query('cursor') cursorRaw?: unknown,
    @Query('limit') limitRaw?: unknown,
  ) {
    const yearStr = parseOptionalStringQuery(yearRaw, 'year');
    const year = yearStr !== undefined ? parseYearQuery(yearStr, 0) : undefined;
    const type = parseEnumQuery(typeRaw, ['JOURNAL', 'MEMORY', 'GRATITUDE', 'REFLECTION'] as const, 'type');
    const favorite = parseOptionalStringQuery(favoriteRaw, 'favorite');
    const tag = parseOptionalStringQuery(tagRaw, 'tag');
    const hasMedia = parseOptionalStringQuery(hasMediaRaw, 'hasMedia');
    const q = parseOptionalStringQuery(qRaw, 'q');
    const limit = clampLimit(typeof limitRaw === 'string' ? limitRaw : undefined);
    const cursor = decodeCursor(cursorRaw);

    const where = {
      userId: user.id,
      ...(year !== undefined
        ? {
            entryDate: {
              gte: localStringToDbDate(`${year}-01-01`),
              lte: localStringToDbDate(`${year}-12-31`),
            },
          }
        : {}),
      ...(type ? { entryType: type } : {}),
      ...(favorite === 'true' ? { isFavorite: true } : {}),
      ...(hasMedia === 'true' ? { media: { some: {} } } : {}),
      ...(tag ? { tags: { some: { tag: { slug: tag.toLowerCase() } } } } : {}),
      ...(q?.trim()
        ? {
            OR: [
              { title: { contains: q.trim(), mode: 'insensitive' as const } },
              { bodyMarkdown: { contains: q.trim(), mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(cursor && isValidLocalDate(cursor.d)
        ? {
            OR: [
              { entryDate: { lt: localStringToDbDate(cursor.d) } },
              { entryDate: localStringToDbDate(cursor.d), id: { lt: cursor.id } },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.journalEntry.findMany({
      where,
      include: {
        tags: { include: { tag: { select: { id: true, name: true, slug: true } } } },
        media: {
          include: { mediaAsset: { select: { id: true, mimeType: true } } },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: [{ entryDate: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];

    return {
      data: page.map((e) => this.serializeEntry(e)),
      pageInfo: {
        nextCursor: hasMore && last ? encodeCursor({ d: dbDateToLocalString(last.entryDate), id: last.id }) : null,
        hasMore,
        limit,
      },
    };
  }

  @Get('journal/memories')
  async memories(@CurrentUser() user: AuthenticatedUser, @Query('date') dateParamRaw?: unknown) {
    const dateParam = parseOptionalStringQuery(dateParamRaw, 'date');
    const refDate =
      dateParam && isValidLocalDate(dateParam) ? dateParam : getTodayInTimezone(user.timezone);
    const { year, month, day } = parseLocalDate(refDate);

    const favorites = await this.prisma.journalEntry.findMany({
      where: { userId: user.id, isFavorite: true },
      include: {
        tags: { include: { tag: { select: { id: true, name: true, slug: true } } } },
        media: { include: { mediaAsset: { select: { id: true, mimeType: true } } }, orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { entryDate: 'desc' },
      take: 12,
    });

    const priorAll = await this.prisma.journalEntry.findMany({
      where: {
        userId: user.id,
        entryDate: { lt: localStringToDbDate(`${year}-01-01`) },
      },
      include: {
        tags: { include: { tag: { select: { id: true, name: true, slug: true } } } },
        media: { include: { mediaAsset: { select: { id: true, mimeType: true } } }, orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { entryDate: 'desc' },
    });

    const onThisDay = priorAll.filter((e) => {
      const p = parseLocalDate(dbDateToLocalString(e.entryDate));
      return p.month === month && p.day === day;
    });

    return {
      referenceDate: refDate,
      favorites: favorites.map((e) => this.serializeEntry(e)),
      onThisDay: onThisDay.map((e) => this.serializeEntry(e)),
    };
  }

  @Post('journal')
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createJournalEntrySchema)) body: z.infer<typeof createJournalEntrySchema>,
  ) {
    await assertYearWritable(this.prisma, user.id, parseLocalDate(body.entryDate).year);
    const uniqueMedia = body.media
      ? Array.from(new Map(body.media.map((m) => [m.mediaAssetId, m])).values())
      : undefined;
    await this.verifyOwnershipOfRelations(
      user.id,
      body.tagIds,
      uniqueMedia?.map((m) => m.mediaAssetId),
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const entry = await tx.journalEntry.create({
        data: {
          userId: user.id,
          entryDate: localStringToDbDate(body.entryDate),
          entryType: body.entryType,
          title: body.title ?? null,
          bodyMarkdown: body.bodyMarkdown,
          wordCount: countWords(body.bodyMarkdown),
          moodScore: body.moodScore ?? null,
          locationLabel: body.locationLabel ?? null,
          isFavorite: body.isFavorite,
          isPinned: body.isPinned,
        },
      });
      if (body.tagIds?.length) {
        await tx.journalEntryTag.createMany({
          data: Array.from(new Set(body.tagIds)).map((tagId) => ({ journalEntryId: entry.id, tagId })),
        });
      }
      if (uniqueMedia?.length) {
        await tx.journalEntryMedia.createMany({
          data: uniqueMedia.map((m) => ({
            journalEntryId: entry.id,
            mediaAssetId: m.mediaAssetId,
            altText: m.altText ?? null,
            caption: m.caption ?? null,
            sortOrder: m.sortOrder,
          })),
        });
      }
      return tx.journalEntry.findUniqueOrThrow({
        where: { id: entry.id },
        include: {
          tags: { include: { tag: { select: { id: true, name: true, slug: true } } } },
          media: { include: { mediaAsset: { select: { id: true, mimeType: true } } }, orderBy: { sortOrder: 'asc' } },
        },
      });
    });

    return this.serializeEntry(created);
  }

  @Get('journal/:id')
  async getOne(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const entry = await this.prisma.journalEntry.findFirst({
      where: { id, userId: user.id },
      include: {
        tags: { include: { tag: { select: { id: true, name: true, slug: true } } } },
        media: { include: { mediaAsset: { select: { id: true, mimeType: true } } }, orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!entry) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Journal entry not found.');
    return this.serializeEntry(entry);
  }

  @Patch('journal/:id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateJournalEntrySchema)) body: z.infer<typeof updateJournalEntrySchema>,
  ) {
    const existing = await this.prisma.journalEntry.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Journal entry not found.');
    await assertYearWritable(this.prisma, user.id, parseLocalDate(dbDateToLocalString(existing.entryDate)).year);
    if (body.entryDate) await assertYearWritable(this.prisma, user.id, parseLocalDate(body.entryDate).year);

    const uniqueMedia = body.media
      ? Array.from(new Map(body.media.map((m) => [m.mediaAssetId, m])).values())
      : undefined;

    await this.verifyOwnershipOfRelations(
      user.id,
      body.tagIds,
      uniqueMedia?.map((m) => m.mediaAssetId),
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.journalEntry.update({
        where: { id },
        data: {
          ...(body.entryDate !== undefined ? { entryDate: localStringToDbDate(body.entryDate) } : {}),
          ...(body.entryType !== undefined ? { entryType: body.entryType } : {}),
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.bodyMarkdown !== undefined
            ? { bodyMarkdown: body.bodyMarkdown, wordCount: countWords(body.bodyMarkdown) }
            : {}),
          ...(body.moodScore !== undefined ? { moodScore: body.moodScore } : {}),
          ...(body.locationLabel !== undefined ? { locationLabel: body.locationLabel } : {}),
          ...(body.isFavorite !== undefined ? { isFavorite: body.isFavorite } : {}),
          ...(body.isPinned !== undefined ? { isPinned: body.isPinned } : {}),
        },
      });
      if (body.tagIds !== undefined) {
        await tx.journalEntryTag.deleteMany({ where: { journalEntryId: id } });
        if (body.tagIds.length > 0) {
          await tx.journalEntryTag.createMany({
            data: Array.from(new Set(body.tagIds)).map((tagId) => ({ journalEntryId: id, tagId })),
          });
        }
      }
      if (uniqueMedia !== undefined) {
        await tx.journalEntryMedia.deleteMany({ where: { journalEntryId: id } });
        if (uniqueMedia.length > 0) {
          await tx.journalEntryMedia.createMany({
            data: uniqueMedia.map((m) => ({
              journalEntryId: id,
              mediaAssetId: m.mediaAssetId,
              altText: m.altText ?? null,
              caption: m.caption ?? null,
              sortOrder: m.sortOrder,
            })),
          });
        }
      }
      return tx.journalEntry.findUniqueOrThrow({
        where: { id },
        include: {
          tags: { include: { tag: { select: { id: true, name: true, slug: true } } } },
          media: { include: { mediaAsset: { select: { id: true, mimeType: true } } }, orderBy: { sortOrder: 'asc' } },
        },
      });
    });

    return this.serializeEntry(updated);
  }

  @Delete('journal/:id')
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const existing = await this.prisma.journalEntry.findFirst({
      where: { id, userId: user.id },
      select: { id: true, entryDate: true },
    });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Journal entry not found.');
    await assertYearWritable(this.prisma, user.id, parseLocalDate(dbDateToLocalString(existing.entryDate)).year);
    await this.prisma.journalEntry.deleteMany({ where: { id, userId: user.id } });
    return { deleted: true };
  }

  @Get('tags')
  async listTags(@CurrentUser() user: AuthenticatedUser) {
    const tags = await this.prisma.tag.findMany({
      where: { userId: user.id },
      include: { _count: { select: { entries: true } } },
      orderBy: { name: 'asc' },
    });
    return tags.map((t) => ({ id: t.id, name: t.name, slug: t.slug, entryCount: t._count.entries }));
  }

  @Post('tags')
  async createTag(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTagSchema)) body: { name: string },
  ) {
    const slug = slugify(body.name);
    if (!slug) throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Invalid tag name.');
    try {
      return await this.prisma.tag.create({ data: { userId: user.id, name: body.name, slug } });
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') {
        throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Tag already exists.');
      }
      throw err;
    }
  }

  @Patch('tags/:id')
  async updateTag(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(createTagSchema)) body: { name: string },
  ) {
    const existing = await this.prisma.tag.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Tag not found.');
    const slug = slugify(body.name);
    if (!slug) throw new ApiException('VALIDATION_ERROR', HttpStatus.UNPROCESSABLE_ENTITY, 'Invalid tag name.');
    try {
      return await this.prisma.tag.update({ where: { id }, data: { name: body.name, slug } });
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') {
        throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Tag already exists.');
      }
      throw err;
    }
  }

  @Delete('tags/:id')
  async deleteTag(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const res = await this.prisma.tag.deleteMany({ where: { id, userId: user.id } });
    if (res.count === 0) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Tag not found.');
    return { deleted: true };
  }
}
