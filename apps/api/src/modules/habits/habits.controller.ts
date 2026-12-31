import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  bulkHabitLogsSchema,
  createHabitSchema,
  habitScheduleInputSchema,
  pauseHabitSchema,
  updateHabitSchema,
  upsertHabitLogSchema,
} from '@life-tracker/validation';
import { z } from 'zod';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { parseYearQuery, UuidParamPipe } from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { HabitsService } from './habits.service';
import { getTodayInTimezone } from '@life-tracker/shared-types';

@ApiTags('habits')
@Controller()
@UseGuards(AuthGuard)
export class HabitsController {
  constructor(private readonly habits: HabitsService) {}

  @Get('habits')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: string,
    @Query('date') date?: string,
  ) {
    return this.habits.list(user.id, user.timezone, { status, date });
  }

  @Post('habits')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createHabitSchema)) body: z.infer<typeof createHabitSchema>,
  ) {
    return this.habits.create(user.id, body);
  }

  @Get('habits/:id')
  getOne(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    return this.habits.getOne(user.id, id, user.timezone);
  }

  @Patch('habits/:id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(updateHabitSchema)) body: z.infer<typeof updateHabitSchema>,
  ) {
    return this.habits.update(user.id, id, body);
  }

  @Delete('habits/:id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Query('permanent') permanent?: string,
  ) {
    return this.habits.remove(user.id, id, permanent === 'true');
  }

  @Post('habits/:id/schedules')
  addSchedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(habitScheduleInputSchema)) body: z.infer<typeof habitScheduleInputSchema>,
  ) {
    return this.habits.addScheduleVersion(user.id, id, body);
  }

  @Post('habits/:id/pause')
  pause(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(pauseHabitSchema)) body: z.infer<typeof pauseHabitSchema>,
  ) {
    return this.habits.pause(user.id, id, body, user.timezone);
  }

  @Post('habits/:id/resume')
  resume(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Body('resumeDate') resumeDate?: string,
  ) {
    return this.habits.resume(user.id, id, resumeDate ?? getTodayInTimezone(user.timezone));
  }

  @Get('habits/:id/logs')
  listLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.habits.getLogs(user.id, id, { from, to });
  }

  @Put('habits/:id/logs/:date')
  upsertLog(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Param('date') date: string,
    @Body(new ZodValidationPipe(upsertHabitLogSchema)) body: z.infer<typeof upsertHabitLogSchema>,
  ) {
    return this.habits.upsertLog(user.id, id, date, body, user.timezone);
  }

  @Delete('habits/:id/logs/:date')
  deleteLog(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Param('date') date: string,
  ) {
    return this.habits.deleteLog(user.id, id, date);
  }

  @Post('habit-logs/bulk')
  bulk(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(bulkHabitLogsSchema)) body: z.infer<typeof bulkHabitLogsSchema>,
  ) {
    return this.habits.bulkUpsertLogs(user.id, body);
  }

  @Get('habits/:id/stats')
  stats(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
    @Query('year') yearParam?: string,
  ) {
    const resolvedYear = parseYearQuery(yearParam, Number(getTodayInTimezone(user.timezone).slice(0, 4)));
    return this.habits.getStats(user.id, id, resolvedYear, user.timezone);
  }
}
