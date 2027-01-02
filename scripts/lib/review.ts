import { readFileSync } from "node:fs";
import { z } from "zod";
import type { PilotPlan } from "./evaluation.js";
import { digest } from "./rehearsal.js";
export function validateOutcomes(plan: PilotPlan, raw: unknown) {
  const outcomes = z
    .array(
      z
        .object({
          id: z.string().uuid(),
          success: z.boolean(),
          invoked: z.boolean(),
          tokens: z.number().int().nonnegative(),
          costUSD: z.literal(0),
          seconds: z.number().nonnegative(),
          clientVersion: z.string().min(1),
          model: z.string().min(1),
          fixture: z.string().min(1),
          diagnosis: z.string().min(1),
        })
        .strict(),
    )
    .parse(raw);
  if (
    outcomes.length !== plan.runs.length ||
    new Set(outcomes.map((o) => o.id)).size !== plan.runs.length
  )
    throw Error("Incomplete outcomes");
  const byId = (id: string) => {
    const row = outcomes.find((o) => o.id === id);
    if (!row) throw Error("Missing outcome");
    return row;
  };
  for (const r of plan.runs)
    if (byId(r.id).invoked && r.arm === "unaided") throw Error("Contaminated control");
  for (const p of plan.pairs) {
    const a = byId(p.left),
      b = byId(p.right);
    if (a.model !== b.model || a.clientVersion !== b.clientVersion || a.fixture !== b.fixture)
      throw Error("Mismatched environment");
  }
  return { outcomes, byId };
}
export function cleanImage(bytes: Buffer) {
  if (bytes.length > 8_000_000) throw Error("Capture too large");
  // Only accept manually inspected captures. Remove ancillary PNG metadata.
  const parts = [bytes.subarray(0, 8)];
  if (parts[0]!.toString("hex") !== "89504e470d0a1a0a") throw Error("Expected PNG");
  const chunks: string[] = [];
  for (let i = 8; i < bytes.length; ) {
    const n = bytes.readUInt32BE(i) + 12;
    if (i + n > bytes.length) throw Error("Incomplete PNG");
    const name = bytes.toString("ascii", i + 4, i + 8);
    if (["IHDR", "PLTE", "tRNS", "IDAT", "IEND"].includes(name)) {
      parts.push(bytes.subarray(i, i + n));
      chunks.push(name);
    }
    i += n;
  }
  if (chunks[0] !== "IHDR" || !chunks.includes("IDAT") || chunks.at(-1) !== "IEND")
    throw Error("Invalid PNG");
  return Buffer.concat(parts);
}
export type Capture = Record<string, string>;
type Pair = { id: string; brief: string; platform: string; left: Capture; right: Capture };
export type Panel = { key: string; reviewer: string; pairs: Pair[] };
const ballot = z
  .object({
    key: z.string(),
    reviewer: z.string(),
    votes: z.array(
      z
        .object({
          id: z.string().uuid(),
          choice: z.enum(["left", "right", "tie"]),
          reason: z.string().trim().min(1).max(1200),
        })
        .strict(),
    ),
  })
  .strict();
type Vote = z.infer<typeof ballot>["votes"][number] & { reviewer: string };
export function makePanels(
  plan: PilotPlan,
  images: Map<string, Capture>,
  primary?: Vote[],
): Panel[] {
  const panels = new Map<string, Pair[]>();
  for (const item of plan.review) {
    const pair = plan.pairs.find((p) => p.id === item.id)!;
    const left = images.get(pair.left),
      right = images.get(pair.right);
    if (!left || !right) continue;
    if (!left.Desktop || Object.keys(left).sort().join() !== Object.keys(right).sort().join())
      throw Error("Unmatched capture sets");
    const [a, b, c] = plan.assignments[item.id]!;
    if (primary) {
      const votes = primary.filter((v) => v.id === item.id);
      if (votes.length !== 2 || ![a, b].every((seat) => votes.some((v) => v.reviewer === seat)))
        throw Error("Missing primary votes");
      if (votes[0]!.choice === votes[1]!.choice) continue;
    }
    for (const reviewer of (primary ? [c] : [a, b]) as string[]) {
      const rows = panels.get(reviewer) ?? [];
      rows.push({ id: item.id, brief: item.brief, platform: item.platform, left, right });
      panels.set(reviewer, rows);
    }
  }
  return Array.from(panels, ([reviewer, pairs]) => ({
    reviewer,
    pairs,
    key: digest(JSON.stringify([reviewer, pairs])),
  }));
}
export function acceptBallots(panels: Panel[], raw: unknown): Vote[] {
  const files = z.array(ballot).parse(raw);
  if (files.length !== panels.length) throw Error("Expected one complete ballot per reviewer");
  return panels.flatMap(({ reviewer, key, pairs }) => {
    const file = files.find((f) => f.key === key && f.reviewer === reviewer);
    if (!file || file.votes.length !== pairs.length)
      throw Error("Stale, missing or incomplete ballot");
    return pairs.map((p) => {
      const row = file.votes.find((v) => v.id === p.id);
      if (!row) throw Error("Missing comparison");
      return { ...row, reviewer };
    });
  });
}

function asset(name: string) {
  return readFileSync(new URL(`../review/${name}`, import.meta.url), "utf8");
}
function render<T extends { demo: boolean }>(data: T) {
  // Only the bundled practice template may supply executable frame content.
  const example = data.demo ? asset("example.html") : "";
  const client = asset("client.js").replace('"__EXAMPLE__"', () =>
    JSON.stringify(example).replaceAll("<", "\\u003c"),
  );
  const json = JSON.stringify(data).replaceAll("<", "\\u003c");
  return asset("review.html")
    .replace("/*STYLE*/", () => asset("review.css"))
    .replace("/*CLIENT*/", () => client)
    .replace('"__REVIEW_DATA__"', () => json);
}
export function renderReview(panel: Panel) {
  for (const pair of panel.pairs) {
    for (const src of [...Object.values(pair.left), ...Object.values(pair.right)]) {
      if (!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(src))
        throw Error("Expected embedded PNG capture");
    }
  }
  return render({ ...panel, demo: false });
}
export function renderDemo(brief: string) {
  return render({
    demo: true,
    key: "practice-v1",
    reviewer: "practice",
    pairs: [{ brief, platform: "web", id: "practice" }],
  });
}
