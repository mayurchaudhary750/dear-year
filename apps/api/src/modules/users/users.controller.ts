import { Body, Controller, Delete, Get, HttpStatus, Patch, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  deleteAccountSchema,
  onboardingCompleteSchema,
  updatePreferencesSchema,
  updateProfileSchema,
} from '@life-tracker/validation';
import { ACCESS_COOKIE_NAME, AuthGuard, CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME } from '../../common/auth.guard';
import { ApiException } from '../../common/api-exception';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { verifyPassword } from '../../common/crypto';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';
import { PrivateStorageService } from '../../infrastructure/storage.service';
import { getEnv } from '../../common/env.schema';
import { localStringToDbDate } from '../../common/pagination';
import { getTodayInTimezone } from '@life-tracker/shared-types';
import { z } from 'zod';

@ApiTags('users')
@Controller('users')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: PrivateStorageService,
  ) {}

  @Get('me')
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    const row = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        displayName: true,
        handle: true,
        bio: true,
        emailVerifiedAt: true,
        onboardingCompletedAt: true,
        createdAt: true,
        preferences: true,
      },
    });
    if (!row) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'User not found.');
    return row;
  }

  @Patch('me')
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProfileSchema))
    body: { displayName?: string; handle?: string | null; bio?: string | null },
  ) {
    if (body.handle) {
      const taken = await this.prisma.user.findFirst({
        where: { handle: body.handle, id: { not: user.id } },
        select: { id: true },
      });
      if (taken) {
        throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Handle is already taken.');
      }
    }
    try {
      return await this.prisma.user.update({
        where: { id: user.id },
        data: {
          ...(body.displayName !== undefined ? { displayName: body.displayName } : {}),
          ...(body.handle !== undefined ? { handle: body.handle } : {}),
          ...(body.bio !== undefined ? { bio: body.bio } : {}),
        },
        select: { id: true, email: true, displayName: true, handle: true, bio: true },
      });
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') {
        throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Handle is already taken.');
      }
      throw err;
    }
  }

  @Get('me/preferences')
  getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.userPreference.findUnique({ where: { userId: user.id } });
  }

  @Patch('me/preferences')
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updatePreferencesSchema)) body: z.infer<typeof updatePreferencesSchema>,
  ) {
    return this.prisma.userPreference.update({
      where: { userId: user.id },
      data: body,
    });
  }

  @Patch('me/onboarding')
  async completeOnboarding(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(onboardingCompleteSchema)) body: z.infer<typeof onboardingCompleteSchema>,
  ) {
    const existingUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { onboardingCompletedAt: true },
    });
    if (existingUser?.onboardingCompletedAt) {
      throw new ApiException(
        'CONFLICT',
        HttpStatus.CONFLICT,
        'Onboarding is already completed. Update preferences in Settings instead.',
      );
    }
    const todayLocal = getTodayInTimezone(body.timezone);
    const currentYear = Number(todayLocal.slice(0, 4));
    const startDateStr =
      body.trackingYear > currentYear
        ? `${body.trackingYear}-01-01`
        : body.trackingYear < currentYear
          ? `${body.trackingYear}-01-01`
          : todayLocal;

    await this.prisma.$transaction(async (tx) => {
      // Atomically claim onboarding completion so concurrent requests cannot duplicate starter habits/goals.
      const claim = await tx.user.updateMany({
        where: { id: user.id, onboardingCompletedAt: null },
        data: { displayName: body.displayName, onboardingCompletedAt: new Date() },
      });
      if (claim.count === 0) {
        throw new ApiException(
          'CONFLICT',
          HttpStatus.CONFLICT,
          'Onboarding is already completed. Update preferences in Settings instead.',
        );
      }

      await tx.userPreference.update({
        where: { userId: user.id },
        data: {
          timezone: body.timezone,
          weekStartsOn: body.weekStartsOn,
          unitSystem: body.unitSystem,
          defaultCurrency: body.defaultCurrency,
          activeTrackingYear: body.trackingYear,
          onboardingStep: 4,
        },
      });

      await tx.trackingYear.upsert({
        where: { userId_year: { userId: user.id, year: body.trackingYear } },
        create: {
          userId: user.id,
          year: body.trackingYear,
          status: 'ACTIVE',
          intention: body.intention ?? null,
          isDefault: false,
        },
        update: {
          intention: body.intention ?? null,
          status: 'ACTIVE',
        },
      });

      // Set global module preferences cleanly from enabledModules list
      const allKeys = ['habits', 'goals', 'journal', 'mood', 'fitness', 'finance', 'learning', 'countdowns', 'wrapped', 'sharing'] as const;
      for (const [idx, key] of allKeys.entries()) {
        const existing = await tx.userModulePreference.findFirst({
          where: { userId: user.id, trackingYearId: null, moduleKey: key },
        });
        const isEnabled = body.enabledModules.includes(key);
        if (existing) {
          await tx.userModulePreference.update({
            where: { id: existing.id },
            data: { isEnabled, sortOrder: idx },
          });
        } else {
          await tx.userModulePreference.create({
            data: { userId: user.id, trackingYearId: null, moduleKey: key, isEnabled, sortOrder: idx },
          });
        }
      }

      const startDateDb = localStringToDbDate(startDateStr);

      for (const [idx, h] of body.starterHabits.entries()) {
        const created = await tx.habit.create({
          data: {
            userId: user.id,
            title: h.title,
            habitType: h.habitType,
            targetValue: h.targetValue ?? null,
            targetUnit: h.targetUnit ?? null,
            startDate: startDateDb,
            sortOrder: idx,
          },
        });
        await tx.habitSchedule.create({
          data: {
            habitId: created.id,
            userId: user.id,
            effectiveFrom: startDateDb,
            scheduleKind: h.scheduleKind,
            weekdaysMask: h.scheduleKind === 'WEEKDAYS' ? 31 : null,
            timesPerWeek: h.scheduleKind === 'WEEKLY_COUNT' ? 4 : null,
          },
        });
      }

      if (body.firstGoalTitle?.trim()) {
        await tx.goal.create({
          data: {
            userId: user.id,
            trackingYear: body.trackingYear,
            title: body.firstGoalTitle.trim(),
            startDate: startDateDb,
            timeframe: 'ANNUAL',
            progressMode: 'MILESTONE',
            isPinned: true,
          },
        });
      }
    });

    return { completed: true, trackingYear: body.trackingYear ?? getEnv().DEFAULT_LAUNCH_YEAR };
  }

  @Delete('me')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async deleteAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(deleteAccountSchema)) body: { currentPassword: string; confirmation: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const dbUser = await this.prisma.user.findUnique({ where: { id: user.id } });
    if (!dbUser?.passwordHash || !(await verifyPassword(dbUser.passwordHash, body.currentPassword))) {
      throw new ApiException('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED, 'Current password is incorrect.');
    }
    const [mediaAssets, exportJobs] = await Promise.all([
      this.prisma.mediaAsset.findMany({ where: { userId: user.id }, select: { storageKey: true, thumbKey: true } }),
      this.prisma.exportJob.findMany({ where: { userId: user.id }, select: { storageKey: true } }),
    ]);
    // Delete finance_transactions first so ON DELETE RESTRICT on accounts/categories never blocks account deletion.
    await this.prisma.$transaction([
      this.prisma.financeTransaction.deleteMany({ where: { userId: user.id } }),
      this.prisma.user.delete({ where: { id: user.id } }),
    ]);
    await Promise.all([
      ...mediaAssets.flatMap((m) => [
        this.storage.deleteObject(m.storageKey),
        this.storage.deleteObject(`${m.storageKey}.quarantine`),
        this.storage.deleteObject(m.thumbKey),
      ]),
      ...exportJobs.map((e) => this.storage.deleteObject(e.storageKey)),
    ]);
    const env = getEnv();
    const base = {
      secure: env.COOKIE_SECURE,
      sameSite: 'lax' as const,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    };
    res.clearCookie(ACCESS_COOKIE_NAME, { ...base, httpOnly: true, path: '/' });
    res.clearCookie(REFRESH_COOKIE_NAME, { ...base, httpOnly: true, path: '/api/v1/auth' });
    res.clearCookie(CSRF_COOKIE_NAME, { ...base, httpOnly: false, path: '/' });
    return { deleted: true };
  }
}
