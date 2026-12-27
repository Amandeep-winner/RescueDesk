import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.argv[2] || "http://127.0.0.1:8792";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const errors = [];
ctx.on("page", (page) => page.on("pageerror", (e) => errors.push(e.message)));
const desk = await ctx.newPage();
const click = async (p, name) =>
  p.getByRole("button", { name, exact: true }).click();
async function screen(p, name) {
  if (process.env.SNAPSHOTS) await p.screenshot({ path: name + ".png" });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
}
try {
  await desk.goto(base);
  await desk.locator("#awb").filter({ hasText: /DLV/ }).waitFor();
  await screen(desk, "desk");
  await click(desk, "＋ New demo");
  await click(desk, "Start conversation");
  await desk.locator("#modal").waitFor({ state: "hidden" });
  await desk.waitForTimeout(500);
  const awb = await desk.locator("#awb").innerText();
  await desk.locator("#search").fill(awb);
  assert.equal(await desk.locator(".item").count(), 1);
  await click(desk, "Reset");
  const [chat] = await Promise.all([
    ctx.waitForEvent("page"),
    desk.locator("#customer").click(),
  ]);
  await chat.setViewportSize({ width: 390, height: 844 });
  await chat.locator(".message").first().waitFor();
  assert.equal(await chat.locator("#awb").innerText(), awb);
  const send = async (p, text) => {
    await p.locator("#text").fill(text);
    await click(p, "Send");
    await p.locator("#text").evaluate((el) => el.blur());
    await p.getByText(text, { exact: true }).first().waitFor();
  };
  await send(chat, "Kal shaam ko bhej do");
  await chat.locator(".message").nth(2).waitFor();
  await screen(chat, "chat");
  await click(desk, "Take over");
  await desk.locator("#send").waitFor();
  await send(chat, "Actually I need help");
  assert.equal(await chat.locator(".message").count(), 4);
  await send(desk, "I can help with your slot.");
  await chat.getByText("I can help with your slot.").waitFor();
  await screen(desk, "takeover");
  await send(chat, "STOP");
  await chat
    .locator("#control")
    .getByText("Opted out", { exact: true })
    .waitFor();
  assert.equal(await chat.locator("#send").isVisible(), false);
  await desk.reload();
  await desk.locator("#search").fill(awb);
  await desk.locator(".item").first().getByText("Opted out").waitFor();
  await desk.setViewportSize({ width: 375, height: 812 });
  await screen(desk, "mobile");
  await desk.locator(".item").first().click();
  await screen(desk, "mobile-case");
  assert.deepEqual(errors, []);
  console.log(
    "PASS incognito desktop, filters, mobile customer, human takeover, STOP and persistence",
  );
} catch (e) {
  await screen(desk, "failure");
  throw e;
} finally {
  await browser.close();
}
