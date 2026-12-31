import { expect, it } from "vitest";
import { planPilot, summarizePilot } from "../../scripts/lib/evaluation.js";

it("prepares 72 builds, blinded within-agent comparisons and complete evidence", () => {
  const plan = planPilot();
  const { runs, pairs } = plan;
  expect(runs).toHaveLength(72);
  expect(new Set(runs.map((r) => r.id)).size).toBe(72);
  expect(pairs).toHaveLength(48);
  for (const pair of pairs) {
    expect(Object.keys(pair).sort()).toEqual(["brief", "id", "left", "platform", "right"]);
    const [a, b] = [pair.left, pair.right].map((key) => runs.find((r) => r.id === key)!);
    expect(a?.client).toBe(b?.client);
    expect(a?.repeat).toBe(b?.repeat);
    expect(a?.brief).toBe(b?.brief);
    expect([a?.arm, b?.arm]).toContain("candidate");
    expect(a?.arm).not.toBe(b?.arm);
  }
  const outcomes = runs.map((r) => ({
    id: r.id,
    success: true,
    seconds: 20,
    costUSD: 0.1,
    tokens: 100,
    invoked: r.arm !== "unaided",
  }));
  const votes = pairs.flatMap((p) =>
    plan.assignments[p.id]!.slice(0, 2).map((reviewer) => ({
      reviewer,
      id: p.id,
      choice: "tie" as const,
    })),
  );
  const summary = summarizePilot(plan, outcomes, votes);
  expect(summary.preference).toEqual({ unaided: 0.5, legacy: 0.5 });
  expect(summary.totalCostUSD).toBeCloseTo(7.2);
  expect(() => summarizePilot(plan, outcomes.slice(1), votes)).toThrow();
  expect(() => summarizePilot(plan, outcomes, votes.slice(1))).toThrow();
  const failed = outcomes.map((r, i) => ({ ...r, success: runs[i]?.arm !== "candidate" }));
  expect(summarizePilot(plan, failed, votes).preference).toEqual({
    unaided: 0,
    legacy: 0,
  });
});
it("rejects mixed review rounds and unblinded controls", () => {
  const plan = planPilot();
  const votes = plan.pairs.flatMap((p) =>
    plan.assignments[p.id]!.slice(0, 2).map((reviewer) => ({ reviewer, id: p.id, choice: "tie" })),
  );
  const rows = plan.runs.map((r) => ({
    id: r.id,
    success: true,
    invoked: false,
    seconds: 30,
    costUSD: 1,
    tokens: 100,
  }));
  expect(() =>
    summarizePilot(plan, rows, [...votes, { ...votes[0], id: plan.runs[0]!.id }]),
  ).toThrow(/unknown/i);
  expect(() =>
    summarizePilot(
      plan,
      rows.map((r, i) => ({ ...r, invoked: plan.runs[i]?.arm === "unaided" })),
      votes,
    ),
  ).toThrow(/unaided/i);
});
it("exports unique aliases and independent reviewer panels without exposing runs", () => {
  const plan = planPilot();
  const ids = new Set(plan.runs.map((r) => String(r.id)));
  const aliases = plan.review.flatMap((p) => [p.left, p.right]);
  expect(new Set(aliases).size).toBe(96);
  expect(aliases.some((id) => ids.has(id))).toBe(false);
  const seen = new Set<string>();
  for (const p of plan.review) {
    const raw = plan.pairs.find((pair) => pair.id === p.id)!;
    expect(p).toEqual({
      id: p.id,
      brief: raw.brief,
      left: p.left,
      right: p.right,
      platform: raw.platform,
    });
    for (const reviewer of plan.assignments[p.id]!) {
      for (const id of [raw.left, raw.right]) {
        const key = [reviewer, id].join("/");
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    }
  }
});
it("supports a limited 18 run trial, excludes unassigned reviewers and rejects reused aliases", async () => {
  const { validatePlan } = await import("../../scripts/lib/evaluation.js");
  const plan = planPilot(true);
  expect(plan.runs).toHaveLength(18);
  expect(plan.pairs).toHaveLength(12);
  const outcomes = plan.runs.map((r) => ({
    id: r.id,
    success: true,
    seconds: 1,
    costUSD: 0,
    tokens: 4,
    invoked: r.arm === "candidate",
  }));
  const votes = plan.pairs.flatMap((p) =>
    plan.assignments[p.id]!.slice(0, 2).map((reviewer) => ({ id: p.id, reviewer, choice: "tie" })),
  );
  expect(summarizePilot(plan, outcomes, votes).preference).toEqual({ legacy: 0.5, unaided: 0.5 });
  expect(() =>
    summarizePilot(plan, outcomes, [...votes.slice(1), { ...votes[0], reviewer: "outsider" }]),
  ).toThrow(/unassigned/i);
  plan.review[0]!.right = plan.review[0]!.left;
  expect(() => validatePlan(plan)).toThrow(/alias/i);
});

it("reserves the final seat for disagreements and reports results by platform and client", () => {
  const plan = planPilot(true);
  const rows = plan.runs.map(({ id }) => ({
    id,
    invoked: false,
    success: true,
    tokens: 1,
    costUSD: 0,
    seconds: 1,
  }));
  const votes = plan.pairs.flatMap(({ id }) =>
    plan.assignments[id]!.slice(0, 2).map((reviewer) => ({ reviewer, id, choice: "tie" })),
  );
  const first = votes[0]!;
  const reserve = { ...first, reviewer: plan.assignments[first.id]![2]! };
  expect(() => summarizePilot(plan, rows, [reserve, ...votes.slice(1)])).toThrow(/primary/i);
  expect(() => summarizePilot(plan, rows, [...votes, reserve])).toThrow(/agreement/i);
  first.choice = "left";
  expect(() => summarizePilot(plan, rows, votes)).toThrow(/third/i);
  const result = summarizePilot(plan, rows, [reserve, ...votes]);
  expect(result.strata).toHaveLength(6);
  expect(result.strata.every((s) => s.comparisons === 2)).toBe(true);
});

it("scores a separate six-run web rehearsal without accepting incomplete trial evidence", () => {
  const plan = planPilot(true, true);
  expect(plan.runs).toHaveLength(6);
  expect(new Set(plan.runs.map((r) => r.platform))).toEqual(new Set(["web"]));
  expect(plan.pairs).toHaveLength(4);
  const rows = plan.runs.map(({ id }) => ({
    id,
    invoked: false,
    success: false,
    tokens: 0,
    costUSD: 0,
    seconds: 1,
  }));
  expect(summarizePilot(plan, rows, []).strata).toHaveLength(2);
  expect(() => summarizePilot({ ...plan, webOnly: false }, rows, [])).toThrow();
});
