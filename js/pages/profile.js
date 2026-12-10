(() => {
  "use strict";

  const form = document.querySelector("[data-profile-form]");
  const details = document.querySelector("[data-profile-details]");
  const message = document.querySelector("[data-profile-message]");

  if (!form || !details || !message) return;

  const storageKey = "dd_profile_preview";
  const editButton = document.querySelector("[data-profile-edit]");
  const cancelButton = document.querySelector("[data-profile-cancel]");

  const sampleProfile = {
    fullName: "Aarav Mehta",
    mobile: "9876543210",
    email: "aarav@example.com",
    gender: "prefer-not-to-say",
    addressLine1: "12 Sample Street",
    addressLine2: "Andheri West",
    locality: "Mumbai",
    pincode: "400001",
    city: "Mumbai",
    state: "Maharashtra",
    addressType: "Home",
    defaultAddress: true,
  };

  // Small local demo lookup; no external postal service is used.
  const samplePincodes = {
    "400001": { city: "Mumbai", state: "Maharashtra" },
    "110001": { city: "New Delhi", state: "Delhi" },
    "560001": { city: "Bengaluru", state: "Karnataka" },
  };

  const setValue = (name, value) => {
    const field = form.elements.namedItem(name);
    if (field && "value" in field) field.value = value ?? "";
  };

  function showProfile(profile) {
    [
      "fullName",
      "mobile",
      "email",
      "gender",
      "addressLine1",
      "addressLine2",
      "locality",
      "pincode",
      "city",
      "state",
    ].forEach((name) => setValue(name, profile[name]));

    const addressType = form.querySelector(
      `input[name="addressType"][value="${profile.addressType || "Home"}"]`,
    );

    if (addressType) addressType.checked = true;

    const defaultAddress = form.elements.namedItem("defaultAddress");
    if (defaultAddress) {
      defaultAddress.checked = Boolean(profile.defaultAddress);
    }
  }

  function formatMobile(value) {
    const digits = String(value || "").replace(/\D/g, "");

    if (digits.length === 10) {
      return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
    }

    if (digits.length === 12 && digits.startsWith("91")) {
      return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
    }

    return value || "";
  }

  function renderDetails(profile) {
    const name = details.querySelector("[data-profile-name]");
    const mobile = details.querySelector("[data-profile-mobile]");
    const email = details.querySelector("[data-profile-email]");
    const address = details.querySelector("[data-profile-address]");

    if (name) name.textContent = profile.fullName || "";
    if (mobile) mobile.textContent = formatMobile(profile.mobile);
    if (email) email.textContent = profile.email || "";

    if (address) {
      address.textContent = [
        profile.addressLine1,
        profile.addressLine2,
        profile.locality,
        profile.city,
        profile.state,
        profile.pincode,
        "India",
      ]
        .filter(Boolean)
        .join(", ");
    }
  }

  function showDetails() {
    form.hidden = true;
    details.hidden = false;
  }

  function showForm() {
    showProfile(profile);
    message.textContent = "";
    details.hidden = true;
    form.hidden = false;
    form.elements.namedItem("fullName")?.focus();
  }

  let profile = sampleProfile;

  try {
    const savedProfile = localStorage.getItem(storageKey);
    if (savedProfile) {
      profile = { ...sampleProfile, ...JSON.parse(savedProfile) };
    }
  } catch {
    message.textContent =
      "Showing sample details; saved details could not be read.";
  }

  showProfile(profile);
  renderDetails(profile);

  editButton?.addEventListener("click", showForm);

  cancelButton?.addEventListener("click", () => {
    message.textContent = "";
    showProfile(profile);
    showDetails();
  });

  const pincodeField = form.elements.namedItem("pincode");

  pincodeField?.addEventListener("input", () => {
    const match = samplePincodes[pincodeField.value.trim()];
    setValue("city", match?.city || "");
    setValue("state", match?.state || "");

    message.textContent = match
      ? "City and state filled from the local demo list."
      : "Demo lookup supports 400001, 110001, and 560001.";
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const nextProfile = Object.fromEntries(formData.entries());
    nextProfile.defaultAddress = form.elements.namedItem(
      "defaultAddress",
    ).checked;

    try {
      localStorage.setItem(storageKey, JSON.stringify(nextProfile));
      profile = nextProfile;
      renderDetails(profile);
      message.textContent = "";
      showDetails();
    } catch {
      message.textContent =
        "Could not save your details in this browser. Please try again.";
    }
  });
})();