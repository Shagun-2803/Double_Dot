const PRODUCTS_API_URL = "https://double-dot-api.onrender.com/api/products";

const COLLECTION_IMAGE_OVERRIDES = {
  "retro-muse": "graphic-theme_4-3-2176.png",
  "everyday-cap-sleeve": "typo_5-2-1473.png",
  "relaxed-cotton-linen": "overshirt.png",
  "everyday-overshirt": "overshirt.png",
  "straight-fit-trousers": "trousers.png",
  "brain-blossom-heavyweight-drape": "theme-minimalism.jpg",
  "vintage-phone-whimsy": "node-77.png",
  "dotted-geometry": "tattoo_4-1-1372.png",
  "studio-pleated-typography": "typo_5-2-2214.png",
  "studio-pleated-retro": "minimalism_11-3-115.png",
  "studio-pleated-typography-2": "typo_7-2-2515.png",
  "women-retro-muse": "rectangle-62-3363.png",
  "women-everyday-top": "top.png",
  "women-relaxed-shirt": "shirt.png",
  "women-graphic-tee": "graphic-theme_4-3-1862.png",
  "women-tattoo-tee": "tattoo_4-1-1353.png",
  "women-typography-tee": "typo_5-2-1454.png",
  "women-retro-tee": "retro-theme_15-11-419.png",
  "women-typography-tee-2": "typo_7-2-1492.png",
};

function normalizeProduct(product) {
  const unconfirmedFields = Array.isArray(product.unconfirmedFields)
    ? product.unconfirmedFields
    : [];
  const unconfirmed = new Set(unconfirmedFields);
  const apiImages = Array.isArray(product.images) ? product.images : [];
  const colors = Array.isArray(product.colors)
    ? product.colors.filter(
        (color) =>
          color &&
          typeof color === "object" &&
          !Array.isArray(color) &&
          typeof color.name === "string" &&
          color.name.trim() &&
          typeof color.value === "string" &&
          color.value.trim() &&
          (color.image == null || typeof color.image === "string")
      )
    : [];
  const sizes =
    !unconfirmed.has("sizes") && Array.isArray(product.sizes)
      ? product.sizes.filter(
          (size) => typeof size === "string" && size.trim()
        )
      : [];

  return {
    id: product.id,
    name: product.name,
    image:
      COLLECTION_IMAGE_OVERRIDES[product.id] ??
      apiImages.find((filename) => typeof filename === "string") ??
      null,
    theme: unconfirmed.has("theme") ? null : product.theme ?? null,
    fit: unconfirmed.has("fit") ? null : product.fit ?? null,
    audience: unconfirmed.has("audience")
      ? null
      : product.audience ?? null,
    price: unconfirmed.has("price") ? null : product.price ?? null,
    originalPrice: unconfirmed.has("originalPrice")
      ? null
      : product.originalPrice ?? null,
    colors: unconfirmed.has("colors") ? [] : colors,
    sizes,
    unconfirmedFields,
  };
}

function productMatchesAudience(product, audience) {
  return Array.isArray(product.audience)
    ? product.audience.includes(audience)
    : product.audience === audience;
}

const imageUrl = (filename) =>
  new URL(`../../assets/images/${filename}`, import.meta.url).href;

const money = (amount) => `₹${Number(amount).toLocaleString("en-IN")}`;

const readStorage = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
};

const writeStorage = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

function initializeCollectionPage(page, products, readFiltersFromUrl = false) {
  const grid = page.querySelector("[data-collection-grid]");
  const status = page.querySelector("[data-collection-status]");
  const filterButtons = [...page.querySelectorAll("[data-filter-group]")];
  const selectedColorByProduct = new Map();

  if (!grid) return;

  const activeFilters = {
    audience: "all",
    fit: "all",
    theme: "all",
  };

  function updateCollectionHeading() {
    const eyebrow = page.querySelector(".collection-hero__eyebrow");
    const title = page.querySelector(".collection-hero__title");

    const themeNames = {
      graphic: "Graphic",
      minimalism: "Minimalism",
      retro: "Retro",
      tattoo: "Tattoo",
      typography: "Typography",
    };

    const audienceNames = {
      men: {
        eyebrow: "For Him",
        title: "Men’s Wardrobe",
      },
      women: {
        eyebrow: "For Her",
        title: "Women’s Wardrobe",
      },
    };

    if (activeFilters.theme !== "all") {
      const themeName = themeNames[activeFilters.theme];

      if (eyebrow) {
        eyebrow.textContent =
          activeFilters.audience === "all"
            ? "For Her & Him"
            : audienceNames[activeFilters.audience]?.eyebrow || "Explore";
      }

      if (title && themeName) title.textContent = themeName;
      if (themeName) document.title = `${themeName} | Double Dot`;
      return;
    }

    if (activeFilters.audience !== "all") {
      const audience = audienceNames[activeFilters.audience];

      if (eyebrow && audience) eyebrow.textContent = audience.eyebrow;
      if (title && audience) title.textContent = audience.title;
      if (audience) document.title = `${audience.title} | Double Dot`;
      return;
    }

    if (eyebrow) eyebrow.textContent = "Explore Double Dot";
    if (title) title.textContent = "All Collections";
    document.title = "Collections | Double Dot";
  }

  if (readFiltersFromUrl) {
    const params = new URLSearchParams(window.location.search);

    for (const group of Object.keys(activeFilters)) {
      const value = params.get(group);
      if (value) activeFilters[group] = value;
    }
  }

  updateCollectionHeading();

  filterButtons.forEach((button) => {
    const isActive =
      button.dataset.filterValue === activeFilters[button.dataset.filterGroup];

    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });

  function savedProductIds() {
    const saved = readStorage("dd_wishlist", []);
    if (!Array.isArray(saved)) return [];

    return saved.map((item) =>
      typeof item === "string" ? item : item?.id || item?.productId || ""
    );
  }

  function getSelectedColor(product) {
    const selectedName = selectedColorByProduct.get(product.id);

    return (
      product.colors.find((color) => color.name === selectedName) ||
      product.colors[0] ||
      null
    );
  }

  function productHasUnconfirmedField(product, field) {
    return product.unconfirmedFields.includes(field);
  }

  function productCard(product, savedIds) {
    const isSaved = savedIds.includes(product.id);
    const selectedColor = getSelectedColor(product);

    const priceIsConfirmed =
      typeof product.price === "number" &&
      Number.isFinite(product.price) &&
      !productHasUnconfirmedField(product, "price");

    const colorsAreConfirmed =
      product.colors.length > 0 &&
      !productHasUnconfirmedField(product, "colors");

    const sizesAreConfirmed =
      product.sizes.length > 0 &&
      !productHasUnconfirmedField(product, "sizes");

    const canQuickAdd =
      priceIsConfirmed && colorsAreConfirmed && sizesAreConfirmed;

    const currentPrice = priceIsConfirmed
      ? money(product.price)
      : "Price pending confirmation";

    const originalPriceIsConfirmed =
      typeof product.originalPrice === "number" &&
      Number.isFinite(product.originalPrice) &&
      !productHasUnconfirmedField(product, "originalPrice");

    const originalPrice =
      originalPriceIsConfirmed && priceIsConfirmed
        ? `<del>${money(product.originalPrice)}</del>`
        : "";

    const discount =
      originalPriceIsConfirmed &&
      priceIsConfirmed &&
      product.originalPrice > product.price
        ? `<small>${Math.round(
            ((product.originalPrice - product.price) / product.originalPrice) *
              100
          )}% Discount</small>`
        : "";

    const themeIsConfirmed =
      product.theme != null && !productHasUnconfirmedField(product, "theme");

    const themeLabel = themeIsConfirmed
      ? product.theme
      : "Theme pending confirmation";

    const swatches = product.colors.length
      ? `
        <div
          class="collection-product-card__swatches"
          role="group"
          aria-label="Choose a color for ${product.name}"
        >
          ${product.colors
            .map(
              (color) => `
                <button
                  type="button"
                  class="collection-product-card__swatch"
                  data-color-select="${product.id}"
                  data-color-name="${color.name}"
                  aria-label="${color.name}"
                  aria-pressed="${color.name === selectedColor?.name}"
                  title="${color.name}"
                  style="background-color: ${color.value}"
                ></button>
              `
            )
            .join("")}
        </div>
      `
      : "";

    const imageFilename = selectedColor?.image || product.image;
    const imageSource = imageFilename ? imageUrl(imageFilename) : "";

    return `
      <article
        class="collection-product-card"
        data-product-id="${product.id}"
        data-fit="${product.fit ?? ""}"
        data-theme="${product.theme ?? ""}"
        tabindex="0"
        aria-label="${product.name}. Press Enter to open product details."
      >
        <div class="collection-product-card__image-wrap">
          <img
            class="collection-product-card__image"
            data-product-image="${product.id}"
            ${imageSource ? `src="${imageSource}"` : ""}
            alt="${selectedColor ? `${selectedColor.name} ` : ""}${product.name}"
            loading="lazy"
          >
          <button
            class="collection-product-card__favorite"
            type="button"
            data-wishlist-toggle="${product.id}"
            aria-label="${isSaved ? "Remove" : "Add"} ${product.name} ${isSaved ? "from" : "to"} wishlist"
            aria-pressed="${isSaved}"
          >${isSaved ? "♥" : "♡"}</button>
        </div>

        <div class="collection-product-card__details">
          <p class="collection-product-card__theme">${themeLabel}</p>
          <h2 class="collection-product-card__name">
            <a href="../products/products.html?product=${encodeURIComponent(
              product.id
            )}">${product.name}</a>
          </h2>

          <div class="collection-product-card__footer">
            <p class="collection-product-card__price">
              <strong>${currentPrice}</strong>
              ${originalPrice}
              ${discount}
            </p>
            ${swatches}
          </div>

          <button
            class="collection-product-card__quick-add"
            type="button"
            data-quick-add="${product.id}"
            ${canQuickAdd ? "" : "disabled aria-disabled=\"true\""}
          >Quick Add</button>
        </div>
      </article>
    `;
  }

  function renderProducts() {
    const visibleProducts = products.filter((product) => {
      const matchesAudience =
        activeFilters.audience === "all" ||
        productMatchesAudience(product, activeFilters.audience);

      const matchesFit =
        activeFilters.fit === "all" || product.fit === activeFilters.fit;

      const matchesTheme =
        activeFilters.theme === "all" || product.theme === activeFilters.theme;

      return matchesAudience && matchesFit && matchesTheme;
    });

    const savedIds = savedProductIds();

    grid.innerHTML = visibleProducts.length
      ? visibleProducts.map((product) => productCard(product, savedIds)).join("")
      : "<p>No products match these filters.</p>";

    if (status) status.textContent = `${visibleProducts.length} products shown.`;

    grid
      .querySelectorAll("[data-wishlist-toggle]")
      .forEach((button) => button.addEventListener("click", toggleWishlist));

    grid
      .querySelectorAll("[data-color-select]")
      .forEach((button) => button.addEventListener("click", selectProductColor));

    grid
      .querySelectorAll("[data-quick-add]:not(:disabled)")
      .forEach((button) => button.addEventListener("click", openQuickAdd));

    grid.querySelectorAll(".collection-product-card").forEach((card) => {
      card.addEventListener("click", (event) => {
        if (event.target.closest("a, button, input, select, textarea")) return;
        card.querySelector(".collection-product-card__name a")?.click();
      });

      card.addEventListener("keydown", (event) => {
        if (event.target !== card || !["Enter", " "].includes(event.key)) return;
        event.preventDefault();
        card.querySelector(".collection-product-card__name a")?.click();
      });
    });
  }

  function selectProductColor(event) {
    const button = event.currentTarget;
    const productId = button.dataset.colorSelect;
    const product = products.find((item) => item.id === productId);
    const color = product?.colors.find(
      (item) => item.name === button.dataset.colorName
    );

    if (!product || !color) return;

    selectedColorByProduct.set(productId, color.name);
    const card = button.closest(".collection-product-card");

    card.querySelectorAll("[data-color-select]").forEach((swatch) => {
      swatch.setAttribute(
        "aria-pressed",
        String(swatch.dataset.colorName === color.name)
      );
    });

    const image = card.querySelector(`[data-product-image="${productId}"]`);
    const filename = color.image || product.image;

    if (filename) image.src = imageUrl(filename);
    image.alt = `${color.name} ${product.name}`;
  }

  function toggleWishlist(event) {
    const button = event.currentTarget;
    const productId = button.dataset.wishlistToggle;
    const savedIds = savedProductIds();
    const isSaved = savedIds.includes(productId);
    const nextSavedIds = isSaved
      ? savedIds.filter((id) => id !== productId)
      : [...savedIds, productId];

    if (!writeStorage("dd_wishlist", nextSavedIds)) {
      if (status) status.textContent = "Could not update your wishlist.";
      return;
    }

    const product = products.find((item) => item.id === productId);
    button.setAttribute("aria-pressed", String(!isSaved));
    button.textContent = isSaved ? "♡" : "♥";
    button.setAttribute(
      "aria-label",
      `${isSaved ? "Add" : "Remove"} ${product?.name || "product"} ${
        isSaved ? "to" : "from"
      } wishlist`
    );

    if (status) {
      status.textContent = isSaved
        ? `${product?.name || "Product"} removed from your wishlist.`
        : `${product?.name || "Product"} added to your wishlist.`;
    }

    window.dispatchEvent(
      new CustomEvent("site:wishlist:updated", {
        detail: { productIds: nextSavedIds },
      })
    );
  }

  function createQuickAddDialog() {
    let dialog = document.querySelector("#collection-quick-add");

    if (dialog) return dialog;

    dialog = document.createElement("dialog");
    dialog.id = "collection-quick-add";
    dialog.className = "collection-quick-add";
    dialog.setAttribute("aria-labelledby", "collection-quick-add-title");

    dialog.innerHTML = `
      <form class="collection-quick-add__form">
        <button
          class="collection-quick-add__close"
          type="button"
          data-quick-add-close
          aria-label="Close quick add"
        >×</button>

        <h2 id="collection-quick-add-title"></h2>
        <p data-quick-add-price></p>

        <label>
          Size
          <select name="size" required></select>
        </label>

        <label>
          Colour
          <select name="color" required></select>
        </label>

        <button class="collection-product-card__quick-add" type="submit">
          Add to Bag
        </button>
      </form>
    `;

    document.body.append(dialog);

    dialog
      .querySelector("[data-quick-add-close]")
      .addEventListener("click", () => dialog.close());

    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });

    dialog
      .querySelector("form")
      .addEventListener("submit", addQuickAddToBag);

    dialog
      .querySelector('select[name="color"]')
      .addEventListener("change", (event) => {
        if (!quickAddProduct) return;

        const color = quickAddProduct.colors.find(
          (item) => item.name === event.currentTarget.value
        );
        if (!color) return;

        selectedColorByProduct.set(quickAddProduct.id, color.name);

        const card = grid.querySelector(
          `[data-product-id="${quickAddProduct.id}"]`
        );

        card?.querySelectorAll("[data-color-select]").forEach((swatch) => {
          swatch.setAttribute(
            "aria-pressed",
            String(swatch.dataset.colorName === color.name)
          );
        });

        const cardImage = grid.querySelector(
          `[data-product-image="${quickAddProduct.id}"]`
        );
        const filename = color.image || quickAddProduct.image;

        if (cardImage && filename) {
          cardImage.src = imageUrl(filename);
          cardImage.alt = `${color.name} ${quickAddProduct.name}`;
        }
      });

    return dialog;
  }

  const quickAddDialog = createQuickAddDialog();
  let quickAddProduct = null;

  function openQuickAdd(event) {
    quickAddProduct = products.find(
      (product) => product.id === event.currentTarget.dataset.quickAdd
    );

    if (
      !quickAddProduct ||
      typeof quickAddProduct.price !== "number" ||
      !Number.isFinite(quickAddProduct.price) ||
      productHasUnconfirmedField(quickAddProduct, "price") ||
      !quickAddProduct.colors.length ||
      productHasUnconfirmedField(quickAddProduct, "colors") ||
      !quickAddProduct.sizes.length ||
      productHasUnconfirmedField(quickAddProduct, "sizes")
    ) {
      quickAddProduct = null;
      return;
    }

    quickAddDialog.querySelector("#collection-quick-add-title").textContent =
      quickAddProduct.name;
    quickAddDialog.querySelector("[data-quick-add-price]").textContent =
      money(quickAddProduct.price);

    const sizeSelect = quickAddDialog.querySelector('select[name="size"]');
    sizeSelect.innerHTML = `
      <option value="">Choose a size</option>
      ${quickAddProduct.sizes
        .map((size) => `<option value="${size}">${size}</option>`)
        .join("")}
    `;

    const colorSelect = quickAddDialog.querySelector('select[name="color"]');
    colorSelect.innerHTML = quickAddProduct.colors
      .map((color) => `<option value="${color.name}">${color.name}</option>`)
      .join("");

    const selectedColor = getSelectedColor(quickAddProduct);
    if (selectedColor) colorSelect.value = selectedColor.name;

    sizeSelect.value = "";

    if (typeof quickAddDialog.showModal === "function") {
      quickAddDialog.showModal();
    } else {
      quickAddDialog.setAttribute("open", "");
    }
  }

  function addQuickAddToBag(event) {
    event.preventDefault();
    if (!quickAddProduct) return;

    const formData = new FormData(event.currentTarget);
    const size = formData.get("size");
    const color = formData.get("color");

    if (!size) {
      event.currentTarget.elements.size.reportValidity();
      return;
    }

    if (!color) {
      event.currentTarget.elements.color.reportValidity();
      return;
    }

    const cartItems = readStorage("dd_cart", []);
    if (!Array.isArray(cartItems)) {
      if (status) status.textContent = "Could not update your shopping bag.";
      return;
    }

    const selectedColor = quickAddProduct.colors.find(
      (item) => item.name === color
    );
    if (!selectedColor) return;

    const existing = cartItems.find(
      (item) =>
        item.productId === quickAddProduct.id &&
        item.size === size &&
        item.color === color
    );

    if (existing) {
      existing.qty = (Number(existing.qty) || 0) + 1;
    } else {
      cartItems.push({
        productId: quickAddProduct.id,
        name: quickAddProduct.name,
        image: imageUrl(selectedColor.image || quickAddProduct.image),
        size,
        color,
        colorValue: selectedColor.value,
        price: quickAddProduct.price,
        qty: 1,
      });
    }

    if (!writeStorage("dd_cart", cartItems)) {
      if (status) status.textContent = "Could not update your shopping bag.";
      return;
    }

    const count = cartItems.reduce(
      (total, item) => total + (Number(item.qty) || 0),
      0
    );

    window.dispatchEvent(
      new CustomEvent("site:cart:updated", {
        detail: { items: cartItems, count },
      })
    );

    quickAddDialog.close();
    quickAddProduct = null;

    window.dispatchEvent(
      new CustomEvent("site:cart:open", { cancelable: true })
    );

    if (status) status.textContent = "Added to your shopping bag.";
  }

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const group = button.dataset.filterGroup;
      const value = button.dataset.filterValue;

      if (!Object.hasOwn(activeFilters, group)) return;

      activeFilters[group] = value;

      filterButtons
        .filter((item) => item.dataset.filterGroup === group)
        .forEach((item) => {
          const isActive = item.dataset.filterValue === value;
          item.classList.toggle("is-active", isActive);
          item.setAttribute("aria-pressed", String(isActive));
        });

      updateCollectionHeading();
      renderProducts();
    });
  });

  renderProducts();
}

async function loadCollectionProducts() {
  const menPage = document.querySelector("#men-collection-page");
  const womenPage = document.querySelector("#women-collection-page");
  const sharedCollectionPage = document.querySelector("#collection-page");
  const pages = [menPage, womenPage, sharedCollectionPage].filter(Boolean);

  if (pages.length === 0) return;

  for (const page of pages) {
    const grid = page.querySelector("[data-collection-grid]");
    const status = page.querySelector("[data-collection-status]");

    if (grid) grid.replaceChildren();
    if (status) status.textContent = "Loading products…";
  }

  try {
    const response = await fetch(PRODUCTS_API_URL);

    if (!response.ok) {
      throw new Error(`Product request failed (${response.status}).`);
    }

    const data = await response.json();

    if (
      !Array.isArray(data) ||
      data.some(
        (product) =>
          !product ||
          typeof product.id !== "string" ||
          typeof product.name !== "string"
      )
    ) {
      throw new Error("The product API returned an invalid product list.");
    }

    const products = data.map(normalizeProduct);

    if (menPage) {
      initializeCollectionPage(
        menPage,
        products.filter((product) => productMatchesAudience(product, "men"))
      );
    }

    if (womenPage) {
      initializeCollectionPage(
        womenPage,
        products.filter((product) => productMatchesAudience(product, "women"))
      );
    }

    if (sharedCollectionPage) {
      initializeCollectionPage(sharedCollectionPage, products, true);
    }
  } catch (error) {
    for (const page of pages) {
      const grid = page.querySelector("[data-collection-grid]");
      const status = page.querySelector("[data-collection-status]");

      if (grid) grid.replaceChildren();
      if (status) {
        status.textContent =
          "Products could not be loaded. Please try again later.";
      }
    }

    console.error("Could not load collection products:", error);
  }
}

loadCollectionProducts();
