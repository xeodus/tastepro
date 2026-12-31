import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createTasteProContext, VERSION } from "../src/index.js";
import { type PilotPlan, planPilot, summarizePilot, validatePlan } from "./lib/evaluation.js";
import { cleanImage, validateOutcomes } from "./lib/review.js";

const action = process.argv[2];
const trial = process.argv.includes("--trial");
const root = resolve("artifacts/qualification", trial ? "trial-v2" : "pilot-v2");
const save = async (name: string, v: unknown) =>
  writeFile(join(root, name), `${JSON.stringify(v, null, 2)}\n`, { flag: "wx", mode: 0o600 });
const load = async (name: string) => JSON.parse(await readFile(join(root, name), "utf8"));
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const ctx = createTasteProContext();
const snapshot = (await ctx.loader.stats()).contentHash;
if (action === "preflight") {
  console.info({
    version: VERSION,
    snapshot,
    clientExecution: "disabled",
    maxAdditionalCostUSD: 0,
    plannedRuns: trial ? 18 : 72,
  });
} else if (action === "plan") {
  const plan = planPilot(trial);
  validatePlan(plan);
  await mkdir(root, { recursive: true, mode: 0o700 });
  await save("private.json", {
    plan,
    snapshot,
    version: VERSION,
    hash: hash(JSON.stringify(plan)),
  });
  console.info("Private plan created. No clients invoked.", root);
} else {
  const manifest = await load("private.json");
  const plan: PilotPlan = manifest.plan;
  validatePlan(plan);
  if (
    manifest.version !== VERSION ||
    manifest.snapshot !== snapshot ||
    manifest.hash !== hash(JSON.stringify(plan)) ||
    plan.webOnly ||
    plan.trial !== trial
  )
    throw Error("Stale or changed plan");
  if (action === "run") {
    // Isolate requests in private directories. Never execute untrusted generated projects here.
    for (const run of plan.runs) {
      const folder = join(root, run.id);
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const request = { brief: run.brief, platform: run.platform };
      const expected = JSON.stringify(request);
      try {
        await save(join(run.id, "request.json"), request);
      } catch (e) {
        if (
          (e as NodeJS.ErrnoException).code !== "EEXIST" ||
          JSON.stringify(await load(join(run.id, "request.json"))) !== expected
        )
          throw e;
      }
    }
    console.info(
      "Staged isolated inputs only. No model execution or spending. Supply independently executed outcomes.",
    );
  } else {
    const { outcomes, byId } = validateOutcomes(plan, await load("outcomes.json"));
    if (action === "verify") console.info("Validated outcome metadata", outcomes.length);
    else if (action === "blind") {
      const panels = new Map<string, Array<(typeof plan.review)[number] & { role: string }>>();
      for (const p of plan.review) {
        const raw = plan.pairs.find((r) => r.id === p.id)!;
        if (!byId(raw.left).success || !byId(raw.right).success) continue;
        for (const [index, seat] of plan.assignments[p.id]!.entries()) {
          const role = index === 2 ? "reserve" : "primary";
          const dir = join(root, seat);
          await mkdir(dir, { recursive: true, mode: 0o700 });
          const { id, platform, brief, left, right } = p;
          panels.set(seat, [
            ...(panels.get(seat) ?? []),
            { id, platform, brief, left, right, role },
          ]);
          for (const side of ["left", "right"] as const) {
            const bytes = await readFile(join(root, raw[side], "review.png"));
            const dest = join(dir, `${p[side]}.png`);
            const png = cleanImage(bytes);
            try {
              await writeFile(dest, png, { flag: "wx", mode: 0o600 });
            } catch (e) {
              if (!(await readFile(dest)).equals(png)) throw e;
            }
          }
        }
      }
      for (const [seat, rows] of panels) await save(join(seat, "pairs.json"), rows);
    } else if (action === "score" || action === "report") {
      const votes = await load("votes.json");
      console.log(JSON.stringify(summarizePilot(plan, outcomes, votes), null, 2));
    } else throw Error("Choose preflight, plan, run, verify, blind, score or report");
  }
}
