import { randomUUID } from 'node:crypto';
import { getEnv } from './env.schema';
import { redactLogText, safeFormatLogValue } from './structured-logger';

interface ParsedDsn {
  endpoint: string;
  publicKey: string;
}

export function parseSentryDsn(dsn: string): ParsedDsn | null {
  try {
    const u = new URL(dsn);
    const segments = u.pathname.split('/').filter(Boolean);
    const projectId = segments.pop();
    if (!u.username || !projectId) return null;
    const prefix = segments.length > 0 ? `/${segments.join('/')}` : '';
    return {
      endpoint: `${u.protocol}//${u.host}${prefix}/api/${projectId}/envelope/`,
      publicKey: u.username,
    };
  } catch {
    return null;
  }
}

/**
 * Lightweight zero-dependency Sentry Envelope reporter for unhandled 5xx errors.
 * Silently no-ops when SENTRY_DSN is unset; scrubs tokens, cookies, and passwords.
 */
export async function captureServerException(
  error: unknown,
  context: { requestId: string; method?: string; path?: string },
): Promise<void> {
  const dsn = getEnv().SENTRY_DSN;
  if (!dsn) return;
  const parsed = parseSentryDsn(dsn);
  if (!parsed) return;

  const eventId = randomUUID().replace(/-/g, '');
  const errName = error instanceof Error ? error.name : 'UnknownError';
  const errMsg = redactLogText(safeFormatLogValue(error)).slice(0, 500);
  const safePath = context.path ? redactLogText(context.path.split('?')[0] ?? '/') : undefined;

  const header = JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn });
  const itemHeader = JSON.stringify({ type: 'event', content_type: 'application/json' });
  const payload = JSON.stringify({
    event_id: eventId,
    timestamp: new Date().toISOString(),
    platform: 'node',
    environment: getEnv().NODE_ENV,
    release: getEnv().APP_VERSION,
    level: 'error',
    exception: {
      values: [{ type: errName, value: errMsg }],
    },
    tags: {
      request_id: context.requestId,
      ...(context.method ? { http_method: context.method } : {}),
      ...(safePath ? { http_path: safePath } : {}),
    },
  });

  try {
    await fetch(parsed.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=life-tracker/1.0`,
      },
      body: `${header}\n${itemHeader}\n${payload}\n`,
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // Error tracking must never crash request handling.
  }
}
