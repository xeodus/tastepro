import { expect, it } from "vitest";
import { planPilot, summarizePilot } from "../../scripts/lib/evaluation.js";
import { containerArgs, starter } from "../../scripts/lib/rehearsal.js";
import {
  acceptBallots,
  cleanImage,
  makePanels,
  renderDemo,
  renderReview,
} from "../../scripts/lib/review.js";

it("locks down jobs and keeps the control unaware of any treatment", () => {
  const plan = planPilot(true, true);
  expect(new Set(plan.runs.map(starter)).size).toBe(1);
  for (const run of plan.runs) {
    const args = containerArgs(
      `sha256:${"0".repeat(64)}`,
      run.arm === "unaided" ? undefined : "/fixed/program",
    );
    expect(args).toEqual(
      expect.arrayContaining([
        "--network=none",
        "--read-only",
        "--cap-drop=ALL",
        "--pull=never",
        "--user=65534:65534",
      ]),
    );
    expect(args.join(" ")).not.toContain(process.cwd());
    expect(args.includes("--mount")).toBe(run.arm !== "unaided");
    expect(starter(run)).not.toMatch(/codex|claude|tastepro|unaided|legacy|candidate/i);
  }
});
it("keeps executable examples separate from review data", () => {
  const brief = "</script>/*CLIENT*/";
  const html = renderDemo(brief);
  const payload = JSON.parse(html.split('id="payload">')[1]!.split("</script>")[0]!);
  expect(payload.pairs[0].brief).toBe(brief);
  expect(Object.hasOwn(payload, "examples")).toBe(false);
});
const image = "data:image/png;base64,dGVzdA==";
it("withholds adjudication, strips assignments and accepts only complete matched ballots", () => {
  const p = planPilot(true, true);
  const captures = new Map(p.runs.map((r) => [r.id, { Desktop: image }]));
  const panels = makePanels(p, captures);
  const ballots = panels.map(({ key, reviewer, pairs }) => ({
    key,
    reviewer,
    votes: pairs.map(({ id }) => ({ id, choice: "tie", reason: "Equal" })),
  }));
  expect(ballots.flatMap((b) => b.votes)).toHaveLength(8);
  const invalid = structuredClone(panels[0]!);
  invalid.pairs[0]!.left.Desktop = "https://example.invalid/image.png";
  expect(() => renderReview(invalid)).toThrow(/embedded PNG/);
  const html = renderReview(panels[0]!);
  for (const run of p.runs) expect(html).not.toContain(run.id);
  expect(html).not.toContain("data:text/html");
  expect(() => acceptBallots(panels, [])).toThrow();
  expect(() => acceptBallots(panels, [...ballots, ballots[0]])).toThrow();
  expect(() =>
    acceptBallots(
      panels,
      ballots.map((b) => ({ ...b, key: "demo" })),
    ),
  ).toThrow();
  const agreed = acceptBallots(panels, ballots);
  expect(makePanels(p, captures, agreed)).toHaveLength(0);
  ballots[0]!.votes[0]!.choice = "left";
  const votes = acceptBallots(panels, ballots);
  const reserve = makePanels(p, captures, votes);
  expect(reserve.flatMap((r) => r.pairs)).toHaveLength(1);
  const r = reserve[0]!;
  const third = acceptBallots(reserve, [
    {
      key: r.key,
      reviewer: r.reviewer,
      votes: [{ id: r.pairs[0]!.id, choice: "left", reason: "More legible" }],
    },
  ]);
  const rows = p.runs.map(({ id }) => ({
    id,
    invoked: false,
    success: true,
    tokens: 1,
    costUSD: 0,
    seconds: 1,
  }));
  expect(summarizePilot(p, rows, [...votes, ...third]).strata).toHaveLength(2);
  captures.set(p.runs[0]!.id, { Desktop: `${image}more` });
  expect(() => acceptBallots(makePanels(p, captures), ballots)).toThrow();
});
it("rejects non-image payloads and removes PNG text", () => {
  expect(() => cleanImage(Buffer.from("<script>"))).toThrow();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  const text = Buffer.from("000000067445587453454352455400000000", "hex");
  expect(cleanImage(Buffer.concat([png.subarray(0, 33), text, png.subarray(33)]))).toEqual(png);
  expect(() => cleanImage(png.subarray(0, 40))).toThrow();
});

it("rejects mismatched views before showing the first comparison", () => {
  const p = planPilot(true, true);
  const images = new Map<string, Record<string, string>>(
    p.runs.map((r) => [r.id, { Desktop: image }]),
  );
  images.set(p.runs[0]!.id, { Desktop: image, Mobile: image });
  expect(() => makePanels(p, images)).toThrow(/unmatched/i);
});
it("rejects blind assignments that silently mix coding clients before packet export", async () => {
  const { validatePlan } = await import("../../scripts/lib/evaluation.js");
  const p = planPilot(true, true);
  const [one, two] = p.runs.filter((r) => r.arm === "legacy");
  [one!.client, two!.client] = [two!.client, one!.client];
  expect(() => validatePlan(p)).toThrow();
});
