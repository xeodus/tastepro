import { expect, it } from "vitest";
import { planPilot, summarizePilot } from "../../scripts/lib/evaluation.js";

it("prepares 72 builds, blinded within-agent comparisons and complete evidence", () => {
  const { runs, pairs } = planPilot();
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
    ["x", "y"].map((reviewer) => ({ reviewer, id: p.id, choice: "tie" as const })),
  );
  const summary = summarizePilot({ runs, pairs }, outcomes, votes);
  expect(summary.preference).toEqual({ unaided: 0.5, legacy: 0.5 });
  expect(summary.totalCostUSD).toBeCloseTo(7.2);
  expect(() => summarizePilot({ runs, pairs }, outcomes.slice(1), votes)).toThrow();
  expect(() => summarizePilot({ runs, pairs }, outcomes, votes.slice(1))).toThrow();
  const failed = outcomes.map((r, i) => ({ ...r, success: runs[i]?.arm !== "candidate" }));
  expect(summarizePilot({ runs, pairs }, failed, votes).preference).toEqual({
    unaided: 0,
    legacy: 0,
  });
});
it("rejects mixed review rounds and unblinded controls", () => {
  const plan = planPilot();
  const votes = plan.pairs.flatMap((p) =>
    ["a", "b"].map((reviewer) => ({ reviewer, id: p.id, choice: "tie" })),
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
