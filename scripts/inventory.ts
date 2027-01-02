import { mkdir, writeFile } from "node:fs/promises";
import { createTasteProContext, VERSION } from "../src/index.js";
import { auditInventory } from "./lib/inventory.js";

const report = await auditInventory(createTasteProContext());
await mkdir("artifacts/alpha2", { recursive: true });
await writeFile(
  `artifacts/alpha2/inventory-${VERSION}.json`,
  `${JSON.stringify(report, null, 2)}\n`,
);
console.log(report.summary);
