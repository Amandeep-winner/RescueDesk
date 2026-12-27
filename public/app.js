const $ = (id) => document.getElementById(id);
const guest = new URLSearchParams(location.search).get("chat");
const reasons = {
  CUSTOMER_NOT_REACHABLE: "Customer unreachable",
  ADDRESS_ISSUE: "Address issue",
  COD_NOT_READY: "Cash unavailable",
  CUSTOMER_REFUSED: "Delivery declined",
  FUTURE_DELIVERY_REQUESTED: "Later delivery",
};
const languages = {
  en: "English",
  hinglish: "Hinglish",
  hi: "हिन्दी",
  ta: "தமிழ்",
};
const finalStates = ["Rescued", "Opted out", "Link sent", "Closed", "Returned"];
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const time = (t) =>
  new Date(t).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
const stamp = (t) =>
  new Date(t).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
const duration = (t) =>
  t < 60000
    ? Math.round(t / 1000) + "s"
    : t < 3600000
      ? Math.round(t / 60000) + "m"
      : (t / 3600000).toFixed(1) + "h";
const pair = (name, value) =>
  '<div class="pair"><span>' +
  esc(name) +
  "</span><b>" +
  esc(value) +
  "</b></div>";
const pill = (s) =>
  '<span class="pill ' +
  (s === "Rescued"
    ? "good"
    : ["Needs ops", "Pending"].includes(s)
      ? "warn"
      : ["Confirming", "Active", "Human", "Link sent"].includes(s)
        ? "blue"
        : "") +
  '">' +
  esc(s) +
  "</span>";
let rows = [],
  selected = guest,
  detail,
  limit = 60,
  noticeTimer,
  loading = false,
  revision = 0;
if (guest) document.body.classList.add("guest");
for (const [value, label] of Object.entries(reasons)) {
  $("reason").add(new Option(label, value));
  $("newReason").add(new Option(label, value));
}
for (const [value, label] of Object.entries(languages))
  $("newLang").add(new Option(label, value));
for (const label of [
  "Needs ops",
  "Waiting",
  "Active",
  "Confirming",
  "Human",
  "Pending",
  ...finalStates,
])
  $("status").add(new Option(label, label));
function notice(message) {
  $("notice").textContent = message;
  $("notice").hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("notice").hidden = true), 5000);
}
async function api(path, body) {
  const response = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!response.ok)
    throw Error(
      response.status === 429
        ? "Please wait a moment before trying again."
        : response.status === 409
          ? "This action is unavailable. Check case status and avoid payment promises."
          : response.status === 404
            ? "Conversation unavailable. Open a new demo from the desk."
            : "Unable to reach the service. Please retry.",
    );
  return response.json();
}
function metrics() {
  const n = rows.length;
  const counts = (s) => rows.filter((c) => c.status === s).length;
  const rescued = counts("Rescued");
  const times = rows
    .filter((c) => c.resolved)
    .map((c) => c.resolved - c.opened)
    .sort((a, b) => a - b);
  const median = times.length
    ? duration(
        (times[Math.floor((times.length - 1) / 2)] +
          times[Math.floor(times.length / 2)]) /
          2,
      )
    : "N/A";
  const items = {
    "Total cases": n.toLocaleString("en-IN"),
    Contacted: rows.filter((c) => c.answered).length,
    "Rescue rate": n ? ((100 * rescued) / n).toFixed(1) + "%" : "N/A",
    "Needs ops": counts("Needs ops"),
    "Median resolution": median,
  };
  $("metrics").innerHTML = Object.entries(items)
    .map(
      ([k, v]) =>
        '<div class="metric"><span>' + k + "</span><b>" + v + "</b></div>",
    )
    .join("");
  $("stats").innerHTML =
    Object.entries({
      ...items,
      Resolved: times.length,
      "Provisional rescues": rescued,
      "Payment links sent": counts("Link sent"),
      Returns: counts("Returned"),
      "Opt-outs": counts("Opted out"),
      "Variable cost / rescue": rescued ? "₹0.00" : "N/A",
    })
      .map(([k, v]) => pair(k, v))
      .join("") +
    "<p>Contacted means a customer replied. Resolution time starts when the desk opens a case. Rescue rate counts confirmed reattempts and address fixes across all cases. Delivery remains unverified.</p><p>Local classification and simulated chat have zero per-message charges. Excludes infrastructure and operator time.</p>";
}
function list() {
  const query = $("search").value.toLowerCase().trim();
  const filtered = rows.filter(
    (c) =>
      (!$("status").value || $("status").value === c.status) &&
      (!$("reason").value || $("reason").value === c.reason) &&
      (c.awb + " " + c.brand).toLowerCase().includes(query),
  );
  $("total").textContent = filtered.length.toLocaleString("en-IN");
  $("list").innerHTML =
    filtered
      .slice(0, limit)
      .map(
        (c) =>
          '<button class="item ' +
          (selected === c.id ? "selected" : "") +
          '" data-id="' +
          esc(c.id) +
          '"><div class="row"><strong>' +
          esc(c.brand) +
          "</strong>" +
          pill(c.status) +
          "</div><p>" +
          esc(reasons[c.reason]) +
          '</p><div class="row"><small>' +
          esc(c.awb) +
          "</small><time>" +
          time(c.updated) +
          "</time></div></button>",
      )
      .join("") +
      (filtered.length > limit
        ? '<button class="item" id="more">Load more ↓</button>'
        : "") || '<p class="empty">No cases match these filters.</p>';
}
function render(c) {
  if (c.id !== selected) return;
  if (
    detail?.id === c.id &&
    detail.updated === c.updated &&
    detail.status === c.status
  )
    return;
  const changed = detail?.id !== c.id;
  detail = c;
  if (changed) $("text").value = "";
  $("brand").textContent = guest ? "Dellivery · " + c.brand : c.brand;
  $("awb").textContent = c.awb;
  $("avatar").textContent = c.brand.substring(0, 2).toUpperCase();
  $("customer").href = "/?chat=" + encodeURIComponent(c.id);
  $("facts").innerHTML =
    '<div class="pair"><span>Status</span>' +
    pill(c.status) +
    "</div>" +
    pair("Reason", reasons[c.reason]) +
    pair("City", c.city) +
    pair("Language", languages[c.lang]) +
    pair("Attempt", stamp(c.attempted));
  $("events").innerHTML = c.entries
    .map(
      (x) =>
        '<div class="event">' +
        esc(
          x.role === "event"
            ? x.text
            : {
                agent: "Agent replied",
                customer: "Customer replied",
                ops: "Operator replied",
              }[x.role],
        ) +
        "<time>" +
        stamp(x.at) +
        " IST</time></div>",
    )
    .join("");
  const messages = $("messages");
  const scroll =
    changed ||
    messages.scrollHeight - messages.scrollTop - messages.clientHeight < 80;
  messages.innerHTML =
    '<div class="system">' +
    (guest
      ? "Sandbox · Use fictional details only"
      : esc(reasons[c.reason]) + " · " + esc(languages[c.lang])) +
    "</div>" +
    c.entries
      .filter((x) => x.role !== "event")
      .map(
        (x) =>
          '<div class="message ' +
          ((x.role === "customer") === !!guest ? "mine" : "") +
          '"><b>' +
          {
            agent: "Dellivery assistant",
            customer: guest ? "You" : "Customer",
            ops: "Support team",
          }[x.role] +
          "</b><p>" +
          esc(x.text) +
          "</p><time>" +
          time(x.at) +
          "</time></div>",
      )
      .join("");
  if (scroll) messages.scrollTop = messages.scrollHeight;
  const human = c.status === "Human",
    ended = finalStates.includes(c.status) || c.status === "Pending";
  $("control").hidden = !!guest && !ended;
  $("control").innerHTML = ended
    ? pill(c.status) +
      "<span>" +
      (c.status === "Pending"
        ? "Waiting for TMS verification"
        : "Conversation complete") +
      "</span>"
    : guest
      ? ""
      : "<span>" +
        (human
          ? "Automation paused"
          : c.status === "Needs ops"
            ? "Waiting for an operator"
            : "Assistant active") +
        '</span><button id="switch">' +
        (human ? "Resume assistant" : "Take over") +
        "</button>";
  $("send").hidden = ended || (!guest && !human);
}
async function refresh() {
  if (loading) return;
  loading = true;
  try {
    const seq = revision;
    if (!guest) {
      const next = await api("cases");
      if (seq !== revision) return;
      rows = next;
      selected ??= rows[0]?.id;
      metrics();
      list();
    }
    if (selected) render(await api("cases/" + selected));
    $("connection").textContent = "Live · Sandbox";
    $("connection").className = "pill good";
  } catch (e) {
    $("connection").textContent = "Reconnecting";
    $("connection").className = "pill warn";
    notice(e.message);
  } finally {
    loading = false;
  }
}
async function choose(id) {
  selected = id;
  revision++;
  document.body.classList.add("selectedChat");
  list();
  try {
    render(await api("cases/" + id));
  } catch (e) {
    notice(e.message);
  }
}
$("list").onclick = (e) => {
  const id = e.target.closest("[data-id]")?.dataset.id;
  if (id) choose(id);
  if (e.target.id === "more") {
    limit += 60;
    list();
  }
};
$("back").onclick = () => document.body.classList.remove("selectedChat");
$("details").onclick = () => document.body.classList.add("showdetails");
$("closeDetails").onclick = () => document.body.classList.remove("showdetails");
for (const id of ["status", "reason", "search"])
  $(id).oninput = () => {
    limit = 60;
    list();
    $("list").scrollTop = 0;
  };
$("reset").onclick = () => {
  for (const id of ["status", "reason", "search"]) $(id).value = "";
  limit = 60;
  list();
};
function modal(create) {
  $("title").textContent = create ? "New demo" : "Pilot metrics";
  $("create").hidden = !create;
  $("stats").hidden = create;
  $("modal").showModal();
}
$("new").onclick = () => modal(true);
$("report").onclick = () => modal(false);
$("close").onclick = () => $("modal").close();
$("create").onsubmit = async (e) => {
  e.preventDefault();
  const button = e.submitter;
  button.disabled = true;
  button.textContent = "Creating shipment…";
  try {
    const c = await api("demo", {
      reason: $("newReason").value,
      lang: $("newLang").value,
    });
    rows.unshift(c);
    $("reset").click();
    $("modal").close();
    $("list").scrollTop = 0;
    await choose(c.id);
    metrics();
  } catch (e) {
    $("modal").close();
    notice(e.message);
  } finally {
    button.disabled = false;
    button.textContent = "Start conversation";
  }
};
async function act(action, button, body = {}) {
  const id = detail.id;
  button.disabled = true;
  try {
    await api("cases/" + id + "/" + action, body);
    if (id === selected) $("text").value = "";
    render(await api("cases/" + id));
    if (!guest) refresh();
  } catch (e) {
    notice(e.message);
  } finally {
    button.disabled = false;
  }
}
$("control").onclick = (e) => {
  if (e.target.id === "switch")
    act(detail.status === "Human" ? "resume" : "takeover", e.target);
};
$("send").onsubmit = (e) => {
  e.preventDefault();
  if (detail && $("text").value.trim())
    act(guest ? "messages" : "reply", e.submitter, { text: $("text").value });
};
$("send").hidden = true;
refresh();
setInterval(
  () => {
    if (!document.hidden) refresh();
  },
  guest ? 2500 : 6000,
);
document.onvisibilitychange = () => {
  if (!document.hidden) refresh();
};
