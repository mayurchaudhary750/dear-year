import { Body, Controller, Delete, Get, HttpStatus, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  createGoalSchema,
  createMilestoneSchema,
  linkGoalHabitsSchema,
  logGoalProgressSchema,
  updateGoalSchema,
  updateMilestoneSchema,
} from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { dbDateToLocalString, localStringToDbDate } from '../../common/pagination';
import {
  assertYearWritable,
  parseEnumQuery,
  parseOptionalStringQuery,
  parseYearQuery,
  UuidParamPipe,
} from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';
import { computeGoalProgressPct } from './goal-progress.calculator';

@ApiTags('goals')
@Controller('goals')
@UseGuards(AuthGuard)
export class GoalsController {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureOwnedGoal(userId: string, goalId: string) {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, userId },
      include: {
        milestones: { orderBy: { sortOrder: 'asc' } },
        habitLinks: true,
        progressLogs: { orderBy: [{ logDate: 'desc' }, { createdAt: 'desc' }], take: 20 },
      },
    });
    if (!goal) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Goal not found.');
    return goal;
  }

  private async computeLinkedHabits(
    goal: Awaited<ReturnType<GoalsController['ensureOwnedGoal']>>,
  ) {
    return Promise.all(
      goal.habitLinks.map(async (link) => {
        const count = await this.prisma.habitLog.count({
          where: {
            habitId: link.habitId,
            userId: goal.userId,
            status: 'COMPLETED',
            logDate: {
              gte: goal.startDate,
              ...(goal.targetDate ? { lte: goal.targetDate } : {}),
            },
          },
        });
        return { completions: count, targetCompletions: link.targetCompletions };
      }),
    );
  }

  private async decorateGoal(
    goal: Awaited<ReturnType<GoalsController['ensureOwnedGoal']>>,
  ) {
    const linkedHabits = await this.computeLinkedHabits(goal);

    const progressPct = computeGoalProgressPct({
      progressMode: goal.progressMode,
      startValue: goal.startValue ? goal.startValue.toNumber() : null,
      currentValue: goal.currentValue ? goal.currentValue.toNumber() : null,
      targetValue: goal.targetValue ? goal.targetValue.toNumber() : null,
      manualProgressPct: goal.manualProgressPct,
      milestones: goal.milestones.map((m) => ({ weight: m.weight, isCompleted: m.isCompleted })),
      linkedHabits,
    });

    return {
      ...goal,
      startDate: dbDateToLocalString(goal.startDate),
      targetDate: goal.targetDate ? dbDateToLocalString(goal.targetDate) : null,
      milestones: goal.milestones.map((m) => ({
        ...m,
        dueDate: m.dueDate ? dbDateToLocalString(m.dueDate) : null,
      })),
      progressLogs: goal.progressLogs.map((l) => ({
        ...l,
        logDate: dbDateToLocalString(l.logDate),
      })),
      progressPct,
    };
  }

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('year') yearRaw?: unknown,
    @Query('status') statusRaw?: unknown,
    @Query('category') categoryRaw?: unknown,
  ) {
    const yearStr = parseOptionalStringQuery(yearRaw, 'year');
    const year = yearStr !== undefined ? parseYearQuery(yearStr, 0) : undefined;
    const status = parseEnumQuery(
      statusRaw,
      ['IN_PROGRESS', 'COMPLETED', 'NOT_STARTED', 'PAUSED', 'AT_RISK', 'ABANDONED'] as const,
      'status',
    );
    const category = parseOptionalStringQuery(categoryRaw, 'category');

    const goals = await this.prisma.goal.findMany({
      where: {
        userId: user.id,
        ...(year !== undefined ? { trackingYear: year } : {}),
        ...(status ? { status } : {}),
        ...(category ? { category } : {}),
      },
      include: {
        milestones: { orderBy: { sortOrder: 'asc' } },
        habitLinks: true,
        progressLogs: { orderBy: [{ logDate: 'desc' }, { createdAt: 'desc' }], take: 5 },
      },
      orderBy: [{ isPinned: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    return Promise.all(goals.map((g) => this.decorateGoal(g)));
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createGoalSchema)) body: z.infer<typeof createGoalSchema>,
  ) {
    await assertYearWritable(this.prisma, user.id, body.trackingYear);
    const created = await this.prisma.$transaction(async (tx) => {
      const g = await tx.goal.create({
        data: {
          userId: user.id,
          trackingYear: body.trackingYear,
          title: body.title,
          description: body.description ?? null,
          category: body.category,
          timeframe: body.timeframe,
          quarter: body.quarter ?? null,
          startDate: localStringToDbDate(body.startDate),
          targetDate: body.targetDate ? localStringToDbDate(body.targetDate) : null,
          progressMode: body.progressMode,
          startValue: body.startValue ?? null,
          currentValue: body.currentValue ?? body.startValue ?? null,
          targetValue: body.targetValue ?? null,
          unit: body.unit ?? null,
          isPinned: body.isPinned,
          colorToken: body.colorToken,
        },
      });
      if (body.milestones?.length) {
        await tx.goalMilestone.createMany({
          data: body.milestones.map((m, idx) => ({
            goalId: g.id,
            userId: user.id,
            title: m.title,
            dueDate: m.dueDate ? localStringToDbDate(m.dueDate) : null,
            weight: m.weight,
            sortOrder: idx,
          })),
        });
      }
      return g;
    });
    const full = await this.ensureOwnedGoal(user.id, created.id);
    return this.decorateGoal(full);
  }

  @Get(':id')
  async getOne(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const goal = await this.ensureOwnedGoal(user.id, id);
    return this.decorateGoal(goal);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateGoalSchema)) body: z.infer<typeof updateGoalSchema>,
  ) {
    const existing = await this.ensureOwnedGoal(user.id, id);
    await assertYearWritable(this.prisma, user.id, existing.trackingYear);
    if (body.targetDate) {
      const startStr = dbDateToLocalString(existing.startDate);
      if (body.targetDate < startStr) {
        throw new ApiException(
          'VALIDATION_ERROR',
          HttpStatus.UNPROCESSABLE_ENTITY,
          `targetDate must be on or after startDate (${startStr}).`,
        );
      }
    }
    await this.prisma.goal.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.status === 'COMPLETED' ? { completedAt: new Date() } : {}),
        ...(body.status && body.status !== 'COMPLETED' ? { completedAt: null } : {}),
        ...(body.targetDate !== undefined
          ? { targetDate: body.targetDate ? localStringToDbDate(body.targetDate) : null }
          : {}),
        ...(body.isPinned !== undefined ? { isPinned: body.isPinned } : {}),
        ...(body.manualProgressPct !== undefined ? { manualProgressPct: body.manualProgressPct } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
      },
    });
    return this.decorateGoal(await this.ensureOwnedGoal(user.id, id));
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const existing = await this.ensureOwnedGoal(user.id, id);
    await assertYearWritable(this.prisma, user.id, existing.trackingYear);
    await this.prisma.goal.delete({ where: { id } });
    return { deleted: true };
  }

  @Post(':id/milestones')
  async addMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(createMilestoneSchema)) body: z.infer<typeof createMilestoneSchema>,
  ) {
    const goal = await this.ensureOwnedGoal(user.id, id);
    await assertYearWritable(this.prisma, user.id, goal.trackingYear);
    const count = await this.prisma.goalMilestone.count({ where: { goalId: id } });
    const created = await this.prisma.goalMilestone.create({
      data: {
        goalId: id,
        userId: user.id,
        title: body.title,
        dueDate: body.dueDate ? localStringToDbDate(body.dueDate) : null,
        weight: body.weight,
        sortOrder: count,
      },
    });
    return {
      ...created,
      dueDate: created.dueDate ? dbDateToLocalString(created.dueDate) : null,
    };
  }

  @Patch(':id/milestones/:milestoneId')
  async updateMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Param('milestoneId', UuidParamPipe) milestoneId: string,
    @Body(new ZodValidationPipe(updateMilestoneSchema)) body: z.infer<typeof updateMilestoneSchema>,
  ) {
    const goal = await this.ensureOwnedGoal(user.id, id);
    await assertYearWritable(this.prisma, user.id, goal.trackingYear);
    const ms = goal.milestones.find((m) => m.id === milestoneId);
    if (!ms) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Milestone not found.');

    await this.prisma.$transaction(async (tx) => {
      await tx.goalMilestone.update({
        where: { id: milestoneId },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.dueDate !== undefined ? { dueDate: body.dueDate ? localStringToDbDate(body.dueDate) : null } : {}),
          ...(body.weight !== undefined ? { weight: body.weight } : {}),
          ...(body.isCompleted !== undefined
            ? { isCompleted: body.isCompleted, completedAt: body.isCompleted ? new Date() : null }
            : {}),
        },
      });
      if (goal.progressMode === 'MILESTONE') {
        const updatedMs = await tx.goalMilestone.findMany({ where: { goalId: id } });
        const pct = computeGoalProgressPct({
          progressMode: 'MILESTONE',
          milestones: updatedMs.map((m) => ({ weight: m.weight, isCompleted: m.isCompleted })),
        });
        await tx.goal.update({
          where: { id },
          data: {
            status: pct === 100 ? 'COMPLETED' : goal.status === 'COMPLETED' ? 'IN_PROGRESS' : goal.status,
            completedAt: pct === 100 ? new Date() : null,
          },
        });
      }
    });

    return this.decorateGoal(await this.ensureOwnedGoal(user.id, id));
  }

  @Delete(':id/milestones/:milestoneId')
  async removeMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Param('milestoneId', UuidParamPipe) milestoneId: string,
  ) {
    const goal = await this.ensureOwnedGoal(user.id, id);
    await assertYearWritable(this.prisma, user.id, goal.trackingYear);
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.goalMilestone.deleteMany({
        where: { id: milestoneId, goalId: goal.id, userId: user.id },
      });
      if (res.count === 0) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Milestone not found.');
      if (goal.progressMode === 'MILESTONE') {
        const remaining = await tx.goalMilestone.findMany({ where: { goalId: id } });
        const pct =
          remaining.length > 0
            ? computeGoalProgressPct({
                progressMode: 'MILESTONE',
                milestones: remaining.map((m) => ({ weight: m.weight, isCompleted: m.isCompleted })),
              })
            : 0;
        await tx.goal.update({
          where: { id },
          data: {
            status: pct === 100 && remaining.length > 0 ? 'COMPLETED' : goal.status === 'COMPLETED' ? 'IN_PROGRESS' : goal.status,
            completedAt: pct === 100 && remaining.length > 0 ? goal.completedAt ?? new Date() : null,
          },
        });
      }
    });
    return { deleted: true };
  }

  @Post(':id/progress')
  async logProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(logGoalProgressSchema)) body: z.infer<typeof logGoalProgressSchema>,
  ) {
    const goal = await this.ensureOwnedGoal(user.id, id);
    await assertYearWritable(this.prisma, user.id, goal.trackingYear);
    await assertYearWritable(this.prisma, user.id, Number(body.logDate.slice(0, 4)));
    const linkedHabits = goal.progressMode === 'HABIT_LINKED' ? await this.computeLinkedHabits(goal) : [];
    const nextValue = body.newValue ?? (goal.currentValue ? goal.currentValue.toNumber() : null);
    const nextManualPct = body.manualProgressPct ?? goal.manualProgressPct;
    const pct = computeGoalProgressPct({
      progressMode: goal.progressMode,
      startValue: goal.startValue ? goal.startValue.toNumber() : null,
      currentValue: nextValue,
      targetValue: goal.targetValue ? goal.targetValue.toNumber() : null,
      manualProgressPct: nextManualPct,
      milestones: goal.milestones.map((m) => ({ weight: m.weight, isCompleted: m.isCompleted })),
      linkedHabits,
    });

    await this.prisma.$transaction([
      this.prisma.goal.update({
        where: { id },
        data: {
          currentValue: nextValue,
          manualProgressPct: nextManualPct,
          status:
            pct === 100
              ? 'COMPLETED'
              : goal.status === 'COMPLETED'
                ? 'IN_PROGRESS'
                : goal.status === 'NOT_STARTED'
                  ? 'IN_PROGRESS'
                  : goal.status,
          completedAt: pct === 100 ? goal.completedAt ?? new Date() : null,
        },
      }),
      this.prisma.goalProgressLog.create({
        data: {
          goalId: id,
          userId: user.id,
          logDate: localStringToDbDate(body.logDate),
          previousValue: goal.currentValue,
          newValue: nextValue,
          progressPctSnapshot: pct,
          note: body.note ?? null,
        },
      }),
    ]);

    return this.decorateGoal(await this.ensureOwnedGoal(user.id, id));
  }

  @Put(':id/habits')
  async replaceLinkedHabits(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(linkGoalHabitsSchema)) body: z.infer<typeof linkGoalHabitsSchema>,
  ) {
    const goal = await this.ensureOwnedGoal(user.id, id);
    await assertYearWritable(this.prisma, user.id, goal.trackingYear);
    const deduped = Array.from(new Map(body.habits.map((h) => [h.habitId, h])).values());
    const habitIds = deduped.map((h) => h.habitId);
    const owned = await this.prisma.habit.findMany({
      where: { userId: user.id, id: { in: habitIds } },
      select: { id: true },
    });
    if (owned.length !== habitIds.length) {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'One or more linked habits were not found.');
    }

    await this.prisma.$transaction([
      this.prisma.goalHabitLink.deleteMany({ where: { goalId: id, userId: user.id } }),
      ...(deduped.length > 0
        ? [
            this.prisma.goalHabitLink.createMany({
              data: deduped.map((h) => ({
                goalId: id,
                habitId: h.habitId,
                userId: user.id,
                targetCompletions: h.targetCompletions ?? null,
              })),
            }),
          ]
        : []),
    ]);

    return this.decorateGoal(await this.ensureOwnedGoal(user.id, id));
  }
}
