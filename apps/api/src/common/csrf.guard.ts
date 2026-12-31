import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { ApiException } from './api-exception';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME } from './auth.guard';
import { getEnv } from './env.schema';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function extractRefererOrigin(referer: string | undefined): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

@Injectable()
export class CsrfOriginGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method.toUpperCase())) return true;

    const allowedOrigin = getEnv().WEB_ORIGIN;

    // Reject explicit cross-site browser requests regardless of cookie presence
    const fetchSite = req.header('sec-fetch-site')?.toLowerCase();
    if (fetchSite === 'cross-site') {
      throw new ApiException('FORBIDDEN', HttpStatus.FORBIDDEN, 'Cross-site request rejected.');
    }

    // Origin check (with Referer fallback when Origin is absent)
    const origin = req.header('origin');
    const refererOrigin = extractRefererOrigin(req.header('referer'));
    if (origin && origin !== allowedOrigin) {
      throw new ApiException('FORBIDDEN', HttpStatus.FORBIDDEN, 'Cross-origin request rejected.');
    }
    if (!origin && refererOrigin && refererOrigin !== allowedOrigin) {
      throw new ApiException('FORBIDDEN', HttpStatus.FORBIDDEN, 'Cross-origin referer rejected.');
    }

    const hasSessionCookie =
      typeof req.cookies?.[ACCESS_COOKIE_NAME] === 'string' ||
      typeof req.cookies?.[REFRESH_COOKIE_NAME] === 'string';
    const cookieToken = req.cookies?.[CSRF_COOKIE_NAME] as unknown;
    const headerToken = req.header('x-csrf-token');

    // Fail closed when session cookies accompany a mutation: require matching Origin/Referer AND double-submit CSRF token.
    if (hasSessionCookie || typeof cookieToken === 'string') {
      if (!origin && !refererOrigin) {
        throw new ApiException('FORBIDDEN', HttpStatus.FORBIDDEN, 'Missing Origin header.');
      }
      if (typeof cookieToken !== 'string' || !cookieToken) {
        throw new ApiException('FORBIDDEN', HttpStatus.FORBIDDEN, 'Missing CSRF cookie.');
      }
      if (!headerToken) {
        throw new ApiException('FORBIDDEN', HttpStatus.FORBIDDEN, 'Missing CSRF token.');
      }
      const a = Buffer.from(cookieToken);
      const b = Buffer.from(headerToken);
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        throw new ApiException('FORBIDDEN', HttpStatus.FORBIDDEN, 'Invalid CSRF token.');
      }
    }

    return true;
  }
}
