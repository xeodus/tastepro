import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { VERSION } from "../../src/index.js";

it("rejects tag drift and picks a single distribution channel", () => {
  const check = (tag: string) =>
    execFileSync("bash", ["scripts/release/check.sh", tag], { encoding: "utf8", stdio: "pipe" });
  expect(check(`v${VERSION}`)).toContain(VERSION.includes("-") ? "channel=next" : "channel=latest");
  expect(() => check(`v${VERSION}-unexpected`)).toThrow();
  expect(() => check("v1.3.0")).toThrow();
});
it("retries safely after npm acceptance and fails closed on registry or integrity errors", async () => {
  const dir = await mkdtemp(join(tmpdir(), "tastepro-publish-"));
  try {
    const file = `tastepro-${VERSION}.tgz`;
    const archive = "fixture";
    const sri = `sha512-${createHash("sha512").update(archive).digest("base64")}`;
    const sha = createHash("sha256").update(archive).digest("hex");
    await mkdir(join(dir, "verified"));
    await mkdir(join(dir, "scripts/release"), { recursive: true });
    for (const name of ["package.json", "server.json", "CHANGELOG.md", "scripts/release/check.sh"])
      await writeFile(join(dir, name), await readFile(name));
    await writeFile(join(dir, "verified", file), archive);
    await writeFile(join(dir, "verified/npm.sha256"), `${sha}  ${file}\n`);
    const stub = async (name: string, body: string) =>
      writeFile(join(dir, name), `#!/bin/bash\nset -eu\n${body}\n`, { mode: 0o755 });
    await stub("npm", 'echo "$@" >>calls; touch published');
    await stub(
      "curl",
      `if [[ "$*" == *" -w "* ]]; then
if [[ "$MODE" == error ]]; then echo 503; exit; fi
if [[ ! -f published ]]; then echo 404; exit; fi
while [[ "$1" != -o ]]; do shift; done
printf '{"dist":{"integrity":"%s"}}' "$SRI" >"$2"
echo 200
else
printf '{"version":"%s"}' "$VERSION"
fi`,
    );
    await stub("sha256sum", 'exec shasum -a 256 "$@"');
    const run = (mode = "ok", integrity = sri) =>
      execFileSync("bash", [resolve("scripts/release/npm.sh"), "--publish"], {
        cwd: dir,
        stdio: "pipe",
        env: {
          GITHUB_REF_NAME: `v${VERSION}`,
          PATH: `${dir}:${process.env.PATH}`,
          SRI: integrity,
          MODE: mode,
          VERSION,
        },
      });
    expect(() => run("error")).toThrow();
    run();
    run();
    expect(() => run("ok", "mismatch")).toThrow();
    const calls = (await readFile(join(dir, "calls"), "utf8")).trim().split("\n");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain(`publish ./verified/${file} `);
    expect(calls[0]).toContain(`--tag ${VERSION.includes("-") ? "next" : "latest"}`);
    await writeFile(join(dir, "verified", file), "changed");
    expect(() => run()).toThrow();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
