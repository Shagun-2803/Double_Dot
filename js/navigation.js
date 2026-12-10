(() => {
  "use strict";

  const currentScript =
    document.currentScript ||
    document.querySelector('script[src$="/js/navigation.js"]');

  if (!currentScript?.src) {
    console.error("navigation.js could not determine the project root.");
    return;
  }

  const projectRoot = new URL("../", currentScript.src);
  const headerUrl = new URL("components/header.html", projectRoot);
  const headerCssUrl = new URL("css/pages/header.css", projectRoot);
  const cartDrawerCssUrl = new URL("css/pages/cart-drawer.css", projectRoot);
  const menuId = "site-header-menu";
  const cartDrawerId = "site-cart-drawer";

  function projectUrl(path) {
    return new URL(path, projectRoot).href;
  }

  function loadHeaderStyles() {
    if (document.querySelector("[data-site-header-styles]")) return;

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = headerCssUrl.href;
    link.dataset.siteHeaderStyles = "";
    document.head.append(link);
  }

  function loadCartDrawerStyles() {
    if (document.querySelector("[data-site-cart-drawer-styles]")) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = cartDrawerCssUrl.href;
    link.dataset.siteCartDrawerStyles = "";
    document.head.append(link);
  }

  function readCart() {
    try {
      const items = JSON.parse(localStorage.getItem("dd_cart") || "[]");
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  }

  function formatCartPrice(value) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(Number(value) || 0);
  }

  function makeCartButton(label, text, className) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.setAttribute("aria-label", label);
    button.textContent = text;
    return button;
  }

  function setupCartDrawer() {
    loadCartDrawerStyles();

    let backdrop = document.querySelector("[data-cart-drawer-backdrop]");
    let drawer = document.getElementById(cartDrawerId);
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.className = "cart-drawer-backdrop";
      backdrop.dataset.cartDrawerBackdrop = "";
      backdrop.hidden = true;
      backdrop.setAttribute("aria-hidden", "true");
      document.body.append(backdrop);
    }
    if (!drawer) {
      drawer = document.createElement("aside");
      drawer.id = cartDrawerId;
      drawer.className = "cart-drawer";
      drawer.setAttribute("role", "dialog");
      drawer.setAttribute("aria-modal", "true");
      drawer.setAttribute("aria-labelledby", "site-cart-drawer-title");
      drawer.setAttribute("aria-hidden", "true");
      drawer.inert = true;
      document.body.append(drawer);
    }
    const render = () => {
      const items = readCart();
      drawer.classList.toggle("cart-drawer--empty", items.length === 0);
      drawer.replaceChildren();
      const header = document.createElement("header");
      header.className = `cart-drawer__header${items.length ? "" : " cart-drawer__header--empty"}`;
      const title = document.createElement("h2");
      title.id = "site-cart-drawer-title";
      title.textContent = "Your Bag";
      const close = makeCartButton("Close shopping bag", "‹", "cart-drawer__close");
      close.addEventListener("click", closeDrawer);
      header.append(title, close);
      drawer.append(header);

      const list = document.createElement("div");
      list.className = `cart-drawer__items${items.length ? "" : " cart-drawer__items--empty"}`;
      if (!items.length) {
        const empty = document.createElement("section");
        empty.className = "cart-drawer__empty";
        empty.setAttribute("aria-labelledby", "site-cart-drawer-empty-title");
        empty.innerHTML = `
          <svg class="cart-drawer__empty-icon" viewBox="0 0 32 36" fill="none" aria-hidden="true">
            <path d="M5.5 12.5h21l1.6 20H3.9l1.6-20Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
            <path d="M11 14V8a5 5 0 0 1 10 0v6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
          <h3 id="site-cart-drawer-empty-title">Your bag is currently empty</h3>
          <p>Discover our minimal cuts and signature graphic<br>artworks.</p>
          <nav class="cart-drawer__empty-actions" aria-label="Shop collections">
            <a class="cart-drawer__empty-link cart-drawer__empty-link--primary" href="${projectUrl("pages/collections/all.html?audience=men")}">Shop Men</a>
            <a class="cart-drawer__empty-link" href="${projectUrl("pages/collections/all.html?audience=women")}">Shop Women</a>
          </nav>`;
        list.append(empty);
      }
      items.forEach((item, index) => {
        const row = document.createElement("article");
        row.className = "cart-drawer__item";
        const image = document.createElement("img");
        image.className = "cart-drawer__image";
        image.src = item.image || "";
        image.alt = item.name || "Product";
        const info = document.createElement("div");
        info.className = "cart-drawer__info";
        const top = document.createElement("div");
        top.className = "cart-drawer__item-top";
        const name = document.createElement("h3");
        name.textContent = item.name || "Product";
        const remove = makeCartButton("Remove item", "×", "cart-drawer__remove");
        remove.addEventListener("click", () => updateItem(index, 0));
        top.append(name, remove);
        const variant = document.createElement("p");
        variant.className = "cart-drawer__variant";
        const details = [];
        if (item.size) details.push(`Size: ${item.size}`);
        if (item.color) details.push(`${item.color} color`);
        variant.textContent = details.join("  •  ");
        const bottom = document.createElement("div");
        bottom.className = "cart-drawer__item-bottom";
        const quantity = document.createElement("div");
        quantity.className = "cart-drawer__quantity";
        const minus = makeCartButton("Decrease quantity", "−", "cart-drawer__quantity-button");
        minus.disabled = Number(item.qty) <= 1;
        minus.addEventListener("click", () => updateItem(index, Math.max(1, Number(item.qty || 1) - 1)));
        const count = document.createElement("span");
        count.textContent = String(Number(item.qty) || 1);
        const plus = makeCartButton("Increase quantity", "+", "cart-drawer__quantity-button");
        plus.addEventListener("click", () => updateItem(index, (Number(item.qty) || 1) + 1));
        quantity.append(minus, count, plus);
        const price = document.createElement("strong");
        price.className = "cart-drawer__price";
        price.textContent = formatCartPrice((Number(item.price) || 0) * (Number(item.qty) || 1));
        bottom.append(quantity, price);
        info.append(top, variant, bottom);
        row.append(image, info);
        list.append(row);
      });
      drawer.append(list);

      if (items.length) {
        const footer = document.createElement("footer");
        footer.className = "cart-drawer__footer";
        const checkout = document.createElement("a");
        checkout.className = "cart-drawer__checkout";
        checkout.href = projectUrl("pages/checkout/cart.html");
        checkout.textContent = "View Bag & Checkout";
        footer.append(checkout);
        drawer.append(footer);
      }
    };

    const updateItem = (index, quantity) => {
      const items = readCart();
      if (!items[index]) return;
      if (quantity <= 0) items.splice(index, 1);
      else items[index].qty = quantity;
      localStorage.setItem("dd_cart", JSON.stringify(items));
      const count = items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
      window.dispatchEvent(new CustomEvent("site:cart:updated", { detail: { items, count } }));
      render();
    };

    let returnFocus = null;
    const openDrawer = () => {
      const alreadyOpen = drawer.classList.contains("is-open");
      render();
      if (!alreadyOpen) returnFocus = document.activeElement;
      backdrop.hidden = false;
      drawer.inert = false;
      drawer.setAttribute("aria-hidden", "false");
      document.body.classList.add("cart-drawer-open");
      requestAnimationFrame(() => {
        backdrop.classList.add("is-open");
        drawer.classList.add("is-open");
        drawer.querySelector(".cart-drawer__close")?.focus();
      });
    };
    function closeDrawer() {
      backdrop.classList.remove("is-open");
      drawer.classList.remove("is-open");
      drawer.setAttribute("aria-hidden", "true");
      drawer.inert = true;
      document.body.classList.remove("cart-drawer-open");
      returnFocus?.focus?.();
    }

    backdrop.addEventListener("click", closeDrawer);
    window.addEventListener("site:cart:open", (event) => {
      event.preventDefault();
      openDrawer();
    });
    window.addEventListener("site:cart:updated", () => {
      if (drawer.classList.contains("is-open")) render();
    });
    document.addEventListener("keydown", (event) => {
      if (!drawer.classList.contains("is-open")) return;
      if (event.key === "Escape") closeDrawer();
      if (event.key === "Tab") {
        const focusable = [...drawer.querySelectorAll("button:not(:disabled), a[href], [tabindex]:not([tabindex='-1'])")];
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
  }

  function resolveHeaderAssets(header) {
    header.querySelectorAll("img[src]").forEach((image) => {
      image.src = new URL(image.getAttribute("src"), headerUrl).href;
    });
  }

  function normalizeHeaderLinks(header) {
    header.querySelectorAll("a[href]").forEach((link) => {
      const href = link.getAttribute("href");

      if (href === "#/") {
        link.href = projectUrl("index.html");
      } else if (href && !href.startsWith("#")) {
        link.href = projectUrl(href);
      }
    });
  }

  function findSection(sectionName) {
    return (
      document.getElementById(sectionName) ||
      document.querySelector(`[data-section="${sectionName}"]`)
    );
  }

  function goToHomeSection(sectionName) {
    const section = findSection(sectionName);

    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const homeUrl = new URL("index.html", projectRoot);
    homeUrl.hash = sectionName;
    window.location.assign(homeUrl.href);
  }

  function setupScrollLinks(header) {
    header.querySelectorAll("[data-header-scroll]").forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        goToHomeSection(link.dataset.headerScroll);
      });
    });
  }

  function createMenu() {
    const backdrop = document.createElement("div");
    backdrop.className = "site-menu-backdrop";

    const menu = document.createElement("aside");
    menu.className = "site-menu";
    menu.id = menuId;
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-modal", "true");
    menu.setAttribute("aria-label", "Main menu");

    const closeButton = document.createElement("button");
    closeButton.className = "site-menu__close";
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close menu");

    const nav = document.createElement("nav");
    nav.className = "site-menu__links";
    nav.setAttribute("aria-label", "Menu");

    const menuItems = [
      ["Home", "index.html"],
      ["Men", "pages/collections/all.html?audience=men"],
      ["Women", "pages/collections/all.html?audience=women"],
      ["About Us", "pages/information/about.html"],
      ["Contact us", "pages/information/contact.html"],
      ["Shopping Bag", "pages/checkout/cart.html"],
    ];

    menuItems.forEach(([label, path]) => {
      const link = document.createElement("a");
      link.href = projectUrl(path);
      link.textContent = label;
      nav.append(link);
    });

    const footer = document.createElement("p");
    footer.className = "site-menu__footer";
    footer.innerHTML =
      "Architectural drapes. 100% Combed Cotton.<br>Heavy 240 GSM.";

    const socials = document.createElement("div");
    socials.className = "site-menu__socials";

    ["Instagram", "Behance", "Pinterest"].forEach((label) => {
      const item = document.createElement("span");
      item.textContent = label;
      socials.append(item);
    });

    menu.append(closeButton, nav, footer, socials);
    document.body.append(backdrop, menu);

    return { backdrop, menu, closeButton };
  }

  function setupMenu(header) {
    const menuButton = header.querySelector('[data-header-action="menu"]');
    if (!menuButton) return;

    menuButton.setAttribute("aria-controls", menuId);

    let menuElements = null;
    let previousFocus = null;
    let previousOverflow = "";

    function closeMenu() {
      if (!menuElements) return;

      menuElements.backdrop.remove();
      menuElements.menu.remove();
      menuElements = null;

      menuButton.setAttribute("aria-expanded", "false");
      document.documentElement.style.overflow = previousOverflow;

      if (previousFocus?.isConnected) previousFocus.focus();
    }

    function openMenu() {
      if (menuElements) {
        closeMenu();
        return;
      }

      previousFocus = document.activeElement;
      previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";

      menuElements = createMenu();
      menuButton.setAttribute("aria-expanded", "true");

      menuElements.backdrop.addEventListener("click", closeMenu);
      menuElements.closeButton.addEventListener("click", closeMenu);

      menuElements.menu.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          closeMenu();
          return;
        }

        if (event.key !== "Tab") return;

        const focusable = [
          ...menuElements.menu.querySelectorAll("a[href], button:not([disabled])"),
        ];

        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });

      menuElements.menu.querySelector("a")?.focus();
    }

    menuButton.addEventListener("click", openMenu);
  }

  function openSearchPanel() {
    if (document.querySelector(".site-search-dialog")) return;

    const dialog = document.createElement("dialog");
    dialog.className = "site-search-dialog";
    dialog.style.cssText =
      "position:fixed;inset:0 0 0 auto;margin:0;border:0;" +
      "width:min(460px,100vw);max-width:100vw;height:100dvh;" +
      "max-height:100dvh;padding:32px;background:#fff;color:#111;" +
      "box-shadow:-8px 0 40px #0002;";

    const form = document.createElement("form");
    form.setAttribute("role", "search");
    form.style.cssText = "display:grid;gap:20px;";

    const heading = document.createElement("h2");
    heading.textContent = "Search";
    heading.style.cssText =
      "margin:0;font:500 24px 'Space Grotesk',Arial,sans-serif;";

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.textContent = "Close";
    closeButton.setAttribute("aria-label", "Close search");
    closeButton.style.cssText =
      "position:absolute;top:24px;right:24px;border:0;" +
      "background:transparent;color:#111;cursor:pointer;";

    const label = document.createElement("label");
    label.htmlFor = "site-search-input";
    label.textContent = "Search the collection";

    const input = document.createElement("input");
    input.id = "site-search-input";
    input.name = "q";
    input.type = "search";
    input.autocomplete = "off";
    input.placeholder = "Enter a search term";
    input.style.cssText =
      "width:100%;padding:14px;border:1px solid #999;background:#fff;";

    const status = document.createElement("p");
    status.setAttribute("aria-live", "polite");
    status.style.cssText = "margin:0;font:14px Arial,sans-serif;";

    form.append(heading, label, input, status);
    dialog.append(closeButton, form);
    document.body.append(dialog);

    closeButton.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => dialog.remove());

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      const searchEvent = new CustomEvent("site:search:submit", {
        cancelable: true,
        detail: { query: input.value.trim() },
      });

      const notHandled = window.dispatchEvent(searchEvent);
      if (notHandled) {
        status.textContent = "Search is not connected yet.";
      }
    });

    dialog.showModal();
    input.focus();
  }

  function setupHeaderActions(header) {
    const searchButton = header.querySelector(
      '[data-header-action="search"]'
    );
    const cartButton = header.querySelector('[data-header-action="cart"]');

    searchButton?.addEventListener("click", () => {
      const searchEvent = new CustomEvent("site:search:open", {
        cancelable: true,
      });

      if (window.dispatchEvent(searchEvent)) {
        openSearchPanel();
      }
    });

    cartButton?.addEventListener("click", () => {
      const cartEvent = new CustomEvent("site:cart:open", {
        cancelable: true,
      });

      if (window.dispatchEvent(cartEvent)) {
        window.location.assign(projectUrl("pages/checkout/cart.html"));
      }
    });

    window.addEventListener("site:cart:updated", (event) => {
      const countElement = header.querySelector("[data-cart-count]");
      if (!countElement) return;

      const detail = event.detail;
      let count = 0;

      if (typeof detail === "number") {
        count = detail;
      } else if (Array.isArray(detail)) {
        count = detail.reduce(
          (total, item) => total + (Number(item.qty) || 0),
          0
        );
      } else if (detail && typeof detail.count === "number") {
        count = detail.count;
      } else if (detail && Array.isArray(detail.items)) {
        count = detail.items.reduce(
          (total, item) => total + (Number(item.qty) || 0),
          0
        );
      }

      countElement.textContent = `(${count})`;
      cartButton?.setAttribute(
        "aria-label",
        `Open shopping bag, ${count} items`
      );
    });

    // Cart pages can emit their initial update before the shared header mounts.
    // Read persisted cart data here so the badge is correct on every page load.
    try {
      const items = JSON.parse(localStorage.getItem("dd_cart") || "[]");
      const count = Array.isArray(items)
        ? items.reduce((total, item) => total + (Number(item?.qty) || 0), 0)
        : 0;
      const countElement = header.querySelector("[data-cart-count]");
      if (countElement) countElement.textContent = `(${count})`;
      cartButton?.setAttribute(
        "aria-label",
        `Open shopping bag, ${count} items`
      );
    } catch {
      const countElement = header.querySelector("[data-cart-count]");
      if (countElement) countElement.textContent = "(0)";
    }
  }

  async function mountHeader() {
    loadHeaderStyles();
    setupCartDrawer();

    let header = document.querySelector("[data-site-header]");

    if (!header) {
      try {
        const response = await fetch(headerUrl.href);

        if (!response.ok) {
          throw new Error(`Header request failed with status ${response.status}`);
        }

        const html = await response.text();
        const parsed = new DOMParser().parseFromString(html, "text/html");
        header = parsed.querySelector("[data-site-header]");

        if (!header) {
          throw new Error(
            "components/header.html has no [data-site-header] element"
          );
        }

        resolveHeaderAssets(header);
        normalizeHeaderLinks(header);
        document.body.prepend(header);
      } catch (error) {
        console.error("Could not load the shared header:", error);
        return;
      }
    } else {
      resolveHeaderAssets(header);
      normalizeHeaderLinks(header);
    }

    if (header.dataset.headerInitialized === "true") return;
    header.dataset.headerInitialized = "true";

    setupMenu(header);
    setupHeaderActions(header);
    setupScrollLinks(header);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountHeader, { once: true });
  } else {
    mountHeader();
  }
})();
