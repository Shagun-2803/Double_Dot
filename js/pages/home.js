const image = (filename) => `assets/images/${filename}`;
const PRODUCTS_API_URL = "https://double-dot-api.onrender.com/api/products";
const ARRIVAL_PRODUCTS = [
  { id: "women-everyday-top", displayName: "Everyday Top" },
  { id: "straight-fit-trousers", displayName: "Straight Fit Trousers" },
  { id: "women-relaxed-shirt", displayName: "Relaxed Fit Shirt" },
  { id: "everyday-overshirt", displayName: "Everyday Overshirt" },
];
const productUrl = (productId) =>
  `pages/products/products.html?product=${encodeURIComponent(productId)}`;
const money = (amount) => `₹${Number(amount).toLocaleString("en-IN")}`;

async function loadHomepageProducts() {
  const response = await fetch(PRODUCTS_API_URL, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Product request failed (${response.status}).`);
  }

  const products = await response.json();
  if (
    !Array.isArray(products) ||
    products.some(
      (product) =>
        !product ||
        typeof product.id !== "string" ||
        typeof product.name !== "string"
    )
  ) {
    throw new Error("The product API returned an invalid product list.");
  }

  return new Map(products.map((product) => [product.id, product]));
}

// rect = where the yellow rectangle (and the colour) sits, in % of the hero box.
// caption = the two-line text on the bar that slides in (edit the words, or use [] for none).
const heroSlides = [
  {
    image: "hero-slide1.png",
    focus: "50%",
    alt: "Model wearing a Double Dot graphic T-shirt",
    rect: { x: 47, y: 53, w: 44, h: 47 },
    caption: ["Oversized T-shirt", "Graphic"],
  },
  {
    image: "hero-slide2.png",
    focus: "61%",
    alt: "Man in a white Double Dot T-shirt sitting on a block",
    rect: { x: 36, y: 21, w: 25, h: 79 },
    caption: ["Oversized T-shirt", "Minimalism"],
  },
  {
    image: "curated.png",
    focus: "50%",
    alt: "Woman wearing a black Attention Wore Differently T-shirt",
    rect: { x: 3.5, y: 32.5, w: 43.5, h: 49.5 },
    caption: ["Oversized T-shirt", "Typography"],
  },
];

const themes = [
  { name: "Graphic", image: "theme-graphic.jpg", theme: "graphic" },
  { name: "Minimal Depth ?", image: "theme-minimalism.jpg", theme: "minimalism" },
  { name: "Retro", image: "theme-retro.jpg", theme: "retro" },
  { name: "DotZers", image: "theme-dotzers.png", theme: "dotzers" },
  { name: "Tatto", image: "theme-tattoo.jpg", theme: "tattoo" },
  { name: "May be u r thoughts", image: "theme-typography.jpg", theme: "typography" },
];

const curatedEdits = [
  {
    productId: "women-retro-tee",
    eyebrow: "Studio Capsule",
    title: "The Retro Muse in Charcoal",
    image: "theme-retro.jpg",
    alt: "Model wearing the Retro Muse charcoal T-shirt",
  },
  {
    productId: "brain-blossom-heavyweight-drape",
    eyebrow: "Structured Monochromes",
    title: "Brain Blossom Heavyweight Drape",
    image: "theme-minimalism.jpg",
    alt: "Model wearing the Brain Blossom graphic T-shirt",
  },
  {
    productId: "women-typography-tee-2",
    eyebrow: "Architectural Tailoring",
    title: "Pleated Knife Lines & Wide Cuts",
    image: "curated.png",
    alt: "Model wearing a black Attention Wore Differently T-shirt",
  },
];

function arrivalCard(config, product) {
  const productImages = Array.isArray(product.images)
    ? product.images.filter(
        (filename) =>
          typeof filename === "string" &&
          filename.trim() &&
          !filename.includes("/") &&
          !filename.includes("\\")
      )
    : [];
  const productImage = productImages[0];
  if (!productImage || !Number.isFinite(product.price)) {
    console.warn(
      `Skipping homepage product with missing image or price: ${config.id}`
    );
    return "";
  }

  const name = config.displayName || product.name;
  const isSaved = readWishlistIds().includes(product.id);
  return `
    <article class="home-product-card">
      <a class="home-product-card__link" href="${productUrl(product.id)}">
        <div class="home-product-card__image-wrap">
          <img
            class="home-product-card__image"
            src="${image(productImage)}"
            data-product-images="${productImages.map(encodeURIComponent).join(",")}"
            alt="${product.name}"
            loading="lazy"
          >

          <button
            class="home-product-card__favorite"
            type="button"
            aria-label="${isSaved ? "Remove" : "Add"} ${name} ${isSaved ? "from" : "to"} wishlist"
            aria-pressed="${isSaved}"
            data-wishlist-toggle="${product.id}"
          >${isSaved ? "♥" : "♡"}</button>
        </div>

        <div class="home-product-card__details">
          <h3 class="home-product-card__name">${name}</h3>
          <span class="home-product-card__price">${money(product.price)}</span>
          <span class="home-product-card__indicators" aria-hidden="true">
            <span></span><span></span><span></span>
          </span>
        </div>
      </a>
    </article>
  `;
}

function themeCard(theme) {
  return `
    <a
      class="home-theme-card"
      href="pages/collections/all.html?theme=${theme.theme}"

    >
      <div class="home-theme-card__image-wrap">
        <img
          class="home-theme-card__image"
          src="${image(theme.image)}"
          alt=""
          loading="lazy"
        >
      </div>
      <h3 class="home-theme-card__name">${theme.name}</h3>
    </a>
  `;
}

function curatedCard(edit) {
  return `
    <article class="home-curated-card">
      <a class="home-curated-card__link" href="${productUrl(edit.productId)}">
        <div class="home-curated-card__image-wrap">
          <img
            class="home-curated-card__image"
            src="${image(edit.image)}"
            alt="${edit.alt}"
            loading="lazy"
          >
        </div>
        <div class="home-curated-card__content">
          <p class="home-curated-card__eyebrow">${edit.eyebrow}</p>
          <h3 class="home-curated-card__title">${edit.title}</h3>
          <span class="home-curated-card__cta">View Capsule Piece →</span>
        </div>
      </a>
    </article>
  `;
}

function arrivalCards(products) {
  return ARRIVAL_PRODUCTS.map((config) => {
    const product = products.get(config.id);
    return product ? arrivalCard(config, product) : "";
  }).join("");
}

function homepageMarkup(products) {
  const tickerItems = Array.from(
    { length: 10 },
    () => `<span class="home-ticker__item">NEW ARRIVAL</span>`
  ).join("");

  return `
        <section class="home-hero" aria-label="Featured Double Dot collection">
      ${heroSlides
        .map(
          (slide, i) => `
        <div class="home-hero__slide${i === 0 ? " is-active" : ""}" aria-hidden="${i !== 0}" style="--rx:${slide.rect.x}%; --ry:${slide.rect.y}%; --rw:${slide.rect.w}%; --rh:${slide.rect.h}%">
          <div class="home-hero__rectangle" aria-hidden="true"></div>
          <div class="home-hero__tag" aria-hidden="true">${slide.caption.map((line) => `<span>${line}</span>`).join("")}</div>
          <img
            class="home-hero__image"
            src="${image(slide.image)}"
            alt="${slide.alt}"
            style="--focus: ${slide.focus}"
            ${i === 0 ? 'fetchpriority="high"' : ""}
          >
          <div class="home-hero__window" aria-hidden="true">
            <img class="home-hero__color-reveal" src="${image(slide.image)}" alt="" style="--focus: ${slide.focus}">
          </div>
        </div>`
        )
        .join("")}
    </section>

    <div class="home-ticker" aria-label="New arrivals">
      <div class="home-ticker__track">${tickerItems}${tickerItems}</div>
    </div>

    <section class="home-arrivals" id="new-arrivals" aria-label="New arrivals" hidden>
      <div class="home-arrivals__grid">
        ${arrivalCards(products)}
      </div>
    </section>

    <section class="home-gender" id="categories" aria-label="Shop collections">
  <a class="home-gender-card home-gender-card--him" href="pages/collections/all.html?audience=men">
    <span class="home-gender-card__bg" aria-hidden="true">
      <span class="home-gender-card__word">Him</span>
    </span>
    <img
      class="home-gender-card__model"
      src="${image("minimalism_11-3-115.png")}"
      alt=""
      loading="lazy"
    >
    <span class="home-gender-card__for">For</span>
    <span class="home-gender-card__label">Him</span>
    <span class="home-gender-card__cta">Shop Collection <span aria-hidden="true">→</span></span>
  </a>

  <a class="home-gender-card home-gender-card--her" href="pages/collections/all.html?audience=women">
    <span class="home-gender-card__bg" aria-hidden="true">
      <span class="home-gender-card__word">Her</span>
    </span>
    <img
      class="home-gender-card__model"
      src="${image("typo_1-1-113.png")}"
      alt=""
      loading="lazy"
    >
    <span class="home-gender-card__for">For</span>
    <span class="home-gender-card__label">Her</span>
    <span class="home-gender-card__cta">Shop Collection <span aria-hidden="true">→</span></span>
  </a>
</section>

    <section class="home-themes" aria-labelledby="home-themes-title">
      <h2 class="home-section-heading" id="home-themes-title">Shop by Theme</h2>
      <div class="home-themes__track">
        ${themes.map(themeCard).join("")}
      </div>
    </section>

    <section class="home-curated" aria-labelledby="home-curated-title">
      <h2 class="home-section-heading" id="home-curated-title">Curated Edit</h2>
      <div class="home-curated__grid">
        ${curatedEdits.map(curatedCard).join("")}
      </div>
    </section>

    <section class="home-story" aria-labelledby="home-story-title">
      <div class="home-story__copy">
        <p class="home-story__eyebrow">Brand Philosophy</p>
        <h2 class="home-story__title" id="home-story-title">
          The Balance of Structure and Artistic Expression
        </h2>
        <p class="home-story__paragraph">
          DOUBLE DOTS was founded on the belief that everyday clothing should
          be a sculptural canvas. We merge clean architectural silhouettes with
          evocative illustrative art — from surreal minimalism to retro graphic
          portraiture.
        </p>
        <p class="home-story__paragraph">
          Each garment is produced with custom-knit 240+ GSM ring-spun combed
          cotton, finished with drop-shoulder geometric proportions and
          water-based silk screens that breathe with the fabric.
        </p>

        <div class="home-story__values">
          <div>
            <h3>240+ GSM</h3>
            <p>Heavyweight structured single-jersey knit</p>
          </div>
          <div>
            <h3>100% Cotton</h3>
            <p>Combed organic fibers, zero synthetic blend</p>
          </div>
          <div>
            <h3>Custom Cut</h3>
            <p>Drop-shoulder genderless oversized patterns</p>
          </div>
        </div>
      </div>

      <img
        class="home-story__image"
        src="${image("node-77.png")}"
        alt="Double Dot studio collection"
        loading="lazy"
      >
    </section>

    <section class="home-newsletter" aria-labelledby="home-newsletter-title">
      <div class="home-newsletter__inner">
        <div>
          <h2 id="home-newsletter-title">Join the Double Dots Inner Circle</h2>
          <p>
            Subscribe for private capsule releases, studio exhibitions, and
            10% off your first acquisition.
          </p>
        </div>

        <form class="home-newsletter__form" data-newsletter-form>
          <label class="visually-hidden" for="home-newsletter-email">
            Email address
          </label>
          <input
            id="home-newsletter-email"
            name="email"
            type="email"
            placeholder="Enter your email address"
            autocomplete="email"
            required
          >
          <button type="submit">Subscribe</button>
          <span data-newsletter-status aria-live="polite"></span>
        </form>
      </div>
    </section>

    
  `;
}

function readWishlistIds() {
  try {
    const saved = JSON.parse(localStorage.getItem("dd_wishlist") || "[]");
    if (!Array.isArray(saved)) return [];
    return saved
      .map((item) => (typeof item === "string" ? item : item?.id || item?.productId || ""))
      .filter((id) => typeof id === "string" && id);
  } catch {
    return [];
  }
}

function updateWishlistButtons(root) {
  const savedIds = readWishlistIds();
  root.querySelectorAll("[data-wishlist-toggle]").forEach((button) => {
    const isSaved = savedIds.includes(button.dataset.wishlistToggle);
    const productName =
      button.closest(".home-product-card")
        ?.querySelector(".home-product-card__name")
        ?.textContent.trim() ?? "item";
    button.setAttribute("aria-pressed", String(isSaved));
    button.textContent = isSaved ? "♥" : "♡";
    button.setAttribute(
      "aria-label",
      `${isSaved ? "Remove" : "Add"} ${productName} ${isSaved ? "from" : "to"} wishlist`
    );
  });
}

function setupWishlistButtons(root) {
  root.querySelectorAll("[data-wishlist-toggle]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();

      const savedIds = readWishlistIds();
      const productId = button.dataset.wishlistToggle;
      const isSaved = savedIds.includes(productId);
      const nextIds = isSaved
        ? savedIds.filter((id) => id !== productId)
        : [...savedIds, productId];

      try {
        localStorage.setItem("dd_wishlist", JSON.stringify(nextIds));
      } catch (error) {
        console.error("Could not update the homepage wishlist:", error);
        return;
      }

      window.dispatchEvent(
        new CustomEvent("site:wishlist:updated", {
          detail: { productIds: nextIds },
        })
      );
      updateWishlistButtons(root);
    });
  });

  window.addEventListener("storage", (event) => {
    if (event.key === "dd_wishlist") updateWishlistButtons(root);
  });
  window.addEventListener("site:wishlist:updated", () =>
    updateWishlistButtons(root)
  );
}

function setupProductImages(root) {
  root
    .querySelectorAll(".home-product-card__image[data-product-images]")
    .forEach((productImage) => {
      const candidates = productImage.dataset.productImages
        .split(",")
        .map((filename) => decodeURIComponent(filename));
      let nextCandidate = 1;

      productImage.addEventListener("error", () => {
        if (nextCandidate < candidates.length) {
          productImage.src = image(candidates[nextCandidate++]);
          return;
        }
        console.warn(
          `No available homepage image for ${productImage.alt || "product"}.`
        );
        productImage.remove();
      });
    });
}
function setupHeroSlider(root) {
  const slides = [...root.querySelectorAll(".home-hero__slide")];
  if (slides.length < 2) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  let index = 0;

  setInterval(() => {
    if (document.hidden) return;

    const current = slides[index];
    index = (index + 1) % slides.length;
    const next = slides[index];

    current.classList.remove("is-active");
    current.setAttribute("aria-hidden", "true");
    current.classList.add("is-leaving");
    next.classList.remove("is-leaving");
    next.classList.add("is-active");
    next.setAttribute("aria-hidden", "false");

    setTimeout(() => current.classList.remove("is-leaving"), 900);
  }, 3300);
}
export async function mountHomePage() {
  const root = document.getElementById("home-page");
  if (!root) return;

  // Render the editorial sections immediately, even while products load.
  root.innerHTML = homepageMarkup(new Map());
  root.removeAttribute("aria-busy");
  setupHeroSlider(root);
  const newsletterForm = root.querySelector("[data-newsletter-form]");
  const newsletterStatus = root.querySelector("[data-newsletter-status]");

  newsletterForm?.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!newsletterForm.reportValidity()) return;

    if (newsletterStatus) {
      newsletterStatus.textContent =
        "Thanks for subscribing. You're on the list.";
    }

    newsletterForm.reset();
  });

  try {
    const products = await loadHomepageProducts();
    const arrivals = root.querySelector(".home-arrivals");
    const grid = arrivals?.querySelector(".home-arrivals__grid");
    if (grid) {
      grid.innerHTML = arrivalCards(products);
      arrivals.hidden = !grid.querySelector(".home-product-card");
      setupWishlistButtons(grid);
      setupProductImages(grid);
    }
  } catch (error) {
    console.error("Could not load homepage products:", error);
  }
}
