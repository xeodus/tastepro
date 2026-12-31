import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createTasteProContext, VERSION } from "../src/index.js";
import { type PilotPlan, planPilot, summarizePilot, validatePlan } from "./lib/evaluation.js";
import { digest } from "./lib/rehearsal.js";
import {
  acceptBallots,
  type Capture,
  cleanImage,
  makePanels,
  renderDemo,
  renderReview,
  validateOutcomes,
} from "./lib/review.js";

const [, , action = "demo", study = "web"] = process.argv;
if (!["web", "trial", "pilot"].includes(study)) throw Error("Expected web, trial or pilot");
const root = resolve("artifacts", study === "web" ? "rehearsal" : `qualification/${study}-v2`);
const json = async (...path: string[]) => JSON.parse(await readFile(join(root, ...path), "utf8"));
const save = async (file: string, data: string) => {
  try {
    await writeFile(file, data, { mode: 0o600, flag: "wx" });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST" || (await readFile(file, "utf8")) !== data)
      throw e;
  }
};
if (action === "demo") {
  const output = resolve("artifacts/review-practice");
  await mkdir(output, { recursive: true });
  const file = join(output, "index.html");
  await writeFile(file, renderDemo(planPilot(true, true).runs[0]!.brief));
  console.info("Interactive practice only. Open", file);
} else {
  if (!["primary", "reserve", "score"].includes(action))
    throw Error("Use demo, primary, reserve or score");
  const { plan, spec, hash, snapshot, version } = (await json("private.json")) as {
    plan: PilotPlan;
    spec?: { version: string };
    hash: string;
    snapshot?: string;
    version?: string;
  };
  validatePlan(plan);
  if (
    (study === "web") !== Boolean(plan.webOnly) ||
    plan.trial !== (study !== "pilot") ||
    (study === "web"
      ? spec?.version !== VERSION || digest(JSON.stringify({ plan, spec })) !== hash
      : version !== VERSION ||
        snapshot !== (await createTasteProContext().loader.stats()).contentHash ||
        digest(JSON.stringify(plan)) !== hash)
  )
    throw Error("Stale or mismatched study");
  const { outcomes, byId } = validateOutcomes(plan, await json("outcomes.json"));
  const images = new Map<string, Capture>();
  for (const { id } of plan.runs) {
    if (!byId(id).success) continue;
    const files = await readdir(join(root, id));
    const captures: Capture = {};
    for (const [name, file] of Object.entries({
      Desktop: "review.png",
      Mobile: "mobile.png",
      Dark: "dark.png",
      "Full session": "full.png",
      Recovery: "recovery.png",
    })) {
      if (!files.includes(file)) continue;
      const png = cleanImage(await readFile(join(root, id, file)));
      captures[name] = `data:image/png;base64,${png.toString("base64")}`;
    }
    if (!captures.Desktop) throw Error(`Missing review.png for ${id}`);
    images.set(id, captures);
  }
  const packets = async (stage: string, panels: ReturnType<typeof makePanels>) => {
    const dir = join(root, stage);
    await mkdir(join(dir, "returned"), { recursive: true, mode: 0o700 });
    for (const panel of panels)
      await save(join(dir, `${panel.reviewer}.html`), renderReview(panel));
    console.info(stage, panels.length, "review packets", dir);
  };
  const readVotes = async (stage: string, panels: ReturnType<typeof makePanels>) => {
    const files = await readdir(join(root, stage, "returned"));
    return acceptBallots(
      panels,
      await Promise.all(
        files.filter((f) => f.endsWith(".json")).map((f) => json(stage, "returned", f)),
      ),
    );
  };
  const primary = makePanels(plan, images);
  if (action === "primary") await packets("primary", primary);
  else {
    const votes = await readVotes("primary", primary);
    const reserve = makePanels(plan, images, votes);
    if (action === "reserve") await packets("reserve", reserve);
    else {
      if (reserve.length) votes.push(...(await readVotes("reserve", reserve)));
      const report = summarizePilot(plan, outcomes, votes);
      await save(join(root, "votes.json"), `${JSON.stringify(votes, null, 2)}\n`);
      await save(join(root, "summary.json"), `${JSON.stringify(report, null, 2)}\n`);
      console.info(report);
    }
  }
}
