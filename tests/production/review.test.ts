import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { planPilot } from "../../scripts/lib/evaluation.js";
import { digest } from "../../scripts/lib/rehearsal.js";
import { VERSION } from "../../src/index.js";

it("takes synthetic runs through sealed primary and reserve packets, then scores in isolation", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "tastepro-ballots-"));
  try {
    const base = join(cwd, "artifacts/rehearsal");
    const write = (name: string, data: unknown) =>
      writeFile(join(base, name), JSON.stringify(data));
    const run = (stage: string) =>
      execFileSync("bun", [resolve("scripts/review.ts"), stage, "web"], { cwd, stdio: "pipe" });
    const plan = planPilot(true, true);
    const spec = { version: VERSION };
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    await mkdir(base, { recursive: true });
    await write("private.json", { plan, spec, hash: digest(JSON.stringify({ plan, spec })) });
    await write(
      "outcomes.json",
      plan.runs.map(({ id }) => ({
        id,
        invoked: false,
        success: true,
        seconds: 1,
        costUSD: 0,
        tokens: 1,
        model: "test",
        clientVersion: "test",
        fixture: "test",
        diagnosis: "synthetic",
      })),
    );
    for (const { id } of plan.runs) {
      await mkdir(join(base, id));
      await writeFile(join(base, id, "review.png"), png);
      await writeFile(join(base, id, "mobile.png"), png);
    }
    run("primary");
    expect(() => run("reserve")).toThrow();
    const contested = plan.pairs[0]!.id;
    const dissenter = plan.assignments[contested]![0]!;
    async function submit(stage: string) {
      let count = 0;
      for (const name of await readdir(join(base, stage))) {
        if (!name.endsWith(".html")) continue;
        const html = await readFile(join(base, stage, name), "utf8");
        const payload = html.split('id="payload">')[1]!.split("</script>")[0]!;
        const { key, reviewer, pairs } = JSON.parse(payload);
        for (const r of plan.runs) expect(payload).not.toContain(r.id);
        expect(payload).not.toContain("synthetic");
        expect(payload).toContain("Mobile");
        const votes = pairs.map(({ id }: { id: string }) => ({
          id,
          choice: id === contested && reviewer === dissenter ? "left" : "tie",
          reason: "synthetic",
        }));
        count += votes.length;
        await write(join(stage, "returned", `${reviewer}.json`), { key, reviewer, votes });
      }
      return count;
    }
    expect(await submit("primary")).toBe(8);
    run("reserve");
    expect(() => run("score")).toThrow();
    expect(await submit("reserve")).toBe(1);
    run("score");
    const report = JSON.parse(await readFile(join(base, "summary.json"), "utf8"));
    expect(report.webRehearsal).toBe(true);
    expect(report.preference).toEqual({ legacy: 0.5, unaided: 0.5 });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
