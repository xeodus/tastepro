import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";

const tasks = [
  [
    "web",
    "Create an exhibition programme for a community print workshop. Let visitors choose an accessible session and recover from a full session.",
  ],
  [
    "web",
    "Extend a warehouse picking list with a searchable shortage view. Keep existing row styles. Handle partial success when reassigning items.",
  ],
  [
    "ios",
    "Build an iPhone and iPad workspace for venue coordinators to reply to visitors. Let a coordinator leave a draft, switch conversations and retry a failed send.",
  ],
  [
    "ios",
    "Add a split settlement review to an existing SwiftUI bookkeeping app. Show unmatched amounts and reversible decisions.",
  ],
  [
    "android",
    "Build a Compose screen for investigating a delayed delivery. Preserve position when moving between parcel history and a shipment.",
  ],
  [
    "android",
    "Extend an existing Compose app with a plan change review. Keep the design system. Test quota conflicts and interrupted edits.",
  ],
] as const;
function shuffled<T>(values: T[]) {
  for (let n = values.length - 1; n > 0; n--) {
    const i = randomInt(n + 1);
    [values[n], values[i]] = [values[i]!, values[n]!];
  }
  return values;
}
export function planPilot() {
  const runs = [];
  const pairs = [];
  for (const [platform, brief] of tasks) {
    for (const client of ["codex", "claude-code"]) {
      for (const repeat of [1, 2]) {
        const group = (["candidate", "legacy", "unaided"] as const).map((arm) => ({
          platform,
          brief,
          client,
          repeat,
          arm,
          id: randomUUID(),
        }));
        runs.push(...group);
        for (const control of group.slice(1)) {
          const [left, right] = shuffled([group[0]!.id, control.id]);
          pairs.push({ id: randomUUID(), platform, brief, left: left!, right: right! });
        }
      }
    }
  }
  return { runs: shuffled(runs), pairs: shuffled(pairs) };
}
const outcome = z.object({
  id: z.string().uuid(),
  success: z.boolean(),
  seconds: z.number().nonnegative(),
  costUSD: z.number().nonnegative(),
  tokens: z.number().int().nonnegative(),
  invoked: z.boolean(),
});
const vote = z.object({
  id: z.string().uuid(),
  reviewer: z.string().trim().min(1),
  choice: z.enum(["left", "right", "tie"]),
});
export function summarizePilot(
  plan: ReturnType<typeof planPilot>,
  rawOutcomes: unknown,
  rawVotes: unknown,
) {
  const outcomes = z.array(outcome).parse(rawOutcomes);
  const votes = z.array(vote).parse(rawVotes);
  const jobs = new Map<string, (typeof plan.runs)[number]>(plan.runs.map((r) => [r.id, r]));
  const pairIds = new Set<string>(plan.pairs.map((p) => p.id));
  if (pairIds.size !== plan.pairs.length || votes.some((v) => !pairIds.has(v.id)))
    throw new Error("Unknown or duplicate review pair");
  if (outcomes.some((o) => o.invoked && jobs.get(o.id)?.arm === "unaided"))
    throw new Error("Unaided run invoked TastePro");
  const results = new Map(outcomes.map((o) => [o.id, o]));
  if (
    results.size !== 72 ||
    outcomes.length !== 72 ||
    jobs.size !== 72 ||
    plan.pairs.length !== 48 ||
    plan.runs.some((r) => !results.has(r.id))
  )
    throw new Error("Expected all 72 distinct outcomes including failed builds");
  const tallies: { legacy: number[]; unaided: number[] } = { legacy: [], unaided: [] };
  const seen = new Set<string>();
  for (const p of plan.pairs) {
    const a = jobs.get(p.left),
      b = jobs.get(p.right);
    if (
      !a ||
      !b ||
      a.brief !== b.brief ||
      a.client !== b.client ||
      a.repeat !== b.repeat ||
      a.platform !== b.platform ||
      a.arm === b.arm
    )
      throw new Error("Invalid pair");
    const candidateLeft = a.arm === "candidate";
    const control = candidateLeft ? b : a;
    if (control.arm === "candidate" || (!candidateLeft && b.arm !== "candidate"))
      throw new Error("Missing candidate");
    const key = [p.left, p.right].sort().join("/");
    if (seen.has(key)) throw new Error("Duplicate pair");
    seen.add(key);
    const left = results.get(a.id)!,
      right = results.get(b.id)!;
    const choices = votes.filter((v) => v.id === p.id);
    const score = (choice: string) =>
      choice === "tie" ? 0.5 : Number((choice === "left") === candidateLeft);
    let preference: number;
    if (!left.success || !right.success)
      preference = score(left.success ? "left" : right.success ? "right" : "tie");
    else {
      if (
        choices.length < 2 ||
        choices.length > 3 ||
        new Set(choices.map((v) => v.reviewer)).size !== choices.length
      )
        throw new Error("Two independent reviewers required per pair");
      const scores = choices.map((v) => score(v.choice)).sort();
      if (scores.length === 2 && scores[0] !== scores[1])
        throw new Error("Third reviewer required for disagreement");
      preference = scores[1]!;
    }
    tallies[control.arm].push(preference);
  }
  const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  if (tallies.legacy.length !== 24 || tallies.unaided.length !== 24)
    throw new Error("Incomplete comparisons");
  const arms = (["candidate", "legacy", "unaided"] as const).map((arm) => {
    const rows = outcomes.filter((row) => jobs.get(row.id)?.arm === arm);
    return {
      arm,
      completion: average(rows.map((r) => Number(r.success))),
      invocation: average(rows.map((r) => Number(r.invoked))),
      meanSeconds: average(rows.map((r) => r.seconds)),
      meanTokens: average(rows.map((r) => r.tokens)),
      meanCostUSD: average(rows.map((r) => r.costUSD)),
    };
  });
  return {
    pilotOnly: true,
    arms,
    totalCostUSD: outcomes.reduce((n, r) => n + r.costUSD, 0),
    preference: { legacy: average(tallies.legacy), unaided: average(tallies.unaided) },
  };
}
