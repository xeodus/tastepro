import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { benchmark, measure } from "./lib/benchmark.js";

const source = process.argv[2]
  ? pathToFileURL(resolve(process.argv[2])).href
  : new URL("../src/index.ts", import.meta.url).href;
const { createTasteProContext, VERSION } = await import(source);
const ctx = createTasteProContext();
const { summary, results } = await measure(ctx);
const digest = createHash("sha256").update(JSON.stringify(benchmark)).digest("hex");
const folder = "artifacts/alpha2";
await mkdir(folder, { recursive: true });
const record = {
  version: VERSION,
  snapshot: (await ctx.loader.stats()).contentHash,
  digest,
  summary,
  results,
};
const path = `${folder}/development-${VERSION}.json`;
await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, { flag: "wx" });
console.log(path, digest, summary);
