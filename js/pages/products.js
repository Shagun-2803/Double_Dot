(() => {
  "use strict";

  const page = document.querySelector("#product-page[data-page='product']");
  if (!page) return;

  const products = [
    {
      id: "retro-muse",
      name: "Oversized Fit T-Shirt",
      image: "rectangle-62-3609.png",
      theme: "bestseller",
      fit: "oversized",
      audience: "men",
      price: 1404,
      originalPrice: 1800,
      discount: "22% Discount",
      gallery: ["rectangle-62-3609.png", "image-57-3614.png", "image-58-3616.png"],
      colors: [
        { name: "Charcoal Black", value: "#1c1c1c" },
        { name: "Stone Grey", value: "#b5b5b5" },
        { name: "Ivory", value: "#f0f0f0" },
      ],
    },
    {
      id: "everyday-cap-sleeve",
      name: "Everyday Fit T-Shirt",
      image: "top.png",
      theme: "minimalism",
      fit: "everyday",
      audience: "men",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
      colors: [],
    },
    {
      id: "relaxed-cotton-linen",
      name: "Relaxed Fit Cotton-Linen Shirt",
      image: "shirt.png",
      theme: "minimalism",
      fit: "relaxed",
      audience: "men",
      price: 1599,
      originalPrice: 1899,
      discount: "15% Discount",
      colors: [],
    },
    {
      id: "everyday-overshirt",
      name: "Everyday Overshirt",
      image: "overshirt.png",
      gallery: ["overshirt.png"],
      theme: "requires-confirmation",
      fit: "requires-confirmation",
      audience: "men",
      price: 1400,
      originalPrice: null,
      discount: null,
      colors: [],
      description: null,
      fabric: null,
      care: null,
      sizes: null,
      modelNotes: null,
      confirmationRequired: [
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
      id: "straight-fit-trousers",
      name: "Straight Fit Trousers",
      image: "trousers.png",
      gallery: ["trousers.png"],
      theme: "requires-confirmation",
      fit: "requires-confirmation",
      audience: "requires-confirmation",
      price: 1400,
      originalPrice: null,
      discount: null,
      colors: [],
      description: null,
      fabric: null,
      care: null,
      sizes: null,
      modelNotes: null,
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
      gallery: ["theme-minimalism.jpg", "node-126.png"],
      theme: "minimalism",
      fit: "requires-confirmation",
      audience: "requires-confirmation",
      price: null,
      originalPrice: null,
      discount: null,
      colors: [],
      description: null,
      fabric: null,
      care: null,
      sizes: null,
      modelNotes: null,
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
    {
      id: "vintage-phone-whimsy",
      name: "Oversized T-Shirt",
      image: "graphic-theme_4-3-835.png",
      theme: "graphic",
      fit: "oversized",
      audience: "men",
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
      image: "tattoo_4-1-1353.png",
      theme: "tattoo",
      fit: "relaxed",
      audience: "men",
      price: 1149,
      originalPrice: 1549,
      discount: "25% Discount",
      colors: [{ name: "White", value: "#f7f7f7" }],
    },
    {
      id: "studio-pleated-typography",
      name: "Everyday Fit T-Shirt",
      image: "typo_5-2-1454.png",
      theme: "typography",
      fit: "everyday",
      audience: "men",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
      colors: [],
    },
    {
      id: "studio-pleated-retro",
      name: "Oversized Fit T-Shirt",
      image: "retro-theme_15-11-419.png",
      theme: "retro",
      fit: "oversized",
      audience: "men",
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
      id: "studio-pleated-typography-2",
      name: "Relaxed Fit T-Shirt",
      image: "typo_7-2-1492.png",
      theme: "typography",
      fit: "relaxed",
      audience: "men",
      price: 1549,
      originalPrice: 1899,
      discount: "15% Discount",
      colors: [
        { name: "Black", value: "#121212" },
        { name: "White", value: "#f8f8f8" },
      ],
    },
    {
      id: "women-retro-muse",
      name: "Oversized Fit T-Shirt",
      image: "node-119.png",
      theme: "retro",
      fit: "oversized",
      audience: "women",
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
      audience: "women",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
      colors: [],
    },
    {
      id: "women-relaxed-shirt",
      name: "Relaxed Fit Shirt",
      image: "shirt.png",
      theme: "minimalism",
      fit: "relaxed",
      audience: "women",
      price: 1599,
      originalPrice: 1899,
      discount: "15% Discount",
      colors: [],
    },
    {
      id: "women-graphic-tee",
      name: "Oversized Graphic T-Shirt",
      image: "graphic-theme_4-3-835.png",
      theme: "graphic",
      fit: "oversized",
      audience: "women",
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
      id: "women-tattoo-tee",
      name: "Relaxed Fit T-Shirt",
      image: "tattoo_4-1-1353.png",
      theme: "tattoo",
      fit: "relaxed",
      audience: "women",
      price: 1149,
      originalPrice: 1549,
      discount: "25% Discount",
      colors: [{ name: "White", value: "#f7f7f7" }],
    },
    {
      id: "women-typography-tee",
      name: "Everyday Fit T-Shirt",
      image: "typo_5-2-1454.png",
      theme: "typography",
      fit: "everyday",
      audience: "women",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
      colors: [],
    },
    {
      id: "women-retro-tee",
      name: "Oversized Fit T-Shirt",
      image: "retro-theme_15-11-419.png",
      theme: "retro",
      fit: "oversized",
      audience: "women",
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
      audience: "women",
      price: 1549,
      originalPrice: 1899,
      discount: "15% Discount",
      colors: [
        { name: "Black", value: "#121212" },
        { name: "White", value: "#f8f8f8" },
      ],
    },
  ];

  const fallbackProduct = products[0];
  const requestedId = new URLSearchParams(window.location.search).get("product");
  const product =
    products.find((item) => item.id === requestedId) || fallbackProduct;
  const imageUrl = (filename) =>
    new URL(`../../assets/images/${filename}`, import.meta.url).href;
  const money = (amount) => `₹${Number(amount).toLocaleString("en-IN")}`;
  const capitalize = (value) =>
    value.charAt(0).toUpperCase() + value.slice(1);

  const mainImage = page.querySelector("[data-product-main-image]");
  const thumbnailList = page.querySelector(".product-gallery__thumbnails");
  const colorList = page.querySelector(".product-color__options");
  const colorLabel = page.querySelector("[data-selected-color]");
  const sizeButtons = [...page.querySelectorAll("[data-size]")];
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
  const description = page.querySelector(".product-info__description");
  const modelNotes = page.querySelector(".product-info__size-note");
  const sizeOptions = page.querySelector(".product-sizes__options");
  const accordionParagraphs = [
    ...page.querySelectorAll(".product-accordion p"),
  ];
  const recommendationGrid = page.querySelector(
    ".product-recommendations__grid"
  );

  const status = document.createElement("p");
  status.className = "visually-hidden";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  page.querySelector(".product-actions")?.after(status);

  const hasPendingDetails = Boolean(product.confirmationRequired?.length);
  let selectedSize = hasPendingDetails
    ? ""
    : page.querySelector("[data-size][aria-pressed='true']")?.dataset.size ||
      "S";
  let colors = product.colors.length
    ? product.colors
    : hasPendingDetails
      ? []
      : [{ name: "Black", value: "#121212" }];
  let selectedColor = colors[0]?.name || "";
  let quantity = 1;

  function readStorage(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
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

  function pendingLabel(value) {
    return value === "requires-confirmation"
      ? "Requires confirmation"
      : capitalize(value || "");
  }

  function renderProduct() {
    if (title) title.textContent = product.name;

    if (eyebrow) {
      const themeLabel = pendingLabel(product.theme);
      const fitLabel = pendingLabel(product.fit);
      eyebrow.textContent = `${themeLabel} · ${fitLabel}`;
    }

    if (currentPrice) {
      currentPrice.textContent =
        product.price == null
          ? "Price requires confirmation"
          : money(product.price);
    }

    if (originalPrice) {
      if (product.originalPrice == null) {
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

    document.title = `${product.name} | Double Dot`;

    const audienceLink = breadcrumb?.querySelectorAll("a")[1];
    if (audienceLink) {
      if (
        product.audience === "men" ||
        product.audience === "women"
      ) {
        audienceLink.textContent = capitalize(product.audience);
        audienceLink.href = `../collections/all.html?audience=${product.audience}`;
      } else {
        audienceLink.textContent = "Audience requires confirmation";
        audienceLink.removeAttribute("href");
      }
    }

    const currentCrumb = breadcrumb?.querySelector("[aria-current='page']");
    if (currentCrumb) currentCrumb.textContent = product.name;

    if (mainImage) {
      mainImage.src = imageUrl(product.image);
      mainImage.alt = selectedColor
        ? `${product.name} in ${selectedColor}`
        : product.name;
    }

    if (thumbnailList) {
      const galleryImages =
        product.gallery ||
        [product.image, product.image, product.image];

      thumbnailList.replaceChildren(
        ...galleryImages.map((filename, index) => {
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
          button.append(image);

          button.addEventListener("click", () => {
            if (mainImage) {
              mainImage.src = button.dataset.productImage;
              mainImage.alt = `${product.name} product view`;
            }

            thumbnailList
              .querySelectorAll(".product-gallery__thumbnail")
              .forEach((thumbnail) => {
                const isActive = thumbnail === button;
                thumbnail.classList.toggle("is-active", isActive);
                thumbnail.setAttribute("aria-pressed", String(isActive));
              });
          });

          return button;
        })
      );
    }

    if (colorList) {
      colorList.replaceChildren(
        ...colors.map((color, index) => {
          const button = document.createElement("button");
          button.className = `product-color__swatch${
            index === 0 ? " is-active" : ""
          }`;
          button.type = "button";
          button.dataset.colorName = color.name;
          button.dataset.colorValue = color.value;
          button.style.setProperty("--swatch-color", color.value);
          button.setAttribute("aria-label", color.name);
          button.setAttribute("aria-pressed", String(index === 0));

          button.addEventListener("click", () => {
            selectedColor = color.name;
            if (colorLabel) colorLabel.textContent = selectedColor;
            if (mainImage) {
              mainImage.alt = `${product.name} in ${selectedColor}`;
            }

            colorList
              .querySelectorAll(".product-color__swatch")
              .forEach((swatch) => {
                const isActive = swatch === button;
                swatch.classList.toggle("is-active", isActive);
                swatch.setAttribute("aria-pressed", String(isActive));
              });
          });

          return button;
        })
      );
    }

    if (colorLabel) {
      colorLabel.textContent = selectedColor || "Colours require confirmation";
    }

    if (hasPendingDetails) {
      if (description) {
        description.textContent =
          product.description ||
          "Product description requires confirmation.";
      }

      if (modelNotes) {
        modelNotes.textContent =
          product.modelNotes || "Model notes require confirmation.";
      }

      if (
        product.confirmationRequired.includes("size range") &&
        sizeOptions
      ) {
        const pendingSize = document.createElement("p");
        pendingSize.textContent = "Size range requires confirmation.";
        sizeOptions.replaceChildren(pendingSize);
      }

      if (
        product.confirmationRequired.includes("size range") &&
        sizeGuideButton
      ) {
        sizeGuideButton.disabled = true;
        sizeGuideButton.textContent = "Size guide requires confirmation";
      }

      if (accordionParagraphs[0]) {
        accordionParagraphs[0].textContent =
          product.fabric || "Fabric and composition require confirmation.";
      }

      if (accordionParagraphs[1]) {
        accordionParagraphs[1].textContent =
          product.care || "Garment care details require confirmation.";
      }

      if (addToBagButton) addToBagButton.disabled = true;
      if (buyNowButton) buyNowButton.disabled = true;
    }

    if (recommendationGrid) {
      const recommendations = products
        .filter((item) => item.id !== product.id)
        .slice(0, 4);

      recommendationGrid
        .querySelectorAll(".product-card")
        .forEach((card, index) => {
          const recommendation = recommendations[index];
          if (!recommendation) {
            card.hidden = true;
            return;
          }

          card.hidden = false;
          card.href = `./products.html?product=${encodeURIComponent(
            recommendation.id
          )}`;

          const image = card.querySelector("img");
          const theme = card.querySelector(".product-card__theme");
          const name = card.querySelector(".product-card__name");
          const price = card.querySelector(".product-card__price");

          if (image) {
            image.src = imageUrl(recommendation.image);
            image.alt = recommendation.name;
          }
          if (theme) theme.textContent = pendingLabel(recommendation.theme);
          if (name) name.textContent = recommendation.name;
          if (price) {
            price.textContent =
              recommendation.price == null
                ? "Price requires confirmation"
                : money(recommendation.price);
          }
        });
    }
  }

  function updateWishlistButton() {
    if (!wishlistButton) return;

    const savedIds = readStorage("dd_wishlist", []);
    const isSaved = savedIds.includes(product.id);

    wishlistButton.setAttribute("aria-pressed", String(isSaved));
    wishlistButton.setAttribute(
      "aria-label",
      `${isSaved ? "Remove" : "Add"} ${product.name} ${
        isSaved ? "from" : "to"
      } wishlist`
    );
    wishlistButton.textContent = isSaved ? "♥" : "♡";
  }

  sizeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (hasPendingDetails) return;

      selectedSize = button.dataset.size || "";

      sizeButtons.forEach((sizeButton) => {
        const isActive = sizeButton === button;
        sizeButton.classList.toggle("is-active", isActive);
        sizeButton.setAttribute("aria-pressed", String(isActive));
      });
    });
  });

  function addSelectedToBag({ openCart = true } = {}) {
    if (
      hasPendingDetails ||
      product.price == null ||
      !selectedColor
    ) {
      status.textContent =
        "Product details require confirmation before this item can be purchased.";
      return false;
    }

    if (!selectedSize) {
      status.textContent =
        "Please select a size before adding this item to your bag.";
      page.querySelector(".product-sizes")?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      return false;
    }

    const items = readStorage("dd_cart", []);
    const existingItem = items.find(
      (item) =>
        item.productId === product.id &&
        item.size === selectedSize &&
        item.color === selectedColor
    );

    if (existingItem) {
      existingItem.qty = (Number(existingItem.qty) || 0) + quantity;
    } else {
      items.push({
        productId: product.id,
        name: product.name,
        image: imageUrl(product.image),
        size: selectedSize,
        color: selectedColor,
        price: product.price,
        qty: quantity,
      });
    }

    if (!writeStorage("dd_cart", items)) {
      status.textContent = "Could not update your shopping bag.";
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

    status.textContent = `${quantity} × ${product.name}, size ${selectedSize}, added to your shopping bag.`;
    return true;
  }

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
    sizeGuide?.showModal();
  });

  sizeGuide?.addEventListener("click", (event) => {
    if (event.target === sizeGuide) sizeGuide.close();
  });

  wishlistButton?.addEventListener("click", () => {
    const savedIds = readStorage("dd_wishlist", []);
    const isSaved = savedIds.includes(product.id);
    const nextSavedIds = isSaved
      ? savedIds.filter((id) => id !== product.id)
      : [...savedIds, product.id];

    if (!writeStorage("dd_wishlist", nextSavedIds)) {
      status.textContent = "Could not update your wishlist.";
      return;
    }

    window.dispatchEvent(
      new CustomEvent("site:wishlist:updated", {
        detail: { productIds: nextSavedIds },
      })
    );

    status.textContent = isSaved
      ? `${product.name} removed from your wishlist.`
      : `${product.name} added to your wishlist.`;

    updateWishlistButton();
  });

  renderProduct();
  updateWishlistButton();
})();