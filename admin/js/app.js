
import { api } from "./api.js";

export { api };

const loginForm = document.querySelector("#admin-login-form");
const emailInput = document.querySelector("#admin-email");
const passwordInput = document.querySelector("#admin-password");
const loginMessage = document.querySelector("#login-message");
const loginButton = document.querySelector("#sign-in-button");
const loginPanel = document.querySelector(".login-panel");
const main = document.querySelector("#main");

let submitting = false;
let checkingSession = false;
let loggingOut = false;

let currentAdmin = null;
let currentPage = 1;
const pageLimit = 10;
let currentSearch = "";
let currentStatus = "";
let productRequestId = 0;
let searchTimer = null;

function createElement(tag, className = "", text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function showMessage(text, state = "error") {
  loginMessage.textContent = text;
  loginMessage.dataset.state = state;
}

function clearMessage() {
  loginMessage.textContent = "";
  delete loginMessage.dataset.state;
}

function setLoginLoading(loading, text = "Sign In") {
  loginButton.disabled = loading;
  loginButton.textContent = loading ? text : "Sign In";
}

function showLogin() {
  document.querySelector("#admin-dashboard")?.remove();
  document.querySelector("#product-editor")?.remove();

  main.classList.add("login-layout");
  loginPanel.hidden = false;
  document.querySelector("#catalog-order-manager")?.remove();
}

function showDashboard(admin) {
  currentAdmin = admin;

  loginPanel.hidden = true;
  document.querySelector("#product-editor")?.remove();
  document.querySelector("#admin-dashboard")?.remove();
  document.querySelector("#catalog-order-manager")?.remove();
  main.classList.remove("login-layout");

  const dashboard = createElement("section", "admin-dashboard");
  dashboard.id = "admin-dashboard";

  const heading = createElement("div", "dashboard-heading");
  const headingContent = createElement("div");

  headingContent.append(
    createElement("h1", "", "Products"),
    createElement("p", "", `Signed in as ${admin.email || "Admin"}`)
  );

  const headingActions = createElement("div", "editor-actions");

  const addButton = createElement(
    "button",
    "add-product-button",
    "Add Product"
  );
  addButton.type = "button";
  addButton.addEventListener("click", () => openProductEditor());
  const orderButton = createElement(
  "button",
  "editor-secondary-button",
  "Manage Order"
);
orderButton.type = "button";
orderButton.addEventListener("click", openCatalogOrder);
  const logoutButton = createElement(
    "button",
    "sign-in-button",
    "Log Out"
  );
  logoutButton.type = "button";
  logoutButton.addEventListener("click", handleLogout);

headingActions.append(addButton, orderButton, logoutButton);
  heading.append(headingContent, headingActions);

  const toolbar = createElement("div", "product-toolbar");

  const searchInput = createElement("input");
  searchInput.type = "search";
  searchInput.placeholder = "Search products by name or ID...";
  searchInput.setAttribute("aria-label", "Search products");

  const statusFilter = createElement("select");
  statusFilter.setAttribute("aria-label", "Filter products by status");

  [
    ["", "All statuses"],
    ["draft", "Draft"],
    ["active", "Active"],
    ["archived", "Archived"]
  ].forEach(([value, label]) => {
    const option = createElement("option", "", label);
    option.value = value;
    statusFilter.appendChild(option);
  });

  toolbar.append(searchInput, statusFilter);

  const dashboardMessage = createElement(
    "p",
    "dashboard-message",
    "Loading products..."
  );
  dashboardMessage.id = "dashboard-message";
  dashboardMessage.setAttribute("role", "status");
  dashboardMessage.setAttribute("aria-live", "polite");

  const tableWrapper = createElement("div", "product-table-wrapper");
  const table = createElement("table", "product-table");
  const tableHead = createElement("thead");
  const headerRow = createElement("tr");

  [
    "Image",
    "Product",
    "Audience",
    "Fit",
    "Price",
    "Status",
    "Position",
    "Actions"
  ].forEach((label) => {
    headerRow.appendChild(createElement("th", "", label));
  });

  tableHead.appendChild(headerRow);

  const tableBody = createElement("tbody");
  tableBody.id = "product-table-body";

  table.append(tableHead, tableBody);
  tableWrapper.appendChild(table);

  const pagination = createElement("div", "pagination");
  const pageInfo = createElement("span", "", "");
  pageInfo.id = "page-info";

  const paginationControls = createElement(
    "div",
    "pagination-controls"
  );

  const previousButton = createElement("button", "", "Previous");
  previousButton.type = "button";
  previousButton.disabled = true;

  const nextButton = createElement("button", "", "Next");
  nextButton.type = "button";
  nextButton.disabled = true;

  paginationControls.append(previousButton, nextButton);
  pagination.append(pageInfo, paginationControls);

  dashboard.append(
    heading,
    toolbar,
    dashboardMessage,
    tableWrapper,
    pagination
  );

  main.appendChild(dashboard);

  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);

    searchTimer = setTimeout(() => {
      currentSearch = searchInput.value.trim();
      currentPage = 1;
      loadProducts();
    }, 300);
  });

  statusFilter.addEventListener("change", () => {
    currentStatus = statusFilter.value;
    currentPage = 1;
    loadProducts();
  });

  previousButton.addEventListener("click", () => {
    if (currentPage > 1) {
      currentPage--;
      loadProducts();
    }
  });

  nextButton.addEventListener("click", () => {
    const totalPages = Number(nextButton.dataset.totalPages || 0);

    if (currentPage < totalPages) {
      currentPage++;
      loadProducts();
    }
  });

  loadProducts();
}

function formatValue(value) {
  if (value === null || value === undefined || value === "") {
    return "Not set";
  }

  if (Array.isArray(value)) {
    return value.length ? value.join(", ") : "Not set";
  }

  return String(value);
}

function formatPrice(value) {
  if (value === null || value === undefined || value === "") {
    return "Not set";
  }

  return `₹${String(value)}`;
}

function createProductRow(item) {
  const product = item.product || {};
  const row = createElement("tr");

  const imageCell = createElement("td");
  const image = createElement("img", "product-thumbnail");

  const firstImage = Array.isArray(product.images)
    ? product.images[0]
    : null;

  if (firstImage) {
    image.src = `../assets/images/${encodeURIComponent(firstImage)}`;
    image.alt = `${product.name || "Product"} image`;
    image.loading = "lazy";

    image.addEventListener("error", () => {
      image.removeAttribute("src");
      image.alt = "Image unavailable";
    }, { once: true });
  } else {
    image.alt = "No product image";
  }

  imageCell.appendChild(image);

  const productCell = createElement("td");
  productCell.append(
    createElement("span", "product-name", formatValue(product.name)),
    createElement("span", "product-id", formatValue(product.id))
  );

  const audienceCell = createElement(
    "td", "", formatValue(product.audience)
  );

  const fitCell = createElement(
    "td", "", formatValue(product.fit)
  );

  const priceCell = createElement(
    "td", "", formatPrice(product.price)
  );

  const statusCell = createElement("td");
  const statusBadge = createElement(
    "span", "product-status", formatValue(item.status)
  );
  statusBadge.dataset.status = item.status || "";
  statusCell.appendChild(statusBadge);

  const positionCell = createElement(
    "td", "", formatValue(item.catalog_position)
  );

  const actionsCell = createElement("td");
  const editButton = createElement(
    "button", "edit-product-button", "Edit"
  );

  editButton.type = "button";
  editButton.addEventListener("click", () => {
    openProductEditor(product.id);
  });

    const deleteButton = createElement(
    "button",
    "delete-product-button",
    "Delete"
  );

  deleteButton.type = "button";
  deleteButton.addEventListener("click", () => {
    deleteProductFromAdmin(product);
  });

  if (item.status === "draft" || item.status === "active") {
    const statusButton = createElement(
      "button",
      "edit-product-button",
      item.status === "draft" ? "Publish" : "Unpublish"
    );

    statusButton.type = "button";
    statusButton.addEventListener("click", () => {
      updateProductStatusFromAdmin(product, item.status);
    });

    actionsCell.appendChild(statusButton);
  }

  if (item.status !== "archived") {
    const archiveButton = createElement("button", "editor-secondary-button", "Archive");
    archiveButton.type = "button";
    archiveButton.addEventListener("click", () => updateProductStatusFromAdmin(product, item.status, "archived"));
    actionsCell.appendChild(archiveButton);
  }

  actionsCell.append(editButton, deleteButton);
  row.append(
    imageCell,
    productCell,
    audienceCell,
    fitCell,
    priceCell,
    statusCell,
    positionCell,
    actionsCell
  );

  return row;
}
async function deleteProductFromAdmin(product) {
  const confirmed = window.confirm(
    `Are you sure you want to permanently delete "${product.name}"?\n\nThis action cannot be undone.`
  );

  if (!confirmed) return;

  const dashboardMessage = document.querySelector("#dashboard-message");
  if (dashboardMessage) {
    dashboardMessage.textContent = "Deleting product...";
    delete dashboardMessage.dataset.state;
  }

  try {
    await api.delete(`/products/${encodeURIComponent(product.id)}`);

    await loadProducts();

    const message = document.querySelector("#dashboard-message");

    if (message) {
      message.textContent = `"${product.name}" was deleted successfully.`;
      message.dataset.state = "success";
    }
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      showLogin();
      showMessage("Your admin session has expired. Please sign in again.");
      return;
    }

    if (dashboardMessage) {
      dashboardMessage.textContent =
        error.message || "Unable to delete this product.";
      dashboardMessage.dataset.state = "error";
    }
  }
}
async function updateProductStatusFromAdmin(product, currentStatus, targetStatus) {
  const nextStatus = targetStatus ?? (currentStatus === "draft" ? "active" : "draft");
  const action = nextStatus === "archived" ? "archive" : nextStatus === "active" ? "publish" : "unpublish";

  const confirmed = window.confirm(
    `Are you sure you want to ${action} "${product.name}"?`
  );

  if (!confirmed) return;

  const dashboardMessage = document.querySelector("#dashboard-message");

  if (dashboardMessage) {
    dashboardMessage.textContent = nextStatus === "archived" ? "Archiving product..." :
      nextStatus === "active" ? "Publishing product..." : "Unpublishing product...";
    delete dashboardMessage.dataset.state;
  }

  try {
    await api.patch(
      `/admin/products/${encodeURIComponent(product.id)}/status`,
      { status: nextStatus }
    );

    await loadProducts();

    const message = document.querySelector("#dashboard-message");

    if (message) {
      message.textContent =
        nextStatus === "archived" ? `"${product.name}" was archived.` : nextStatus === "active"
          ? `"${product.name}" was published successfully.`
          : `"${product.name}" was moved back to Draft.`;

      message.dataset.state = "success";
    }
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      showLogin();
      showMessage("Your admin session has expired. Please sign in again.");
      return;
    }

    if (dashboardMessage) {
      dashboardMessage.textContent =
        error.message || "Unable to update product status.";
      dashboardMessage.dataset.state = "error";
    }
  }
}
async function loadProducts() {
  const dashboard = document.querySelector("#admin-dashboard");
  if (!dashboard) return;

  const requestId = ++productRequestId;

  const dashboardMessage = document.querySelector("#dashboard-message");
  const tableBody = document.querySelector("#product-table-body");
  const pageInfo = document.querySelector("#page-info");
  const previousButton = document.querySelector(
    ".pagination-controls button:first-child"
  );
  const nextButton = document.querySelector(
    ".pagination-controls button:last-child"
  );

  dashboardMessage.textContent = "Loading products...";
  delete dashboardMessage.dataset.state;
  tableBody.replaceChildren();

  const params = new URLSearchParams({
    page: String(currentPage),
    limit: String(pageLimit)
  });

  if (currentSearch) params.set("search", currentSearch);
  if (currentStatus) params.set("status", currentStatus);

  try {
    const result = await api.get(
      `/admin/products?${params.toString()}`
    );

    if (requestId !== productRequestId) return;

    if (!Array.isArray(result?.products) || !result?.pagination) {
      throw new Error("The API returned an unexpected product list.");
    }

    const products = result.products;
    const pagination = result.pagination;

    if (products.length === 0) {
      dashboardMessage.textContent = "No products found.";
    } else {
      dashboardMessage.textContent =
        `Showing ${products.length} of ${pagination.total} products.`;

      products.forEach((item) => {
        tableBody.appendChild(createProductRow(item));
      });
    }

    const totalPages = pagination.totalPages;

    pageInfo.textContent =
      `Page ${pagination.page} of ${totalPages} · ${pagination.total} products`;

    previousButton.disabled = pagination.page <= 1;
    nextButton.disabled =
      totalPages === 0 || pagination.page >= totalPages;

    nextButton.dataset.totalPages = String(totalPages);
  } catch (error) {
    if (requestId !== productRequestId) return;

    if (error.status === 401 || error.status === 403) {
      showLogin();
      showMessage("Your admin session has expired. Please sign in again.");
      return;
    }

    dashboardMessage.textContent =
      error.code === "NETWORK_ERROR"
        ? "Unable to connect to the API. Check that your backend is running."
        : error.message || "Unable to load products.";

    dashboardMessage.dataset.state = "error";
    pageInfo.textContent = "";
    previousButton.disabled = true;
    nextButton.disabled = true;
  }
}


async function fetchAllCatalogProducts() {
  const limit = 100;

  const first = await api.get(
    `/admin/products?page=1&limit=${limit}`
  );

  if (!Array.isArray(first?.products) || !first?.pagination) {
    throw new Error("Unexpected product list response.");
  }

  const products = [...first.products];
  const totalPages = Number(first.pagination.totalPages);
  const total = Number(first.pagination.total);

  if (!Number.isInteger(totalPages) || totalPages < 0 ||
      !Number.isInteger(total) || total < 0) {
    throw new Error("Invalid catalog pagination response.");
  }

  for (let page = 2; page <= totalPages; page++) {
    const result = await api.get(
      `/admin/products?page=${page}&limit=${limit}`
    );

    if (!Array.isArray(result?.products)) {
      throw new Error(`Unable to load catalog page ${page}.`);
    }

    products.push(...result.products);
  }

  if (products.length !== total) {
    throw new Error("Could not load the complete product catalog.");
  }

  const ids = products.map((item) => item?.product?.id);

  if (ids.some((id) => typeof id !== "string" || !id) ||
      new Set(ids).size !== ids.length) {
    throw new Error("The catalog contains missing or duplicate product IDs.");
  }

  return products;
}

function openCatalogOrder() {
  document.querySelector("#admin-dashboard")?.remove();
  document.querySelector("#product-editor")?.remove();
  document.querySelector("#catalog-order-manager")?.remove();

  const screen = createElement("section", "product-editor");
  screen.id = "catalog-order-manager";

  const heading = createElement("div", "editor-heading");
  const headingContent = createElement("div");

  headingContent.append(
    createElement("h1", "", "Manage Product Order"),
    createElement(
      "p",
      "",
      "Change the order in which products appear in your catalog."
    )
  );

  const headingActions = createElement("div", "editor-actions");

  const backButton = createElement(
    "button",
    "editor-secondary-button",
    "Back to Products"
  );
  backButton.type = "button";

  const logoutButton = createElement(
    "button",
    "sign-in-button",
    "Log Out"
  );
  logoutButton.type = "button";
  logoutButton.addEventListener("click", handleLogout);

  headingActions.append(backButton, logoutButton);
  heading.append(headingContent, headingActions);

  const message = createElement("p", "dashboard-message", "Loading all products...");
  message.id = "order-message";
  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");

  const wrapper = createElement("div", "product-table-wrapper");
  const table = createElement("table", "product-table");
  const thead = createElement("thead");
  const headerRow = createElement("tr");

  ["New Position", "Product", "Status", "Move"].forEach((label) => {
    headerRow.appendChild(createElement("th", "", label));
  });

  thead.appendChild(headerRow);

  const tbody = createElement("tbody");
  table.append(thead, tbody);
  wrapper.appendChild(table);

  const footer = createElement("div", "editor-actions");

  const saveButton = createElement(
    "button",
    "sign-in-button",
    "Save Order"
  );
  saveButton.type = "button";
  saveButton.disabled = true;

  footer.appendChild(saveButton);

  screen.append(heading, message, wrapper, footer);
  main.appendChild(screen);

  let orderItems = [];
  let hasChanges = false;
  let saving = false;

  backButton.addEventListener("click", () => {
    if (hasChanges &&
        !window.confirm("Discard your unsaved product order changes?")) {
      return;
    }

    showDashboard(currentAdmin);
  });

  function renderRows() {
    tbody.replaceChildren();

    orderItems.forEach((item, index) => {
      const product = item.product;
      const row = createElement("tr");

      row.appendChild(
        createElement("td", "", String(index + 1))
      );

      const productCell = createElement("td");
      productCell.append(
        createElement("span", "product-name", product.name || "Unnamed"),
        createElement("span", "product-id", product.id)
      );

      row.appendChild(productCell);

      row.appendChild(
        createElement("td", "", item.status || "Unknown")
      );

      const controlsCell = createElement("td");
      const controls = createElement("div", "order-move-controls");

      const upButton = createElement(
        "button",
        "edit-product-button",
        "Move Up"
      );
      upButton.type = "button";
      upButton.disabled = index === 0 || saving;
      upButton.setAttribute(
        "aria-label",
        `Move ${product.name} up`
      );

      upButton.addEventListener("click", () => {
        if (index === 0 || saving) return;

        [orderItems[index - 1], orderItems[index]] =
          [orderItems[index], orderItems[index - 1]];

        hasChanges = true;
        renderRows();
      });

      const downButton = createElement(
        "button",
        "edit-product-button",
        "Move Down"
      );
      downButton.type = "button";
      downButton.disabled =
        index === orderItems.length - 1 || saving;
      downButton.setAttribute(
        "aria-label",
        `Move ${product.name} down`
      );

      downButton.addEventListener("click", () => {
        if (index >= orderItems.length - 1 || saving) return;

        [orderItems[index], orderItems[index + 1]] =
          [orderItems[index + 1], orderItems[index]];

        hasChanges = true;
        renderRows();
      });

      controls.append(upButton, downButton);
      controlsCell.appendChild(controls);
      row.appendChild(controlsCell);

      tbody.appendChild(row);
    });

    saveButton.disabled = !hasChanges || saving;
  }

  saveButton.addEventListener("click", async () => {
    if (!hasChanges || saving) return;

    saving = true;
    saveButton.disabled = true;
    saveButton.textContent = "Saving...";
    message.textContent = "Saving the complete catalog order...";
    delete message.dataset.state;

    try {
      const productIds = orderItems.map(
        (item) => item.product.id
      );

      await api.put("/admin/products/order", { productIds });

      hasChanges = false;

      message.textContent = "Product order saved successfully.";
      message.dataset.state = "success";
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        showLogin();
        showMessage("Your admin session has expired. Please sign in again.");
        return;
      }

      message.textContent =
        error.message || "Unable to save the product order.";
      message.dataset.state = "error";
    } finally {
      saving = false;
      saveButton.textContent = "Save Order";
      saveButton.disabled = !hasChanges;
      renderRows();
    }
  });

  fetchAllCatalogProducts()
    .then((products) => {
      if (!document.querySelector("#catalog-order-manager")) return;

      orderItems = products;
      message.textContent =
        `${products.length} products loaded. Move products and save your order.`;

      renderRows();
    })
    .catch((error) => {
      if (!document.querySelector("#catalog-order-manager")) return;

      if (error.status === 401 || error.status === 403) {
        showLogin();
        showMessage("Your admin session has expired. Please sign in again.");
        return;
      }

      message.textContent =
        error.message || "Unable to load the complete catalog.";
      message.dataset.state = "error";
    });
}


function lines(value) {
  if (Array.isArray(value)) return value.join("\n");
  if (value === null || value === undefined) return "";
  return String(value);
}

function colorLines(value) {
  if (!Array.isArray(value)) return "";

  return value.map((color) => {
    const name = color.name || "";
    const colorValue = color.value || "";
    return colorValue ? `${name} | ${colorValue}` : name;
  }).join("\n");
}

function addEditorField(form, {
  key,
  label,
  value = "",
  type = "text",
  fullWidth = false,
  help = ""
}) {
  const wrapper = createElement(
    "div",
    `editor-field${fullWidth ? " full-width" : ""}`
  );

  const fieldLabel = createElement("label", "", label);
  fieldLabel.htmlFor = `editor-${key}`;

  let field;

  if (type === "textarea") {
    field = createElement("textarea");
  } else {
    field = createElement("input");
    field.type = type;
  }

  field.id = `editor-${key}`;
  field.name = key;
  field.dataset.key = key;
  field.value = value;

  if (key === "id") {
    field.required = true;
  }

  if (key === "name") {
    field.required = true;
  }

  if (help) {
    const helpText = createElement("small", "editor-help", help);
    field.setAttribute("aria-describedby", `help-${key}`);
    helpText.id = `help-${key}`;
    wrapper.append(fieldLabel, field, helpText);
  } else {
    wrapper.append(fieldLabel, field);
  }

  field.addEventListener("input", () => {
    field.dataset.dirty = "true";
  });

  form.appendChild(wrapper);
  return field;
}

function addColorEditor(container, records, form) {
  const panel = createElement("div", "editor-field");
  panel.appendChild(createElement("h3", "", "Colors"));
  const list = createElement("div");
  const rows = records.map(record => ({ ...record }));
  let dirty = false;
  function render() {
    list.replaceChildren();
    rows.forEach((record, index) => {
      const row = createElement("div", "editor-actions");
      for (const key of ["name", "value"]) {
        const input = createElement("input");
        input.placeholder = key === "name" ? "Color name" : "Color value";
        input.setAttribute("aria-label", input.placeholder);
        input.value = record[key] ?? "";
        input.addEventListener("input", () => { record[key] = input.value; dirty = true; });
        row.appendChild(input);
      }
      for (const [label, action] of [
        ["Up", () => { if (index > 0) [rows[index - 1], rows[index]] = [rows[index], rows[index - 1]]; }],
        ["Down", () => { if (index + 1 < rows.length) [rows[index + 1], rows[index]] = [rows[index], rows[index + 1]]; }],
        ["Remove", () => rows.splice(index, 1)]
      ]) {
        const button = createElement("button", "editor-secondary-button", label);
        button.type = "button";
        button.addEventListener("click", () => { action(); dirty = true; render(); });
        row.appendChild(button);
      }
      list.appendChild(row);
    });
  }
  const add = createElement("button", "editor-secondary-button", "Add color");
  add.type = "button";
  add.addEventListener("click", () => { rows.push({ id: null, name: null, value: null }); dirty = true; render(); });
  panel.append(list, add);
  container.appendChild(panel);
  render();
  form.getColorEdits = () => dirty ? rows.map(({ id, name, value }) => ({ id, name: name ?? null, ...(value == null ? {} : { value }) })) : undefined;
}

function buildEditorForm(product, mode, colorRecords = []) {
  const form = createElement("form", "editor-form");
  form.id = "product-form";

  const basicSection = createElement("section", "editor-section");
  basicSection.appendChild(createElement("h2", "", "Basic information"));

  const basicGrid = createElement("div", "editor-grid");

  addEditorField(basicGrid, {
    key: "id",
    label: "Product ID",
    value: product?.id || "",
    help: mode === "edit"
      ? "Product ID cannot be changed."
      : "Use a unique ID, such as relaxed-fit-shirt."
  });

  addEditorField(basicGrid, {
    key: "name",
    label: "Product name",
    value: product?.name || ""
  });

  addEditorField(basicGrid, {
    key: "audience",
    label: "Audience",
    value: lines(product?.audience),
    type: "textarea",
    help: "One audience per line, for example: men and women."
  });

  addEditorField(basicGrid, {
    key: "fit",
    label: "Fit",
    value: product?.fit || ""
  });

  addEditorField(basicGrid, {
    key: "theme",
    label: "Theme",
    value: product?.theme || ""
  });

  basicSection.appendChild(basicGrid);

  const priceSection = createElement("section", "editor-section");
  priceSection.appendChild(createElement("h2", "", "Pricing"));

  const priceGrid = createElement("div", "editor-grid");

  addEditorField(priceGrid, {
    key: "price",
    label: "Selling price (₹)",
    value: product?.price ?? "",
    type: "number"
  });

  addEditorField(priceGrid, {
    key: "originalPrice",
    label: "Original price (₹)",
    value: product?.originalPrice ?? "",
    type: "number"
  });

  priceSection.appendChild(priceGrid);

  const detailsSection = createElement("section", "editor-section");
  detailsSection.appendChild(createElement("h2", "", "Product details"));

  const detailsGrid = createElement("div", "editor-grid");

  addEditorField(detailsGrid, {
    key: "description",
    label: "Description",
    value: product?.description || "",
    type: "textarea",
    fullWidth: true
  });

  addEditorField(detailsGrid, {
    key: "fabric",
    label: "Fabric",
    value: product?.fabric || "",
    type: "textarea"
  });

  addEditorField(detailsGrid, {
    key: "care",
    label: "Care instructions",
    value: product?.care || "",
    type: "textarea"
  });

  addEditorField(detailsGrid, {
    key: "modelNotes",
    label: "Model notes",
    value: product?.modelNotes || "",
    type: "textarea"
  });

  detailsSection.appendChild(detailsGrid);

  const collectionsSection = createElement("section", "editor-section");
  collectionsSection.appendChild(
    createElement("h2", "", "Images and collections")
  );

  const collectionsGrid = createElement("div", "editor-grid");

  addEditorField(collectionsGrid, {
    key: "images",
    label: "Image filenames",
    value: lines(product?.images),
    type: "textarea",
    fullWidth: true,
    help: "One filename per line. Files must already exist in assets/images/. Use PNG, JPG or JPEG."
  });

  addEditorField(collectionsGrid, {
    key: "sizes",
    label: "Sizes",
    value: lines(product?.sizes),
    type: "textarea",
    help: "One size per line."
  });

  addEditorField(collectionsGrid, {
    key: "recommendations",
    label: "Recommended product IDs",
    value: lines(product?.recommendations),
    type: "textarea",
    help: "One existing product ID per line."
  });

  addEditorField(collectionsGrid, {
    key: "unconfirmedFields",
    label: "Unconfirmed fields",
    value: lines(product?.unconfirmedFields),
    type: "textarea",
    help: "One field name per line."
  });

  if (mode === "edit") {
    addColorEditor(collectionsGrid, colorRecords, form);
  } else addEditorField(collectionsGrid, {
    key: "colors",
    label: "Colors",
    value: colorLines(product?.colors),
    type: "textarea",
    fullWidth: true,
    help: "One color per line. Format: Red | #FF0000. The value after | is optional."
  });

  collectionsSection.appendChild(collectionsGrid);

  form.append(
    basicSection,
    priceSection,
    detailsSection,
    collectionsSection
  );

  return form;
}

function parseLines(value) {
  return value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseColors(value) {
  return parseLines(value).map((line) => {
    const separator = line.indexOf("|");

    if (separator === -1) {
      return { name: line };
    }

    const name = line.slice(0, separator).trim();
    const colorValue = line.slice(separator + 1).trim();

    return colorValue
      ? { name, value: colorValue }
      : { name };
  });
}

function getFieldValue(key, value) {
  if (["images", "sizes", "recommendations", "unconfirmedFields"].includes(key)) {
    return parseLines(value);
  }

  if (key === "audience") {
    const values = parseLines(value);
    if (values.length === 0) return null;
    return values.length === 1 ? values[0] : values;
  }

  if (key === "colors") {
    return parseColors(value);
  }

  if (key === "price" || key === "originalPrice") {
    if (value.trim() === "") return null;

    const number = Number(value);

    if (!Number.isSafeInteger(number) || number < 0) {
      throw new Error(`${key === "price" ? "Selling price" : "Original price"} must be a non-negative whole number.`);
    }

    return number;
  }

  return value.trim() === "" ? null : value.trim();
}

function openProductEditor(productId = null) {
  document.querySelector("#admin-dashboard")?.remove();
  document.querySelector("#product-editor")?.remove();

  const editor = createElement("section", "product-editor");
  editor.id = "product-editor";

  const heading = createElement("div", "editor-heading");
  const headingContent = createElement("div");

  headingContent.append(
    createElement("h1", "", productId ? "Edit Product" : "Add Product"),
    createElement(
      "p",
      "",
      productId
        ? "Update the product information."
        : "Create a new draft product."
    )
  );

  const headingActions = createElement("div", "editor-actions");

  const backButton = createElement(
    "button",
    "editor-back-button editor-secondary-button",
    "Back to Products"
  );
  backButton.type = "button";
  backButton.addEventListener("click", () => showDashboard(currentAdmin));

  const logoutButton = createElement(
    "button",
    "sign-in-button",
    "Log Out"
  );
  logoutButton.type = "button";
  logoutButton.addEventListener("click", handleLogout);

  headingActions.append(backButton, logoutButton);
  heading.append(headingContent, headingActions);

  const statusMessage = createElement("p", "dashboard-message", "");
  statusMessage.id = "editor-message";
  statusMessage.setAttribute("role", "status");
  statusMessage.setAttribute("aria-live", "polite");

  editor.append(heading, statusMessage);
  main.appendChild(editor);

  loadEditor(productId, editor);
}

async function loadEditor(productId, editor) {
  let product = null;
  let colorRecords = [];

  if (productId) {
    const message = document.querySelector("#editor-message");
    message.textContent = "Loading product details...";

    try {
      const result = await api.get(
        `/admin/products/${encodeURIComponent(productId)}`
      );

      if (!result?.product) {
        throw new Error("The API returned an unexpected product response.");
      }

      product = result.product;
      colorRecords = result.colorRecords ?? [];
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        showLogin();
        showMessage("Your admin session has expired. Please sign in again.");
        return;
      }

      message.textContent =
        error.message || "Unable to load product details.";
      message.dataset.state = "error";
      return;
    }
  }

  if (!document.querySelector("#product-editor")) return;

  const form = buildEditorForm(product, productId ? "edit" : "create", colorRecords);

  if (productId) {
    const idInput = form.querySelector('[name="id"]');
    idInput.disabled = true;
  }

  const actions = createElement("div", "editor-actions");

  const cancelButton = createElement(
    "button",
    "editor-secondary-button",
    "Cancel"
  );
  cancelButton.type = "button";
  cancelButton.addEventListener("click", () => showDashboard(currentAdmin));

  const saveButton = createElement(
    "button",
    "sign-in-button",
    productId ? "Save Changes" : "Create Product"
  );
  saveButton.type = "submit";

  actions.append(cancelButton, saveButton);
  form.appendChild(actions);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (saveButton.disabled) return;

    const message = document.querySelector("#editor-message");
    message.textContent = "";
    delete message.dataset.state;

    const fields = [...form.querySelectorAll("[data-key]")];

    try {
      const payload = {};

      if (productId) {
        const colorEdits = form.getColorEdits?.();
        if (colorEdits !== undefined) payload.colorEdits = colorEdits;
        for (const field of fields) {
          if (field.disabled || field.dataset.dirty !== "true") continue;

          payload[field.dataset.key] = getFieldValue(
            field.dataset.key,
            field.value
          );
        }

        if (Object.keys(payload).length === 0) {
          message.textContent = "No changes to save.";
          return;
        }
      } else {
        for (const field of fields) {
          const key = field.dataset.key;

          if (key === "id" || key === "name") {
            payload[key] = field.value.trim();
          } else if (key === "images") {
            payload.images = parseLines(field.value);
          } else if (field.value.trim() !== "") {
            payload[key] = getFieldValue(key, field.value);
          }
        }

        if (!Object.hasOwn(payload, "images")) {
          payload.images = [];
        }

        if (!payload.id || !payload.name) {
          throw new Error("Product ID and product name are required.");
        }
      }

      saveButton.disabled = true;
      saveButton.textContent = "Saving...";

      if (productId) {
        await api.patch(
          `/products/${encodeURIComponent(productId)}`,
          payload
        );
      } else {
        await api.post("/products", payload);
      }

      currentPage = 1;
      currentSearch = "";
      currentStatus = "";

      showDashboard(currentAdmin);

      const dashboardMessage = document.querySelector("#dashboard-message");
      if (dashboardMessage) {
        dashboardMessage.textContent = productId
          ? "Product updated successfully."
          : "Product created successfully.";
        dashboardMessage.dataset.state = "success";
      }
    } catch (error) {
      message.textContent =
        error.status === 409
          ? "A product with this ID already exists."
          : error.status === 401 || error.status === 403
            ? "Your session has expired. Please sign in again."
            : error.message || "Unable to save product.";

      message.dataset.state = "error";

      if (error.status === 401 || error.status === 403) {
        showLogin();
        showMessage("Your admin session has expired. Please sign in again.");
        return;
      }

      saveButton.disabled = false;
      saveButton.textContent = productId
        ? "Save Changes"
        : "Create Product";
    }
  });

  editor.appendChild(form);
  document.querySelector("#editor-message").textContent = "";
}

function showRetry() {
  let retryButton = document.querySelector("#retry-session");

  if (!retryButton) {
    retryButton = createElement("button", "sign-in-button", "Retry");
    retryButton.id = "retry-session";
    retryButton.type = "button";
    retryButton.addEventListener("click", checkSession);
    loginForm.appendChild(retryButton);
  }
}

function removeRetry() {
  document.querySelector("#retry-session")?.remove();
}

async function checkSession() {
  if (checkingSession || submitting || loggingOut) return;

  checkingSession = true;
  setLoginLoading(true, "Checking session...");
  clearMessage();
  removeRetry();

  try {
    const result = await api.get("/admin/me");

    if (!result?.admin) {
      throw new Error("Unexpected session response.");
    }

    showDashboard(result.admin);
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      showLogin();
      clearMessage();
    } else {
      showLogin();
      showMessage(
        "Unable to verify your session. Check your connection and try again."
      );
      showRetry();
    }
  } finally {
    checkingSession = false;
    setLoginLoading(false);
  }
}

async function handleLogout() {
  if (loggingOut) return;

  loggingOut = true;

  const logoutButton = document.querySelector(
    "#admin-dashboard .dashboard-heading button:last-child, #product-editor .editor-heading button:last-child"
  );

  if (logoutButton) {
    logoutButton.disabled = true;
    logoutButton.textContent = "Logging out...";
  }

  try {
    await api.post("/admin/logout");

    currentPage = 1;
    currentSearch = "";
    currentStatus = "";
    currentAdmin = null;

    showLogin();
    passwordInput.value = "";
    loginForm.reset();
    clearMessage();
    showMessage("You have been logged out successfully.", "success");
  } catch (error) {
    const message = document.querySelector("#editor-message")
      || document.querySelector("#dashboard-message");

    if (message) {
      message.textContent =
        error.message || "Logout failed. Please try again.";
      message.dataset.state = "error";
    }

    if (logoutButton) {
      logoutButton.disabled = false;
      logoutButton.textContent = "Log Out";
    }
  } finally {
    loggingOut = false;
  }
}

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (submitting || checkingSession || loggingOut) return;

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email) {
    showMessage("Please enter your email address.");
    emailInput.focus();
    return;
  }

  if (!emailInput.validity.valid) {
    showMessage("Please enter a valid email address.");
    emailInput.focus();
    return;
  }

  if (!password) {
    showMessage("Please enter your password.");
    passwordInput.focus();
    return;
  }

  submitting = true;
  setLoginLoading(true, "Signing in...");
  clearMessage();
  removeRetry();

  try {
    const result = await api.post("/admin/login", { email, password });

    passwordInput.value = "";

    if (!result?.admin) {
      throw new Error("Login response did not contain admin details.");
    }

    showDashboard(result.admin);
  } catch (error) {
    passwordInput.value = "";

    if (error.status === 401) {
      showMessage("Incorrect email or password. Please check your credentials and try again.");
    } else if (error.status === 429) {
      showMessage("Too many login attempts. Please wait before trying again.");
    } else if (error.code === "NETWORK_ERROR") {
      showMessage("Unable to connect to the server. Please check your connection.");
    } else {
      showMessage(error.message || "Something went wrong. Please try again later.");
    }

    passwordInput.focus();
  } finally {
    submitting = false;
    setLoginLoading(false);
  }
});

checkSession();
