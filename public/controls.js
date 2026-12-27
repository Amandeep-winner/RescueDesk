// Delegation keeps hints available on controls created by the live queue.
(() => {
  const tip = document.getElementById("hint");
  const hints = {
    new: "Create a fresh sandbox shipment and start a chat (N)",
    help: "Show keyboard shortcuts (?)",
    report: "See resolution times, outcomes and cost per rescue (M)",
    reset: "Clear search and filters to see every case",
    search: "Find a shipment by tracking number or brand (/)",
    status: "Filter the inbox by conversation status",
    reason: "Filter by the reason delivery failed",
    customer: "Open the customer’s view in a new tab",
    copy: "Copy this shipment’s tracking number",
    back: "Return to the inbox",
    details: "Show shipment details and activity",
    closeDetails: "Return to the conversation",
    close: "Close this window (Esc)",
    more: "Show the next 60 cases",
    newReason: "Choose why delivery failed",
    newLang: "Choose the language for the first message",
  };
  let target, timer;
  function hide() {
    clearTimeout(timer);
    tip.hidden = true;
    target?.removeAttribute("aria-describedby");
    target = null;
  }
  function show(e) {
    if (e.pointerType === "touch") return;
    const el = e.target.closest("button,a,select,#search");
    if (!el || el.disabled || target === el) return;
    const label =
      el.dataset.hint ||
      hints[el.id] ||
      (el.dataset.id
        ? "Open this conversation and shipment history"
        : el.id === "switch"
          ? el.textContent === "Take over"
            ? "Pause the assistant and reply as an operator"
            : "Hand the conversation back to the assistant"
          : el.form?.id === "create"
            ? "Create this test shipment and open its conversation"
            : el.form?.id === "send"
              ? "Send this message (Enter)"
              : "");
    if (!label) return;
    hide();
    target = el;
    tip.textContent = label;
    el.setAttribute("aria-describedby", tip.id);
    timer = setTimeout(
      () => {
        if (!el.isConnected || !el.getClientRects().length) return hide();
        const box = el.getBoundingClientRect();
        (el.closest("dialog") || document.body).append(tip);
        tip.hidden = false;
        const left = Math.min(
          innerWidth - tip.offsetWidth - 10,
          Math.max(10, box.left + (box.width - tip.offsetWidth) / 2),
        );
        const top = box.top - tip.offsetHeight - 9;
        tip.style.left = left + "px";
        tip.style.top = (top > 8 ? top : box.bottom + 9) + "px";
      },
      e.type === "focusin" ? 100 : 340,
    );
  }
  document.addEventListener("pointerover", show);
  document.addEventListener("focusin", (e) => {
    if (e.target.matches(":focus-visible")) show(e);
  });
  for (const event of ["pointerout", "focusout"])
    document.addEventListener(event, (e) => {
      if (target?.contains(e.target) && !target.contains(e.relatedTarget))
        hide();
    });
  for (const event of ["pointerdown", "keydown", "scroll"])
    document.addEventListener(event, hide, true);
  window.addEventListener("resize", hide);
})();
