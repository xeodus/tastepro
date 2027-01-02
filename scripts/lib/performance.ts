export function distribution(ms: number[]) {
  if (!ms.length || ms.some((n) => !Number.isFinite(n) || n < 0))
    throw Error("Missing or invalid latency measurements");
  const sorted = [...ms].sort((a, b) => a - b);
  const rank = (p: number) => sorted[Math.ceil((sorted.length * p) / 100) - 1]!;
  return { count: sorted.length, p50: rank(50), p95: rank(95), p99: rank(99), max: rank(100) };
}
