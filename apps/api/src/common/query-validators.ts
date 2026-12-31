import { HttpStatus, PipeTransform } from '@nestjs/common';
import { MAX_TRACKING_YEAR, MIN_TRACKING_YEAR } from '@life-tracker/shared-types';
import type { PrismaService } from '../database/prisma.service';
import { ApiException } from './api-exception';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export class UuidParamPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isUuid(value)) {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Resource not found.');
    }
    return value;
  }
}

export function parseOptionalStringQuery(raw: unknown, field: string): string | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (typeof raw !== 'string') {
    throw new ApiException(
      'VALIDATION_ERROR',
      HttpStatus.UNPROCESSABLE_ENTITY,
      `Query parameter "${field}" must be a single string value.`,
      [{ field, message: 'Expected a single string value.' }],
    );
  }
  return raw;
}

export function parseEnumQuery<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  field: string,
): T | undefined {
  const val = parseOptionalStringQuery(raw, field);
  if (val === undefined) return undefined;
  if (!(allowed as readonly string[]).includes(val)) {
    throw new ApiException(
      'VALIDATION_ERROR',
      HttpStatus.UNPROCESSABLE_ENTITY,
      `Invalid value for "${field}". Allowed values: ${allowed.join(', ')}.`,
      [{ field, message: `Expected one of: ${allowed.join(', ')}.` }],
    );
  }
  return val as T;
}

export function parseOptionalUuidQuery(raw: unknown, field: string): string | undefined {
  const val = parseOptionalStringQuery(raw, field);
  if (val === undefined) return undefined;
  if (!isUuid(val)) {
    throw new ApiException(
      'VALIDATION_ERROR',
      HttpStatus.UNPROCESSABLE_ENTITY,
      `Query parameter "${field}" must be a valid UUID.`,
      [{ field, message: 'Expected a valid UUID.' }],
    );
  }
  return val;
}

export function parseYearQuery(raw: unknown, fallback: number): number {
  const str = parseOptionalStringQuery(raw, 'year');
  if (str === undefined) return fallback;
  const n = Number(str);
  if (!Number.isInteger(n) || n < MIN_TRACKING_YEAR || n > MAX_TRACKING_YEAR) {
    throw new ApiException(
      'VALIDATION_ERROR',
      HttpStatus.UNPROCESSABLE_ENTITY,
      `Year must be an integer between ${MIN_TRACKING_YEAR} and ${MAX_TRACKING_YEAR}.`,
      [{ field: 'year', message: `Expected integer ${MIN_TRACKING_YEAR}-${MAX_TRACKING_YEAR}.` }],
    );
  }
  return n;
}

export function parseMonthQuery(raw: unknown): number | null {
  const str = parseOptionalStringQuery(raw, 'month');
  if (str === undefined) return null;
  const n = Number(str);
  if (!Number.isInteger(n) || n < 1 || n > 12) {
    throw new ApiException(
      'VALIDATION_ERROR',
      HttpStatus.UNPROCESSABLE_ENTITY,
      'Month must be an integer between 1 and 12.',
      [{ field: 'month', message: 'Expected integer 1-12.' }],
    );
  }
  return n;
}

export async function assertYearWritable(prisma: PrismaService, userId: string, year: number): Promise<void> {
  const ty = await prisma.trackingYear.findUnique({
    where: { userId_year: { userId, year } },
    select: { status: true },
  });
  if (ty?.status === 'ARCHIVED') {
    throw new ApiException(
      'YEAR_ARCHIVED',
      HttpStatus.CONFLICT,
      `Year ${year} is archived and read-only. Reopen it in Settings to make changes.`,
    );
  }
}
