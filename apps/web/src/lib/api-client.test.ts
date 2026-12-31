import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, apiRequest, buildQuery } from './api-client';

describe('api-client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('builds clean query strings ignoring empty values', () => {
    expect(buildQuery({ year: 2027, q: '', status: undefined, pinned: false })).toBe('?year=2027&pinned=false');
    expect(buildQuery({})).toBe('');
  });

  it('parses RFC 9457 error envelopes into ApiClientError with requestId', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_ERROR',
              status: 422,
              message: 'One or more fields are invalid.',
              requestId: 'req_abc123',
              details: [{ field: 'email', message: 'Invalid email.' }],
            },
          }),
          { status: 422, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(apiRequest('/auth/register', { method: 'POST', body: {} })).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 422,
      code: 'VALIDATION_ERROR',
      requestId: 'req_abc123',
    } satisfies Partial<ApiClientError>);
  });

  it('deduplicates concurrent 401 refreshes via single-flight promise and retries requests', async () => {
    let refreshed = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        await new Promise((r) => setTimeout(r, 15));
        refreshed = true;
        return new Response(JSON.stringify({ data: { refreshed: true } }), { status: 200 });
      }
      if (!refreshed) {
        return new Response(JSON.stringify({ error: { code: 'SESSION_EXPIRED', status: 401, message: 'Expired' } }), {
          status: 401,
        });
      }
      return new Response(JSON.stringify({ data: { ok: url } }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const [a, b] = await Promise.all([
      apiRequest<{ ok: string }>('/habits'),
      apiRequest<{ ok: string }>('/goals'),
    ]);

    expect(a.ok).toContain('/habits');
    expect(b.ok).toContain('/goals');
    const refreshCalls = fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/auth/refresh'));
    expect(refreshCalls).toHaveLength(1);
  });
});
