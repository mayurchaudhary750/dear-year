import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CsrfOriginGuard } from './common/csrf.guard';
import { RedisThrottlerStorage } from './common/redis-throttler.storage';
import { PrismaModule } from './database/prisma.module';
import { HealthModule } from './health/health.module';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuthModule } from './modules/auth/auth.module';
import { CountdownsModule } from './modules/countdowns/countdowns.module';
import { DailyEntriesModule } from './modules/daily-entries/daily-entries.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { ExportsModule } from './modules/exports/exports.module';
import { FinanceModule } from './modules/finance/finance.module';
import { FitnessModule } from './modules/fitness/fitness.module';
import { GoalsModule } from './modules/goals/goals.module';
import { HabitsModule } from './modules/habits/habits.module';
import { JournalModule } from './modules/journal/journal.module';
import { LearningModule } from './modules/learning/learning.module';
import { MediaModule } from './modules/media/media.module';
import { ModulesConfigModule } from './modules/modules-config/modules-config.module';
import { MoodModule } from './modules/mood/mood.module';
import { SharingModule } from './modules/sharing/sharing.module';
import { UsersModule } from './modules/users/users.module';
import { WrappedModule } from './modules/wrapped/wrapped.module';
import { YearsModule } from './modules/years/years.module';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      useFactory: () => ({
        throttlers: [{ ttl: 60000, limit: 120 }],
        ...(process.env.REDIS_URL
          ? { storage: new RedisThrottlerStorage(process.env.REDIS_URL) }
          : {}),
      }),
    }),
    PrismaModule,
    InfrastructureModule,
    HealthModule,
    AuthModule,
    UsersModule,
    YearsModule,
    ModulesConfigModule,
    DailyEntriesModule,
    HabitsModule,
    GoalsModule,
    MediaModule,
    JournalModule,
    MoodModule,
    FitnessModule,
    FinanceModule,
    LearningModule,
    CountdownsModule,
    DashboardModule,
    AnalyticsModule,
    WrappedModule,
    SharingModule,
    ExportsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfOriginGuard },
  ],
})
export class AppModule {}
