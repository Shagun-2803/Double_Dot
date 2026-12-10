// Add `image: "variant-file.png"` to a color entry to show that color's photo.
const collectionProducts = {
  men: [
    {
      id: "retro-muse",
      name: "Oversized Fit T-Shirt",
      image: "graphic-theme_4-3-2176.png",
      theme: "retro",
      fit: "oversized",
      price: 1299,
      originalPrice: 1599,
      discount: "18% Discount",
      colors: [
        { name: "Charcoal", value: "#303030" },
        { name: "Sand", value: "#c19b62" },
        { name: "Ivory", value: "#f7f7f7" },
      ],
    },
    {
      id: "everyday-cap-sleeve",
      name: "Everyday Fit T-Shirt",
      image: "typo_5-2-1473.png",
      theme: "minimalism",
      fit: "everyday",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
      colors: [
        { name: "Grey", value: "#74797d" },
        { name: "Black", value: "#171717" },
        { name: "White", value: "#f7f7f7" },
      ],
    },
    {
      id: "relaxed-cotton-linen",
      name: "Relaxed Fit Cotton-Linen Shirt",
      image: "overshirt.png",
      theme: "minimalism",
      fit: "relaxed",
      price: 1599,
      originalPrice: 1899,
      discount: "15% Discount",
      colors: [
        { name: "Cloud", value: "#d5dce0" },
        { name: "Sand", value: "#dfd5c4" },
        { name: "White", value: "#f7f7f7" },
      ],
    },
    {
      id: "everyday-overshirt",
      name: "Everyday Overshirt",
      image: "overshirt.png",
      theme: "requires-confirmation",
      fit: "requires-confirmation",
      price: 1400,
      originalPrice: null,
      discount: null,
      colors: [],
      confirmationRequired: [
        "fit",
        "available colours",
        "fabric",
        "product description",
        "size range",
        "model notes",
      ],
    },
    {
      id: "vintage-phone-whimsy",
      name: "Oversized T-Shirt",
      image: "node-77.png",
      theme: "graphic",
      fit: "oversized",
      price: 1249,
      originalPrice: 1549,
      discount: "20% Discount",
      colors: [
        { name: "Slate", value: "#6c727a" },
        { name: "Black", value: "#121212" },
        { name: "White", value: "#f8f8f8" },
      ],
    },
    {
      id: "dotted-geometry",
      name: "Relaxed Fit T-Shirt",
      image: "tattoo_4-1-1372.png",
      theme: "tattoo",
      fit: "relaxed",
      price: 1149,
      originalPrice: 1549,
      discount: "25% Discount",
      colors: [
        { name: "White", value: "#f7f7f7" },
        { name: "Black", value: "#171717" },
      ],
    },
    {
      id: "studio-pleated-typography",
      name: "Everyday Fit T-Shirt",
      image: "typo_5-2-2214.png",
      theme: "typography",
      fit: "everyday",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
      colors: [
        { name: "White", value: "#f7f7f7" },
        { name: "Black", value: "#171717" },
      ],
    },
    {
      id: "studio-pleated-retro",
      name: "Oversized Fit T-Shirt",
      image: "minimalism_11-3-115.png",
      theme: "retro",
      fit: "oversized",
      price: 1299,
      originalPrice: 1599,
      discount: "18% Discount",
      colors: [
        { name: "White", value: "#f7f7f7" },
        { name: "Black", value: "#171717" },
      ],
    },
    {
      id: "studio-pleated-typography-2",
      name: "Relaxed Fit T-Shirt",
      image: "typo_7-2-2515.png",
      theme: "typography",
      fit: "relaxed",
      price: 1549,
      originalPrice: 1899,
      discount: "15% Discount",
      colors: [
        { name: "Black", value: "#121212" },
        { name: "White", value: "#f8f8f8" },
      ],
    },
  ],

  women: [
    {
      id: "women-retro-muse",
      name: "Oversized Fit T-Shirt",
      image: "rectangle-62-3363.png",
      theme: "retro",
      fit: "oversized",
      price: 1299,
      originalPrice: 1599,
      discount: "18% Discount",
      colors: [
        { name: "Charcoal", value: "#303030" },
        { name: "Sand", value: "#c19b62" },
        { name: "Ivory", value: "#f7f7f7" },
      ],
    },
    {
      id: "women-everyday-top",
      name: "Everyday Fit T-Shirt",
      image: "top.png",
      theme: "minimalism",
      fit: "everyday",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
      colors: [
        { name: "White", value: "#f7f7f7" },
        { name: "Black", value: "#171717" },
      ],
    },
    {
      id: "women-relaxed-shirt",
      name: "Relaxed Fit Cotton-Linen Shirt",
      image: "shirt.png",
      theme: "minimalism",
      fit: "relaxed",
      price: 1599,
      originalPrice: 1899,
      discount: "15% Discount",
      colors: [
        { name: "Cloud", value: "#d5dce0" },
        { name: "Sand", value: "#dfd5c4" },
        { name: "White", value: "#f7f7f7" },
      ],
    },
    {
      id: "women-graphic-tee",
      name: "Oversized T-Shirt",
      image: "graphic-theme_4-3-1862.png",
      theme: "graphic",
      fit: "oversized",
      price: 1249,
      originalPrice: 1549,
      discount: "20% Discount",
      colors: [
        { name: "White", value: "#f8f8f8" },
        { name: "Ochre", value: "#efc94c" },
      ],
    },
    {
      id: "women-tattoo-tee",
      name: "Relaxed Fit T-Shirt",
      image: "tattoo_4-1-1353.png",
      theme: "tattoo",
      fit: "relaxed",
      price: 1149,
      originalPrice: 1549,
      discount: "25% Discount",
      colors: [
        { name: "White", value: "#f7f7f7" },
        { name: "Black", value: "#171717" },
      ],
    },
    {
      id: "women-typography-tee",
      name: "Everyday Fit T-Shirt",
      image: "typo_5-2-1454.png",
      theme: "typography",
      fit: "everyday",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
      colors: [
        { name: "White", value: "#f7f7f7" },
        { name: "Black", value: "#171717" },
      ],
    },
    {
      id: "women-retro-tee",
      name: "Oversized Fit T-Shirt",
      image: "retro-theme_15-11-419.png",
      theme: "retro",
      fit: "oversized",
      price: 1299,
      originalPrice: 1599,
      discount: "18% Discount",
      colors: [
        { name: "Charcoal", value: "#303030" },
        { name: "Sand", value: "#c19b62" },
        { name: "Ivory", value: "#f7f7f7" },
      ],
    },
    {
      id: "women-typography-tee-2",
      name: "Relaxed Fit T-Shirt",
      image: "typo_7-2-1492.png",
      theme: "typography",
      fit: "relaxed",
      price: 1549,
      originalPrice: 1899,
      discount: "15% Discount",
      colors: [
        { name: "Black", value: "#121212" },
        { name: "White", value: "#f8f8f8" },
      ],
    },
  ],
};

const productsRequiringAudienceConfirmation = [
  {
    id: "straight-fit-trousers",
    name: "Straight Fit Trousers",
    image: "trousers.png",
    theme: "requires-confirmation",
    fit: "requires-confirmation",
    price: 1400,
    originalPrice: null,
    discount: null,
    colors: [],
    confirmationRequired: [
      "audience",
      "theme",
      "fit",
      "available colours",
      "fabric",
      "product description",
      "size range",
      "model notes",
    ],
  },
  {
    id: "brain-blossom-heavyweight-drape",
    name: "Brain Blossom Heavyweight Drape",
    image: "theme-minimalism.jpg",
    theme: "minimalism",
    fit: "requires-confirmation",
    price: null,
    originalPrice: null,
    discount: null,
    colors: [],
    confirmationRequired: [
      "audience",
      "fit",
      "current price",
      "available colours",
      "fabric",
      "product description",
      "size range",
      "model notes",
    ],
  },
];

const allCollectionProducts = [
  ...collectionProducts.men.map((product) => ({
    ...product,
    audience: "men",
  })),
  ...collectionProducts.women.map((product) => ({
    ...product,
    audience: "women",
  })),
  ...productsRequiringAudienceConfirmation.map((product) => ({
    ...product,
    audience: "requires-confirmation",
  })),
];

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
      updateCollectionHeading();
    }
  }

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

  function productCard(product, savedIds) {
    const isSaved = savedIds.includes(product.id);
    const selectedColor = getSelectedColor(product);
    const hasPendingDetails = Boolean(product.confirmationRequired?.length);
    const currentPrice =
      product.price == null ? "Price pending confirmation" : money(product.price);
    const originalPrice =
      product.originalPrice == null
        ? ""
        : `<del>${money(product.originalPrice)}</del>`;
    const discount = product.discount
      ? `<small>${product.discount}</small>`
      : "";
    const themeLabel =
      product.theme === "requires-confirmation"
        ? "Theme pending confirmation"
        : product.theme;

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

    return `
      <article
        class="collection-product-card"
        data-product-id="${product.id}"
        data-fit="${product.fit}"
        data-theme="${product.theme}"
        tabindex="0"
        aria-label="${product.name}. Press Enter to open product details."
      >
        <div class="collection-product-card__image-wrap">
          <img
            class="collection-product-card__image"
            data-product-image="${product.id}"
            src="${imageUrl(selectedColor?.image || product.image)}"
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
            ${hasPendingDetails ? "disabled aria-disabled=\"true\"" : ""}
          >Quick Add</button>
        </div>
      </article>
    `;
  }

  updateCollectionHeading();
  renderProducts();

  function renderProducts() {
    const visibleProducts = products.filter((product) => {
      const matchesAudience =
        activeFilters.audience === "all" ||
        product.audience === activeFilters.audience;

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
    image.src = imageUrl(color.image || product.image);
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
          <select name="size" required>
            <option value="">Choose a size</option>
            <option value="XS">XS</option>
            <option value="S">S</option>
            <option value="M">M</option>
            <option value="L">L</option>
            <option value="XL">XL</option>
          </select>
        </label>

        <label>
          Colour
          <select name="color"></select>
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
        if (cardImage) {
          cardImage.src = imageUrl(color.image || quickAddProduct.image);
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
      quickAddProduct.confirmationRequired?.length ||
      quickAddProduct.price == null
    ) {
      return;
    }

    quickAddDialog.querySelector("#collection-quick-add-title").textContent =
      quickAddProduct.name;
    quickAddDialog.querySelector("[data-quick-add-price]").textContent =
      money(quickAddProduct.price);

    const colorSelect = quickAddDialog.querySelector('select[name="color"]');
    const colors = quickAddProduct.colors.length
      ? quickAddProduct.colors
      : [{ name: "Black", value: "#111111" }];

    colorSelect.innerHTML = colors
      .map((color) => `<option value="${color.name}">${color.name}</option>`)
      .join("");
    const selectedColor = getSelectedColor(quickAddProduct);
    if (selectedColor) colorSelect.value = selectedColor.name;

    quickAddDialog.querySelector('select[name="size"]').value = "";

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

    const cartItems = readStorage("dd_cart", []);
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
        image: imageUrl(
          quickAddProduct.colors.find((item) => item.name === color)?.image ||
            quickAddProduct.image
        ),
        size,
        color,
        colorValue: quickAddProduct.colors.find((item) => item.name === color)
          ?.value,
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

      renderProducts();
    });
  });

  renderProducts();
}

const menPage = document.querySelector("#men-collection-page");
const womenPage = document.querySelector("#women-collection-page");
const sharedCollectionPage = document.querySelector("#collection-page");

if (menPage) initializeCollectionPage(menPage, collectionProducts.men);
if (womenPage) initializeCollectionPage(womenPage, collectionProducts.women);

if (sharedCollectionPage) {
  initializeCollectionPage(
    sharedCollectionPage,
    allCollectionProducts,
    true
  );
}