import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createAuditService } from "../src/core/audit.js";
import { createTasteProContext, VERSION } from "../src/index.js";
import { startHttpServer } from "../src/server/http.js";
import { createLogger } from "../src/server/logger.js";
import { AUDIT_SCOPE } from "../src/server/server.js";
import { distribution } from "./lib/performance.js";

const seconds = Number(process.argv[2] ?? 60);
if (!Number.isInteger(seconds) || seconds < 1 || seconds > 86400)
  throw Error("Supply 1–86400 seconds");
const calls = [
  {
    name: "taste_design",
    arguments: { brief: "Extend the support inbox and preserve drafts", platform: "ios" },
  },
  { name: "taste_search", arguments: { query: "fintech dashboard", limit: 3 } },
  { name: "taste_get", arguments: { ids: "domain/fintech-payments", format: "brief" } },
  { name: "taste_guidelines", arguments: { query: "focus", limit: 5 } },
  {
    name: "taste_audit",
    arguments: { html: "<html><body><img src='/hero.png'></body></html>", target: "local" },
  },
];
const apiKey = randomUUID();
const context = createTasteProContext();
const server = await startHttpServer({
  context,
  host: "127.0.0.1",
  port: 0,
  apiKey,
  jsonResponse: true,
  logger: createLogger("silent"),
  audit: {
    service: createAuditService({ guidelines: await context.loader.guidelines() }),
    allowUrlFetch: false,
    requiredScope: AUDIT_SCOPE,
  },
});
const client = new Client({ name: "tastepro-measure", version: VERSION });
try {
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${server.url}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${apiKey}` } },
    }),
  );
  const samples: Record<string, number[]> = {};
  async function cycle(warmup = false) {
    for (const call of calls) {
      const t = performance.now();
      const result = await client.callTool(call);
      if (result.isError || !Array.isArray(result.content) || !result.content.length)
        throw Error(`Invalid response for ${call.name}`);
      samples[call.name] ??= [];
      if (!warmup) samples[call.name]!.push(performance.now() - t);
    }
  }
  await cycle(true);
  const start = performance.now();
  const rss = [process.memoryUsage().rss];
  let next = 1000;
  do {
    await cycle();
    if (performance.now() - start >= next) {
      rss.push(process.memoryUsage().rss);
      next += 1000;
    }
  } while (performance.now() - start < seconds * 1000);
  console.info(
    JSON.stringify(
      {
        version: VERSION,
        snapshot: (await context.loader.stats()).contentHash,
        runtime: process.version,
        bun: process.versions.bun,
        workload: "Serial loopback HTTP, one warm cycle, client and server share a process",
        elapsedMs: performance.now() - start,
        rssBytes: rss,
        latencyMs: Object.fromEntries(
          Object.entries(samples).map(([name, ms]) => [name, distribution(ms)]),
        ),
      },
      null,
      2,
    ),
  );
} finally {
  try {
    await client.close();
  } finally {
    await server.close();
  }
}
