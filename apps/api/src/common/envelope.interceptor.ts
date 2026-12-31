import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import type { RequestWithContext } from './request-context';

@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<RequestWithContext>();
    const requestId = req.requestId ?? 'unknown';

    return next.handle().pipe(
      map((payload: unknown) => {
        if (payload && typeof payload === 'object' && 'data' in payload && 'pageInfo' in payload) {
          return {
            ...(payload as Record<string, unknown>),
            meta: { requestId },
          };
        }
        return {
          data: payload,
          meta: { requestId },
        };
      }),
    );
  }
}
