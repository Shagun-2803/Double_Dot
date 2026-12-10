(() => {
  "use strict";

  const page = document.querySelector('[data-page="order-review"]');
  if (!page) return;

  const message = page.querySelector("[data-review-message]");
  const emptyState = page.querySelector("[data-review-empty]");
  const form = page.querySelector("[data-review-content]");
  const totalOutput = page.querySelector("[data-review-total]");
  const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
  const paymentLabels = {
    upi: "UPI",
    card: "Credit / Debit Card",
    "net-banking": "Net Banking",
    wallet: "Wallets",
    "cash-on-delivery": "Cash on Delivery",
  };

  function readCart() {
    try {
      const items = JSON.parse(localStorage.getItem("dd_cart") || "[]");
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  }

  function readDraft() {
    try {
      return JSON.parse(sessionStorage.getItem("dd_checkout_draft") || "null");
    } catch {
      return null;
    }
  }

  const items = readCart();
  const draft = readDraft() || {};
  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1),
    0,
  );
  let promoCode = "";
  try {
    promoCode = localStorage.getItem("dd_promo_applied") || "";
  } catch {
    promoCode = "";
  }
  const discount = promoCode === "DOUBLEDOT10" ? Math.round(subtotal * 0.1) : 0;
  const total = subtotal - discount + Math.round((subtotal - discount) * 0.05);
  page.setAttribute("aria-busy", "false");

  if (!items.length) {
    emptyState.hidden = false;
    form.hidden = true;
    if (message) message.textContent = "There are no items to pay for.";
    return;
  }

  form.hidden = false;
  if (message) message.textContent = "";
  totalOutput.textContent = currency.format(total);
  const savedMethod = form.querySelector(
    `input[name="payment-method"][value="${CSS.escape(draft.paymentMethod || "")}"]`,
  );
  if (savedMethod) savedMethod.checked = true;

  form.addEventListener("change", (event) => {
    const input = event.target.closest('input[name="payment-method"]');
    if (input && message) message.textContent = `${paymentLabels[input.value]} selected.`;
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const selected = form.querySelector('input[name="payment-method"]:checked');
    if (!selected) {
      if (message) message.textContent = "Choose a payment option to continue.";
      return;
    }
    const address = draft.address;
    if (!address?.name || !address?.addressLine1 || !address?.city || !address?.state || !address?.postalCode || !address?.phone || !address?.email) {
      if (message) message.textContent = "Add your shipping address before continuing.";
      return;
    }
    try {
      sessionStorage.setItem("dd_checkout_draft", JSON.stringify({
        ...draft,
        paymentMethod: selected.value,
        savedAt: new Date().toISOString(),
      }));
      window.location.assign("confirmation.html");
    } catch {
      if (message) message.textContent = "Could not save your payment choice in this browser session.";
    }
  });
})();
