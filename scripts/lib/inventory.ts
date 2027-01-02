import { tokenize } from "../../src/core/text.js";
import { components, websites, workflows } from "../../src/core/workflows.js";
import type { TasteProContext } from "../../src/server/context.js";

export async function auditInventory(ctx: TasteProContext) {
  const [catalog, stats] = await Promise.all([ctx.loader.catalog(), ctx.loader.stats()]);
  const seen = new Map<string, Set<string>>();
  for (const surface of ["application", "component", "website"] as const) {
    const names =
      surface === "application"
        ? workflows.map((w) => w.cues[0]!)
        : surface === "website"
          ? websites.map((w) => w[0])
          : components.map((c) => c[0]);
    for (const brief of names)
      for (const platform of ["web", "ios", "android"] as const) {
        if (platform !== "web" && surface === "website") continue;
        const result = await ctx.design.recommend({ brief, surface, platform });
        for (const e of result.evidence) {
          const applications = seen.get(e.id) ?? new Set<string>();
          applications.add([platform, surface, result.task].join("/"));
          seen.set(e.id, applications);
        }
      }
  }
  const rows = await Promise.all(
    catalog.map(async (entry) => {
      const pack = await ctx.loader.pack(entry.id);
      if (!pack) throw Error(`Missing pack ${entry.id}`);
      const { source, commit, license, path } = pack.provenance;
      return {
        id: pack.id,
        kind: pack.kind,
        quality: pack.quality,
        source,
        commit,
        license,
        path,
        summary: pack.summary,
        editorial: "unreviewed",
        phone: pack.kind === "app-pattern" ? Boolean(pack.phone.trim()) : undefined,
        recommended: [...(seen.get(entry.id) ?? [])],
        contrast: stats.warnings.filter((w) => w.startsWith(`${pack.id} `)),
        flags: [
          ...(!pack.summary.trim() ? ["missing-summary"] : []),
          ...(pack.kind === "app-pattern" && !pack.phone ? ["missing-phone"] : []),
          ...(["draft", "incomplete"].includes(pack.quality) ? ["withheld"] : []),
        ],
      };
    }),
  );
  const words = rows.map((row) => new Set(tokenize(row.summary)));
  const overlap = [];
  for (const [i, row] of rows.entries()) {
    const a = words[i]!;
    if (a.size < 5) continue;
    for (let j = 0; j < i; j++) {
      if (row.kind !== rows[j]!.kind) continue;
      const b = words[j]!;
      if (Math.min(a.size, b.size) / Math.max(a.size, b.size) < 0.8) continue;
      let matches = 0;
      for (const s of a) if (b.has(s)) matches++;
      const score = matches / (a.size + b.size - matches);
      if (score >= 0.8) overlap.push({ first: rows[j]!.id, second: row.id, score });
    }
  }
  return {
    snapshot: stats.contentHash,
    rows,
    overlap,
    summary: {
      packs: rows.length,
      reviewed: 0,
      summaryOverlap: overlap.length,
      directlyRecommended: seen.size,
      missingPhone: rows.filter((r) => r.phone === false).length,
      contrast: stats.warnings.length,
    },
  };
}
