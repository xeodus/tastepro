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
export function planPilot(trial = false, webOnly = false) {
  if (webOnly && !trial) throw Error("Web rehearsal requires trial mode");
  const runs = [];
  const pairs = [];
  for (const [platform, brief] of webOnly
    ? tasks.slice(0, 1)
    : trial
      ? tasks.filter((_, i) => i % 2 === 0)
      : tasks) {
    for (const client of ["codex", "claude-code"]) {
      for (const repeat of trial ? [1] : [1, 2]) {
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
  // Randomize panel membership within each matched group so reviewers
  // never see the same implementation a second time, even for adjudication.
  const assignments: Record<string, string[]> = {};
  for (let i = 0; i < pairs.length; i += 2) {
    const seats = shuffled(["r1", "r2", "r3", "r4", "r5", "r6"]);
    assignments[pairs[i]!.id] = seats.slice(0, 3);
    assignments[pairs[i + 1]!.id] = seats.slice(3);
  }
  const review = shuffled(
    pairs.map(({ id, brief, platform }) => ({
      id,
      brief,
      platform,
      left: randomUUID(),
      right: randomUUID(),
    })),
  );
  return { trial, webOnly, runs: shuffled(runs), pairs: shuffled(pairs), review, assignments };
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
  validatePlan(plan);
  const outcomes = z.array(outcome).parse(rawOutcomes);
  const votes = z.array(vote).parse(rawVotes);
  const count = plan.webOnly ? 6 : plan.trial ? 18 : 72;
  const jobs = new Map<string, (typeof plan.runs)[number]>(plan.runs.map((r) => [r.id, r]));
  const pairIds = new Set<string>(plan.pairs.map((p) => p.id));
  if (pairIds.size !== plan.pairs.length || votes.some((v) => !pairIds.has(v.id)))
    throw new Error("Unknown or duplicate review pair");
  if (outcomes.some((o) => o.invoked && jobs.get(o.id)?.arm === "unaided"))
    throw new Error("Unaided run invoked TastePro");
  const results = new Map(outcomes.map((o) => [o.id, o]));
  if (
    results.size !== count ||
    outcomes.length !== count ||
    jobs.size !== count ||
    plan.pairs.length !== (count * 2) / 3 ||
    plan.runs.some((r) => !results.has(r.id))
  )
    throw new Error("Expected all distinct outcomes including failed builds");
  const tallies: { legacy: number[]; unaided: number[] } = { legacy: [], unaided: [] };
  const strata = new Map<
    string,
    { client: string; platform: string; legacy: number[]; unaided: number[] }
  >();
  const reviewed = new Set<string>();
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
    const assigned = plan.assignments[p.id];
    if (!assigned || choices.some((v) => !assigned.includes(v.reviewer)))
      throw new Error("Unassigned reviewer");
    for (const v of choices)
      for (const id of [a.id, b.id]) {
        const exposure = [v.reviewer, id].join("/");
        if (reviewed.has(exposure)) throw new Error("Repeated reviewer exposure");
        reviewed.add(exposure);
      }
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
      const primary = assigned
        .slice(0, 2)
        .map((seat) => choices.find((v) => v.reviewer === seat)?.choice);
      if (primary.includes(undefined)) throw Error("Both primary reviewers are required");
      if (choices.length === 3 && primary[0] === primary[1])
        throw Error("No adjudication after agreement");
      const scores = choices.map((v) => score(v.choice)).sort();
      if (scores.length === 2 && scores[0] !== scores[1])
        throw new Error("Third reviewer required for disagreement");
      preference = scores[1]!;
    }
    tallies[control.arm].push(preference);
    const { client, platform } = control;
    const stratum = [client, platform].join("/");
    if (!strata.has(stratum)) strata.set(stratum, { client, platform, legacy: [], unaided: [] });
    strata.get(stratum)![control.arm].push(preference);
  }
  const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  if (tallies.legacy.length !== count / 3 || tallies.unaided.length !== count / 3)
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
    webRehearsal: Boolean(plan.webOnly),
    strata: Array.from(strata.values(), ({ client, platform, legacy, unaided }) => ({
      client,
      platform,
      comparisons: legacy.length + unaided.length,
      legacy: average(legacy),
      unaided: average(unaided),
    })),
    arms,
    totalCostUSD: outcomes.reduce((n, r) => n + r.costUSD, 0),
    preference: { legacy: average(tallies.legacy), unaided: average(tallies.unaided) },
  };
}

export type PilotPlan = ReturnType<typeof planPilot>;
export function validatePlan(p: PilotPlan) {
  const inventory = (runs: PilotPlan["runs"]) =>
    runs
      .map(({ brief, platform, client, arm, repeat }) =>
        JSON.stringify([brief, platform, client, arm, repeat]),
      )
      .sort();
  if (
    JSON.stringify(inventory(p.runs)) !==
    JSON.stringify(inventory(planPilot(p.trial, p.webOnly).runs))
  )
    throw Error("Run assignment mismatch");
  const runIds = new Set(p.runs.map((r) => z.string().uuid().parse(r.id)));
  const aliases = new Set<string>(runIds);
  const distinct = new Set<string>();
  const comparisons = new Set<string>();
  const seen = new Set<string>();
  if (
    p.review.length !== p.pairs.length ||
    p.review.length !== (p.runs.length * 2) / 3 ||
    runIds.size !== p.runs.length
  )
    throw Error("Incomplete assignment");
  for (const pair of p.review) {
    const raw = p.pairs.find((row) => row.id === pair.id);
    if (!raw || distinct.has(pair.id) || pair.brief !== raw.brief || pair.platform !== raw.platform)
      throw Error("Invalid blind pair");
    const a = p.runs.find((r) => r.id === raw.left);
    const b = p.runs.find((r) => r.id === raw.right);
    if (
      !a ||
      !b ||
      a.client !== b.client ||
      a.repeat !== b.repeat ||
      (a.arm === "candidate") === (b.arm === "candidate")
    )
      throw Error("Mismatched comparison");
    const control = a.arm === "candidate" ? b.id : a.id;
    if (comparisons.has(control)) throw Error("Duplicate control");
    comparisons.add(control);
    distinct.add(pair.id);
    for (const value of [pair.left, pair.right, pair.id]) {
      if (aliases.has(value)) throw Error("Reused alias");
      aliases.add(z.string().uuid().parse(value));
    }
    const seats = p.assignments[pair.id]!;
    if (seats.length !== 3 || seats.some((s) => !/^r[1-6]$/.test(s)))
      throw Error("Incomplete reviewer panel");
    for (const id of [raw.left, raw.right]) {
      const job = p.runs.find((r) => r.id === id);
      if (!job || job.brief !== pair.brief || job.platform !== pair.platform)
        throw Error("Mismatched run");
      for (const seat of seats) {
        const key = [seat, id].join("/");
        if (seen.has(key)) throw Error("Repeat exposure");
        seen.add(key);
      }
    }
  }
}
