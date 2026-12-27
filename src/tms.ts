export type Language = "en" | "hinglish" | "hi" | "ta";
export interface Shipment {
  awb: string;
  ndr_id: string;
  brand: string;
  reason_code: string;
  attempted_at: string;
  customer: {
    name?: string;
    preferred_language: Language | null;
    phone: string;
  };
  address: { city: string };
}
export type Mutation =
  "reattempt" | "address" | "payment-mode" | "rto" | "opt-out";
export interface Operation {
  key: string;
  action: Mutation;
  body: Record<string, string>;
}
export class Failure extends Error {
  constructor(public status: number) {
    super("TMS request failed");
  }
}
const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
export class Tms {
  constructor(
    private key: string,
    private reserve: () => Promise<void>,
    private send: typeof fetch = (url, options) => fetch(url, options),
    private wait = delay,
    private trace: (message: string) => void = () => {},
  ) {}
  private async request<T>(
    path: string,
    op?: Pick<Operation, "body" | "key">,
  ): Promise<T> {
    for (let attempt = 0; attempt < 4; attempt++) {
      await this.reserve();
      let res: Response | undefined;
      try {
        res = await this.send(
          "https://d2fx6o52qv8n2b.cloudfront.net/v1/" + path,
          {
            signal: AbortSignal.timeout(6000),
            redirect: "manual",
            method: op ? "POST" : "GET",
            headers: {
              Authorization: "Bearer " + this.key,
              ...(op
                ? {
                    "Content-Type": "application/json",
                    "Idempotency-Key": op.key,
                  }
                : {}),
            },
            body: op ? JSON.stringify(op.body) : undefined,
          },
        );
        if (res.ok) return (await res.json()) as T;
      } catch {
        // A truncated 2xx body is an uncertain result, even with a successful HTTP status.
        res = undefined;
      }
      const status = res?.status ?? 503;
      if (status < 500 && status !== 429 && status !== 408)
        throw new Failure(status);
      if (attempt === 3) throw new Failure(status);
      this.trace(
        "TMS " +
          (res ? String(status) : "response lost") +
          " · retry " +
          (attempt + 1) +
          " of 3",
      );
      const retry = res?.headers.get("Retry-After");
      const cooldown = retry
        ? Number(retry) * 1000 || Date.parse(retry) - Date.now() || 0
        : 0;
      await this.wait(
        Math.max(cooldown, 250 * 2 ** attempt + Math.random() * 150),
      );
    }
    throw new Failure(503);
  }
  create(reason_code: string, language: string) {
    return this.request<Shipment>("sandbox/ndr", {
      key: crypto.randomUUID(),
      body: { reason_code, language, customer_name: "Demo" },
    });
  }
  page(page: number) {
    return this.request<{ data: Shipment[]; next_page: number | null }>(
      "ndr?status=open&per_page=50&page=" + page,
    );
  }
  async find(awb: string) {
    const result = await this.request<{ data: Shipment[] }>(
      "ndr?awb=" + encodeURIComponent(awb),
    );
    return result.data.find((event) => event.awb === awb);
  }
  async serves(pin: string) {
    const result = await this.request<{ serviceable: boolean }>(
      "pincodes/" + pin,
    );
    return result.serviceable === true;
  }
  async apply(awb: string, op: Operation) {
    const path = "shipments/" + encodeURIComponent(awb);
    try {
      await this.request(path + "/" + op.action, op);
    } catch (error) {
      this.trace("Checking TMS shipment state after an uncertain write");
      const state = await this.request<{
        status: string;
        next_attempt?: Record<string, string>;
        address?: Record<string, string>;
        opted_out: boolean;
        payment_mode: string;
      }>(path);
      const matches = (fields?: Record<string, string>) =>
        Object.entries(op.body).every(
          ([k, v]) => k === "note" || fields?.[k] === v,
        );
      if (op.action === "reattempt" && matches(state.next_attempt)) return;
      if (op.action === "address" && matches(state.address)) return;
      if (op.action === "opt-out" && state.opted_out) return;
      if (
        op.action === "payment-mode" &&
        ["prepaid", "prepaid_pending"].includes(state.payment_mode)
      )
        return;
      if (op.action === "rto" && state.status === "RTO_CONFIRMED") return;
      throw error;
    }
  }
}
