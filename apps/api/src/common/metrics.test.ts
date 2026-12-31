import { describe, expect, it } from 'vitest';
import { getMetricsSnapshot, recordHttpRequest, resetMetricsForTest } from './metrics';
import { loadAndValidateEnv } from './env.schema';

describe('HTTP metrics & env kill switches', () => {
  it('computes status counts, errorRatePct, slowRequests, and p50/p95/p99 percentiles', () => {
    resetMetricsForTest();
    recordHttpRequest(200, 10, 2000);
    recordHttpRequest(201, 20, 2000);
    recordHttpRequest(404, 30, 2000);
    recordHttpRequest(429, 40, 2000);
    recordHttpRequest(500, 2500, 2000);

    const snap = getMetricsSnapshot();
    expect(snap.requests).toMatchObject({
      total: 5,
      status2xx: 2,
      status4xx: 2,
      status429: 1,
      status5xx: 1,
      slowRequests: 1,
      errorRatePct: 20,
    });
    expect(snap.latencyMs.sampleCount).toBe(5);
    expect(snap.latencyMs.p50).toBe(30);
    expect(snap.latencyMs.p95).toBe(2500);
    expect(snap.latencyMs.p99).toBe(2500);
  });

  it('caps latency ring buffer at 500 samples to prevent unbounded memory growth', () => {
    resetMetricsForTest();
    for (let i = 1; i <= 620; i += 1) {
      recordHttpRequest(200, i, 2000);
    }
    const snap = getMetricsSnapshot();
    expect(snap.requests.total).toBe(620);
    expect(snap.latencyMs.sampleCount).toBe(500);
    expect(snap.latencyMs.p50).toBeGreaterThan(300);
  });

  it('parses global ops kill-switch flags and METRICS_TOKEN safely', () => {
    const env = loadAndValidateEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://localhost:5432/life_tracker',
      AUTH_SESSION_SECRET: 'a-very-secure-test-secret-with-32-plus-chars',
      ALLOW_SIGNUPS: 'false',
      ENABLE_EXPORTS: 'false',
      ENABLE_PUBLIC_SHARES: 'false',
      SLOW_REQUEST_THRESHOLD_MS: '750',
      METRICS_TOKEN: 'metrics-token-at-least-16-chars',
    });
    expect(env.ALLOW_SIGNUPS).toBe(false);
    expect(env.ENABLE_EXPORTS).toBe(false);
    expect(env.ENABLE_PUBLIC_SHARES).toBe(false);
    expect(env.SLOW_REQUEST_THRESHOLD_MS).toBe(750);
    expect(env.METRICS_TOKEN).toBe('metrics-token-at-least-16-chars');
  });
});
