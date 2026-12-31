/**
 * Lightweight zero-dependency HTTP load & latency benchmark.
 * Usage:
 *   node apps/api/test/load-bench.mjs
 *   BENCH_BASE_URL=http://localhost:3000 BENCH_CONCURRENCY=10 BENCH_TOTAL=100 node apps/api/test/load-bench.mjs
 */

const baseUrl = (process.env.BENCH_BASE_URL || 'http://localhost:4000').replace(/\/+$/, '');
const webUrl = (process.env.BENCH_WEB_URL || 'http://localhost:3000').replace(/\/+$/, '');
const concurrency = Math.max(1, Number(process.env.BENCH_CONCURRENCY || 10));
const total = Math.max(concurrency, Number(process.env.BENCH_TOTAL || 100));

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

async function bench(label, url, count = total, workers = concurrency) {
  const latencies = [];
  let ok = 0;
  let throttled429 = 0;
  let errors = 0;
  let nextIdx = 0;
  const started = performance.now();

  async function worker() {
    while (true) {
      const i = nextIdx++;
      if (i >= count) break;
      const t0 = performance.now();
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        await res.arrayBuffer();
        const elapsed = performance.now() - t0;
        latencies.push(elapsed);
        if (res.status >= 200 && res.status < 400) ok += 1;
        else if (res.status === 429) throttled429 += 1;
        else errors += 1;
      } catch {
        errors += 1;
        latencies.push(performance.now() - t0);
      }
    }
  }

  await Promise.all(Array.from({ length: workers }, () => worker()));
  const wallMs = performance.now() - started;
  const sorted = [...latencies].sort((a, b) => a - b);
  const rps = (count / (wallMs / 1000)).toFixed(1);

  console.log(
    `  ${label.padEnd(28)} total=${count} c=${workers} ok=${ok} 429=${throttled429} err=${errors} rps=${rps} p50=${percentile(sorted, 50).toFixed(1)}ms p95=${percentile(sorted, 95).toFixed(1)}ms p99=${percentile(sorted, 99).toFixed(1)}ms`,
  );
  return { label, ok, throttled429, errors, rps: Number(rps), p95: percentile(sorted, 95) };
}

async function main() {
  console.log(`\nRunning load benchmark against API=${baseUrl} WEB=${webUrl}\n`);
  const results = [];
  // Stay under the 120 req/min IP throttle limit by default so 2xx latency is measured cleanly.
  results.push(await bench('API GET /health/ready', `${baseUrl}/api/v1/health/ready`, Math.min(total, 60), Math.min(concurrency, 10)));
  results.push(await bench('API GET /meta/capabilities', `${baseUrl}/api/v1/meta/capabilities`, Math.min(total, 40), Math.min(concurrency, 10)));
  results.push(await bench('WEB GET / (Landing SSR)', `${webUrl}/`, Math.min(total, 40), Math.min(concurrency, 8)));

  const failed = results.filter((r) => r.errors > 0);
  if (failed.length > 0) {
    console.error(`\nFAIL: ${failed.length} benchmark target(s) recorded unexpected non-429 errors.`);
    process.exit(1);
  }
  console.log('\nPASS: Load benchmark completed with 0 unexpected errors.\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
