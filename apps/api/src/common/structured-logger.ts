import type { LoggerService } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import type { RequestWithContext } from './request-context';
import { recordHttpRequest } from './metrics';

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]'],
  [/([?&](?:token|sig|signature|key|apiKey|secret|code|access_token|resetToken|session|password)=)[^&\s]+/gi, '$1[REDACTED]'],
  [
    /("(?:password|newPassword|currentPassword|confirmPassword|oldPassword|token|refreshToken|accessToken|csrfToken|resetToken|sessionToken|apiKey|authorization|cookie|set-cookie|x-csrf-token|secret)"\s*:\s*")(?:\\.|[^"\\])*(")/gi,
    '$1[REDACTED]$2',
  ],
];

export function redactLogText(input: string): string {
  let out = input;
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function safeFormatLogValue(message: unknown): string {
  if (typeof message === 'string') return message;
  if (message instanceof Error) return `${message.name}: ${message.message}`;
  try {
    return JSON.stringify(message);
  } catch {
    return '[Unserializable value]';
  }
}

export class StructuredJsonLogger implements LoggerService {
  private write(level: string, message: unknown, context?: string) {
    const raw = safeFormatLogValue(message);
    const entry = {
      ts: new Date().toISOString(),
      level,
      ...(context ? { context } : {}),
      msg: redactLogText(raw),
    };
    const line = JSON.stringify(entry);
    if (level === 'error' || level === 'warn') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }

  log(message: unknown, context?: string) {
    this.write('info', message, context);
  }
  error(message: unknown, _stack?: string, context?: string) {
    this.write('error', message, context);
  }
  warn(message: unknown, context?: string) {
    this.write('warn', message, context);
  }
  debug(message: unknown, context?: string) {
    if (process.env.NODE_ENV !== 'production') {
      this.write('debug', message, context);
    }
  }
  verbose(message: unknown, context?: string) {
    if (process.env.NODE_ENV !== 'production') {
      this.write('verbose', message, context);
    }
  }
}

export function httpAccessLogMiddleware(req: RequestWithContext, res: Response, next: NextFunction): void {
  const start = Date.now();
  // Strip query string so signed media tokens or reset params are never logged.
  const safePath = (req.originalUrl || req.url || '/').split('?')[0] ?? '/';
  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const rawThreshold = Number(process.env.SLOW_REQUEST_THRESHOLD_MS);
    const slowThresholdMs = Number.isFinite(rawThreshold) && rawThreshold > 0 ? rawThreshold : 2000;
    recordHttpRequest(res.statusCode, durationMs, slowThresholdMs);
    const isSlow = durationMs >= slowThresholdMs;
    const entry = {
      ts: new Date().toISOString(),
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 || isSlow ? 'warn' : 'info',
      context: isSlow ? 'HTTP_SLOW_ANOMALY' : 'HTTP',
      requestId: req.requestId ?? 'unknown',
      method: req.method,
      path: redactLogText(safePath),
      status: res.statusCode,
      durationMs,
      ...(isSlow ? { thresholdMs: slowThresholdMs } : {}),
    };
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  });
  next();
}
