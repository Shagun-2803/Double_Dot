(() => {
  "use strict";

  const form = document.querySelector("[data-checkout-address-form]");
  if (!form) return;

  const message = form.querySelector("[data-checkout-message]");
  const submitButton = document.querySelector("[data-checkout-submit]");
  const saveAddressButton = form.querySelector("[data-checkout-save-address]");
  const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });

  try {
    const cart = JSON.parse(localStorage.getItem("dd_cart") || "[]");
    const subtotal = Array.isArray(cart)
      ? cart.reduce((sum, item) => sum + (Number(item?.price) || 0) * (Number(item?.qty) || 1), 0)
      : 0;
    const discount = localStorage.getItem("dd_promo_applied") === "DOUBLEDOT10"
      ? Math.round(subtotal * 0.1)
      : 0;
    const total = subtotal - discount + Math.round((subtotal - discount) * 0.05);
    if (submitButton && total > 0) {
      submitButton.textContent = `Confirm and Pay ${currency.format(total)}`;
    }
  } catch {
    // Keep the standard button label when cart data is unavailable.
  }

  function readDraft() {
    try {
      return JSON.parse(sessionStorage.getItem("dd_checkout_draft") || "null");
    } catch {
      return null;
    }
  }

  const draft = readDraft();
  let savedProfile = {};
  try {
    savedProfile = JSON.parse(localStorage.getItem("dd_profile_preview") || "{}") || {};
  } catch {
    savedProfile = {};
  }
  const address = draft?.address || {
    name: savedProfile.fullName,
    email: savedProfile.email,
    phone: savedProfile.mobile,
    addressLine1: savedProfile.addressLine1,
    addressLine2: savedProfile.addressLine2,
    locality: savedProfile.locality,
    city: savedProfile.city,
    state: savedProfile.state,
    postalCode: savedProfile.pincode,
    type: savedProfile.addressType,
    defaultAddress: savedProfile.defaultAddress,
  };
  const fields = {
    name: address.name,
    email: address.email,
    phone: address.phone,
    "address-line1": address.addressLine1,
    "address-line2": address.addressLine2,
    locality: address.locality,
    city: address.city,
    state: address.state,
    "postal-code": address.postalCode,
  };
  Object.entries(fields).forEach(([name, value]) => {
    const field = form.elements.namedItem(name);
    if (field && typeof value === "string") field.value = value;
  });
  if (address.type) {
    const type = form.querySelector(`input[name="addressType"][value="${CSS.escape(address.type)}"]`);
    if (type) type.checked = true;
  }
  const defaultAddress = form.elements.namedItem("defaultAddress");
  if (defaultAddress) defaultAddress.checked = Boolean(address.defaultAddress);

  const pincodeLookup = {
    "400001": { city: "Mumbai", state: "Maharashtra" },
    "110001": { city: "New Delhi", state: "Delhi" },
    "560001": { city: "Bengaluru", state: "Karnataka" },
  };
  const pincodeField = form.elements.namedItem("postal-code");
  const cityField = form.elements.namedItem("city");
  const stateField = form.elements.namedItem("state");
  if (!pincodeLookup[pincodeField?.value?.trim()]) {
    if (cityField) cityField.readOnly = false;
    if (stateField) stateField.readOnly = false;
  }
  pincodeField?.addEventListener("input", () => {
    const match = pincodeLookup[pincodeField.value.trim()];
    if (cityField) {
      cityField.value = match?.city || "";
      cityField.readOnly = Boolean(match);
    }
    if (stateField) {
      stateField.value = match?.state || "";
      stateField.readOnly = Boolean(match);
    }
  });

  function getAddressData() {
    const values = Object.fromEntries(new FormData(form).entries());
    const defaultAddressChecked = Boolean(form.elements.namedItem("defaultAddress")?.checked);
    return {
      values,
      profile: {
        fullName: values.name,
        mobile: values.phone,
        email: values.email,
        addressLine1: values["address-line1"],
        addressLine2: values["address-line2"],
        locality: values.locality,
        pincode: values["postal-code"],
        city: values.city,
        state: values.state,
        addressType: values.addressType || "Home",
        defaultAddress: defaultAddressChecked,
      },
      address: {
        name: values.name,
        email: values.email,
        phone: values.phone,
        addressLine1: values["address-line1"],
        addressLine2: values["address-line2"],
        locality: values.locality,
        city: values.city,
        state: values.state,
        postalCode: values["postal-code"],
        country: "India",
        type: values.addressType || "Home",
        defaultAddress: defaultAddressChecked,
      },
    };
  }

  function saveAddressToProfile(profile) {
    try {
      savedProfile = { ...savedProfile, ...profile };
      localStorage.setItem("dd_profile_preview", JSON.stringify(savedProfile));
      return true;
    } catch {
      if (message) message.textContent = "Could not save this address in your browser.";
      return false;
    }
  }

  saveAddressButton?.addEventListener("click", () => {
    if (!form.reportValidity()) return;
    const { profile } = getAddressData();
    if (!saveAddressToProfile(profile)) return;
    if (message) message.textContent = "Address saved to your account.";
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      const cart = JSON.parse(localStorage.getItem("dd_cart") || "[]");
      if (!Array.isArray(cart) || !cart.length) {
        if (message) message.textContent = "Your bag is empty. Add an item before checkout.";
        return;
      }
    } catch {
      if (message) message.textContent = "Could not read your bag. Please return to the shopping bag.";
      return;
    }
    const { values, profile, address } = getAddressData();
    if (!saveAddressToProfile(profile)) return;
    const nextDraft = {
      ...draft,
      address,
      savedAt: new Date().toISOString(),
    };
    try {
      sessionStorage.setItem("dd_checkout_draft", JSON.stringify(nextDraft));
      window.location.assign("review.html");
    } catch {
      if (message) message.textContent = "Could not save your address in this browser session.";
    }
  });
})();
