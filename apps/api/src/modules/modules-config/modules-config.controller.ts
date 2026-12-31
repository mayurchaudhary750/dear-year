import { Body, Controller, Get, HttpStatus, Param, ParseIntPipe, Patch, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { bulkModulePreferencesSchema } from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('modules')
@Controller()
@UseGuards(AuthGuard)
export class ModulesConfigController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('modules')
  listGlobal(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.userModulePreference.findMany({
      where: { userId: user.id, trackingYearId: null },
      orderBy: { sortOrder: 'asc' },
    });
  }

  @Patch('modules')
  async updateGlobal(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(bulkModulePreferencesSchema)) body: z.infer<typeof bulkModulePreferencesSchema>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`;
      for (const m of body.modules) {
        const existing = await tx.userModulePreference.findFirst({
          where: { userId: user.id, trackingYearId: null, moduleKey: m.moduleKey },
        });
        if (existing) {
          await tx.userModulePreference.update({
            where: { id: existing.id },
            data: { isEnabled: m.isEnabled, ...(m.sortOrder !== undefined ? { sortOrder: m.sortOrder } : {}) },
          });
        } else {
          await tx.userModulePreference.create({
            data: {
              userId: user.id,
              trackingYearId: null,
              moduleKey: m.moduleKey,
              isEnabled: m.isEnabled,
              sortOrder: m.sortOrder ?? 0,
            },
          });
        }
      }
      return tx.userModulePreference.findMany({
        where: { userId: user.id, trackingYearId: null },
        orderBy: { sortOrder: 'asc' },
      });
    });
  }

  @Get('years/:year/modules')
  async listForYear(@CurrentUser() user: AuthenticatedUser, @Param('year', ParseIntPipe) year: number) {
    const ty = await this.prisma.trackingYear.findUnique({ where: { userId_year: { userId: user.id, year } } });
    if (!ty) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Tracking year not found.');

    const [globals, overrides] = await Promise.all([
      this.prisma.userModulePreference.findMany({ where: { userId: user.id, trackingYearId: null } }),
      this.prisma.userModulePreference.findMany({ where: { userId: user.id, trackingYearId: ty.id } }),
    ]);

    const merged = new Map<string, { moduleKey: string; isEnabled: boolean; sortOrder: number; isOverride: boolean }>();
    for (const g of globals) {
      merged.set(g.moduleKey, { moduleKey: g.moduleKey, isEnabled: g.isEnabled, sortOrder: g.sortOrder, isOverride: false });
    }
    for (const o of overrides) {
      merged.set(o.moduleKey, { moduleKey: o.moduleKey, isEnabled: o.isEnabled, sortOrder: o.sortOrder, isOverride: true });
    }
    return Array.from(merged.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }

  @Patch('years/:year/modules')
  async updateForYear(
    @CurrentUser() user: AuthenticatedUser,
    @Param('year', ParseIntPipe) year: number,
    @Body(new ZodValidationPipe(bulkModulePreferencesSchema)) body: z.infer<typeof bulkModulePreferencesSchema>,
  ) {
    const ty = await this.prisma.trackingYear.findUnique({ where: { userId_year: { userId: user.id, year } } });
    if (!ty) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Tracking year not found.');

    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`;
      for (const m of body.modules) {
        const existing = await tx.userModulePreference.findFirst({
          where: { userId: user.id, trackingYearId: ty.id, moduleKey: m.moduleKey },
        });
        if (existing) {
          await tx.userModulePreference.update({
            where: { id: existing.id },
            data: { isEnabled: m.isEnabled, ...(m.sortOrder !== undefined ? { sortOrder: m.sortOrder } : {}) },
          });
        } else {
          await tx.userModulePreference.create({
            data: {
              userId: user.id,
              trackingYearId: ty.id,
              moduleKey: m.moduleKey,
              isEnabled: m.isEnabled,
              sortOrder: m.sortOrder ?? 0,
            },
          });
        }
      }
    });
    return this.listForYear(user, year);
  }
}
