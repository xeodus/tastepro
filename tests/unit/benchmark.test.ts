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
it("meets predeclared development thresholds independently of reviewer studies", async () => {
  const { summary: s, results } = await measure(createTasteProContext());
  expect(s.routed).toBeGreaterThanOrEqual(Math.ceil(s.unambiguous * 0.95));
  expect(s.clarified).toBe(5);
  expect(s.top3).toBeGreaterThanOrEqual(Math.ceil(s.unambiguous * 0.9));
  expect(s.adapted).toBeGreaterThanOrEqual(171);
  expect([s.valid, s.withinBudget, s.constrained]).toEqual([180, 180, 180]);
  for (const group of new Set(results.map((r) => r.group))) {
    const items = results.filter((r) => !r.ambiguous && r.group === group);
    expect(items.filter((r) => r.routed).length, group).toBeGreaterThanOrEqual(
      Math.ceil(items.length * 0.95),
    );
  }
});
