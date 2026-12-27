import { DurableObject } from "cloudflare:workers";
import {
  Tms,
  Failure,
  type Shipment,
  type Operation,
  type Language,
} from "./tms";
import { opening, say } from "./copy";
import { turn, stop, promiseTerms, summary, type Dialog } from "./agent";
import { followup, interval } from "./jobs";

import { greeting, permitted, policy } from "./policy";
interface Env {
  FOLLOWUP_SECONDS?: string;
  DESK: DurableObjectNamespace<Desk>;
  TMS_API_KEY: string;
  EVAL_ENABLED: string;
}
type Status =
  | "Waiting"
  | "Active"
  | "Confirming"
  | "Needs ops"
  | "Human"
  | "Pending"
  | "Rescued"
  | "Link sent"
  | "Returned"
  | "Closed"
  | "Opted out";
type Entry = {
  at: number;
  role: "agent" | "customer" | "ops" | "event";
  text: string;
};
interface Case extends Dialog {
  id: string;
  awb: string;
  ndr: string;
  brand: string;
  reason: string;
  contact: string;
  status: Status;
  opened: number;
  updated: number;
  attempted: string;
  entries: Entry[];
  reminded?: number;
  answered?: number;
  resolved?: number;
  pending?: Operation;
  result?: string;
  retry?: number;
}
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (status = 400) =>
  json(
    {
      error:
        status === 404
          ? "Not found"
          : status >= 500
            ? "TMS temporarily unavailable"
            : "Request unavailable",
    },
    status,
  );
const digest = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
const languages = ["en", "hi", "hinglish", "ta"];
const reasons = [
  "CUSTOMER_NOT_REACHABLE",
  "ADDRESS_ISSUE",
  "CUSTOMER_REFUSED",
  "FUTURE_DELIVERY_REQUESTED",
  "COD_NOT_READY",
];
const closed = (c: Case) =>
  ["Rescued", "Link sent", "Returned", "Closed", "Opted out"].includes(
    c.status,
  );
function add(c: Case, role: Entry["role"], text: string) {
  c.updated = Date.now();
  c.entries.push({ role, text, at: c.updated });
}
function overview(c: Case) {
  const {
    id,
    awb,
    reason,
    brand,
    status,
    lang,
    opened,
    answered,
    resolved,
    updated,
    result,
  } = c;
  return {
    id,
    awb,
    reason,
    brand,
    status,
    lang,
    opened,
    answered,
    resolved,
    updated,
    result,
  };
}
const evalPath = "/api/eval/conversations";
export default {
  async fetch(req: Request, env: Env) {
    const u = new URL(req.url);
    if (u.pathname === "/api/health")
      return json({
        ok: true,
        eval: env.EVAL_ENABLED === "true",
        demo: !!env.TMS_API_KEY,
      });
    if (!["GET", "POST"].includes(req.method)) return fail(405);
    if (
      req.method === "POST" &&
      (!req.headers.get("content-type")?.includes("application/json") ||
        Number(req.headers.get("content-length")) > 8192)
    )
      return fail();
    if (req.headers.get("origin") && req.headers.get("origin") !== u.origin)
      return fail(403);
    const evaluation = u.pathname.startsWith(evalPath);
    let tenant = "demo";
    if (evaluation) {
      if (env.EVAL_ENABLED !== "true" || req.method !== "POST")
        return fail(404);
      if (u.pathname === evalPath) {
        const body = await req
          .clone()
          .json<{ tms_api_key: string }>()
          .catch(() => null);
        const key = body?.tms_api_key;
        if (
          typeof key !== "string" ||
          !key.trim() ||
          key.length > 512 ||
          key === env.TMS_API_KEY
        )
          return fail();
        tenant = await digest(key);
      } else {
        const id = u.pathname.match(
          /^\/api\/eval\/conversations\/([a-f0-9]{64})-[\da-f-]{36}\/messages$/,
        );
        if (!id) return fail(404);
        tenant = id[1];
      }
    } else if (!u.pathname.startsWith("/api/")) return fail(404);
    const stub = env.DESK.get(env.DESK.idFromName(tenant));
    return stub.fetch(req);
  },
} satisfies ExportedHandler<Env>;

export class Desk extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  private kv = this.ctx.storage.kv;
  private summaries?: string;
  private inboxTag?: string;
  private locks = new Map<string, Promise<void>>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY,ndr TEXT UNIQUE,contact TEXT,updated INTEGER,due INTEGER,summary TEXT,data TEXT)",
    );
    this.sql.exec("CREATE INDEX IF NOT EXISTS due_index ON cases(due)");
    this.sql.exec("CREATE INDEX IF NOT EXISTS recent ON cases(updated)");
  }
  private async exclusive<T>(key: string, fn: () => Promise<T>) {
    const previous = this.locks.get(key);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    this.locks.set(key, gate);
    if (previous) await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(key) === gate) this.locks.delete(key);
    }
  }
  private client(key: string, record?: Case) {
    return new Tms(
      key,
      async () => {
        while (true) {
          const times = (this.kv.get<number[]>("times") ?? []).filter(
            (t) => t > Date.now() - 60000,
          );
          if (times.length < 30) {
            this.kv.put("times", [...times, Date.now()]);
            return;
          }
          await new Promise((resolve) =>
            setTimeout(resolve, Math.max(10, times[0] + 60010 - Date.now())),
          );
        }
      },
      undefined,
      undefined,
      (message) => {
        if (record) add(record, "event", message);
      },
    );
  }
  private read(id: string): Case | undefined {
    const row = this.sql
      .exec<{ data: string }>("SELECT data FROM cases WHERE id=?", id)
      .toArray()[0];
    if (row) return JSON.parse(row.data);
  }
  private get followupMs() {
    return Number(this.env.FOLLOWUP_SECONDS) * 1000 || interval;
  }
  private save(c: Case) {
    this.summaries = undefined;
    this.inboxTag = undefined;
    const due =
      c.retry ??
      (c.status === "Waiting"
        ? (c.reminded ?? c.opened) + this.followupMs
        : null);
    this.sql.exec(
      "INSERT INTO cases VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,due=excluded.due,summary=excluded.summary,data=excluded.data",
      c.id,
      c.ndr,
      c.contact,
      c.updated,
      due,
      JSON.stringify(overview(c)),
      JSON.stringify(c),
    );
  }
  private blocked(c: Case) {
    return this.kv.get("stop:" + c.contact) === true;
  }
  private async start(s: Shipment, prefix = "", synthetic = false) {
    // Fresh sandbox fixtures share one placeholder phone. Separate fictional
    // identities while retaining cross-shipment STOP for the same named fixture.
    const fixture = /^DLVS[A-Z0-9]{8}$/i.test(s.awb) && /^NDRS/i.test(s.ndr_id);
    const identifier =
      String(s.customer.phone || s.awb) +
      (fixture ? ":" + s.customer.name?.trim().toLowerCase() : "");
    const legacy =
      fixture && !synthetic
        ? await digest(
            this.ctx.id.toString() + String(s.customer.phone || s.awb),
          )
        : undefined;
    const contact =
      legacy && this.kv.get("stop:" + legacy)
        ? legacy
        : await digest(
            this.ctx.id.toString() +
              (synthetic ? "demo:" + s.ndr_id : identifier),
          );
    const existing = this.sql
      .exec<{ id: string }>("SELECT id FROM cases WHERE ndr=?", s.ndr_id)
      .toArray()[0];
    if (existing) return this.read(existing.id)!;
    const lang = s.customer.preferred_language;
    const c: Case = {
      id: prefix + crypto.randomUUID(),
      ndr: s.ndr_id,
      awb: s.awb,
      reason: s.reason_code,
      brand: s.brand,
      city: s.address.city,
      attempted: s.attempted_at,
      lang: lang && languages.includes(lang) ? lang : "en",
      contact,
      opened: Date.now(),
      updated: Date.now(),
      status: "Waiting",
      entries: [],
      fields: {},
      collect: s.reason_code === "ADDRESS_ISSUE" ? "address" : undefined,
    };
    add(c, "event", "NDR received from TMS");
    if (this.blocked(c)) c.status = "Opted out";
    else if (!permitted(policy(c.brand), c.lang)) c.status = "Needs ops";
    else
      add(
        c,
        "agent",
        greeting(c.brand, c.lang) + opening(c.lang, c.reason, c.brand),
      );
    this.save(c);
    return c;
  }
  private async commit(c: Case, api: Tms) {
    const op = c.pending!;
    const opted = op.action === "opt-out";
    c.status = opted ? "Opted out" : "Pending";
    c.retry = Date.now() + 60000;
    if (opted) this.kv.put("stop:" + c.contact, true);
    add(c, "event", "TMS request · " + op.action);
    this.save(c);
    await this.schedule();
    await this.ctx.storage.sync();
    try {
      await api.apply(c.awb, op);
    } catch (e) {
      if (
        e instanceof Failure &&
        e.status >= 400 &&
        e.status < 500 &&
        ![408, 429].includes(e.status)
      ) {
        c.status = opted ? "Opted out" : "Needs ops";
        delete c.retry;
        delete c.pending;
        add(c, "event", "TMS rejected request · " + e.status);
      } else add(c, "event", "Awaiting TMS verification");
      if (
        !opted &&
        c.entries.filter((x) => x.text === say(c.lang, "review")).length === 0
      )
        add(c, "agent", say(c.lang, "review"));
      this.save(c);
      return;
    }
    c.result = op.action;
    c.status = opted
      ? "Opted out"
      : op.action === "rto"
        ? "Returned"
        : op.action === "payment-mode"
          ? "Link sent"
          : "Rescued";
    c.resolved = Date.now();
    delete c.pending;
    delete c.retry;
    const receipt: Record<Operation["action"], string> = {
      reattempt:
        "Reattempt scheduled · " + op.body.date + " · " + op.body.slot + " IST",
      address: "Address updated",
      rto: "Return confirmed",
      "payment-mode": "Payment link sent · payment pending",
      "opt-out": "Opt-out recorded",
    };
    add(c, "event", "TMS confirmed · " + receipt[op.action]);
    if (!opted && !this.blocked(c))
      add(
        c,
        "agent",
        op.action === "reattempt"
          ? summary(c, op) + " · " + say(c.lang, "done")
          : say(
              c.lang,
              op.action === "payment-mode"
                ? "sent"
                : op.action === "rto"
                  ? "returned"
                  : "corrected",
            ),
      );
    this.save(c);
  }
  private async deliver(c: Case, text: string, api: Tms) {
    if (this.blocked(c)) return;
    const opt = stop(text);
    if (!opt && (closed(c) || c.pending)) return;
    add(c, "customer", text);
    c.answered ??= Date.now();
    if (!opt && ["Human", "Needs ops"].includes(c.status)) {
      this.save(c);
      return;
    }
    try {
      const previous = c.proposal;
      const r = await turn(c, text, async (pin) => {
        const ok = await api.serves(pin);
        add(c, "event", ok ? "PIN serviceable" : "PIN outside service area");
        return ok;
      });
      if (
        !permitted(
          policy(c.brand),
          c.lang,
          r.write?.action ?? c.proposal?.action,
        )
      ) {
        delete c.proposal;
        c.status = "Needs ops";
        add(c, "event", "Brand policy requires operator review");
        this.save(c);
        return;
      }
      if (!opt && this.blocked(c)) {
        c.status = "Opted out";
        delete c.proposal;
        this.save(c);
        return;
      }
      if (r.write) {
        add(
          c,
          "event",
          opt ? "Customer opted out" : "Customer confirmed · " + r.write.action,
        );
        if (opt) add(c, "agent", r.text);
        c.pending = r.write;
        await this.commit(c, api);
        return;
      }
      if (c.proposal)
        add(
          c,
          "event",
          (previous ? "Proposal revised · " : "Awaiting confirmation · ") +
            c.proposal.action,
        );
      if (r.outcome === "review") add(c, "event", "Handed to operations");
      c.status =
        r.outcome === "review"
          ? "Needs ops"
          : r.outcome === "close_politely"
            ? "Closed"
            : c.proposal
              ? "Confirming"
              : "Active";
      if (c.status === "Closed") {
        c.resolved = Date.now();
        add(c, "event", "Closed without a shipment change");
      }
      add(c, "agent", r.text);
    } catch {
      c.status = "Needs ops";
      add(c, "event", "Validation unavailable");
      add(c, "agent", say(c.lang, "review"));
    }
    this.save(c);
  }
  private async poll(api: Tms) {
    const page = this.kv.get<number>("page") ?? 1;
    const batch = await api.page(page);
    const known = new Set(
      this.sql
        .exec<{ ndr: string }>(
          "SELECT ndr FROM cases WHERE ndr IN (SELECT value FROM json_each(?))",
          JSON.stringify(batch.data.map((s) => s.ndr_id)),
        )
        .toArray()
        .map((x) => x.ndr),
    );
    await Promise.all(
      batch.data.filter((s) => !known.has(s.ndr_id)).map((s) => this.start(s)),
    );
    this.kv.put("page", batch.next_page ?? 1);
    this.kv.put("poll", Date.now() + (batch.next_page ? 5000 : 600000));
  }
  async alarm() {
    const key = this.kv.get<string>("key");
    const api = this.client(key ?? this.env.TMS_API_KEY);
    if (!key && (this.kv.get<number>("poll") ?? Infinity) <= Date.now()) {
      try {
        await this.poll(api);
      } catch {
        this.kv.put("poll", Date.now() + 60000);
      }
    }
    const ready = this.sql
      .exec<{ id: string }>(
        "SELECT id FROM cases WHERE due<=? LIMIT 60",
        Date.now(),
      )
      .toArray();
    for (const { id } of ready)
      await this.exclusive(id, async () => {
        const c = this.read(id)!;
        if (c.pending && c.retry) {
          await this.commit(c, this.client(key ?? this.env.TMS_API_KEY, c));
          return;
        }
        if (c.status !== "Waiting") return;
        if (this.blocked(c)) c.status = "Opted out";
        else if (
          followup(c.opened, Date.now(), c.reminded, this.followupMs) ===
          "reminder"
        ) {
          c.reminded = Date.now();
          add(c, "event", "Single reminder sent");
          add(c, "agent", say(c.lang, "reminder"));
        } else {
          c.status = "Needs ops";
          add(c, "event", "No response after one reminder");
        }
        this.save(c);
      });
    await this.schedule();
  }
  private async schedule() {
    const due = this.sql
      .exec<{ due: number | null }>("SELECT min(due) AS due FROM cases")
      .one().due;
    const next = Math.min(
      due ?? Infinity,
      this.kv.get<number>("poll") ?? Infinity,
    );
    if (Number.isFinite(next))
      await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, next));
  }
  async fetch(req: Request) {
    try {
      return await this.handle(req);
    } catch (e) {
      console.warn(
        "Request failed",
        e instanceof Failure
          ? e.status
          : e instanceof Error
            ? e.name
            : "unknown",
      );
      return fail(e instanceof Failure ? e.status : 503);
    }
  }
  private async handle(req: Request) {
    const path = new URL(req.url).pathname;
    const evaluation = path.startsWith(evalPath);
    const post = req.method === "POST";
    const body = post ? await req.json<Record<string, string>>() : {};
    if (path === evalPath) {
      if (typeof body.awb !== "string" || body.awb.length > 100) return fail();
      const s = await this.client(body.tms_api_key).find(body.awb);
      if (!s) return fail(404);
      this.kv.put("key", body.tms_api_key);
      const c = await this.start(s, (await digest(body.tms_api_key)) + "-");
      await this.schedule();
      return json({
        conversation_id: c.id,
        messages: this.blocked(c)
          ? []
          : c.entries
              .filter((e) => e.role === "agent")
              .slice(0, 1)
              .map(({ text }) => ({ text })),
      });
    }
    const key = evaluation ? this.kv.get<string>("key") : this.env.TMS_API_KEY;
    if (!key) return fail(503);
    const api = this.client(key);
    if (path === "/api/cases" && !post) {
      if (!this.kv.get("poll"))
        await this.exclusive("poll", async () => {
          if (!this.kv.get("poll")) {
            await this.poll(api);
            await this.schedule();
          }
        });
      // A new snapshot (including after an object restart) gets a fresh validator.
      this.inboxTag ??= 'W/"' + crypto.randomUUID() + '"';
      const headers = {
        "Cache-Control": "private, no-store",
        ETag: this.inboxTag,
        "X-Inbox-Version": this.inboxTag,
      };
      if (req.headers.get("X-Inbox-Version") === this.inboxTag)
        return new Response(null, { status: 204, headers });
      if (req.headers.get("If-None-Match") === this.inboxTag) {
        return new Response(null, { status: 304, headers });
      }
      this.summaries ??=
        "[" +
        this.sql
          .exec<{ summary: string }>(
            "SELECT summary FROM cases ORDER BY updated DESC",
          )
          .toArray()
          .map((x) => x.summary)
          .join(",") +
        "]";
      return new Response(this.summaries, {
        headers: {
          ...headers,
          "Content-Type": "application/json",
        },
      });
    }
    if (path === "/api/demo" && post) {
      if (!reasons.includes(body.reason) || !languages.includes(body.lang))
        return fail();
      if ((this.kv.get<number>("demo") ?? 0) > Date.now()) return fail(429);
      this.kv.put("demo", Date.now() + 4000);
      const c = await this.start(
        await api.create(body.reason, body.lang),
        "",
        true,
      );
      await this.schedule();
      return json(overview(c));
    }
    const match = path.match(
      /^\/api\/(?:cases|eval\/conversations)\/([a-f0-9-]+)(?:\/(messages|takeover|resume|reply))?$/,
    );
    if (!match) return fail(404);
    const [, id, action] = match;
    return this.exclusive(id, async () => {
      const c = this.read(id);
      if (!c) return fail(404);
      if (!post && !action)
        return json({
          ...overview(c),
          entries: c.entries,
          city: c.city,
          attempted: c.attempted,
        });
      if (!post || (closed(c) && action !== "messages")) return fail(409);
      const before = c.entries.length;
      if (action === "messages" || action === "reply") {
        const text = body.text;
        if (typeof text !== "string" || !text.trim() || text.length > 1200)
          return fail();
        if (action === "messages")
          await this.deliver(c, text.trim(), this.client(key, c));
        else {
          if (
            c.status !== "Human" ||
            this.blocked(c) ||
            promiseTerms.test(text)
          )
            return fail(409);
          add(c, "ops", text);
          this.save(c);
        }
      } else if (
        (action === "takeover" || action === "resume") &&
        !c.pending &&
        !this.blocked(c)
      ) {
        c.status = action === "takeover" ? "Human" : "Active";
        delete c.proposal;
        add(
          c,
          "event",
          action === "takeover"
            ? "Operator joined · automation paused"
            : "Automation resumed",
        );
        this.save(c);
      } else return fail(409);
      if (c.retry) await this.schedule();
      return json({
        messages: c.entries
          .slice(before)
          .filter((e) => e.role === "agent")
          .map(({ text }) => ({ text })),
      });
    });
  }
}
