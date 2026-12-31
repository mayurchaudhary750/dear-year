import { Global, Module } from '@nestjs/common';
import { CleanupService } from './cleanup.service';
import { EmailService } from './email.service';
import { PrivateStorageService } from './storage.service';

@Global()
@Module({
  providers: [PrivateStorageService, EmailService, CleanupService],
  exports: [PrivateStorageService, EmailService, CleanupService],
})
export class InfrastructureModule {}
