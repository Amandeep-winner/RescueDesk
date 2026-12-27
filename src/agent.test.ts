import { it, expect } from "vitest";
import { turn, stop, type Dialog } from "./agent";
const dialog = (): Dialog => ({ lang: "en", fields: {}, city: "Pune" });
const now = Date.parse("2026-12-27T12:00Z");
const run = (d: Dialog, text: string) =>
  turn(d, text, async (pin) => pin !== "411000", now);
it("replaces a proposal when a customer corrects the date", async () => {
  const d = dialog();
  expect((await run(d, "today evening")).outcome).toBe("day");
  await run(d, "tomorrow evening");
  const key = d.proposal?.key;
  await run(d, "nahi parso subah");
  expect(d.proposal?.key).not.toBe(key);
  expect((await run(d, "haan")).write?.body).toMatchObject({
    date: "2026-12-29",
    slot: "morning",
  });
  expect((await run(d, "yes")).write).toBeUndefined();
});
it("keeps valid address fields while correcting an unserviceable pin", async () => {
  const d = dialog();
  expect((await run(d, "Flat 9, Road 3, near Mall, 411000")).outcome).toBe(
    "pin",
  );
  await run(d, "411001");
  expect((await run(d, "yes")).write?.body).toEqual({
    city: "Pune",
    line1: "Flat 9, Road 3",
    landmark: "Mall",
    pincode: "411001",
  });
});
it("handles opt-out and blocks negated confirmations", async () => {
  const d = dialog();
  await run(d, "cancel it");
  expect((await run(d, "no don't cancel")).write).toBeUndefined();
  expect(stop("stop wasting time")).toBe(false);
  expect((await run(d, "STOP")).write?.action).toBe("opt-out");
});
