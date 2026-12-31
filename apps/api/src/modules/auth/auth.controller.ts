import { Body, Controller, Delete, Get, HttpStatus, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerApiSchema,
  resetPasswordSchema,
} from '@life-tracker/validation';
import { ApiException } from '../../common/api-exception';
import {
  ACCESS_COOKIE_NAME,
  AuthGuard,
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  verifyAccessToken,
} from '../../common/auth.guard';
import { CurrentUser, type AuthenticatedUser } from '../../common/current-user.decorator';
import { getEnv } from '../../common/env.schema';
import { UuidParamPipe } from '../../common/query-validators';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { AuthService } from './auth.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private setCookies(res: Response, tokens: { accessToken: string; refreshToken: string; csrfToken: string }) {
    const env = getEnv();
    const secure = env.COOKIE_SECURE;
    const domain = env.COOKIE_DOMAIN;

    res.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: 15 * 60 * 1000,
      ...(domain ? { domain } : {}),
    });
    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/api/v1/auth',
      maxAge: 30 * 24 * 60 * 60 * 1000,
      ...(domain ? { domain } : {}),
    });
    res.cookie(CSRF_COOKIE_NAME, tokens.csrfToken, {
      httpOnly: false,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60 * 1000,
      ...(domain ? { domain } : {}),
    });
  }

  private clearCookies(res: Response) {
    const env = getEnv();
    const base = {
      secure: env.COOKIE_SECURE,
      sameSite: 'lax' as const,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    };
    res.clearCookie(ACCESS_COOKIE_NAME, { ...base, httpOnly: true, path: '/' });
    res.clearCookie(REFRESH_COOKIE_NAME, { ...base, httpOnly: true, path: '/api/v1/auth' });
    res.clearCookie(CSRF_COOKIE_NAME, { ...base, httpOnly: false, path: '/' });
  }

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async register(
    @Body(new ZodValidationPipe(registerApiSchema)) body: { displayName: string; email: string; password: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!getEnv().ALLOW_SIGNUPS) {
      throw new ApiException(
        'FEATURE_DISABLED',
        HttpStatus.SERVICE_UNAVAILABLE,
        'New registrations are temporarily paused.',
      );
    }
    const { user, tokens } = await this.auth.register(body, {
      userAgent: req.header('user-agent'),
      ip: req.ip,
    });
    this.setCookies(res, tokens);
    return user;
  }

  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: { email: string; password: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens } = await this.auth.login(body, {
      userAgent: req.header('user-agent'),
      ip: req.ip,
    });
    this.setCookies(res, tokens);
    return user;
  }

  @Post('refresh')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const { tokens } = await this.auth.rotateRefreshToken(rawRefresh, {
      userAgent: req.header('user-agent'),
      ip: req.ip,
    });
    this.setCookies(res, tokens);
    return { refreshed: true };
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // Support logout even when the short-lived access cookie has expired.
    const rawAccess = req.cookies?.[ACCESS_COOKIE_NAME] as unknown;
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as unknown;
    if (typeof rawAccess === 'string') {
      const decoded = verifyAccessToken(rawAccess);
      if (decoded) {
        await this.auth.logout(decoded.sid, decoded.uid);
      }
    }
    if (typeof rawRefresh === 'string' && rawRefresh) {
      await this.auth.logoutByRefreshToken(rawRefresh);
    }
    this.clearCookies(res);
    return { loggedOut: true };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.getMe(user.id);
  }

  @Post('password/forgot')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async forgot(@Body(new ZodValidationPipe(forgotPasswordSchema)) body: { email: string }) {
    await this.auth.requestPasswordReset(body.email);
    return { message: 'If an account matches that email, a reset link has been queued.' };
  }

  @Post('password/reset')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async reset(@Body(new ZodValidationPipe(resetPasswordSchema)) body: { token: string; newPassword: string }) {
    await this.auth.resetPassword(body);
    return { reset: true };
  }

  @Post('password/change')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async change(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: { currentPassword: string; newPassword: string },
  ) {
    await this.auth.changePassword(user.id, user.sessionId, body);
    return { changed: true };
  }

  @Get('sessions')
  @UseGuards(AuthGuard)
  sessions(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.listSessions(user.id, user.sessionId);
  }

  @Delete('sessions/:sessionId')
  @UseGuards(AuthGuard)
  async revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', UuidParamPipe) sessionId: string,
  ) {
    await this.auth.revokeSession(user.id, sessionId);
    return { revoked: true };
  }

  @Post('verify-email/request')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async requestEmailVerify(@CurrentUser() user: AuthenticatedUser) {
    await this.auth.requestEmailVerification(user.id);
    return { queued: true };
  }

  @Post('verify-email/confirm')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async confirmEmailVerify(@Body('token') token: string) {
    await this.auth.confirmEmailVerification(typeof token === 'string' ? token : '');
    return { verified: true };
  }

  @Post('sessions/revoke-others')
  @UseGuards(AuthGuard)
  revokeOthers(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.revokeOtherSessions(user.id, user.sessionId);
  }
}
