import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiException, type ApiErrorCode } from './api-exception';
import { captureServerException } from './error-tracker';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    const requestId = req.requestId ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ApiErrorCode = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred.';
    let details: Array<{ field: string; message: string }> | undefined;

    if (exception instanceof ApiException) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      if (status === HttpStatus.TOO_MANY_REQUESTS) {
        code = 'RATE_LIMITED';
        message = 'Too many requests. Please slow down.';
      } else if (status === HttpStatus.UNAUTHORIZED) {
        code = 'UNAUTHENTICATED';
        message = 'Authentication required.';
      } else if (status === HttpStatus.FORBIDDEN) {
        code = 'FORBIDDEN';
        message = 'Access denied.';
      } else if (status === HttpStatus.NOT_FOUND) {
        code = 'NOT_FOUND';
        message = 'Resource not found.';
      } else {
        code = 'BAD_REQUEST';
        const body = exception.getResponse();
        message = typeof body === 'string' ? body : ((body as { message?: string }).message ?? exception.message);
      }
    } else {
      // Never leak sensitive error payloads or stack traces to clients or raw logs.
      this.logger.error(`Unhandled error [requestId=${requestId}]`);
      void captureServerException(exception, {
        requestId,
        method: req.method,
        path: req.originalUrl || req.url,
      });
    }

    if (res.headersSent) return;
    res.status(status).json({
      error: {
        code,
        status,
        message,
        ...(details ? { details } : {}),
        requestId,
        timestamp: new Date().toISOString(),
      },
    });
  }
}
