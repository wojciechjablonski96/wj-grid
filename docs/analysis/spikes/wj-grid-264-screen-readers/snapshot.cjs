// Reads the accessibility tree of the grouped demo grid on /dev/patterns (#264, PR 1, D8).
// Usage: serve the branch on port 4300 (npx ng serve rota --port 4300), then:
// node snapshot.cjs <client dir with node_modules>
const { createRequire } = require("node:module");
const req = createRequire(process.argv[2] + "/package.json");
const { chromium } = req("playwright");
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  await page.goto("http://localhost:4300/dev/patterns");
  const grid = page.locator("wj-grid.sample-grid").first();
  await grid.locator(".group-row").first().waitFor({ timeout: 60000 });
  console.log("--- header rowgroup ---");
  console.log(await grid.locator(".header-rows").first().ariaSnapshot());
  async function focused(label) {
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      return {
        role: el.getAttribute("role"),
        text: el.textContent.trim().replace(/\s+/g, " "),
        rowindex: el.closest("[role=row]")?.getAttribute("aria-rowindex"),
        colindex: el.getAttribute("aria-colindex"),
        colspan: el.getAttribute("aria-colspan"),
        group: el.dataset.wjGridGroup ?? null,
      };
    });
    console.log(label.padEnd(28), JSON.stringify(info));
  }
  await grid.locator("[role=gridcell]").first().click();
  await focused("first data cell");
  for (const [key, label] of [
    ["ArrowUp", "Up to leaf header"],
    ["ArrowUp", "Up to group"],
    ["ArrowUp", "Up to parent group"],
    ["ArrowRight", "Right on group row"],
    ["ArrowDown", "Down"],
    ["ArrowDown", "Down to leaf"],
  ]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(150);
    await focused(label);
  }
  console.log("--- split: Data moved past Attivo ---");
  await grid
    .locator("[role=columnheader][data-wj-grid-cell]", { hasText: "Data" })
    .focus();
  await page.keyboard.press("Alt+ArrowDown");
  await page
    .getByRole("menuitem")
    .filter({ hasText: "Sposta colonna" })
    .click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  console.log(await grid.locator(".header-rows").first().ariaSnapshot());
  console.log(
    await grid
      .locator("[data-wj-grid-group]")
      .evaluateAll((els) =>
        els
          .map(
            (e) =>
              `${e.dataset.wjGridGroup} colindex=${e.getAttribute("aria-colindex")} colspan=${e.getAttribute("aria-colspan")} row=${e.closest("[role=row]").getAttribute("aria-rowindex")}`,
          )
          .join(" | "),
      ),
  );
  for (const [key, label] of [
    ["ArrowUp", "Up from Data"],
    ["ArrowLeft", "Left"],
    ["ArrowRight", "Right"],
    ["ArrowRight", "Right"],
  ]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(150);
    await focused(label);
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
