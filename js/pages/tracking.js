(() => {
  const form = document.querySelector("[data-tracking-form]");
  const result = document.querySelector("[data-tracking-result]");
  const message = document.querySelector("[data-tracking-message]");
  const orderOutput = document.querySelector("[data-tracking-order]");

  if (!form || !result || !message || !orderOutput) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!form.reportValidity()) return;

    const formData = new FormData(form);
    const orderNumber = String(formData.get("orderNumber") || "").trim();

    if (!orderNumber) {
      message.textContent = "Enter an order or tracking number.";
      result.hidden = true;
      return;
    }

    orderOutput.textContent = orderNumber;
    message.textContent =
      "Preview shown below. Live shipment tracking is not connected.";
    result.hidden = false;
  });
})();