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
const timeFormatter = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const time = (t) => timeFormatter.format(t);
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
let filtered = [],
  inboxTag,
  rows = [],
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
  const inbox = path === "cases" && !body;
  const response = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : inbox && inboxTag
        ? { headers: { "X-Inbox-Version": inboxTag } }
        : {},
  );
  if (inbox && response.status === 204) return null;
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
  const data = await response.json();
  if (inbox) return { data, tag: response.headers.get("X-Inbox-Version") };
  return data;
}
const cards = [
  [
    "",
    "Show all shipments and clear filters",
    "M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10M8 5l9 5",
  ],
  [
    "Contacted",
    "Show cases where a customer replied",
    "M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 1-2M8 9h9M8 13h5",
  ],
  [
    "Rescued",
    "Show confirmed address changes and reattempts",
    "M21 12a9 9 0 1 1-4-7.5M8 11l4 4 10-11",
  ],
  [
    "Needs ops",
    "Show cases waiting for a human operator",
    "M3 14v-2a9 9 0 0 1 18 0v4q0 5-6 5h-3M3 12h4v6H5q-2 0-2-2zM21 12h-4v6h3",
  ],
  [
    null,
    "View resolution times and full pilot metrics",
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l4 2",
  ],
];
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
    "Rescue rate": n
      ? rescued > 0 && rescued / n < 0.001
        ? "<0.1%"
        : ((100 * rescued) / n).toFixed(1) + "%"
      : "N/A",
    "Needs ops": counts("Needs ops"),
    "Median resolution": median,
  };
  Object.entries(items).forEach(([label, value], i) => {
    let card = $("metrics").children[i];
    if (!card) {
      const [status, hint, path] = cards[i];
      card = document.createElement("button");
      card.className = "metric";
      card.dataset.hint = hint;
      card.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
        path +
        '"/></svg><span>' +
        label +
        "</span><b></b>";
      card.onclick = () => {
        if (status === null) return modal(false);
        $("search").value = "";
        $("reason").value = "";
        $("status").value = status;
        applyFilters();
        if (filtered.length && !matchMedia("(max-width:760px)").matches)
          choose(filtered[0].id, false);
      };
      $("metrics").append(card);
    }
    const count = card.querySelector("b");
    if (count.textContent !== String(value)) {
      count.textContent = value;
      flash(count);
    }
  });
  $("stats").innerHTML =
    Object.entries({
      ...items,
      Resolved: times.length,
      "Provisional rescues": rescued,
      "Payment links sent": counts("Link sent"),
      Returns: counts("Returned"),
      "Opt-outs": counts("Opted out"),
      "Sandbox AI + chat / rescue": rescued ? "₹0.00" : "N/A",
    })
      .map(([k, v]) => pair(k, v))
      .join("") +
    "<p>Contacted means a customer replied. Resolution time starts when the desk opens a case. Rescue rate counts confirmed reattempts and address fixes across all cases. Delivery remains unverified.</p><p>Local classification and simulated chat have zero per-message charges. Excludes infrastructure and operator time.</p>";
  updateEstimate();
}
function updateEstimate() {
  const fixes = rows.filter((c) => c.status === "Rescued").length;
  const amount = $("spend").valueAsNumber;
  const cost = amount / fixes;
  $("estimate").textContent = !fixes
    ? "No provisional rescues yet"
    : !Number.isFinite(amount) || amount < 0
      ? "Enter nonnegative pilot spend"
      : "₹" +
        cost.toFixed(2) +
        " per provisional rescue · " +
        (cost > 10 ? "Above ₹10 target" : "Within ₹10 target");
}
$("spend").oninput = updateEstimate;
function list() {
  const query = $("search").value.toLowerCase().trim();
  const status = $("status").value,
    reason = $("reason").value;
  const focusId = document.activeElement?.dataset.id;
  Array.from($("metrics").children).forEach((card, i) => {
    if (cards[i][0] !== null)
      card.setAttribute(
        "aria-pressed",
        String(!query && !reason && status === cards[i][0]),
      );
  });
  filtered = rows.filter(
    (c) =>
      (!status ||
        (status === "Contacted" ? c.answered : status === c.status)) &&
      (!reason || reason === c.reason) &&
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
          '" aria-current="' +
          String(c.id === selected) +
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
  if (focusId)
    $("list")
      .querySelector(`[data-id="${CSS.escape(focusId)}"]`)
      ?.focus({ preventScroll: true });
}
function flash(el) {
  if (el && !matchMedia("(prefers-reduced-motion: reduce)").matches)
    el.animate(
      [
        { opacity: 0.35, transform: "translateY(5px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 200, easing: "ease-out" },
    );
}
function render(c) {
  if (c.id !== selected || (detail?.id === c.id && c.updated < detail.updated))
    return;
  setBusy(false);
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
    .slice()
    .reverse()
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
  flash(changed ? messages : messages.lastElementChild);
  flash(changed ? $("facts") : $("events").firstElementChild);
  const human = c.status === "Human",
    ended = finalStates.includes(c.status) || c.status === "Pending";
  const waitingForOps = c.status === "Needs ops";
  $("control").hidden = !!guest && !ended && !waitingForOps && !human;
  $("control").innerHTML = ended
    ? pill(c.status) +
      "<span>" +
      (c.status === "Pending"
        ? "Waiting for TMS verification"
        : "Conversation complete") +
      "</span>"
    : guest
      ? human
        ? "An operator has joined the chat."
        : "Waiting for an operator. The assistant is paused."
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
      if (next) {
        rows = next.data;
        inboxTag = next.tag;
        selected ??= rows[0]?.id;
        metrics();
        list();
      }
      const current = rows.find((c) => c.id === selected);
      if (
        selected &&
        (detail?.id !== selected ||
          current?.updated !== detail.updated ||
          current?.status !== detail.status)
      )
        render(await api("cases/" + selected));
    }
    if (guest) render(await api("cases/" + selected));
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
function setBusy(busy) {
  for (const node of document.querySelectorAll(".chat,.evidence")) {
    node.setAttribute("aria-busy", String(busy));
    node.inert = busy;
  }
}
function markSelected() {
  for (const el of $("list").querySelectorAll("[data-id]")) {
    const active = el.dataset.id === selected;
    el.classList.toggle("selected", active);
    el.setAttribute("aria-current", String(active));
  }
}
async function choose(id, open = true) {
  selected = id;
  revision++;
  if (open && matchMedia("(max-width:760px)").matches)
    document.body.classList.add("selectedChat");
  markSelected();
  setBusy(id !== detail?.id);
  try {
    render(await api("cases/" + id));
  } catch (e) {
    if (id === selected) {
      selected = detail?.id;
      setBusy(false);
      markSelected();
      notice(e.message);
    }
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
for (const id of ["status", "reason", "search"]) $(id).oninput = applyFilters;
function applyFilters() {
  limit = 60;
  list();
  $("list").scrollTop = 0;
}
$("reset").onclick = () => {
  for (const id of ["status", "reason", "search"]) $(id).value = "";
  applyFilters();
};
function modal(create) {
  $("shortcuts").hidden = true;
  $("title").textContent = create ? "New demo" : "Pilot metrics";
  $("create").hidden = !create;
  $("stats").hidden = create;
  $("budget").hidden = create;
  $("modal").showModal();
}
$("help").onclick = () => {
  $("create").hidden = $("stats").hidden = $("budget").hidden = true;
  $("shortcuts").hidden = false;
  $("title").textContent = "Keyboard shortcuts";
  $("modal").showModal();
};
$("copy").onclick = async () => {
  if (!detail) return;
  try {
    await navigator.clipboard.writeText(detail.awb);
    notice("Tracking number copied");
  } catch {
    notice(detail.awb);
  }
};
document.addEventListener("keydown", (e) => {
  if (
    guest ||
    e.defaultPrevented ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    $("modal").open
  )
    return;
  if (e.key === "Escape") {
    if (document.body.classList.contains("showdetails"))
      $("closeDetails").click();
    else if (e.target.matches("input,select")) e.target.blur();
    else $("back").click();
    return;
  }
  if (document.body.classList.contains("showdetails")) return;
  if (e.target === $("search") && e.key === "Enter" && filtered.length) {
    choose(filtered[0].id);
    return;
  }
  if (e.target.matches("input,select,textarea")) return;
  const key = e.key.toLowerCase();
  if (key === "/") {
    e.preventDefault();
    $("back").click();
    $("search").focus();
    $("search").select();
  }
  if (key === "n") $("new").click();
  if (key === "m") $("report").click();
  if (key === "?") $("help").click();
  if (["ArrowDown", "ArrowUp"].includes(e.key) && filtered.length) {
    e.preventDefault();
    const i = filtered.findIndex((c) => c.id === selected);
    const next = Math.max(
      0,
      Math.min(filtered.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)),
    );
    if (next >= limit) {
      limit += 60;
      list();
    }
    if (selected !== filtered[next].id) choose(filtered[next].id);
    const el = $("list").querySelector(".selected");
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest" });
  }
});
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
    rows = [c, ...rows.filter((x) => x.id !== c.id)];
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
  if (id !== selected) return;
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
