import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { RequestWithContext } from './request-context';

export interface AuthenticatedUser {
  id: string;
  sessionId: string;
  email: string;
  displayName: string;
  timezone: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const req = ctx.switchToHttp().getRequest<RequestWithContext>();
    if (!req.currentUser) {
      throw new Error('CurrentUser decorator used without AuthGuard.');
    }
    return req.currentUser;
  },
);
