import { Module } from '@nestjs/common';
import { DailyEntriesController } from './daily-entries.controller';

@Module({
  controllers: [DailyEntriesController],
})
export class DailyEntriesModule {}
