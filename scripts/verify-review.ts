import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, firefox, webkit } from "playwright";
import { planPilot } from "./lib/evaluation.js";
import { acceptBallots, makePanels, renderDemo, renderReview } from "./lib/review.js";

const output = resolve("artifacts/review-tests");
await mkdir(output, { recursive: true });
const plan = planPilot(true, true);
const demo = resolve(output, "demo.html");
await writeFile(demo, renderDemo(plan.runs[0]!.brief));
for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 970 } });
    page.setDefaultTimeout(3500);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") console.error(msg.text().slice(0, 170));
    });
    const requests: string[] = [];
    page.on("request", (req) => {
      if (/^https?:/.test(req.url())) requests.push(req.url());
    });
    const shot = (name: string) =>
      page.screenshot({ path: resolve(output, `${engine.name()}-${name}.png`), fullPage: true });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const vote = async () => {
      await page.locator('input[value="left"]').check();
      await page.locator("#reason").fill("Clearer recovery after a full session.");
    };
    const download = async () => {
      const pending = page.waitForEvent("download");
      await page.locator("#done").click();
      const file = await pending;
      return JSON.parse(await readFile(await file.path(), "utf8"));
    };
    await page.goto(pathToFileURL(demo).href);
    const waitForBoth = async () => {
      for (const side of ["A", "B"]) {
        const frame = page.frameLocator(`iframe[title^="Option ${side}"]`);
        await frame.getByRole("button", { name: "Full" }).waitFor();
      }
    };
    await waitForBoth();
    await shot("desktop");
    for (const f of page.frames().slice(1)) {
      await f.getByRole("button", { name: "Full" }).click();
      await f.getByText(/Saturday is full/).waitFor();
      await f.getByRole("button", { name: "Reserve" }).click();
      await f.getByText(/Reserved for Sunday/).waitFor();
      await f.getByRole("button", { name: "Cancel" }).click();
    }
    assert.equal(page.frames().length, 3);
    await button("Dark").click();
    await button("Expand option A").click();
    await page.locator("dialog iframe").waitFor();
    await page.keyboard.press("Escape");
    await button("Mobile").click();
    await page.setViewportSize({ width: 375, height: 812 });
    await waitForBoth();
    await page.locator(".stage").last().scrollIntoViewIfNeeded();
    await shot("mobile");
    assert(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"));
    await button("How to review").click();
    await button("Close ×").click();
    assert(await page.locator("#done").isDisabled());
    await vote();
    const practice = await download();
    assert.equal(practice.practice, true);
    await page.reload();
    if ((await page.locator("#status").innerText()).includes("Draft saved"))
      assert(await page.locator('input[value="left"]').isChecked());
    const img = await page.screenshot();
    const captures = new Map(
      plan.runs.map((r) => [r.id, { Desktop: `data:image/png;base64,${img.toString("base64")}` }]),
    );
    const panels = makePanels(plan, captures);
    assert.throws(() => acceptBallots(panels, [practice]));
    const ballots = [];
    for (const panel of panels) {
      const path = resolve(output, `${engine.name()}-${panel.reviewer}.html`);
      await writeFile(path, renderReview(panel));
      await page.goto(pathToFileURL(path).href);
      assert.equal(page.frames().length, 1);
      assert(await page.evaluate("Array.from(document.images).every(img=>img.naturalWidth>0)"));
      for (let i = 0; i < panel.pairs.length; i++) {
        await vote();
        if (i < panel.pairs.length - 1) await page.locator("#done").click();
      }
      ballots.push(await download());
    }
    assert.equal(acceptBallots(panels, ballots).length, 8);
    const broken = resolve(output, `${engine.name()}-broken.html`);
    const damaged = panels[0]!;
    damaged.pairs[0]!.left.Desktop = "data:image/png;base64,AA==";
    await writeFile(broken, renderReview(damaged));
    await page.goto(pathToFileURL(broken).href);
    await page.getByText(/Image could not load/).waitFor();
    await vote();
    assert(await page.locator("#done").isDisabled(), "Damaged images must block approval");
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    console.info(engine.name(), "passed practice, narrow screen, blind ballots and offline checks");
  } finally {
    await browser.close();
  }
}
