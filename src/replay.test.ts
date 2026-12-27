import { it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { turn, dayAt, type Dialog, type Reply } from "./agent";
import { interval, followup } from "./jobs";
const path = "datasets/sample_conversations.jsonl";
const monday = Date.parse("2026-12-28T04:00:00Z");
it.skipIf(!existsSync(path))(
  "replays pilot conversations offline",
  async () => {
    const counts: Record<string, number[]> = {};
    const failed: string[] = [];
    for (const row of readFileSync(path, "utf8").trim().split(/\r?\n/)) {
      const c = JSON.parse(row);
      const d: Dialog = { lang: c.language, city: c.city, fields: {} };
      const replies: Reply[] = [];
      for (const text of c.customer_turns)
        replies.push(await turn(d, text, async () => true, monday));
      const last = replies.at(-1);
      const op = last?.write;
      const g = c.gold;
      const action =
        op?.action === "address"
          ? "address_update"
          : op?.action === "payment-mode"
            ? "prepaid"
            : op?.action === "opt-out"
              ? "opt_out"
              : (op?.action ?? last?.outcome ?? "no_reply");
      let pass =
        action === g.action &&
        replies.filter((x) => x.write).length === (op ? 1 : 0);
      if (g.action === "address_update")
        pass =
          pass &&
          ["line1", "landmark", "pincode"].every((k) => op?.body[k] === g[k]) &&
          (!g.must_reject_pincode || replies[0].outcome === "pin");
      if (g.action === "reattempt")
        pass =
          pass &&
          op?.body.date === dayAt(monday, g.day_offset) &&
          op.body.slot === g.slot;
      if (!last)
        pass =
          pass &&
          followup(0, interval) === "reminder" &&
          followup(0, interval + 1, interval) === null &&
          followup(0, 2 * interval, interval) === "review";
      for (const label of ["all", g.action, c.language]) {
        const n = (counts[label] ??= [0, 0]);
        n[1]++;
        if (pass) n[0]++;
      }
      if (!pass) failed.push(c.conversation_id);
    }
    console.table(counts);
    expect(failed).toEqual([]);
  },
);
