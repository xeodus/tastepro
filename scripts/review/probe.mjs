// Executed inside a fresh disposable container, with only the starter and optional MCP binary.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { createInterface } from "node:readline";

const request = JSON.parse(process.argv[2]);
assert.equal(process.getuid(), 65534);
assert.deepEqual(readdirSync("."), []);
assert.deepEqual(
  Object.keys(networkInterfaces()).filter((k) => k !== "lo"),
  [],
);
assert.equal(existsSync("/var/run/docker.sock"), false);
assert.equal(
  Object.keys(process.env).some((k) => /TOKEN|API_KEY|PASSWORD|SECRET|CREDENTIAL/.test(k)),
  false,
);
for (const [file, text] of Object.entries(request.files)) {
  assert.equal(file, "index.html");
  writeFileSync(file, text, { flag: "wx" });
}
const result = {
  starter: createHash("sha256").update(process.argv[2]).digest("hex"),
  isolated: true,
  version: null,
  tools: [],
};
if (existsSync("/opt/mcp")) {
  result.version = execFileSync("/opt/mcp", ["--version"], {
    encoding: "utf8",
    timeout: 8000,
  }).trim();
  const child = spawn("/opt/mcp", ["--stdio"], { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const timer = setTimeout(() => child.kill("SIGKILL"), 15000);
  async function send(method, params, id) {
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params, id })}\n`);
    if (!id) return;
    while (true) {
      const { value, done } = await lines.next();
      if (done) throw Error("MCP closed early");
      const msg = JSON.parse(value);
      if (msg.id !== id) continue;
      if (msg.error || msg.result?.isError) throw Error(`MCP failed ${method}`);
      return msg.result;
    }
  }
  try {
    const info = await send(
      "initialize",
      {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "offline-probe", version: "1.0" },
      },
      1,
    );
    assert.equal(info.serverInfo.version, result.version);
    await send("notifications/initialized", {});
    const { tools } = await send("tools/list", {}, 2);
    result.tools = tools.map((t) => t.name).sort();
    const design = result.tools.includes("taste_design");
    const call = await send(
      "tools/call",
      design
        ? { name: "taste_design", arguments: { brief: request.brief, platform: "web" } }
        : { name: "taste_search", arguments: { query: request.brief, limit: 3 } },
      3,
    );
    assert.ok(call.content[0].text.length);
    result.responseBytes = Buffer.byteLength(call.content[0].text);
  } finally {
    clearTimeout(timer);
    child.kill();
  }
}
process.stdout.write(JSON.stringify(result));
