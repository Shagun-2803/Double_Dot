(() => {
  "use strict";

  const card = document.querySelector("[data-confirmation-card]");
  if (!card) return;

  const itemList = card.querySelector("[data-confirmation-items]");
  const addressOutput = card.querySelector("[data-confirmation-address]");
  const paymentOutput = card.querySelector("[data-confirmation-payment]");
  const subtotalOutput = card.querySelector("[data-confirmation-subtotal]");
  const taxOutput = card.querySelector("[data-confirmation-tax]");
  const discountOutput = card.querySelector("[data-confirmation-discount]");
  const discountRow = card.querySelector("[data-confirmation-discount-row]");
  const totalOutput = card.querySelector("[data-confirmation-total]");
  const shippingOutput = card.querySelector("[data-confirmation-shipping]");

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

  function makeElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function readCart() {
    try {
      const stored = JSON.parse(localStorage.getItem("dd_cart") || "[]");
      if (!Array.isArray(stored)) return [];

      return stored
        .filter((item) => item && typeof item === "object")
        .map((item) => ({
          ...item,
          qty: Math.max(1, Math.floor(Number(item.qty) || 1)),
          price: Math.max(0, Number(item.price) || 0),
        }));
    } catch {
      return [];
    }
  }

  function readCheckoutDraft() {
    try {
      const stored = JSON.parse(
        sessionStorage.getItem("dd_checkout_draft") || "null",
      );

      return stored && typeof stored === "object" ? stored : null;
    } catch {
      return null;
    }
  }

  function renderItems(items) {
    itemList.replaceChildren();

    if (!items.length) {
      itemList.append(
        makeElement(
          "li",
          "confirmation-details__item",
          "No cart items found in this browser session.",
        ),
      );
      return;
    }

    items.forEach((item) => {
      const row = makeElement("li", "confirmation-details__item");
      const description = makeElement("span");
      const name = makeElement(
        "span",
        "confirmation-details__item-name",
        item.name || "Double Dot item",
      );
      const meta = [
        item.color,
        item.size ? `Size ${item.size}` : "",
        `Qty ${item.qty}`,
      ]
        .filter(Boolean)
        .join(" · ");

      description.append(name);

      if (meta) {
        description.append(
          makeElement("span", "confirmation-details__item-meta", meta),
        );
      }

      const price = makeElement(
        "span",
        "confirmation-details__item-price",
        currency.format(item.price * item.qty),
      );

      row.append(description, price);
      itemList.append(row);
    });
  }

  function renderAddress(address) {
    addressOutput.replaceChildren();

    const cityLine = [
      address?.city,
      address?.state,
      address?.postalCode,
    ]
      .filter(Boolean)
      .join(", ");

    const lines = [
      address?.name,
      address?.addressLine1,
      address?.addressLine2,
      address?.locality,
      cityLine,
      address?.country,
      address?.phone,
      address?.email,
    ].filter((line) => typeof line === "string" && line.trim());

    if (!lines.length) {
      addressOutput.append(
        makeElement("span", "", "No delivery address saved for this session."),
      );
      return;
    }

    lines.forEach((line) => {
      addressOutput.append(makeElement("span", "", line));
    });
  }

  const items = readCart();
  const draft = readCheckoutDraft();
  const subtotal = items.reduce(
    (total, item) => total + item.price * item.qty,
    0,
  );
  let promoCode = "";
  try {
    promoCode = localStorage.getItem("dd_promo_applied") || "";
  } catch {
    promoCode = "";
  }
  const discount = promoCode === "DOUBLEDOT10" ? Math.round(subtotal * 0.1) : 0;
  const taxableSubtotal = subtotal - discount;
  const tax = Math.round(taxableSubtotal * 0.05);

  renderItems(items);
  renderAddress(draft?.address);

  paymentOutput.textContent =
    paymentLabels[draft?.paymentMethod] || "No payment method saved.";

  subtotalOutput.textContent = currency.format(subtotal);
  if (taxOutput) taxOutput.textContent = currency.format(tax);
  if (discountOutput) discountOutput.textContent = `−${currency.format(discount)}`;
  if (discountRow) discountRow.hidden = !discount;
  shippingOutput.textContent =
    subtotal >= 1999 ? "Free" : "Calculated at checkout";
  if (totalOutput) totalOutput.textContent = currency.format(taxableSubtotal + tax);
})();
