import { timingSafeEqual } from 'node:crypto';
import { Controller, Get, Headers, HttpStatus, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  CURRENCY_EXPONENTS,
  DEFAULT_LAUNCH_YEAR,
  getTodayInTimezone,
  isValidLocalDate,
  MAX_TRACKING_YEAR,
  MIN_TRACKING_YEAR,
} from '@life-tracker/shared-types';
import { ApiException } from '../common/api-exception';
import { getEnv } from '../common/env.schema';
import { getMetricsSnapshot } from '../common/metrics';
import { parseOptionalStringQuery } from '../common/query-validators';
import { PrismaService } from '../database/prisma.service';
import { resolveDailyThought } from './daily-thought';

@ApiTags('health')
@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('health/live')
  live() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('health/ready')
  async ready() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ready', database: 'connected' };
  }

  @Get('health/metrics')
  metrics(@Headers('authorization') authorization?: string) {
    const env = getEnv();
    if (env.METRICS_TOKEN) {
      const expected = Buffer.from(`Bearer ${env.METRICS_TOKEN}`);
      const actual = Buffer.from(authorization ?? '');
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
        throw new ApiException('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED, 'Invalid metrics token.');
      }
    } else if (env.NODE_ENV === 'production') {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Metrics endpoint is disabled.');
    }
    return getMetricsSnapshot();
  }

  @Get('meta/daily-thought')
  async dailyThought(
    @Query('date') dateParamRaw?: unknown,
    @Query('offset') offsetRaw?: unknown,
  ) {
    const dateParam = parseOptionalStringQuery(dateParamRaw, 'date');
    const date = dateParam && isValidLocalDate(dateParam) ? dateParam : getTodayInTimezone('UTC');
    const offsetParsed = typeof offsetRaw === 'string' && /^-?\d+$/.test(offsetRaw) ? Number(offsetRaw) : 0;
    const offset = Math.max(-500, Math.min(500, offsetParsed));
    const env = getEnv();
    return resolveDailyThought(date, offset, {
      enableExternalApi: env.NODE_ENV !== 'test' && env.ENABLE_EXTERNAL_QUOTES,
    });
  }

  @Get('meta/capabilities')
  capabilities() {
    const env = getEnv();
    return {
      defaultLaunchYear: DEFAULT_LAUNCH_YEAR,
      minTrackingYear: MIN_TRACKING_YEAR,
      maxTrackingYear: MAX_TRACKING_YEAR,
      supportedCurrencies: CURRENCY_EXPONENTS,
      uploadMaxBytes: env.MEDIA_MAX_BYTES,
      defaultCurrency: 'INR',
      features: {
        signupsEnabled: env.ALLOW_SIGNUPS,
        exportsEnabled: env.ENABLE_EXPORTS,
        publicSharesEnabled: env.ENABLE_PUBLIC_SHARES,
      },
    };
  }
}
