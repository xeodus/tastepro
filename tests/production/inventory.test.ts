import { expect, it } from "vitest";
import { auditInventory } from "../../scripts/lib/inventory.js";
import { workflows } from "../../src/core/workflows.js";
import { createTasteProContext } from "../../src/index.js";

const ctx = createTasteProContext();
it("keeps editorial status separate from the snapshot label and accounts for all packs", async () => {
  const report = await auditInventory(ctx);
  expect(report.rows).toHaveLength(1007);
  expect(report.rows.filter((r) => r.kind === "app-pattern" && r.phone)).toHaveLength(25);
  expect(report.rows.every((r) => r.editorial === "unreviewed" && r.source && r.license)).toBe(
    true,
  );
  expect(report.rows.filter((r) => r.quality === "incomplete" && r.recommended.length)).toEqual([]);
  expect(report.rows.filter((r) => r.contrast.length)).toHaveLength(29);
});
it("resolves all launch workflow patterns for phone, desktop and native clients", async () => {
  for (const flow of workflows) {
    for (const platform of ["web", "ios", "android"] as const) {
      const result = await ctx.design.recommend({
        brief: flow.cues[0]!,
        surface: "application",
        platform,
        context: { device: "phone" },
      });
      expect(result.task, flow.task).toEqual(flow.task);
      expect(result.evidence[0]?.id).toEqual(`app-pattern/${flow.pattern}`);
      expect(result.layout).toContain(flow.phone);
      expect(result.conflicts, flow.task).toEqual([]);
    }
  }
});
