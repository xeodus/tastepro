import { expect, it } from "vitest";
import { createTasteProContext } from "../../src/server/context.js";
import { createHttpApp } from "../../src/server/http.js";

const context = createTasteProContext();
const revision = "2026-07-28";
for (const sessionMode of ["stateless", "stateful"] as const)
  it(`serves per-request discovery and design in ${sessionMode}`, async () => {
    const instance = createHttpApp({ context, sessionMode });
    const call = async (method: string, params: Record<string, unknown> = {}) => {
      const res = await instance.app.request("/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "Mcp-Method": method,
          "Mcp-Protocol-Version": revision,
          ...(params.name ? { "Mcp-Name": String(params.name) } : {}),
        },
        body: JSON.stringify({
          id: 1,
          jsonrpc: "2.0",
          method,
          params: {
            ...params,
            _meta: {
              "io.modelcontextprotocol/protocolVersion": revision,
              "io.modelcontextprotocol/clientCapabilities": {},
              "io.modelcontextprotocol/clientInfo": { name: "probe", version: "1" },
            },
          },
        }),
      });
      const body = (await res.json()) as {
        result?: { structuredContent?: { task: string } };
        error?: unknown;
      };
      expect(body.error).toBeUndefined();
      expect(res.status).toBe(200);
      return body.result;
    };
    try {
      expect(JSON.stringify(await call("server/discover"))).toContain(revision);
      expect(
        (await call("tools/call", { name: "taste_design", arguments: { brief: "support inbox" } }))
          ?.structuredContent?.task,
      ).toBe("Support triage");
      expect(instance.sessionCount()).toBe(0);
    } finally {
      await instance.close();
    }
  });
it("supports modern discovery and direct design over real stdio", async () => {
  const { spawn } = await import("node:child_process");
  const { createInterface } = await import("node:readline");
  const proc = spawn(process.execPath, ["--import", "tsx", "src/cli.ts", "--stdio"]);
  const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  async function request(method: string, params: Record<string, unknown> = {}) {
    proc.stdin.write(
      `${JSON.stringify({
        id: 1,
        jsonrpc: "2.0",
        method,
        params: {
          ...params,
          _meta: {
            "io.modelcontextprotocol/protocolVersion": revision,
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      })}\n`,
    );
    const line = await lines.next();
    if (line.done) throw new Error("stdio closed without a reply");
    return JSON.parse(line.value);
  }
  try {
    expect(JSON.stringify((await request("server/discover")).result)).toContain(revision);
    const reply = await request("tools/call", {
      name: "taste_design",
      arguments: { brief: "Support inbox", platform: "android" },
    });
    expect(reply.result.structuredContent.task).toBe("Support triage");
    expect(reply.result.structuredContent.platform).toBe("android");
  } finally {
    proc.stdin.end();
    proc.kill();
  }
});
