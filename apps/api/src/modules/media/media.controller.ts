import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { createHash, randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { createUploadIntentSchema } from '@life-tracker/validation';
import { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { AuthGuard } from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { getEnv } from '../../common/env.schema';
import { UuidParamPipe } from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { PrismaService } from '../../database/prisma.service';
import { detectSafeImageMime, reencodeSafeImage } from '../../infrastructure/image-sanitizer';
import { PrivateStorageService } from '../../infrastructure/storage.service';

@ApiTags('media')
@Controller('media')
export class MediaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: PrivateStorageService,
  ) {}

  @Post('upload-intents')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async createUploadIntent(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createUploadIntentSchema)) body: z.infer<typeof createUploadIntentSchema>,
  ) {
    const env = getEnv();
    if (body.sizeBytes > env.MEDIA_MAX_BYTES) {
      throw new ApiException('VALIDATION_ERROR', HttpStatus.PAYLOAD_TOO_LARGE, 'File exceeds maximum allowed size.');
    }
    const ext = body.mimeType === 'image/png' ? 'png' : body.mimeType === 'image/webp' ? 'webp' : 'jpg';
    const id = randomUUID();
    const storageKey = `u/${user.id}/${id}.${ext}`;

    const asset = await this.prisma.mediaAsset.create({
      data: {
        id,
        userId: user.id,
        purpose: body.purpose,
        status: 'PENDING_UPLOAD',
        storageDriver: env.STORAGE_DRIVER,
        storageKey,
        mimeType: body.mimeType,
        sizeBytes: body.sizeBytes,
      },
    });

    const signed = this.storage.signActionToken(asset.id, 'upload', 300);
    return {
      assetId: asset.id,
      uploadUrl: `${env.API_BASE_URL}/api/v1/media/${asset.id}/upload?token=${encodeURIComponent(signed.token)}`,
      expiresAt: signed.expiresAt,
      maxBytes: env.MEDIA_MAX_BYTES,
    };
  }

  /**
   * Token-gated direct binary upload into private quarantine storage.
   */
  @Put(':id/upload')
  async uploadRaw(
    @Param('id', UuidParamPipe) id: string,
    @Query('token') token: unknown,
    @Req() req: Request,
  ) {
    if (typeof token !== 'string' || !token || !this.storage.verifyActionToken(token, id, 'upload')) {
      throw new ApiException('FORBIDDEN', HttpStatus.FORBIDDEN, 'Upload token is invalid or expired.');
    }
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset || asset.status !== 'PENDING_UPLOAD') {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Upload intent not found.');
    }

    const maxBytes = getEnv().MEDIA_MAX_BYTES;
    const chunks: Buffer[] = [];
    let total = 0;
    await new Promise<void>((resolve, reject) => {
      req.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > maxBytes) {
          req.destroy();
          reject(new ApiException('VALIDATION_ERROR', HttpStatus.PAYLOAD_TOO_LARGE, 'Upload exceeds limit.'));
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve());
      req.on('error', reject);
    });

    const raw = Buffer.concat(chunks);
    if (raw.length === 0) {
      throw new ApiException('BAD_REQUEST', HttpStatus.BAD_REQUEST, 'Empty upload body.');
    }
    await this.storage.putObject(`${asset.storageKey}.quarantine`, raw);
    return { receivedBytes: raw.length };
  }

  @Post(':id/complete')
  @UseGuards(AuthGuard)
  async completeUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', UuidParamPipe) id: string,
  ) {
    const asset = await this.prisma.mediaAsset.findFirst({ where: { id, userId: user.id } });
    if (!asset) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Media asset not found.');
    if (asset.status === 'READY') {
      return {
        id: asset.id,
        purpose: asset.purpose,
        status: asset.status,
        mimeType: asset.mimeType,
        sizeBytes: asset.sizeBytes,
        exifStripped: asset.exifStripped,
        createdAt: asset.createdAt,
      };
    }

    // Atomically claim PENDING_UPLOAD -> PROCESSING to avoid races with CleanupService or concurrent /complete calls.
    const claim = await this.prisma.mediaAsset.updateMany({
      where: { id, userId: user.id, status: 'PENDING_UPLOAD' },
      data: { status: 'PROCESSING' },
    });
    if (claim.count === 0) {
      const latest = await this.prisma.mediaAsset.findFirst({ where: { id, userId: user.id } });
      if (!latest) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Media asset not found.');
      if (latest.status === 'READY') {
        return {
          id: latest.id,
          purpose: latest.purpose,
          status: latest.status,
          mimeType: latest.mimeType,
          sizeBytes: latest.sizeBytes,
          exifStripped: latest.exifStripped,
          createdAt: latest.createdAt,
        };
      }
      if (latest.status === 'PROCESSING') {
        throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Upload is already being processed.');
      }
      throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Upload intent is no longer active.');
    }

    const quarantineKey = `${asset.storageKey}.quarantine`;
    let raw: Buffer;
    try {
      raw = await this.storage.getObject(quarantineKey);
    } catch {
      // Allow retry if client called /complete before /upload finished writing bytes.
      await this.prisma.mediaAsset.updateMany({
        where: { id, status: 'PROCESSING' },
        data: { status: 'PENDING_UPLOAD' },
      });
      throw new ApiException('BAD_REQUEST', HttpStatus.BAD_REQUEST, 'Uploaded bytes not found.');
    }

    // Verify real magic bytes — never trust client Content-Type!
    const detected = detectSafeImageMime(raw);
    if (!detected) {
      await this.storage.deleteObject(quarantineKey).catch(() => undefined);
      await this.prisma.mediaAsset.updateMany({
        where: { id, status: 'PROCESSING' },
        data: { status: 'FAILED' },
      });
      throw new ApiException(
        'VALIDATION_ERROR',
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'Unsupported or unsafe image file. Only JPEG, PNG, and WebP are accepted.',
      );
    }

    let reencoded: { data: Buffer; width: number; height: number; mime: typeof detected };
    try {
      reencoded = await reencodeSafeImage(raw, detected);
    } catch {
      await this.storage.deleteObject(quarantineKey).catch(() => undefined);
      await this.prisma.mediaAsset.updateMany({
        where: { id, status: 'PROCESSING' },
        data: { status: 'FAILED' },
      });
      throw new ApiException(
        'VALIDATION_ERROR',
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'Image could not be safely decoded or exceeds pixel limits.',
      );
    }
    const sanitized = reencoded.data;
    const maxBytes = getEnv().MEDIA_MAX_BYTES;
    if (sanitized.length === 0 || sanitized.length > maxBytes) {
      await this.storage.deleteObject(quarantineKey).catch(() => undefined);
      await this.prisma.mediaAsset.updateMany({
        where: { id, status: 'PROCESSING' },
        data: { status: 'FAILED' },
      });
      throw new ApiException('VALIDATION_ERROR', HttpStatus.PAYLOAD_TOO_LARGE, 'Sanitized image exceeds allowed bounds.');
    }

    const ext = detected === 'image/png' ? 'png' : detected === 'image/webp' ? 'webp' : 'jpg';
    const canonicalKey = `u/${user.id}/${id}.${ext}`;
    const checksum = createHash('sha256').update(sanitized).digest('hex');
    let canonicalWritten = false;
    try {
      await this.storage.putObject(canonicalKey, sanitized);
      canonicalWritten = true;
      await this.storage.deleteObject(quarantineKey).catch(() => undefined);

      const promoted = await this.prisma.mediaAsset.updateMany({
        where: { id, userId: user.id, status: 'PROCESSING' },
        data: {
          status: 'READY',
          storageKey: canonicalKey,
          mimeType: detected,
          sizeBytes: sanitized.length,
          width: reencoded.width,
          height: reencoded.height,
          sha256Checksum: checksum,
          exifStripped: true,
        },
      });
      if (promoted.count === 0) {
        await this.storage.deleteObject(canonicalKey).catch(() => undefined);
        throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'Upload intent was deleted or superseded.');
      }

      const finalized = await this.prisma.mediaAsset.findFirst({
        where: { id, userId: user.id },
        select: {
          id: true,
          purpose: true,
          status: true,
          mimeType: true,
          sizeBytes: true,
          exifStripped: true,
          createdAt: true,
        },
      });
      if (!finalized) {
        throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Media asset not found.');
      }
      return finalized;
    } catch (err) {
      if (err instanceof ApiException) throw err;
      if (canonicalWritten) {
        await this.storage.deleteObject(canonicalKey).catch(() => undefined);
      }
      await this.prisma.mediaAsset.updateMany({
        where: { id, status: 'PROCESSING' },
        data: { status: 'FAILED' },
      });
      throw new ApiException('INTERNAL_ERROR', HttpStatus.INTERNAL_SERVER_ERROR, 'Failed to finalize media upload.');
    }
  }

  @Get(':id/url')
  @UseGuards(AuthGuard)
  async getSignedUrl(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id, userId: user.id, status: 'READY' },
    });
    if (!asset) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Media asset not found.');
    const signed = this.storage.signActionToken(asset.id, 'read');
    return {
      url: `${getEnv().API_BASE_URL}/api/v1/media/${asset.id}/file?token=${encodeURIComponent(signed.token)}`,
      expiresAt: signed.expiresAt,
      mimeType: asset.mimeType,
    };
  }

  @Get(':id/file')
  async serveFile(@Param('id', UuidParamPipe) id: string, @Query('token') token: unknown, @Res() res: Response) {
    if (typeof token !== 'string' || !token || !this.storage.verifyActionToken(token, id, 'read')) {
      throw new ApiException('FORBIDDEN', HttpStatus.FORBIDDEN, 'Read URL expired or invalid.');
    }
    const asset = await this.prisma.mediaAsset.findFirst({ where: { id, status: 'READY' } });
    if (!asset) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Media asset not found.');

    let buf: Buffer;
    try {
      buf = await this.storage.getObject(asset.storageKey);
    } catch {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Media file not found.');
    }
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buf);
  }

  @Delete(':id')
  @UseGuards(AuthGuard)
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id', UuidParamPipe) id: string) {
    const asset = await this.prisma.mediaAsset.findFirst({ where: { id, userId: user.id } });
    if (!asset) throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Media asset not found.');
    await this.prisma.mediaAsset.delete({ where: { id } });
    await Promise.all([
      this.storage.deleteObject(asset.storageKey),
      this.storage.deleteObject(`${asset.storageKey}.quarantine`),
      this.storage.deleteObject(asset.thumbKey),
    ]);
    return { deleted: true };
  }
}
