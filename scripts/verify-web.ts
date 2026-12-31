import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";
import { createPlaywrightRenderer } from "../src/server/audit-browser.js";

const folder = new URL("../artifacts/qualification/web/", import.meta.url);
await mkdir(folder, { recursive: true });
for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  try {
    for (const width of [360, 1280]) {
      const page = await browser.newPage({
        viewport: { width, height: 850 },
        colorScheme: width === 360 ? "dark" : "light",
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(4000);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const open = async (name: string) => {
        await page.goto(new URL(`../examples/web/${name}.html`, import.meta.url).href);
        await page.screenshot({
          path: new URL(`${engine.name()}-${width}-${name}.png`, folder).pathname,
          fullPage: true,
        });
        assert(
          await page.evaluate("document.documentElement.scrollWidth <= innerWidth"),
          `${name} overflow`,
        );
      };
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      await open("inbox");
      await page.getByText("Invoice copy", { exact: true }).first().click();
      const composer = page.getByRole("textbox", { name: "Reply", exact: true });
      await composer.fill("Sent the revised invoice.");
      if (width === 360) await button("All tickets").click();
      await page.getByText("Change pickup time", { exact: true }).first().click();
      assert.equal(await composer.inputValue(), "");
      if (width === 360) await button("All tickets").click();
      await page.getByText("Invoice copy", { exact: true }).first().click();
      assert.equal(await composer.inputValue(), "Sent the revised invoice.");
      await page.getByLabel("Simulate outage").check();
      await button("Send reply").click();
      await page.getByText(/Delivery failed/).waitFor();
      await page.getByLabel("Simulate outage").uncheck();
      await button("Send reply").click();
      assert.equal(await composer.inputValue(), "");
      assert.equal(await page.getByText("Sent the revised invoice.", { exact: true }).count(), 1);
      await button("Resolve").focus();
      await page.keyboard.press("Enter");
      await button("Undo").click();
      await open("ledger");
      await button("Match A17").click();
      await button("Match B04").click();
      await page.getByText("$0.00", { exact: true }).waitFor();
      await button("Undo B04").click();
      await page.locator("output").getByText("$75.00", { exact: true }).waitFor();
      await open("exhibition");
      await page.getByRole("link", { name: "Plan a visit" }).click();
      await page.getByLabel("Visit day").selectOption("Saturday");
      await page.getByText(/Saturday is full/).waitFor();
      await page.getByLabel("Visit day").selectOption("Sunday");
      await page.getByText(/Sunday.*11:00/).waitFor();
      assert.deepEqual(errors, []);
      console.info(engine.name(), browser.version(), width, "passed");
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
const render = await createPlaywrightRenderer();
const result = await render(
  '<script>document.body.innerHTML="ran-script"</script><div style="width:5000px">inspect</div>',
);
assert.equal(result.layout?.horizontalOverflow, true);
assert.match(result.html, /inspect/);
