import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
const base = process.argv[2];
if (
  !base ||
  !/^https:\/\/[a-z0-9.-]+\.workers\.dev$|^http:\/\/127\.0\.0\.1:\d+$/.test(
    base,
  )
)
  throw Error("Pass a trusted Worker URL or local Wrangler URL");
const remote = "https://d2fx6o52qv8n2b.cloudfront.net/v1";
let key;
async function request(url, body, headers = {}) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
  });
  assert.ok(
    response.ok,
    "HTTP " +
      response.status +
      " at " +
      new URL(url).pathname.split("/").at(-1),
  );
  return response.json();
}
async function sandbox(path, body) {
  const headers = { "Idempotency-Key": crypto.randomUUID() };
  if (key) headers.Authorization = "Bearer " + key;
  for (let n = 0; ; n++) {
    try {
      return await request(remote + path, body, headers);
    } catch (e) {
      if (n >= 3) throw e;
      await sleep(1000 * (n + 1));
    }
  }
}
key = (await sandbox("/sandbox/tenants", { name: "RescueDesk QA" })).api_key;
const endpoint = base + "/api/eval/conversations";
async function start(reason_code, language) {
  const { awb } = await sandbox("/sandbox/ndr", {
    reason_code,
    language,
    customer_name: "Demo",
  });
  const result = await request(endpoint, { awb, tms_api_key: key });
  assert.ok(result.conversation_id && result.messages[0].text);
  const send = async (text) =>
    (
      await request(endpoint + "/" + result.conversation_id + "/messages", {
        text,
      })
    ).messages;
  return { send, read: () => sandbox("/shipments/" + awb) };
}
const booking = await start("CUSTOMER_NOT_REACHABLE", "hi");
const offset =
  new Date(Date.now() + 19800000 + 86400000).getUTCDay() === 0 ? 2 : 1;
const date = new Date(Date.now() + 19800000 + offset * 86400000)
  .toISOString()
  .slice(0, 10);
assert.ok(
  (
    await booking.send((offset === 2 ? "parso" : "kal") + " shaam ko bhej do")
  )[0].text.includes(date),
);
const replies = await Promise.all([booking.send("haan"), booking.send("haan")]);
assert.equal(replies.flat().length, 1);
const shipment = await booking.read();
assert.equal(shipment.next_attempt.date, date);
assert.equal(shipment.next_attempt.slot, "evening");
assert.equal(
  shipment.timeline.filter((e) => e.event === "REATTEMPT_SCHEDULED").length,
  1,
  "exactly one remote booking",
);
console.log("PASS booking and duplicate confirmation", shipment.status);
const address = await start("ADDRESS_ISSUE", "ta");
assert.match(
  (
    await address.send(
      "முகவரி தவறு. Flat 13, North Road, Library அருகில், பின்கோடு 56003",
    )
  )[0].text,
  /[\u0B80-\u0BFF]/,
);
assert.match((await address.send("111111"))[0].text, /சேவை இல்லை/);
assert.equal(
  (await address.read()).timeline.some((e) => e.event === "ADDRESS_UPDATED"),
  false,
);
assert.ok((await address.send("560038"))[0].text.includes("Library"));
await address.send("ஆம், சரி");
const updated = await address.read();
assert.equal(updated.address.pincode, "560038");
assert.equal(updated.address.landmark, "Library");
assert.equal(
  updated.timeline.filter((e) => e.event === "ADDRESS_UPDATED").length,
  1,
);
console.log("PASS Tamil PIN correction");
const prepaid = await start("COD_NOT_READY", "en");
await prepaid.send("Can I pay online?");
await prepaid.send("yes please do");
assert.equal(
  (await prepaid.read()).payment_mode.toLowerCase(),
  "prepaid_pending",
);
console.log("PASS prepaid");
const refusal = await start("CUSTOMER_REFUSED", "hi");
await refusal.send("वापस भेजें");
await refusal.send("जी हाँ");
assert.match((await refusal.read()).status, /RTO/);
console.log("PASS return");
const opt = await start("FUTURE_DELIVERY_REQUESTED", "en");
assert.equal((await opt.send("STOP please")).length, 1);
assert.deepEqual(await opt.send("tomorrow morning"), []);
assert.equal((await opt.read()).opted_out, true);
console.log("PASS opt-out");
