import { expect, it } from "vitest";
import { benchmark, measure } from "../../scripts/lib/benchmark.js";
import { createTasteProContext } from "../../src/server/context.js";

it("keeps development inputs independent of engine routing tables", () => {
  expect(benchmark).toHaveLength(180);
  expect(new Set(benchmark.map((b) => b.request.brief)).size).toBe(180);
  const count: Record<string, number> = {};
  for (const b of benchmark) count[b.group] = (count[b.group] ?? 0) + 1;
  expect(count).toEqual({ apps: 40, sites: 30, components: 25, ios: 30, android: 30, changes: 25 });
});
it("measures outcomes rather than accepting a constant answer", async () => {
  const ctx = createTasteProContext();
  const same = await ctx.design.recommend({ brief: "support inbox" });
  ctx.design.recommend = async () => same;
  const result = await measure(ctx);
  expect(result.summary.routed).toBeLessThan(15);
  expect(result.summary.adapted).toBe(0);
});
