// Site root = the folder one level above /js, no matter which page loads this file.
const ROOT = new URL("../", import.meta.url);

const FOOTER_HTML = new URL("components/footer.html", ROOT);
const FOOTER_CSS = new URL("css/pages/footer.css", ROOT);

function loadStylesheet(url) {
  if ([...document.styleSheets].some((s) => s.href === url.href)) return;
  if (document.querySelector(`link[href="${url.href}"]`)) return;

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = url.href;
  document.head.appendChild(link);
}

// footer.html is written with paths relative to the site root.
// Rewrite them so they work from /index.html and /pages/**/*.html alike.
function fixPaths(container) {
  container.querySelectorAll("a[href]").forEach((a) => {
    const href = a.getAttribute("href");
    if (/^(https?:|mailto:|tel:)/.test(href)) return;

    // "#new-arrivals" etc. only exist on the homepage
    a.href = href.startsWith("#")
      ? new URL("index.html" + href, ROOT).href
      : new URL(href, ROOT).href;
  });

  container.querySelectorAll("img[src]").forEach((img) => {
    const src = img.getAttribute("src");
    if (/^(https?:|data:)/.test(src)) return;
    img.src = new URL(src, ROOT).href;
  });
}

export async function mountFooter(target = "#site-footer") {
  const host =
    typeof target === "string" ? document.querySelector(target) : target;
  if (!host) return;

  loadStylesheet(FOOTER_CSS);

  try {
    const response = await fetch(FOOTER_HTML);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    host.innerHTML = await response.text();
    fixPaths(host);
  } catch (error) {
    console.error("Footer failed to load:", error);
  }
}

// Auto-mount so pages only need the <script> tag.
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => mountFooter());
} else {
  mountFooter();
}