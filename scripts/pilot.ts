import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import { createTasteProContext, VERSION } from "../src/index.js";
import { type PilotPlan, planPilot, summarizePilot, validatePlan } from "./lib/evaluation.js";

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
      .parse(await load("outcomes.json"));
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
            const dest = join(dir, `${p[side]}.png`);
            const png = Buffer.concat(parts);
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
