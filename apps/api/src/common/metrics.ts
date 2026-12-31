const MAX_SAMPLES = 500;

interface MetricsState {
  startedAt: number;
  totalRequests: number;
  status2xx: number;
  status3xx: number;
  status4xx: number;
  status429: number;
  status5xx: number;
  slowRequests: number;
  latencySamples: number[];
  sampleCursor: number;
}

const state: MetricsState = {
  startedAt: Date.now(),
  totalRequests: 0,
  status2xx: 0,
  status3xx: 0,
  status4xx: 0,
  status429: 0,
  status5xx: 0,
  slowRequests: 0,
  latencySamples: [],
  sampleCursor: 0,
};

export function recordHttpRequest(statusCode: number, durationMs: number, slowThresholdMs = 2000): void {
  state.totalRequests += 1;
  if (statusCode >= 500) state.status5xx += 1;
  else if (statusCode >= 400) {
    state.status4xx += 1;
    if (statusCode === 429) state.status429 += 1;
  } else if (statusCode >= 300) state.status3xx += 1;
  else if (statusCode >= 200) state.status2xx += 1;

  if (durationMs >= slowThresholdMs) {
    state.slowRequests += 1;
  }

  const clamped = Math.max(0, Math.round(durationMs));
  if (state.latencySamples.length < MAX_SAMPLES) {
    state.latencySamples.push(clamped);
  } else {
    state.latencySamples[state.sampleCursor] = clamped;
    state.sampleCursor = (state.sampleCursor + 1) % MAX_SAMPLES;
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx] ?? 0;
}

export function getMetricsSnapshot() {
  const sorted = [...state.latencySamples].sort((a, b) => a - b);
  const errorRatePct =
    state.totalRequests > 0 ? Number(((state.status5xx / state.totalRequests) * 100).toFixed(2)) : 0;

  return {
    uptimeSeconds: Math.round((Date.now() - state.startedAt) / 1000),
    requests: {
      total: state.totalRequests,
      status2xx: state.status2xx,
      status3xx: state.status3xx,
      status4xx: state.status4xx,
      status429: state.status429,
      status5xx: state.status5xx,
      slowRequests: state.slowRequests,
      errorRatePct,
    },
    latencyMs: {
      sampleCount: sorted.length,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      p99: percentile(sorted, 99),
    },
    memoryMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1)),
  };
}

export function resetMetricsForTest(): void {
  state.startedAt = Date.now();
  state.totalRequests = 0;
  state.status2xx = 0;
  state.status3xx = 0;
  state.status4xx = 0;
  state.status429 = 0;
  state.status5xx = 0;
  state.slowRequests = 0;
  state.latencySamples = [];
  state.sampleCursor = 0;
}
