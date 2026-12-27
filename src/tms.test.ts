import { it, expect } from "vitest";
import { Tms } from "./tms";
it("retains one operation across lost responses and reconciles the shipment", async () => {
  const keys = new Set<string>();
  let attempts = 0;
  const api = new Tms(
    "fake",
    async () => {},
    async (_, init) => {
      if (init?.method === "POST") {
        attempts++;
        keys.add(new Headers(init.headers).get("Idempotency-Key")!);
        throw Error("response lost after commit");
      }
      return Response.json({
        next_attempt: { date: "2026-12-28", slot: "morning" },
      });
    },
    async () => {},
  );
  await api.apply("sample", {
    key: "stable",
    action: "reattempt",
    body: { date: "2026-12-28", slot: "morning" },
  });
  expect(attempts).toBe(4);
  expect([...keys]).toEqual(["stable"]);
});
it("honors Retry-After and checks serviceability", async () => {
  let n = 0;
  const waits: number[] = [];
  const api = new Tms(
    "fake",
    async () => {},
    async () =>
      ++n === 1
        ? new Response(null, { status: 429, headers: { "Retry-After": "3" } })
        : Response.json({ serviceable: false }),
    async (ms) => {
      waits.push(ms);
    },
  );
  expect(await api.serves("000000")).toBe(false);
  expect(waits).toEqual([3000]);
});
