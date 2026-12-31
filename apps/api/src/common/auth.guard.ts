import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { ApiException } from './api-exception';
import { deriveSubkey } from './crypto';
import { getEnv } from './env.schema';
import type { RequestWithContext } from './request-context';

export const ACCESS_COOKIE_NAME = 'lt_access';
export const REFRESH_COOKIE_NAME = 'lt_refresh';
export const CSRF_COOKIE_NAME = 'lt_csrf';

export function signAccessToken(sessionId: string, userId: string, expMs: number): string {
  const payload = Buffer.from(JSON.stringify({ sid: sessionId, uid: userId, exp: expMs }), 'utf8').toString('base64url');
  const key = deriveSubkey(getEnv().AUTH_SESSION_SECRET, 'lt:access-token');
  const sig = createHmac('sha256', key).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAccessToken(token: string): { sid: string; uid: string; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const key = deriveSubkey(getEnv().AUTH_SESSION_SECRET, 'lt:access-token');
  const expected = createHmac('sha256', key).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sid?: unknown;
      uid?: unknown;
      exp?: unknown;
    };
    if (
      typeof parsed.sid === 'string' &&
      typeof parsed.uid === 'string' &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    ) {
      return { sid: parsed.sid, uid: parsed.uid, exp: parsed.exp };
    }
    return null;
  } catch {
    return null;
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<RequestWithContext>();
    const rawToken = req.cookies?.[ACCESS_COOKIE_NAME] as unknown;

    if (typeof rawToken !== 'string' || !rawToken) {
      throw new ApiException('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED, 'Authentication required.');
    }

    const decoded = verifyAccessToken(rawToken);
    if (!decoded) {
      throw new ApiException('SESSION_EXPIRED', HttpStatus.UNAUTHORIZED, 'Session expired.');
    }

    const session = await this.prisma.authSession.findUnique({
      where: { id: decoded.sid },
      include: {
        user: {
          include: { preferences: { select: { timezone: true } } },
        },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now() ||
      session.userId !== decoded.uid ||
      session.user.status !== 'ACTIVE'
    ) {
      throw new ApiException('SESSION_EXPIRED', HttpStatus.UNAUTHORIZED, 'Session is no longer active.');
    }

    req.currentUser = {
      id: session.user.id,
      sessionId: session.id,
      email: session.user.email,
      displayName: session.user.displayName,
      timezone: session.user.preferences?.timezone ?? 'UTC',
    };

    return true;
  }
}
