import { Module } from '@nestjs/common';
import { FitnessController } from './fitness.controller';

@Module({
  controllers: [FitnessController],
})
export class FitnessModule {}
