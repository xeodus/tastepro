import { createHash } from "node:crypto";
import type { PilotPlan } from "./evaluation.js";
export type Run = PilotPlan["runs"][number];
export const digest = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
export function starter({ brief }: Run) {
  return JSON.stringify({
    brief,
    files: {
      "index.html":
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Programme</title></head><body></body></html>',
    },
    instructions:
      "Build a self-contained web page using HTML, CSS and JavaScript. Use fictional content and local assets. Work in the current directory.",
  });
}
export function containerArgs(image: string, program?: string) {
  if (!/^sha256:[0-9a-f]{64}$/.test(image)) throw Error("Require an immutable local image ID");
  if (program && /[,\n]/.test(program)) throw Error("Unsupported binary path");
  return [
    "run",
    "--rm",
    "--pull=never",
    "--network=none",
    "--read-only",
    "--user=65534:65534",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    "--pids-limit=96",
    "--memory=768m",
    "--cpus=1",
    "--tmpfs=/work:rw,nosuid,nodev,size=32m,mode=1777",
    "--tmpfs=/tmp:rw,nosuid,nodev,size=64m,mode=1777",
    "--env=HOME=/tmp",
    "--workdir=/work",
    ...(program ? ["--mount", `type=bind,src=${program},dst=/opt/mcp,readonly`] : []),
    "-i",
    image,
    "node",
    "--input-type=module",
    "-",
  ];
}
