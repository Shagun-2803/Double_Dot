(() => {
  "use strict";

  const page = document.querySelector(
    "#product-page[data-availability='sold-out']"
  );
  if (!page) return;

  const notifyButton = page.querySelector("[data-notify-me]");
  const actions = page.querySelector(".product-actions");
  if (!notifyButton || !actions) return;

  const productId =
    new URLSearchParams(window.location.search).get("product") || "retro-muse";

  const form = document.createElement("form");
  form.className = "product-notify-form";
  form.hidden = true;
  form.setAttribute("aria-label", "Restock notification signup");

  const label = document.createElement("label");
  label.className = "product-notify-form__label";
  label.htmlFor = "restock-email";
  label.textContent = "Email address";

  const input = document.createElement("input");
  input.className = "product-notify-form__input";
  input.id = "restock-email";
  input.name = "email";
  input.type = "email";
  input.autocomplete = "email";
  input.placeholder = "you@example.com";
  input.required = true;

  const submit = document.createElement("button");
  submit.className = "product-notify-form__submit";
  submit.type = "submit";
  submit.textContent = "Sign up";

  const status = document.createElement("p");
  status.className = "product-notify-form__status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  form.append(label, input, submit, status);
  actions.after(form);

  notifyButton.setAttribute("aria-expanded", "false");

  notifyButton.addEventListener("click", () => {
    form.hidden = !form.hidden;
    notifyButton.setAttribute("aria-expanded", String(!form.hidden));

    if (!form.hidden) input.focus();
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const email = input.value.trim().toLowerCase();
    if (!email) {
      input.focus();
      return;
    }

    let requests = [];

    try {
      requests = JSON.parse(
        localStorage.getItem("dd_restock_notifications") || "[]"
      );
      if (!Array.isArray(requests)) requests = [];
    } catch {
      requests = [];
    }

    const alreadySaved = requests.some(
      (request) =>
        request.productId === productId && request.email === email
    );

    if (!alreadySaved) {
      requests.push({
        productId,
        email,
        createdAt: new Date().toISOString(),
      });
    }

    try {
      localStorage.setItem(
        "dd_restock_notifications",
        JSON.stringify(requests)
      );
    } catch {
      status.textContent =
        "This browser could not save your request. Please try again.";
      return;
    }

    status.textContent = alreadySaved
      ? "This email is already saved on this device for this product."
      : "Your request is saved on this device. Email notifications are not connected yet.";
    form.reset();
  });
})();