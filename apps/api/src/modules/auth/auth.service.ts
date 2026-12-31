import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { OPTIONAL_MODULES, type OptionalModuleKey } from '@life-tracker/shared-types';
import type {
  ChangePasswordInput,
  LoginInput,
  ResetPasswordInput,
  SignupInput,
} from './auth.types';
import { PrismaService } from '../../database/prisma.service';
import { ApiException } from '../../common/api-exception';
import {
  deriveSubkey,
  generateOpaqueToken,
  hashPassword,
  hmacSha256Hex,
  sha256Hex,
  verifyPassword,
} from '../../common/crypto';
import { getEnv } from '../../common/env.schema';
import { signAccessToken } from '../../common/auth.guard';
import { EmailService } from '../../infrastructure/email.service';
import { randomUUID } from 'node:crypto';

const ACCESS_TTL_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

let cachedDummyHash: Promise<string> | null = null;
function getDummyPasswordHash(memoryKb: number): Promise<string> {
  if (!cachedDummyHash) {
    cachedDummyHash = hashPassword(generateOpaqueToken(16), memoryKb);
  }
  return cachedDummyHash;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
  ) {}

  private hashIp(ip?: string): string | null {
    if (!ip) return null;
    const key = deriveSubkey(getEnv().AUTH_SESSION_SECRET, 'lt:ip-hash').toString('hex');
    return hmacSha256Hex(ip, key);
  }

  private buildTokenPair(sessionId: string, userId: string, refreshRaw: string) {
    const accessToken = signAccessToken(sessionId, userId, Date.now() + ACCESS_TTL_MS);
    const csrfToken = generateOpaqueToken(24);
    return { accessToken, refreshToken: refreshRaw, csrfToken };
  }

  async register(input: SignupInput, meta: { userAgent?: string; ip?: string }) {
    const env = getEnv();
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'An account with this email already exists.');
    }

    const passwordHash = await hashPassword(input.password, env.ARGON2_MEMORY_KB);
    const refreshRaw = generateOpaqueToken(32);
    const familyId = randomUUID();
    const now = new Date();

    let result;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: input.email,
            displayName: input.displayName,
            passwordHash,
          },
        });

        await tx.userPreference.create({
          data: {
            userId: user.id,
            defaultCurrency: 'INR',
            activeTrackingYear: env.DEFAULT_LAUNCH_YEAR,
          },
        });

        await tx.trackingYear.create({
          data: {
            userId: user.id,
            year: env.DEFAULT_LAUNCH_YEAR,
            status: 'ACTIVE',
            isDefault: true,
          },
        });

        await tx.userModulePreference.createMany({
          data: OPTIONAL_MODULES.map((m, idx) => ({
            userId: user.id,
            moduleKey: m.key as OptionalModuleKey,
            isEnabled: m.defaultEnabled,
            sortOrder: idx,
          })),
        });

        await tx.subscription.create({
          data: { userId: user.id, planKey: 'FREE', status: 'ACTIVE' },
        });

        const session = await tx.authSession.create({
          data: {
            userId: user.id,
            familyId,
            refreshTokenHash: sha256Hex(refreshRaw),
            userAgent: meta.userAgent?.slice(0, 512) ?? null,
            ipHash: this.hashIp(meta.ip),
            expiresAt: new Date(now.getTime() + REFRESH_TTL_MS),
          },
        });

        await tx.auditLog.create({
          data: {
            userId: user.id,
            eventType: 'auth.registered',
            ipHash: this.hashIp(meta.ip),
          },
        });

        return { user, session };
      });
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') {
        throw new ApiException('CONFLICT', HttpStatus.CONFLICT, 'An account with this email already exists.');
      }
      throw err;
    }

    const tokens = this.buildTokenPair(result.session.id, result.user.id, refreshRaw);
    return {
      user: {
        id: result.user.id,
        email: result.user.email,
        displayName: result.user.displayName,
        emailVerified: false,
        onboardingCompleted: false,
      },
      tokens,
    };
  }

  async login(input: LoginInput, meta: { userAgent?: string; ip?: string }) {
    const env = getEnv();
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    // Generic message + dummy Argon2id verify prevents timing-based account enumeration.
    if (!user || !user.passwordHash || user.status !== 'ACTIVE') {
      const dummy = await getDummyPasswordHash(env.ARGON2_MEMORY_KB);
      await verifyPassword(dummy, input.password);
      throw new ApiException('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED, 'Invalid email or password.');
    }

    const ok = await verifyPassword(user.passwordHash, input.password);
    if (!ok) {
      throw new ApiException('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED, 'Invalid email or password.');
    }

    const refreshRaw = generateOpaqueToken(32);
    const session = await this.prisma.$transaction(async (tx) => {
      const s = await tx.authSession.create({
        data: {
          userId: user.id,
          familyId: randomUUID(),
          refreshTokenHash: sha256Hex(refreshRaw),
          userAgent: meta.userAgent?.slice(0, 512) ?? null,
          ipHash: this.hashIp(meta.ip),
          expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        },
      });
      await tx.auditLog.create({
        data: { userId: user.id, eventType: 'auth.login', ipHash: this.hashIp(meta.ip) },
      });
      return s;
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        emailVerified: Boolean(user.emailVerifiedAt),
        onboardingCompleted: Boolean(user.onboardingCompletedAt),
      },
      tokens: this.buildTokenPair(session.id, user.id, refreshRaw),
    };
  }

  async rotateRefreshToken(rawRefresh: string | undefined, meta: { userAgent?: string; ip?: string }) {
    if (!rawRefresh) {
      throw new ApiException('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED, 'Missing refresh token.');
    }
    const tokenHash = sha256Hex(rawRefresh);
    const existing = await this.prisma.authSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: { select: { status: true } } },
    });
    if (!existing) {
      throw new ApiException('SESSION_EXPIRED', HttpStatus.UNAUTHORIZED, 'Invalid refresh token.');
    }

    if (existing.user.status !== 'ACTIVE') {
      await this.prisma.authSession.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new ApiException('SESSION_EXPIRED', HttpStatus.UNAUTHORIZED, 'Session is no longer active.');
    }

    // Reuse detection: if an already-rotated token is presented, revoke the entire family!
    if (existing.rotatedAt !== null || existing.revokedAt !== null) {
      await this.prisma.authSession.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.prisma.auditLog.create({
        data: {
          userId: existing.userId,
          eventType: 'auth.refresh_reuse_detected',
          ipHash: this.hashIp(meta.ip),
        },
      });
      throw new ApiException('SESSION_EXPIRED', HttpStatus.UNAUTHORIZED, 'Session revoked for security.');
    }

    const now = new Date();
    if (existing.expiresAt.getTime() <= now.getTime()) {
      throw new ApiException('SESSION_EXPIRED', HttpStatus.UNAUTHORIZED, 'Refresh token expired.');
    }

    const nextRefresh = generateOpaqueToken(32);
    const nextSession = await this.prisma.$transaction(async (tx) => {
      // Conditional update prevents TOCTOU concurrent refresh races.
      const claimed = await tx.authSession.updateMany({
        where: {
          id: existing.id,
          rotatedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { rotatedAt: now, revokedAt: now, lastUsedAt: now },
      });
      if (claimed.count !== 1) {
        await tx.authSession.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.auditLog.create({
          data: {
            userId: existing.userId,
            eventType: 'auth.refresh_reuse_detected',
            ipHash: this.hashIp(meta.ip),
          },
        });
        return null;
      }
      return tx.authSession.create({
        data: {
          userId: existing.userId,
          familyId: existing.familyId,
          refreshTokenHash: sha256Hex(nextRefresh),
          userAgent: meta.userAgent?.slice(0, 512) ?? existing.userAgent,
          ipHash: this.hashIp(meta.ip),
          expiresAt: new Date(now.getTime() + REFRESH_TTL_MS),
        },
      });
    });

    if (!nextSession) {
      throw new ApiException('SESSION_EXPIRED', HttpStatus.UNAUTHORIZED, 'Session revoked for security.');
    }

    return {
      tokens: this.buildTokenPair(nextSession.id, nextSession.userId, nextRefresh),
    };
  }

  async logout(sessionId: string, userId: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { id: sessionId, userId },
      data: { revokedAt: new Date() },
    });
  }

  async logoutByRefreshToken(rawRefresh: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { refreshTokenHash: sha256Hex(rawRefresh), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        handle: true,
        bio: true,
        emailVerifiedAt: true,
        onboardingCompletedAt: true,
        preferences: true,
      },
    });
    if (!user) {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'User not found.');
    }
    return user;
  }

  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE') return; // Anti-enumeration: silent success.
    const rawToken = generateOpaqueToken(32);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.verificationToken.updateMany({
        where: { userId: user.id, purpose: 'PASSWORD_RESET', consumedAt: null },
        data: { consumedAt: now },
      }),
      this.prisma.verificationToken.create({
        data: {
          userId: user.id,
          purpose: 'PASSWORD_RESET',
          tokenHash: sha256Hex(rawToken),
          expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
        },
      }),
    ]);
    const resetUrl = `${getEnv().PUBLIC_APP_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
    try {
      await this.email.send({
        to: user.email,
        subject: 'Reset your DearYear password',
        text: `Use this one-time link within 1 hour to reset your password:\n\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
      });
    } catch {
      this.logger.warn(`Failed to deliver password reset email for userId=${user.id}`);
    }
    // Never log reset tokens anywhere in production.
    if (getEnv().NODE_ENV !== 'production') {
      this.logger.debug(`Password reset token generated for userId=${user.id}`);
    }
  }

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const record = await this.prisma.verificationToken.findUnique({
      where: { tokenHash: sha256Hex(input.token) },
      include: { user: { select: { status: true } } },
    });
    const now = new Date();
    if (
      !record ||
      record.purpose !== 'PASSWORD_RESET' ||
      record.consumedAt ||
      record.expiresAt <= now ||
      record.user.status !== 'ACTIVE'
    ) {
      throw new ApiException('BAD_REQUEST', HttpStatus.BAD_REQUEST, 'Reset token is invalid or expired.');
    }
    const passwordHash = await hashPassword(input.newPassword, getEnv().ARGON2_MEMORY_KB);
    const ok = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.verificationToken.updateMany({
        where: { id: record.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) return false;
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.authSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.auditLog.create({ data: { userId: record.userId, eventType: 'auth.password_reset' } });
      return true;
    });
    if (!ok) {
      throw new ApiException('BAD_REQUEST', HttpStatus.BAD_REQUEST, 'Reset token is invalid or expired.');
    }
  }

  async changePassword(userId: string, currentSessionId: string, input: ChangePasswordInput): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, input.currentPassword))) {
      throw new ApiException('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED, 'Current password is incorrect.');
    }
    const passwordHash = await hashPassword(input.newPassword, getEnv().ARGON2_MEMORY_KB);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.authSession.updateMany({
        where: { userId, id: { not: currentSessionId }, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.auditLog.create({ data: { userId, eventType: 'auth.password_changed' } }),
    ]);
  }

  async listSessions(userId: string, currentSessionId: string) {
    const sessions = await this.prisma.authSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, lastUsedAt: true, createdAt: true, expiresAt: true },
      orderBy: { lastUsedAt: 'desc' },
    });
    return sessions.map((s) => ({ ...s, isCurrent: s.id === currentSessionId }));
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const res = await this.prisma.authSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (res.count === 0) {
      throw new ApiException('NOT_FOUND', HttpStatus.NOT_FOUND, 'Session not found.');
    }
  }

  async requestEmailVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'ACTIVE' || user.emailVerifiedAt) return;
    const rawToken = generateOpaqueToken(32);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.verificationToken.updateMany({
        where: { userId: user.id, purpose: 'EMAIL_VERIFY', consumedAt: null },
        data: { consumedAt: now },
      }),
      this.prisma.verificationToken.create({
        data: {
          userId: user.id,
          purpose: 'EMAIL_VERIFY',
          tokenHash: sha256Hex(rawToken),
          expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
        },
      }),
    ]);
    const verifyUrl = `${getEnv().PUBLIC_APP_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
    try {
      await this.email.send({
        to: user.email,
        subject: 'Verify your DearYear email',
        text: `Verify your email address by opening this one-time link within 24 hours:\n\n${verifyUrl}\n`,
      });
    } catch {
      this.logger.warn(`Failed to deliver verification email for userId=${user.id}`);
    }
  }

  async confirmEmailVerification(rawToken: string): Promise<void> {
    if (!rawToken || rawToken.length < 20) {
      throw new ApiException('BAD_REQUEST', HttpStatus.BAD_REQUEST, 'Verification token is invalid or expired.');
    }
    const now = new Date();
    const record = await this.prisma.verificationToken.findUnique({
      where: { tokenHash: sha256Hex(rawToken) },
    });
    if (!record || record.purpose !== 'EMAIL_VERIFY' || record.consumedAt || record.expiresAt <= now) {
      throw new ApiException('BAD_REQUEST', HttpStatus.BAD_REQUEST, 'Verification token is invalid or expired.');
    }
    const ok = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.verificationToken.updateMany({
        where: { id: record.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) return false;
      await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: now } });
      await tx.auditLog.create({ data: { userId: record.userId, eventType: 'auth.email_verified' } });
      return true;
    });
    if (!ok) {
      throw new ApiException('BAD_REQUEST', HttpStatus.BAD_REQUEST, 'Verification token is invalid or expired.');
    }
  }

  async revokeOtherSessions(userId: string, currentSessionId: string): Promise<{ revokedCount: number }> {
    const res = await this.prisma.authSession.updateMany({
      where: { userId, id: { not: currentSessionId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { revokedCount: res.count };
  }
}
