(() => {
  "use strict";

  const page = document.querySelector("[data-page='cart']");
  if (!page) return;

  const hero = page.querySelector(".cart-hero");
  const emptyState = page.querySelector("[data-cart-empty]");
  const shippingBanner = page.querySelector(".cart-shipping");
  const shippingMessage = shippingBanner?.querySelector("p:first-child");
  const shippingEligibility = shippingBanner?.querySelector(
    ".cart-shipping__eligibility"
  );

  if (!hero || !emptyState) return;

  const SHIPPING_THRESHOLD = 1999;
  const PROMO_STORAGE_KEY = "dd_promo_applied";
  const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });

  const cartContent = document.createElement("div");
  cartContent.className = "cart-content";
  cartContent.setAttribute("data-cart-content", "");
  hero.insertBefore(cartContent, emptyState);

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

  function saveCart(items) {
    try {
      localStorage.setItem("dd_cart", JSON.stringify(items));
      return true;
    } catch {
      return false;
    }
  }

  function itemKey(item) {
    return [
      item.productId || "",
      item.size || "",
      item.color || "",
    ].join("::");
  }

  function makeElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function emitCartUpdate(items) {
    const count = items.reduce((total, item) => total + item.qty, 0);

    window.dispatchEvent(
      new CustomEvent("site:cart:updated", {
        detail: { items, count },
      })
    );
  }

  function updateShipping(subtotal) {
    if (!shippingMessage || !shippingEligibility) return;

    if (subtotal >= SHIPPING_THRESHOLD) {
      shippingMessage.textContent =
        "Your order qualifies for Free Express Shipping across India.";
      shippingEligibility.textContent = "Free shipping unlocked";
      return;
    }

    const remaining = SHIPPING_THRESHOLD - subtotal;
    shippingMessage.textContent =
      `Add items worth ${currency.format(remaining)} to unlock ` +
      "Free Express Shipping across India.";
    shippingEligibility.textContent =
      `Eligible on orders > ${currency.format(SHIPPING_THRESHOLD)}`;
  }

  function renderItem(item) {
    const row = makeElement("article", "cart-item");
    row.dataset.cartItem = itemKey(item);

    const image = makeElement("img", "cart-item__image");
    image.src =
      typeof item.image === "string" && item.image
        ? item.image
        : "../../assets/images/Logo.png";
    image.alt = item.name ? `${item.name} product image` : "Product image";
    image.loading = "lazy";

    const details = makeElement("div", "cart-item__details");
    const name = makeElement(
      "h2",
      "cart-item__name",
      item.name || "Double Dot item"
    );
    const options = makeElement(
      "p",
      "cart-item__options",
      [item.color, item.size ? `Size ${item.size}` : ""]
        .filter(Boolean)
        .join(" · ")
    );

    details.append(name);
    if (options.textContent) details.append(options);

    const controls = makeElement("div", "cart-item__controls");
    controls.setAttribute("aria-label", "Item quantity");

    const decrease = makeElement("button", "cart-quantity__button", "−");
    decrease.type = "button";
    decrease.dataset.cartAction = "decrease";
    decrease.dataset.cartItem = itemKey(item);
    decrease.setAttribute("aria-label", `Decrease quantity of ${item.name}`);

    const quantity = makeElement(
      "span",
      "cart-quantity__value",
      String(item.qty)
    );
    quantity.setAttribute("aria-live", "polite");

    const increase = makeElement("button", "cart-quantity__button", "+");
    increase.type = "button";
    increase.dataset.cartAction = "increase";
    increase.dataset.cartItem = itemKey(item);
    increase.setAttribute("aria-label", `Increase quantity of ${item.name}`);

    controls.append(decrease, quantity, increase);

    const price = makeElement(
      "p",
      "cart-item__price",
      currency.format(item.price * item.qty)
    );

    const remove = makeElement("button", "cart-item__remove", "×");
    remove.type = "button";
    remove.dataset.cartAction = "remove";
    remove.dataset.cartItem = itemKey(item);
    remove.setAttribute("aria-label", `Remove ${item.name} from your bag`);

    const meta = makeElement("div", "cart-item__meta");
    meta.append(controls, price, remove);

    row.append(image, details, meta);
    return row;
  }

  function render() {
    const items = readCart();
    const subtotal = items.reduce(
      (total, item) => total + item.price * item.qty,
      0
    );
    let promoCode = "";
    try {
      promoCode = localStorage.getItem(PROMO_STORAGE_KEY) || "";
    } catch {
      promoCode = "";
    }
    const discount = promoCode === "DOUBLEDOT10" ? Math.round(subtotal * 0.1) : 0;
    const tax = Math.round((subtotal - discount) * 0.05);
    const grandTotal = subtotal - discount + tax;

    emptyState.hidden = items.length > 0;
    cartContent.replaceChildren();
    updateShipping(subtotal);

    if (!items.length) {
      cartContent.hidden = true;
      emitCartUpdate(items);
      return;
    }

    cartContent.hidden = false;

    const layout = makeElement("div", "cart-content__layout");
    const list = makeElement("div", "cart-items");
    list.setAttribute("aria-label", "Items in your shopping bag");

    items.forEach((item) => list.append(renderItem(item)));

    const summary = makeElement("aside", "cart-summary");
    summary.setAttribute("aria-labelledby", "cart-summary-title");

    const summaryTitle = makeElement(
      "h2",
      "cart-summary__title",
      "Order Summary"
    );
    summaryTitle.id = "cart-summary-title";

    const subtotalRow = makeElement("div", "cart-summary__row");
    subtotalRow.append(
      makeElement("span", "", "Subtotal"),
      makeElement("span", "", currency.format(subtotal))
    );

    const shippingRow = makeElement("div", "cart-summary__row");
    shippingRow.append(
      makeElement("span", "", "Shipping"),
      makeElement(
        "span",
        "",
        subtotal >= SHIPPING_THRESHOLD ? "Free" : "Calculated at checkout"
      )
    );

    const totalRow = makeElement("div", "cart-summary__total");
    totalRow.append(
      makeElement("span", "", "Grand Total"),
      makeElement("strong", "", currency.format(grandTotal))
    );

    const taxRow = makeElement("div", "cart-summary__row");
    taxRow.append(
      makeElement("span", "", "Estimated Taxes (GST 5%)"),
      makeElement("span", "", currency.format(tax))
    );

    const promo = makeElement("form", "cart-promo");
    promo.setAttribute("aria-label", "Apply a promo code");
    const promoLabel = makeElement("label", "cart-promo__label", "Have a promo code?");
    const promoControls = makeElement("div", "cart-promo__controls");
    const promoInput = makeElement("input", "cart-promo__input");
    promoInput.type = "text";
    promoInput.name = "promo-code";
    promoInput.placeholder = "Try DOUBLEDOT10";
    promoInput.autocomplete = "off";
    promoInput.value = promoCode ? "DOUBLEDOT10" : "";
    promoLabel.htmlFor = "cart-promo-code";
    promoInput.id = "cart-promo-code";
    const promoButton = makeElement("button", "cart-promo__button", promoCode ? "Remove" : "Apply");
    promoButton.type = "submit";
    promoControls.append(promoInput, promoButton);
    const promoMessage = makeElement("p", "cart-promo__message");
    promoMessage.setAttribute("aria-live", "polite");
    promo.append(promoLabel, promoControls, promoMessage);
    promo.addEventListener("submit", (event) => {
      event.preventDefault();
      const normalizedCode = promoInput.value.replace(/[\s-]/g, "").toUpperCase();
      try {
        if (promoCode) {
          localStorage.removeItem(PROMO_STORAGE_KEY);
          render();
          return;
        }
        if (normalizedCode !== "DOUBLEDOT10") {
          promoMessage.textContent = "Enter a valid promo code.";
          return;
        }
        localStorage.setItem(PROMO_STORAGE_KEY, "DOUBLEDOT10");
        render();
      } catch {
        promoMessage.textContent = "Could not apply this code in your browser.";
      }
    });

    const checkoutLink = makeElement(
      "a",
      "cart-summary__checkout",
      "Proceed to Secure Checkout"
    );
    checkoutLink.href = "checkout.html";

    const continueLink = makeElement(
      "a",
      "cart-summary__continue",
      "Continue Shopping"
    );
    continueLink.href = "../collections/all.html";

    const savedAddress = makeElement("div", "cart-saved-address");
    let profile = null;
    try {
      profile = JSON.parse(localStorage.getItem("dd_profile_preview") || "null");
    } catch {
      profile = null;
    }
    const addressTitle = makeElement("strong", "cart-saved-address__title", "Address");
    const addressCopy = makeElement("p", "cart-saved-address__copy");
    if (profile?.addressLine1) {
      addressCopy.textContent = [
        profile.addressLine1,
        profile.addressLine2,
        profile.locality,
        profile.city,
        profile.state,
        profile.pincode,
      ].filter(Boolean).join(", ");
    } else {
      addressCopy.textContent = "Add a delivery address for this order.";
    }
    const addressLink = makeElement("a", "cart-saved-address__link", profile?.addressLine1 ? "Change address" : "Add address");
    addressLink.href = "checkout.html";
    savedAddress.append(addressTitle, addressCopy, addressLink);

    summary.append(summaryTitle, subtotalRow, shippingRow, taxRow, promo);
    if (discount) {
      const discountRow = makeElement("div", "cart-summary__row cart-summary__row--discount");
      discountRow.append(
        makeElement("span", "", "Promo discount"),
        makeElement("span", "", `−${currency.format(discount)}`)
      );
      summary.append(discountRow);
    }
    summary.append(totalRow, checkoutLink, continueLink);
    list.append(savedAddress);
    layout.append(list, summary);
    cartContent.append(layout);
    const addAddressLink = makeElement("a", "cart-add-address", "Add Address");
    addAddressLink.href = "checkout.html";
    cartContent.append(addAddressLink);
    emitCartUpdate(items);
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-cart-action]");
    if (!button || !cartContent.contains(button)) return;

    const action = button.dataset.cartAction;
    const key = button.dataset.cartItem;
    const items = readCart();
    const index = items.findIndex((item) => itemKey(item) === key);

    if (index < 0) return;

    if (action === "increase") {
      items[index].qty += 1;
    } else if (action === "decrease") {
      items[index].qty = Math.max(1, items[index].qty - 1);
    } else if (action === "remove") {
      items.splice(index, 1);
    } else {
      return;
    }

    if (!saveCart(items)) return;
    render();
  });

  window.addEventListener("storage", (event) => {
    if (event.key === "dd_cart") render();
  });

  render();
})();
