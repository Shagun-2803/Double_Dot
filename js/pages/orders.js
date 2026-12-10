(() => {
  "use strict";

  const page = document.querySelector("[data-page='orders']");
  if (!page) return;

  const orderCard = page.querySelector("[data-order-card]");
  const emptyState = page.querySelector("[data-orders-empty]");
  const status = page.querySelector("[data-orders-status]");
  const removeButton = page.querySelector("[data-order-remove]");
  const payButton = page.querySelector("[data-order-pay]");

  if (!orderCard || !emptyState || !status) return;

  removeButton?.addEventListener("click", () => {
    orderCard.hidden = true;
    emptyState.hidden = false;
    status.textContent = "Example order removed from this preview.";
  });

  payButton?.addEventListener("click", () => {
    status.textContent =
      "Payment is not connected in this frontend preview.";
  });
})();