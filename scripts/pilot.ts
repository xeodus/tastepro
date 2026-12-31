import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { planPilot, summarizePilot } from "./lib/evaluation.js";

const destination = resolve("artifacts/qualification/pilot");
const save = async (name: string, value: unknown) =>
  writeFile(join(destination, name), `${JSON.stringify(value, null, 2)}\n`, {
    flag: "wx",
    mode: 0o600,
  });
const load = async (name: string) => JSON.parse(await readFile(join(destination, name), "utf8"));
if (process.argv[2] === "plan") {
  const result = planPilot();
  await mkdir(destination, { recursive: true });
  await save("private-runs.json", result.runs);
  await save("blind-pairs.json", result.pairs);
  process.stdout.write("Prepared 72 randomized runs and 48 comparisons. No models invoked.\n");
} else if (process.argv[2] === "score") {
  const report = summarizePilot(
    { runs: await load("private-runs.json"), pairs: await load("blind-pairs.json") },
    await load("outcomes.json"),
    await load("votes.json"),
  );
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else throw new Error("Choose plan or score");
