(() => {
  "use strict";

  const page = document.querySelector("[data-page='wishlist']");
  if (!page) return;

  const grid = page.querySelector("[data-wishlist-grid]");
  const emptyState = page.querySelector("[data-wishlist-empty]");
  const count = page.querySelector("[data-wishlist-count]");
  const status = page.querySelector("[data-wishlist-status]");

  if (!grid || !emptyState || !count || !status) return;

  const wishlistKey = "dd_wishlist";
  const products = [
    {
      id: "retro-muse",
      name: "Oversized Fit T-Shirt",
      image: "node-119.png",
      theme: "Retro",
      price: 1299,
      originalPrice: 1599,
      discount: "18% Discount",
    },
    {
      id: "everyday-cap-sleeve",
      name: "Everyday Fit T-Shirt",
      image: "top.png",
      theme: "Minimalism",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
    },
    {
      id: "relaxed-cotton-linen",
      name: "Relaxed Fit Cotton-Linen Shirt",
      image: "shirt.png",
      theme: "Minimalism",
      price: 1599,
      originalPrice: 1899,
      discount: "15% Discount",
    },
    {
      id: "vintage-phone-whimsy",
      name: "Oversized T-Shirt",
      image: "graphic-theme_4-3-835.png",
      theme: "Graphic",
      price: 1249,
      originalPrice: 1549,
      discount: "20% Discount",
    },
    {
      id: "dotted-geometry",
      name: "Relaxed Fit T-Shirt",
      image: "tattoo_4-1-1353.png",
      theme: "Tattoo",
      price: 1149,
      originalPrice: 1549,
      discount: "25% Discount",
    },
    {
      id: "studio-pleated-typography",
      name: "Everyday Fit T-Shirt",
      image: "typo_5-2-1454.png",
      theme: "Typography",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
    },
    {
      id: "studio-pleated-retro",
      name: "Oversized Fit T-Shirt",
      image: "retro-theme_15-11-419.png",
      theme: "Retro",
      price: 1299,
      originalPrice: 1599,
      discount: "18% Discount",
    },
    {
      id: "studio-pleated-typography-2",
      name: "Relaxed Fit T-Shirt",
      image: "typo_7-2-1492.png",
      theme: "Typography",
      price: 1549,
      originalPrice: 1899,
      discount: "15% Discount",
    },
    {
      id: "women-retro-muse",
      name: "Oversized Fit T-Shirt",
      image: "node-119.png",
      theme: "Retro",
      price: 1299,
      originalPrice: 1599,
      discount: "18% Discount",
    },
    {
      id: "women-everyday-top",
      name: "Everyday Fit T-Shirt",
      image: "top.png",
      theme: "Minimalism",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
    },
    {
      id: "women-relaxed-shirt",
      name: "Relaxed Fit Shirt",
      image: "shirt.png",
      theme: "Minimalism",
      price: 1599,
      originalPrice: 1899,
      discount: "15% Discount",
    },
    {
      id: "women-graphic-tee",
      name: "Oversized Graphic T-Shirt",
      image: "graphic-theme_4-3-835.png",
      theme: "Graphic",
      price: 1249,
      originalPrice: 1549,
      discount: "20% Discount",
    },
    {
      id: "women-tattoo-tee",
      name: "Relaxed Fit T-Shirt",
      image: "tattoo_4-1-1353.png",
      theme: "Tattoo",
      price: 1149,
      originalPrice: 1549,
      discount: "25% Discount",
    },
    {
      id: "women-typography-tee",
      name: "Everyday Fit T-Shirt",
      image: "typo_5-2-1454.png",
      theme: "Typography",
      price: 999,
      originalPrice: 1299,
      discount: "20% Discount",
    },
    {
      id: "women-retro-tee",
      name: "Oversized Fit T-Shirt",
      image: "retro-theme_15-11-419.png",
      theme: "Retro",
      price: 1299,
      originalPrice: 1599,
      discount: "18% Discount",
    },
    {
      id: "women-typography-tee-2",
      name: "Relaxed Fit T-Shirt",
      image: "typo_7-2-1492.png",
      theme: "Typography",
      price: 1549,
      originalPrice: 1899,
      discount: "15% Discount",
    },
  ];

  const productById = new Map(products.map((product) => [product.id, product]));
  const imageUrl = (filename) => `../../assets/images/${filename}`;
  const productUrl = (id) =>
    `../products/products.html?product=${encodeURIComponent(id)}`;
  const money = (amount) =>
    `₹${Number(amount).toLocaleString("en-IN")}`;

  function readSavedIds() {
    try {
      const saved = JSON.parse(localStorage.getItem(wishlistKey) || "[]");
      if (!Array.isArray(saved)) return [];

      return saved
        .map((item) =>
          typeof item === "string"
            ? item
            : item?.id || item?.productId || "",
        )
        .filter((id) => typeof id === "string" && id);
    } catch {
      return [];
    }
  }

  function saveIds(ids) {
    try {
      localStorage.setItem(wishlistKey, JSON.stringify(ids));
      return true;
    } catch {
      status.textContent = "Could not update your wishlist in this browser.";
      return false;
    }
  }

  function makeCard(product) {
    const card = document.createElement("article");
    card.className = "wishlist-card";

    const imageWrap = document.createElement("div");
    imageWrap.className = "wishlist-card__image-wrap";

    const image = document.createElement("img");
    image.className = "wishlist-card__image";
    image.src = imageUrl(product.image);
    image.alt = product.name;
    image.loading = "lazy";

    const removeButton = document.createElement("button");
    removeButton.className = "wishlist-card__remove";
    removeButton.type = "button";
    removeButton.dataset.wishlistRemove = product.id;
    removeButton.setAttribute(
      "aria-label",
      `Remove ${product.name} from your wishlist`,
    );
    removeButton.textContent = "×";

    imageWrap.append(image, removeButton);

    const details = document.createElement("div");
    details.className = "wishlist-card__details";

    const theme = document.createElement("p");
    theme.className = "wishlist-card__theme";
    theme.textContent = product.theme;

    const name = document.createElement("h3");
    name.className = "wishlist-card__name";

    const nameLink = document.createElement("a");
    nameLink.href = productUrl(product.id);
    nameLink.textContent = product.name;
    name.append(nameLink);

    const price = document.createElement("p");
    price.className = "wishlist-card__price";

    const currentPrice = document.createElement("strong");
    currentPrice.textContent = money(product.price);

    const originalPrice = document.createElement("del");
    originalPrice.textContent = money(product.originalPrice);

    const discount = document.createElement("small");
    discount.textContent = product.discount;

    price.append(currentPrice, originalPrice, discount);

    const shopLink = document.createElement("a");
    shopLink.className = "wishlist-card__shop";
    shopLink.href = productUrl(product.id);
    shopLink.textContent = "View product";

    details.append(theme, name, price, shopLink);
    card.append(imageWrap, details);

    return card;
  }

  function render() {
    const savedProducts = readSavedIds()
      .map((id) => productById.get(id))
      .filter(Boolean);

    count.textContent =
      `${savedProducts.length} ` +
      `${savedProducts.length === 1 ? "saved item" : "saved items"}`;

    emptyState.hidden = savedProducts.length > 0;
    grid.hidden = savedProducts.length === 0;
    grid.replaceChildren(...savedProducts.map(makeCard));
  }

  grid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-wishlist-remove]");
    if (!button) return;

    const productId = button.dataset.wishlistRemove;
    const product = productById.get(productId);
    const nextIds = readSavedIds().filter((id) => id !== productId);

    if (!saveIds(nextIds)) return;

    status.textContent = `${product?.name || "Item"} removed from your wishlist.`;
    render();

    window.dispatchEvent(
      new CustomEvent("site:wishlist:updated", {
        detail: { productIds: nextIds },
      }),
    );
  });

  window.addEventListener("storage", (event) => {
    if (event.key === wishlistKey) render();
  });

  window.addEventListener("site:wishlist:updated", render);

  render();
})();