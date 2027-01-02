import { expect, it } from "vitest";
import { distribution } from "../../scripts/lib/performance.js";

it("reports nearest-rank latency without silently accepting missing or invalid samples", () => {
  expect(distribution([20, 1, 3, 4, 2])).toEqual({ count: 5, p50: 3, p95: 20, p99: 20, max: 20 });
  expect(distribution(Array.from({ length: 100 }, (_, i) => i + 1)).p95).toBe(95);
  for (const invalid of [[], [Number.NaN], [-1]]) expect(() => distribution(invalid)).toThrow();
});
