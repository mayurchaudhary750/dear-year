import { Module } from '@nestjs/common';
import { ModulesConfigController } from './modules-config.controller';

@Module({
  controllers: [ModulesConfigController],
})
export class ModulesConfigModule {}
