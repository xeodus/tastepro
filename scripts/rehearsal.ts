import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { VERSION } from "../src/index.js";
import { type PilotPlan, planPilot, validatePlan } from "./lib/evaluation.js";
import { containerArgs, digest, starter } from "./lib/rehearsal.js";

const root = resolve("artifacts/rehearsal");
const control = join(root, "private.json");
const action = process.argv[2] ?? "preflight";
const arch = process.argv[3] ?? process.arch;
if (!["arm64", "x64"].includes(arch)) throw Error("Expected arm64 or x64");
const paths = {
  candidate: resolve(`artifacts/alpha2/bin/tastepro-linux-${arch}`),
  legacy: join(root, "legacy"),
};
const check = () => ({
  clientExecution: "disabled",
  maxAdditionalCostUSD: 0,
  modelRuns: 0,
  reason: "No verified zero-cost client executor. Only the local MCP protocol probe is available.",
  clientExecutables: Object.fromEntries(
    ["codex", "claude"].map((name) => [
      name,
      process.env.PATH?.split(":").some((p) => existsSync(join(p, name))),
    ]),
  ),
  binaries: Object.fromEntries(Object.entries(paths).map(([key, path]) => [key, existsSync(path)])),
  plannedRuns: 6,
  prepared: existsSync(control),
});
const docker = (...args: string[]) =>
  execFileSync("docker", args, { encoding: "utf8", timeout: 15000 }).trim();
const save = (file: string, value: unknown) =>
  writeFile(file, `${JSON.stringify(value, null, 2)}\n`, { flag: "wx", mode: 0o600 });
const load = async (file: string) => JSON.parse(await readFile(file, "utf8"));
if (action === "preflight") console.info(check());
else if (action === "prepare" || action === "probe") {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const image = docker("image", "inspect", "node:22-bookworm-slim", "--format", "{{.Id}}");
  const probe = await readFile(new URL("./review/probe.mjs", import.meta.url));
  const spec = {
    image,
    arch,
    version: VERSION,
    legacy: "1.3.0",
    probe: digest(probe),
    candidateDigest: digest(await readFile(paths.candidate)),
    legacyDigest: digest(await readFile(paths.legacy)),
  };
  const checksums = await readFile(resolve("artifacts/alpha2/SHA256SUMS"), "utf8");
  if (!checksums.split("\n").includes(`${spec.candidateDigest}  bin/tastepro-linux-${arch}`))
    throw Error("Candidate archive mismatch");
  if (action === "prepare" && !existsSync(control)) {
    const plan = planPilot(true, true);
    validatePlan(plan);
    await save(control, { plan, spec, hash: digest(JSON.stringify({ plan, spec })) });
  }
  const manifest = await load(control);
  const plan: PilotPlan = manifest.plan;
  validatePlan(plan);
  if (
    !plan.webOnly ||
    manifest.hash !== digest(JSON.stringify({ plan, spec })) ||
    JSON.stringify(spec) !== JSON.stringify(manifest.spec)
  )
    throw Error("Stale rehearsal. Archive and prepare again.");
  const rows = [];
  for (const run of plan.runs) {
    const input = starter(run);
    const dir = join(root, run.id);
    const request = join(dir, "request.json");
    if (action === "prepare") {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      if (!existsSync(request)) await save(request, JSON.parse(input));
    }
    if (JSON.stringify(await load(request)) !== input) throw Error("Changed starter");
    if (action === "probe") {
      const program = run.arm === "unaided" ? undefined : paths[run.arm];
      const args = containerArgs(image, program);
      const result = JSON.parse(
        execFileSync("docker", [...args, input], {
          input: probe,
          encoding: "utf8",
          timeout: 35000,
          maxBuffer: 16384,
        }),
      );
      const version = run.arm === "candidate" ? VERSION : run.arm === "legacy" ? "1.3.0" : null;
      const tools = version
        ? [
            "taste_audit",
            "taste_get",
            "taste_guidelines",
            "taste_search",
            ...(run.arm === "candidate" ? ["taste_design"] : []),
          ].sort()
        : [];
      if (
        result.starter !== digest(input) ||
        result.version !== version ||
        !result.isolated ||
        JSON.stringify(result.tools) !== JSON.stringify(tools)
      )
        throw Error(`Unexpected treatment ${JSON.stringify(result)}`);
      rows.push({ id: run.id, ...result });
    }
  }
  if (action === "probe")
    await save(join(root, `probe-${Date.now()}.json`), {
      kind: "protocol only",
      manifest: manifest.hash,
      modelRuns: 0,
      rows,
    });
  console.info({ ...check(), validatedInputs: plan.runs.length, isolatedProbes: rows.length });
} else throw Error("Use preflight, prepare or probe. Agent execution is disabled.");
