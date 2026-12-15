(() => {
  "use strict";

  const page = document.querySelector("#product-page[data-page='product']");
  if (!page) return;

  const PRODUCT_API_BASE = "https://double-dot-api.onrender.com/api/products";
  const productDetail = page.querySelector(".product-detail");
  const recommendationSection = page.querySelector(".product-recommendations");
  const recommendationGrid = page.querySelector(
    ".product-recommendations__grid"
  );
  const loadState = page.querySelector("[data-product-load-state]");
  const loadMessage = page.querySelector("[data-product-load-message]");
  const retryButton = page.querySelector("[data-product-retry]");
  const collectionsLink = page.querySelector("[data-product-collections]");
  const requestedId = new URLSearchParams(window.location.search).get("product");

  const mainImage = page.querySelector("[data-product-main-image]");
  const thumbnailList = page.querySelector(".product-gallery__thumbnails");
  const imageStatus = page.querySelector("[data-product-image-status]");
  const colorList = page.querySelector(".product-color__options");
  const colorLabel = page.querySelector("[data-selected-color]");
  const addToBagButton = page.querySelector("[data-add-to-bag]");
  const wishlistButton = page.querySelector("[data-add-to-wishlist]");
  const buyNowButton = page.querySelector("[data-buy-now]");
  const quantityValue = page.querySelector("[data-quantity-value]");
  const sizeGuide = page.querySelector("[data-size-guide]");
  const sizeGuideButton = page.querySelector("[data-size-guide-open]");
  const title = page.querySelector(".product-info__title");
  const eyebrow = page.querySelector(".product-info__eyebrow");
  const currentPrice = page.querySelector(".product-price__current");
  const originalPrice = page.querySelector(".product-price__original");
  const discount = page.querySelector(".product-price__discount");
  const breadcrumb = page.querySelector(".product-breadcrumb");
  const description = page.querySelector(".product-info__description[data-product-description]");
  const modelNotes = page.querySelector("[data-product-model-notes]");
  const sizeOptions = page.querySelector(".product-sizes__options");
  const accordionParagraphs = [
    ...page.querySelectorAll(".product-accordion p"),
  ];

  const actionStatus = document.createElement("p");
  actionStatus.className = "visually-hidden";
  actionStatus.setAttribute("role", "status");
  actionStatus.setAttribute("aria-live", "polite");
  page.querySelector(".product-actions")?.after(actionStatus);

  let product = null;
  let selectedSize = "";
  let selectedColor = "";
  let quantity = 1;
  let colorButtons = [];
  let sizeButtons = [];
  let loadAttempt = 0;

  const money = (amount) => `₹${Number(amount).toLocaleString("en-IN")}`;
  const capitalize = (value) =>
    value.charAt(0).toUpperCase() + value.slice(1);
  const imageUrl = (filename) =>
    new URL(`../../assets/images/${filename}`, import.meta.url).href;

  function readStorage(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value ?? fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function savedProductIds() {
    const saved = readStorage("dd_wishlist", []);
    if (!Array.isArray(saved)) return [];

    return saved.map((item) =>
      typeof item === "string" ? item : item?.id || item?.productId || ""
    );
  }

  function isObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function normalizeProduct(rawProduct, expectedId = null) {
    if (
      !isObject(rawProduct) ||
      typeof rawProduct.id !== "string" ||
      !rawProduct.id.trim() ||
      typeof rawProduct.name !== "string" ||
      !rawProduct.name.trim() ||
      (expectedId && rawProduct.id !== expectedId)
    ) {
      throw new Error("The product API returned an invalid product.");
    }

    for (const field of ["images", "colors", "sizes", "unconfirmedFields"]) {
      const value = rawProduct[field];
      if (value != null && !Array.isArray(value)) {
        throw new Error("The product API returned an invalid product.");
      }
    }

    if (
      rawProduct.audience != null &&
      typeof rawProduct.audience !== "string" &&
      !Array.isArray(rawProduct.audience)
    ) {
      throw new Error("The product API returned an invalid product.");
    }

    if (
      Array.isArray(rawProduct.audience) &&
      rawProduct.audience.some((audience) => typeof audience !== "string")
    ) {
      throw new Error("The product API returned an invalid product.");
    }

    for (const field of ["price", "originalPrice"]) {
      if (
        rawProduct[field] != null &&
        (typeof rawProduct[field] !== "number" ||
          !Number.isFinite(rawProduct[field]))
      ) {
        throw new Error("The product API returned an invalid product.");
      }
    }

    const unconfirmedFields = Array.isArray(rawProduct.unconfirmedFields)
      ? rawProduct.unconfirmedFields.filter(
          (field) => typeof field === "string"
        )
      : [];
    const unconfirmed = new Set(unconfirmedFields);
    const images = (Array.isArray(rawProduct.images) ? rawProduct.images : [])
      .filter((filename) => typeof filename === "string" && filename.trim());
    const colors = (Array.isArray(rawProduct.colors) ? rawProduct.colors : [])
      .filter(
        (color) =>
          isObject(color) &&
          typeof color.name === "string" &&
          color.name.trim() &&
          typeof color.value === "string" &&
          color.value.trim() &&
          (color.image == null || typeof color.image === "string")
      );
    const sizes =
      !unconfirmed.has("sizes") && Array.isArray(rawProduct.sizes)
        ? rawProduct.sizes.filter(
            (size) => typeof size === "string" && size.trim()
          )
        : [];
    const audienceValues = Array.isArray(rawProduct.audience)
      ? rawProduct.audience.filter((audience) => audience.trim())
      : typeof rawProduct.audience === "string" && rawProduct.audience.trim()
        ? [rawProduct.audience]
        : [];
    const priceConfirmed =
      !unconfirmed.has("price") && typeof rawProduct.price === "number";
    const originalPriceConfirmed =
      !unconfirmed.has("originalPrice") &&
      typeof rawProduct.originalPrice === "number";
    const colorsConfirmed =
      !unconfirmed.has("colors") && Array.isArray(rawProduct.colors);
    const sizesConfirmed =
      !unconfirmed.has("sizes") && Array.isArray(rawProduct.sizes);
    const themeConfirmed =
      !unconfirmed.has("theme") && typeof rawProduct.theme === "string";
    const fitConfirmed =
      !unconfirmed.has("fit") && typeof rawProduct.fit === "string";

    let computedDiscount = null;
    if (
      priceConfirmed &&
      originalPriceConfirmed &&
      rawProduct.originalPrice > rawProduct.price &&
      rawProduct.originalPrice > 0
    ) {
      computedDiscount = `${Math.round(
        ((rawProduct.originalPrice - rawProduct.price) /
          rawProduct.originalPrice) *
          100
      )}% Discount`;
    }

    return {
      id: rawProduct.id,
      name: rawProduct.name,
      images,
      image: images[0] || null,
      gallery: images,
      theme: themeConfirmed ? rawProduct.theme : null,
      fit: fitConfirmed ? rawProduct.fit : null,
      audience: unconfirmed.has("audience") ? null : rawProduct.audience ?? null,
      audienceValues: unconfirmed.has("audience") ? [] : audienceValues,
      price: priceConfirmed ? rawProduct.price : null,
      originalPrice: originalPriceConfirmed ? rawProduct.originalPrice : null,
      discount: computedDiscount,
      priceConfirmed,
      originalPriceConfirmed,
      colors,
      colorsConfirmed,
      sizes,
      sizesConfirmed,
      description:
        !unconfirmed.has("description") &&
        typeof rawProduct.description === "string"
          ? rawProduct.description
          : null,
      fabric:
        !unconfirmed.has("fabric") && typeof rawProduct.fabric === "string"
          ? rawProduct.fabric
          : null,
      care:
        !unconfirmed.has("care") && typeof rawProduct.care === "string"
          ? rawProduct.care
          : null,
      modelNotes:
        !unconfirmed.has("modelNotes") &&
        typeof rawProduct.modelNotes === "string"
          ? rawProduct.modelNotes
          : null,
      unconfirmedFields,
    };
  }

  function fieldLabel(value, confirmed, pendingText) {
    return confirmed && value ? capitalize(value) : pendingText;
  }

  function setMainImage(filename, altText) {
    if (!mainImage) return;

    if (!filename) {
      mainImage.removeAttribute("src");
      mainImage.alt = "";
      mainImage.hidden = true;
      if (imageStatus) {
        imageStatus.hidden = false;
        imageStatus.textContent = "Product images are unavailable.";
      }
      return;
    }

    mainImage.hidden = false;
    mainImage.src = imageUrl(filename);
    mainImage.alt = altText;
    mainImage.onerror = () => {
      mainImage.removeAttribute("src");
      mainImage.hidden = true;
      if (imageStatus) {
        imageStatus.hidden = false;
        imageStatus.textContent = "This product image could not be loaded.";
      }
    };
    if (imageStatus) imageStatus.hidden = true;
  }

  function renderGallery() {
    const galleryImages = product.gallery;
    setMainImage(
      galleryImages[0],
      galleryImages[0] ? product.name : ""
    );

    if (!thumbnailList) return;
    thumbnailList.replaceChildren();
    thumbnailList.hidden = galleryImages.length === 0;

    galleryImages.forEach((filename, index) => {
      const button = document.createElement("button");
      button.className = `product-gallery__thumbnail${
        index === 0 ? " is-active" : ""
      }`;
      button.type = "button";
      button.setAttribute("aria-label", `View product image ${index + 1}`);
      button.setAttribute("aria-pressed", String(index === 0));
      button.dataset.productImage = imageUrl(filename);

      const image = document.createElement("img");
      image.src = imageUrl(filename);
      image.alt = "";
      image.onerror = () => {
        button.hidden = true;
      };
      button.append(image);

      button.addEventListener("click", () => {
        setMainImage(filename, `${product.name} product view`);
        thumbnailList
          .querySelectorAll(".product-gallery__thumbnail")
          .forEach((thumbnail) => {
            const isActive = thumbnail === button;
            thumbnail.classList.toggle("is-active", isActive);
            thumbnail.setAttribute("aria-pressed", String(isActive));
          });
      });

      thumbnailList.append(button);
    });
  }

  function updatePurchaseControls() {
    const sizesAvailable = product?.sizesConfirmed && product.sizes.length > 0;
    const colorInformationAvailable = product?.colorsConfirmed;
    const colorSelected = product?.colors.length === 0 || Boolean(selectedColor);
    const canPurchase = Boolean(
      product?.priceConfirmed &&
        sizesAvailable &&
        colorInformationAvailable &&
        colorSelected
    );

    if (addToBagButton) addToBagButton.disabled = !canPurchase;
    if (buyNowButton) buyNowButton.disabled = !canPurchase;
  }

  function renderSizes() {
    if (!sizeOptions) return;
    sizeOptions.replaceChildren();
    sizeButtons = [];
    selectedSize = "";

    if (!product.sizesConfirmed) {
      const pending = document.createElement("p");
      pending.className = "product-info__size-note";
      pending.textContent = "Size range requires confirmation.";
      sizeOptions.append(pending);
      if (sizeGuideButton) {
        sizeGuideButton.disabled = true;
        sizeGuideButton.textContent = "Size guide requires confirmation";
      }
      return;
    }

    if (product.sizes.length === 0) {
      const unavailable = document.createElement("p");
      unavailable.className = "product-info__size-note";
      unavailable.textContent = "No sizes are currently listed.";
      sizeOptions.append(unavailable);
      if (sizeGuideButton) {
        sizeGuideButton.disabled = true;
        sizeGuideButton.textContent = "Size guide unavailable";
      }
      return;
    }

    if (sizeGuideButton) {
      sizeGuideButton.disabled = false;
      sizeGuideButton.textContent = "Size Guide";
    }

    product.sizes.forEach((size) => {
      const button = document.createElement("button");
      button.className = "product-size";
      button.type = "button";
      button.dataset.size = size;
      button.setAttribute("aria-pressed", "false");
      button.textContent = size;
      button.addEventListener("click", () => {
        selectedSize = size;
        sizeButtons.forEach((sizeButton) => {
          const isActive = sizeButton === button;
          sizeButton.classList.toggle("is-active", isActive);
          sizeButton.setAttribute("aria-pressed", String(isActive));
        });
        updatePurchaseControls();
      });
      sizeButtons.push(button);
      sizeOptions.append(button);
    });
  }

  function renderColors() {
    if (!colorList) return;
    colorList.replaceChildren();
    colorButtons = [];
    selectedColor = "";

    if (!product.colorsConfirmed) {
      if (colorLabel) colorLabel.textContent = "Colours require confirmation";
      return;
    }

    if (product.colors.length === 0) {
      if (colorLabel) colorLabel.textContent = "No colour variants listed";
      return;
    }

    product.colors.forEach((color, index) => {
      const button = document.createElement("button");
      button.className = `product-color__swatch${index === 0 ? " is-active" : ""}`;
      button.type = "button";
      button.dataset.colorName = color.name;
      button.dataset.colorValue = color.value;
      button.style.setProperty("--swatch-color", color.value);
      button.setAttribute("aria-label", color.name);
      button.setAttribute("aria-pressed", String(index === 0));
      button.addEventListener("click", () => {
        selectedColor = color.name;
        if (colorLabel) colorLabel.textContent = selectedColor;
        colorButtons.forEach((swatch) => {
          const isActive = swatch === button;
          swatch.classList.toggle("is-active", isActive);
          swatch.setAttribute("aria-pressed", String(isActive));
        });
        if (color.image) {
          setMainImage(color.image, `${product.name} in ${selectedColor}`);
        } else if (mainImage) {
          mainImage.alt = `${product.name} in ${selectedColor}`;
        }
        updatePurchaseControls();
      });
      colorButtons.push(button);
      colorList.append(button);
    });

    selectedColor = product.colors[0].name;
    if (colorLabel) colorLabel.textContent = selectedColor;
    updatePurchaseControls();
  }

  function audienceBreadcrumb() {
    const audienceLink = breadcrumb?.querySelectorAll("a")[1];
    if (!audienceLink) return;

    const audiences = product.audienceValues;
    if (audiences.length === 0) {
      audienceLink.textContent = "Audience requires confirmation";
      audienceLink.removeAttribute("href");
      return;
    }

    audienceLink.textContent = audiences.length > 1
      ? audiences.map(capitalize).join(" & ")
      : capitalize(audiences[0]);
    audienceLink.href = audiences.length > 1
      ? "../collections/all.html"
      : `../collections/all.html?audience=${encodeURIComponent(audiences[0])}`;
  }

  function renderProduct() {
    if (title) title.textContent = product.name;
    document.title = `${product.name} | Double Dot`;

    if (eyebrow) {
      const theme = fieldLabel(product.theme, Boolean(product.theme), "Theme pending confirmation");
      const fit = fieldLabel(product.fit, Boolean(product.fit), "Fit pending confirmation");
      eyebrow.textContent = `${theme} · ${fit}`;
    }

    if (currentPrice) {
      currentPrice.textContent = product.priceConfirmed
        ? money(product.price)
        : "Price requires confirmation";
    }

    if (originalPrice) {
      if (!product.originalPriceConfirmed) {
        originalPrice.hidden = true;
        originalPrice.textContent = "";
      } else {
        originalPrice.hidden = false;
        originalPrice.textContent = money(product.originalPrice);
      }
    }

    if (discount) {
      if (!product.discount) {
        discount.hidden = true;
        discount.textContent = "";
      } else {
        discount.hidden = false;
        discount.textContent = product.discount;
      }
    }

    audienceBreadcrumb();
    const currentCrumb = breadcrumb?.querySelector("[aria-current='page']");
    if (currentCrumb) currentCrumb.textContent = product.name;

    if (description) {
      description.textContent = product.description ||
        "Product description requires confirmation.";
    }
    if (modelNotes) {
      modelNotes.textContent = product.modelNotes ||
        "Model notes require confirmation.";
    }
    if (accordionParagraphs[0]) {
      accordionParagraphs[0].textContent = product.fabric ||
        "Fabric and composition require confirmation.";
    }
    if (accordionParagraphs[1]) {
      accordionParagraphs[1].textContent = product.care ||
        "Garment care details require confirmation.";
    }

    renderGallery();
    renderColors();
    renderSizes();
    if (productDetail) {
      productDetail.hidden = false;
      productDetail.style.display = "";
    }
    page.setAttribute("aria-busy", "false");
    updateWishlistButton();
    updatePurchaseControls();
  }

  function renderRecommendations(rawProducts) {
    if (!recommendationGrid || !recommendationSection) return;

    const cards = [...recommendationGrid.querySelectorAll(".product-card")];
    const recommendations = rawProducts
      .filter((item) => isObject(item) && item.id !== product.id)
      .filter((item) => typeof item.id === "string" && typeof item.name === "string")
      .slice(0, cards.length);

    cards.forEach((card, index) => {
      const recommendation = recommendations[index];
      if (!recommendation) {
        card.hidden = true;
        card.style.display = "none";
        return;
      }

      card.hidden = false;
      card.style.display = "";
      card.href = `./products.html?product=${encodeURIComponent(recommendation.id)}`;

      const image = card.querySelector("img");
      const theme = card.querySelector(".product-card__theme");
      const name = card.querySelector(".product-card__name");
      const price = card.querySelector(".product-card__price");
      const filename = Array.isArray(recommendation.images)
        ? recommendation.images.find((value) => typeof value === "string" && value.trim())
        : null;
      const pending = Array.isArray(recommendation.unconfirmedFields)
        ? recommendation.unconfirmedFields
        : [];

      if (image) {
        if (filename) {
          image.src = imageUrl(filename);
          image.alt = recommendation.name;
          image.hidden = false;
          image.onerror = () => {
            image.removeAttribute("src");
            image.alt = "";
            image.hidden = true;
          };
        } else {
          image.removeAttribute("src");
          image.alt = "";
          image.hidden = true;
        }
      }
      if (theme) {
        theme.textContent =
          !pending.includes("theme") && typeof recommendation.theme === "string"
            ? capitalize(recommendation.theme)
            : "Theme pending confirmation";
      }
      if (name) name.textContent = recommendation.name;
      if (price) {
        price.textContent =
          !pending.includes("price") &&
          typeof recommendation.price === "number" &&
          Number.isFinite(recommendation.price)
            ? money(recommendation.price)
            : "Price requires confirmation";
      }
    });

    recommendationSection.hidden = recommendations.length === 0;
    recommendationSection.style.display = recommendations.length === 0 ? "none" : "";
  }

  async function loadRecommendations(currentAttempt) {
    if (!recommendationSection || !recommendationGrid) return;

    try {
      const response = await fetch(PRODUCT_API_BASE, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("Recommendations could not be loaded.");
      const rawProducts = await response.json();
      if (!Array.isArray(rawProducts)) {
        throw new Error("The recommendation API returned invalid data.");
      }
      if (currentAttempt !== loadAttempt) return;
      renderRecommendations(rawProducts);
    } catch {
      if (currentAttempt !== loadAttempt) return;
      recommendationSection.hidden = true;
      recommendationSection.style.display = "none";
    }
  }

  function setLoadState(message, { retry = false, showCollections = false } = {}) {
    if (loadState) loadState.hidden = false;
    if (loadMessage) loadMessage.textContent = message;
    if (retryButton) retryButton.hidden = !retry;
    if (collectionsLink) collectionsLink.hidden = !showCollections;
    if (productDetail) {
      productDetail.hidden = true;
      productDetail.style.display = "none";
    }
    if (recommendationSection) {
      recommendationSection.hidden = true;
      recommendationSection.style.display = "none";
    }
    page.setAttribute("aria-busy", "false");
  }

  async function loadProduct() {
    const currentAttempt = ++loadAttempt;

    if (!requestedId) {
      setLoadState("No product was selected. Choose a product from the collections.", {
        showCollections: true,
      });
      return;
    }

    if (retryButton) retryButton.disabled = true;
    if (loadState) loadState.hidden = false;
    if (loadMessage) loadMessage.textContent = "Loading product details…";
    if (retryButton) retryButton.hidden = true;
    if (collectionsLink) collectionsLink.hidden = true;
    if (productDetail) {
      productDetail.hidden = true;
      productDetail.style.display = "none";
    }
    if (recommendationSection) {
      recommendationSection.hidden = true;
      recommendationSection.style.display = "none";
    }
    page.setAttribute("aria-busy", "true");

    try {
      const response = await fetch(
        `${PRODUCT_API_BASE}/${encodeURIComponent(requestedId)}`,
        { headers: { Accept: "application/json" } }
      );

      if (response.status === 404) {
        setLoadState("Product not found. It may have been removed from the catalog.", {
          showCollections: true,
        });
        return;
      }
      if (!response.ok) {
        throw new Error(`Product request failed with status ${response.status}.`);
      }

      const rawProduct = await response.json();
      product = normalizeProduct(rawProduct, requestedId);
      renderProduct();
      if (loadState) loadState.hidden = true;
      void loadRecommendations(currentAttempt);
    } catch {
      if (currentAttempt !== loadAttempt) return;
      setLoadState(
        "We couldn't load this product. Check your connection and try again.",
        { retry: true }
      );
    } finally {
      if (currentAttempt === loadAttempt && retryButton) {
        retryButton.disabled = false;
      }
    }
  }

  function updateWishlistButton() {
    if (!wishlistButton || !product) return;

    const isSaved = savedProductIds().includes(product.id);
    wishlistButton.setAttribute("aria-pressed", String(isSaved));
    wishlistButton.setAttribute(
      "aria-label",
      `${isSaved ? "Remove" : "Add"} ${product.name} ${
        isSaved ? "from" : "to"
      } wishlist`
    );
    wishlistButton.textContent = isSaved ? "♥" : "♡";
  }

  function addSelectedToBag({ openCart = true } = {}) {
    if (!product) return false;
    updatePurchaseControls();
    if (addToBagButton?.disabled || buyNowButton?.disabled) {
      actionStatus.textContent =
        "Price, available sizes, or required colour information is not confirmed yet.";
      return false;
    }

    if (!selectedSize) {
      actionStatus.textContent =
        "Please select a size before adding this item to your bag.";
      page.querySelector(".product-sizes")?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      return false;
    }

    const items = readStorage("dd_cart", []);
    if (!Array.isArray(items)) {
      actionStatus.textContent = "Could not update your shopping bag.";
      return false;
    }

    const image = product.image ? imageUrl(product.image) : "";
    const existingItem = items.find(
      (item) =>
        item.productId === product.id &&
        item.size === selectedSize &&
        item.color === selectedColor
    );

    if (existingItem) {
      existingItem.qty = (Number(existingItem.qty) || 0) + quantity;
      existingItem.name = product.name;
      existingItem.image = image;
      existingItem.price = product.price;
    } else {
      items.push({
        productId: product.id,
        name: product.name,
        image,
        size: selectedSize,
        color: selectedColor,
        price: product.price,
        qty: quantity,
      });
    }

    if (!writeStorage("dd_cart", items)) {
      actionStatus.textContent = "Could not update your shopping bag.";
      return false;
    }

    const count = items.reduce(
      (total, item) => total + (Number(item.qty) || 0),
      0
    );
    window.dispatchEvent(
      new CustomEvent("site:cart:updated", {
        detail: { items, count },
      })
    );

    if (openCart) {
      window.dispatchEvent(
        new CustomEvent("site:cart:open", { cancelable: true })
      );
    }

    actionStatus.textContent = `${quantity} × ${product.name}, size ${selectedSize}, added to your shopping bag.`;
    return true;
  }

  retryButton?.addEventListener("click", loadProduct);
  addToBagButton?.addEventListener("click", () => addSelectedToBag());
  buyNowButton?.addEventListener("click", () => {
    if (addSelectedToBag({ openCart: false })) {
      window.location.assign("../checkout/checkout.html");
    }
  });

  page.querySelector("[data-quantity-decrease]")?.addEventListener("click", () => {
    quantity = Math.max(1, quantity - 1);
    if (quantityValue) quantityValue.textContent = String(quantity);
  });
  page.querySelector("[data-quantity-increase]")?.addEventListener("click", () => {
    quantity = Math.min(10, quantity + 1);
    if (quantityValue) quantityValue.textContent = String(quantity);
  });
  sizeGuideButton?.addEventListener("click", () => {
    if (!sizeGuideButton.disabled) sizeGuide?.showModal();
  });
  sizeGuide?.addEventListener("click", (event) => {
    if (event.target === sizeGuide) sizeGuide.close();
  });

  wishlistButton?.addEventListener("click", () => {
    if (!product) return;
    const savedIds = savedProductIds();
    const isSaved = savedIds.includes(product.id);
    const nextSavedIds = isSaved
      ? savedIds.filter((id) => id !== product.id)
      : [...savedIds, product.id];

    if (!writeStorage("dd_wishlist", nextSavedIds)) {
      actionStatus.textContent = "Could not update your wishlist.";
      return;
    }

    window.dispatchEvent(
      new CustomEvent("site:wishlist:updated", {
        detail: { productIds: nextSavedIds },
      })
    );
    actionStatus.textContent = isSaved
      ? `${product.name} removed from your wishlist.`
      : `${product.name} added to your wishlist.`;
    updateWishlistButton();
  });

  loadProduct();
})();
