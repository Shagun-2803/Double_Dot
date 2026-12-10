import { mountHomePage } from "./pages/home.js";

(() => {
  "use strict";

  function loadNavigation() {
    if (document.querySelector("[data-site-navigation-script]")) return;

    const navigationScript = document.createElement("script");
    navigationScript.src = new URL("./navigation.js", import.meta.url).href;
    navigationScript.dataset.siteNavigationScript = "";
    navigationScript.async = false;

    navigationScript.addEventListener("error", () => {
      console.error("Could not load js/navigation.js.");
    });

    document.head.append(navigationScript);
  }

  function startHomepage() {
    try {
      mountHomePage();
    } catch (error) {
      console.error("Could not render the Double Dot homepage:", error);
    }

    loadNavigation();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startHomepage, { once: true });
  } else {
    startHomepage();
  }
})();