import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.setDefaultTimeout(10000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const base = process.argv[2] || "http://127.0.0.1:8792";
const shot = async (name) => {
  await page.waitForTimeout(450);
  if (process.env.SNAPSHOTS) await page.screenshot({ path: name + ".png" });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
};
try {
  await page.goto(base);
  await page.locator("#awb").filter({ hasText: /DLV/ }).waitFor();
  await page.locator("#new").hover();
  await page
    .locator("#hint")
    .filter({ hasText: /shipment/ })
    .waitFor();
  await shot("updated");
  await page.keyboard.press("Escape");
  await page.locator("#hint").waitFor({ state: "hidden" });
  await page.keyboard.press("/");
  assert.equal(await page.evaluate(() => document.activeElement.id), "search");
  await page.keyboard.press("Escape");
  const next = await page.locator(".item small").nth(1).textContent();
  await page.keyboard.press("ArrowDown");
  await page.locator("#awb").filter({ hasText: next }).waitFor();
  await page.locator(".metric").nth(1).click();
  assert.equal(await page.locator("#status").inputValue(), "Contacted");
  await page.locator("#reset").click();
  await page.keyboard.press("m");
  await page.locator("#stats").waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("?");
  await page.locator("#shortcuts").waitFor();
  await page.keyboard.press("Escape");
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [1024, 820, 390]) {
    await page.setViewportSize({ width, height: 830 });
    await shot("width" + width);
  }
  await page.locator(".item").first().click();
  await page.locator("#details").click();
  await page.locator(".evidence").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("#back").click();
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS hints, shortcuts, quick filters, responsive views and reduced motion",
  );
  for (let i = 0; i < 4; i++) {
    const first = await page.request.get(base + "/api/cases");
    const tag = first.headers()["x-inbox-version"];
    assert.ok(tag);
    const check = await page.request.get(base + "/api/cases", {
      headers: { "X-Inbox-Version": tag },
    });
    if (check.status() === 204) {
      assert.equal((await check.body()).length, 0);
      console.log(
        "PASS unchanged inbox",
        (await first.body()).length,
        "bytes to 0",
      );
      break;
    }
    assert.ok(i < 3, "Expected an unchanged snapshot");
  }
} finally {
  await browser.close();
}
