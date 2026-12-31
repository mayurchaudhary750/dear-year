import { Module } from '@nestjs/common';
import { HabitsModule } from '../habits/habits.module';
import { DashboardController } from './dashboard.controller';

@Module({
  imports: [HabitsModule],
  controllers: [DashboardController],
})
export class DashboardModule {}
