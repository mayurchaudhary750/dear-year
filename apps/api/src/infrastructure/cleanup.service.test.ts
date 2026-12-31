import { describe, expect, it, vi } from 'vitest';
import { CleanupService } from './cleanup.service';
import type { PrismaService } from '../database/prisma.service';
import type { PrivateStorageService } from './storage.service';

describe('CleanupService atomic claims and stuck export reaping', () => {
  it('skips deleting quarantine bytes when concurrent /complete already promoted asset to READY', async () => {
    const deletedKeys: Array<string | null | undefined> = [];
    const prismaMock = {
      exportJob: {
        findMany: vi.fn().mockResolvedValue([{ id: 'exp-1', storageKey: 'exports/u/exp-1.json' }]),
        updateMany: vi
          .fn()
          .mockResolvedValueOnce({ count: 1 }) // claim expired export
          .mockResolvedValueOnce({ count: 2 }), // reap 2 stuck PROCESSING exports
      },
      mediaAsset: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'med-raced', storageKey: 'u/u/med-raced.png' },
          { id: 'med-stale', storageKey: 'u/u/med-stale.png' },
        ]),
        updateMany: vi
          .fn()
          .mockResolvedValueOnce({ count: 0 }) // med-raced already READY!
          .mockResolvedValueOnce({ count: 1 }), // med-stale claimed cleanly
      },
    } as unknown as PrismaService;

    const storageMock = {
      deleteObject: vi.fn(async (key: string | null | undefined) => {
        deletedKeys.push(key);
      }),
    } as unknown as PrivateStorageService;

    const svc = new CleanupService(prismaMock, storageMock);
    const result = await svc.runOnce(new Date('2027-06-01T00:00:00Z'));

    expect(result).toEqual({ expiredExports: 1, reapedExports: 2, failedUploads: 1 });
    expect(deletedKeys).toEqual(['exports/u/exp-1.json', 'u/u/med-stale.png.quarantine']);
  });
});
