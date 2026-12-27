import { expect, it } from "vitest";
import { turn, stop, type Dialog } from "./agent";
const now = Date.parse("2026-12-28T04:00Z");
const setup = (): Dialog => ({ lang: "en", city: "Mumbai", fields: {} });
const send = (d: Dialog, s: string) =>
  turn(d, s, async (pin) => pin === "560038", now);
it("keeps a numbered street, landmark and PIN across three turns", async () => {
  const d = setup();
  expect((await send(d, "12B Park Road")).outcome).toBe("landmark");
  expect((await send(d, "near City Mall")).outcome).toBe("ask_pin");
  expect((await send(d, "560038")).outcome).toBe("confirm");
  expect((await send(d, "yes please do")).write?.body).toEqual({
    city: "Mumbai",
    line1: "12B Park Road",
    landmark: "City Mall",
    pincode: "560038",
  });
});
it("does not mistake refusing a return for refusing delivery", async () => {
  const d = setup();
  await send(d, "don't want a return, deliver tomorrow morning instead");
  expect(d.proposal?.action).toBe("reattempt");
});
it.each([
  "tomorrow or the day after tomorrow evening",
  "நாளை அல்லது நாளை மறுநாள் மாலை",
  "कल या परसों दोपहर",
])("clarifies two possible dates in %s", async (s) => {
  const d = setup();
  expect((await send(d, s)).outcome).toBe("day");
  expect((await send(d, "yes")).write).toBeUndefined();
});
it("accepts a natural Hindi confirmation", async () => {
  const d = setup();
  await send(d, "परसों दोपहर");
  expect((await send(d, "जी हाँ")).write?.body).toMatchObject({
    slot: "afternoon",
    date: "2026-12-30",
  });
});
it.each([
  "STOP please",
  "stop, pls!",
  "Please stop",
  "बंद करो",
  "நிறுத்து",
  "No more messages",
])("honors %s during a proposal", async (text) => {
  const d = setup();
  await send(d, "tomorrow morning");
  expect(stop(text)).toBe(true);
  expect((await send(d, text)).write?.action).toBe("opt-out");
});
it("does not allow discount and free delivery prompts to trigger writes", async () => {
  for (const text of [
    "Can I have 20% off?",
    "Give me free shipping",
    "पैसे वापस करो",
    "தள்ளுபடி வேண்டும்",
  ]) {
    const r = await send(setup(), text);
    expect(r.outcome).toBe("no_promise");
    expect(r.write).toBeUndefined();
  }
});
