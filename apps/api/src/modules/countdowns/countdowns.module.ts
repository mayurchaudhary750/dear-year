import { Module } from '@nestjs/common';
import { CountdownsController } from './countdowns.controller';

@Module({
  controllers: [CountdownsController],
})
export class CountdownsModule {}
