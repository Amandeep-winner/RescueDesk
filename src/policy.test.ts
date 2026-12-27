import { expect, it } from "vitest";
import { permitted, policy } from "./policy";
it("brand language and action restrictions can never prevent opt-out", () => {
  const limited = {
    ...policy("demo"),
    languages: ["en"] as const,
    actions: ["address"] as const,
  };
  expect(permitted(limited, "en", "address")).toBe(true);
  expect(permitted(limited, "en", "payment-mode")).toBe(false);
  expect(permitted(limited, "ta", "address")).toBe(false);
  expect(permitted(limited, "ta", "opt-out")).toBe(true);
});
