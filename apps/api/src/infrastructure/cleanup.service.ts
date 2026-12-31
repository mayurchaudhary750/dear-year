import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { PrivateStorageService } from './storage.service';

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // Hourly
const PENDING_UPLOAD_MAX_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours
const STUCK_EXPORT_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes

@Injectable()
export class CleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CleanupService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: PrivateStorageService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.runOnce().catch(() => {
        this.logger.warn('Periodic cleanup run encountered an error.');
      });
    }, CLEANUP_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async runOnce(
    now = new Date(),
  ): Promise<{ expiredExports: number; reapedExports: number; failedUploads: number }> {
    let expiredExports = 0;
    let reapedExports = 0;
    let failedUploads = 0;

    // 1. Atomically claim expired COMPLETED export jobs before deleting files (race- & P2025-safe)
    const expiredJobs = await this.prisma.exportJob.findMany({
      where: { status: 'COMPLETED', expiresAt: { lte: now } },
      select: { id: true, storageKey: true },
      orderBy: { expiresAt: 'asc' },
      take: 100,
    });
    for (const job of expiredJobs) {
      try {
        const claimed = await this.prisma.exportJob.updateMany({
          where: { id: job.id, status: 'COMPLETED', expiresAt: { lte: now } },
          data: { status: 'EXPIRED', storageKey: null },
        });
        if (claimed.count === 1) {
          await this.storage.deleteObject(job.storageKey);
          expiredExports++;
        }
      } catch {
        this.logger.warn(`Cleanup skipped export job id=${job.id}`);
      }
    }

    // 2. Reap stuck PROCESSING export jobs so crashes never permanently lock a user into 429
    const stuckCutoff = new Date(now.getTime() - STUCK_EXPORT_MAX_AGE_MS);
    const reaped = await this.prisma.exportJob.updateMany({
      where: { status: 'PROCESSING', requestedAt: { lt: stuckCutoff } },
      data: { status: 'FAILED', errorCode: 'EXPORT_TIMED_OUT' },
    });
    reapedExports = reaped.count;

    // 3. Atomically claim stale PENDING_UPLOAD media before removing quarantine bytes (never flips READY -> FAILED)
    const uploadCutoff = new Date(now.getTime() - PENDING_UPLOAD_MAX_AGE_MS);
    const staleUploads = await this.prisma.mediaAsset.findMany({
      where: { status: 'PENDING_UPLOAD', createdAt: { lt: uploadCutoff } },
      select: { id: true, storageKey: true },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    for (const asset of staleUploads) {
      try {
        const claimed = await this.prisma.mediaAsset.updateMany({
          where: { id: asset.id, status: 'PENDING_UPLOAD' },
          data: { status: 'FAILED' },
        });
        if (claimed.count === 1) {
          await this.storage.deleteObject(`${asset.storageKey}.quarantine`);
          failedUploads++;
        }
      } catch {
        this.logger.warn(`Cleanup skipped media asset id=${asset.id}`);
      }
    }

    if (expiredExports > 0 || reapedExports > 0 || failedUploads > 0) {
      this.logger.log(
        `Cleanup completed: expiredExports=${expiredExports}, reapedExports=${reapedExports}, failedUploads=${failedUploads}`,
      );
    }
    return { expiredExports, reapedExports, failedUploads };
  }
}
