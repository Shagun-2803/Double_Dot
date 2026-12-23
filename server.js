const express = require("express");
const { getProducts, getProductById } = require("./src/catalog/repository");
const { insertProduct, updateProduct, patchProduct, deleteProduct, deactivateVariant, reorderCatalog, InvalidCatalogOrderError } = require("./src/catalog/write-repository");
const { validateCreate, validateUpdate } = require("./src/catalog/service");
const {
  connectVerified,
  connectProductionVerified,
  registerShutdown
} = require("./db/pool");const { createSessionMiddleware, createAuthRouter } = require("./src/auth/router");
const { requireActiveAdmin } = require("./src/auth/middleware");
const {
  listAdminProducts,
  getAdminProduct,
  updateProductStatus
} = require("./src/catalog/admin-repository");
function createApp({ db, sessionStore, sessionSecret, secureCookies = process.env.NODE_ENV === "production", allowedOrigins = (process.env.CORS_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean), throttle, catalog = { getProducts, getProductById }, writes = { insertProduct, updateProduct, patchProduct, deleteProduct } } = {}) {
  if (!db || !sessionStore) throw new Error("Authentication database and PostgreSQL session store are required.");
  const app = express();
  app.set("secureCookies", secureCookies);
  if (secureCookies) app.set("trust proxy", 1);

  app.use((request, response, next) => {
    const origin = request.get("Origin");
    response.vary("Origin");
    if (origin && allowedOrigins.includes(origin)) {
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Access-Control-Allow-Credentials", "true");
      response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
      response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (request.method === "OPTIONS") {
      if (origin && !allowedOrigins.includes(origin)) return response.status(403).json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "Origin is not allowed." } });
      return response.sendStatus(204);
    }
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method) && origin && !allowedOrigins.includes(origin)) {
      return response.status(403).json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "Origin is not allowed." } });
    }
    next();
  });

  app.use(express.json({ limit: "1mb" }));
  app.use(createSessionMiddleware({ store: sessionStore, secret: sessionSecret, secureCookie: secureCookies }));
  const adminOnly = requireActiveAdmin(db);

  app.get("/health", (_request, response) => response.json({ status: "ok" }));
  app.use("/api/admin", createAuthRouter({ db, throttle }));
    // Protected admin product listing
  app.get("/api/admin/products", adminOnly, async (request, response, next) => {
    try {
      const result = await listAdminProducts(db, request.query);
      return response.json(result);
    } catch (error) {
      if (error.name === "ZodError") {
        return response.status(400).json({
          error: {
            code: "INVALID_QUERY",
            message: "Product query parameters are invalid."
          }
        });
      }
      return next(error);
    }
  });

  // Protected admin product details
  app.get("/api/admin/products/:id", adminOnly, async (request, response, next) => {
    try {
      const product = await getAdminProduct(db, request.params.id);

      if (!product) {
        return response.status(404).json({
          error: {
            code: "NOT_FOUND",
            message: "Product not found."
          }
        });
      }

      return response.json(product);
    } catch (error) {
      return next(error);
    }
  });
  app.put("/api/admin/products/order", adminOnly, async (request, response, next) => {
    try {
      return response.json(await reorderCatalog(db, request.body));
    } catch (error) {
      if (error.name === "ZodError" || error instanceof InvalidCatalogOrderError) {
        return response.status(400).json({ error: { code: "INVALID_CATALOG_ORDER", message: "Provide every product ID exactly once." } });
      }
      return next(error);
    }
  });

  // Protected admin product status update
app.patch("/api/admin/products/:id/status", adminOnly, async (request, response, next) => {
  try {
    const product = await updateProductStatus(db, request.params.id, request.body);

    if (!product) {
      return response.status(404).json({
        error: {
          code: "NOT_FOUND",
          message: "Product not found."
        }
      });
    }

    return response.json(product);
  } catch (error) {
    if (error.name === "ZodError") {
      return response.status(400).json({
        error: {
          code: "INVALID_STATUS",
          message: "Product status must be draft, active, or archived."
        }
      });
    }

    return next(error);
  }
});

  app.get("/api/products", async (_request, response, next) => {
    try { return response.json(await catalog.getProducts(db)); } catch (error) { return next(error); }
  });
  app.get("/api/products/:id", async (request, response, next) => {
    try {
const product = await catalog.getProductById(request.params.id, db);
      if (!product) return response.status(404).json({ error: { code: "NOT_FOUND", message: "Product not found." } });
      return response.json(product);
    } catch (error) { return next(error); }
  });

  app.post("/api/products", adminOnly, async (request, response, next) => {
    try {
      const product = validateCreate(request.body);
      await writes.insertProduct(db, product);
      return response.status(201).json(product);
    } catch (error) {
      if (error instanceof TypeError || error.name === "ZodError") return response.status(400).json({ error: { code: "INVALID_PRODUCT", message: "Product data is invalid." } });
      if (error.code === "23505") return response.status(409).json({ error: { code: "PRODUCT_CONFLICT", message: "A product with that ID already exists." } });
      return next(error);
    }
  });
  const updateHandler = (partial) => async (request, response, next) => {
    try {
      const updated = partial
        ? await writes.patchProduct(db, request.params.id, request.body)
        : await writes.updateProduct(db, request.params.id, validateUpdate(request.params.id, request.body));
      if (!updated) return response.status(404).json({ error: { code: "NOT_FOUND", message: "Product not found." } });
      return response.json(updated);
    } catch (error) {
      if (error instanceof TypeError || error.name === "ZodError") return response.status(400).json({ error: { code: "INVALID_PRODUCT", message: "Product data is invalid." } });
      return next(error);
    }
  };
  app.put("/api/products/:id", adminOnly, updateHandler(false));
  app.patch("/api/products/:id", adminOnly, updateHandler(true));
  app.delete("/api/products/:id", adminOnly, async (request, response, next) => {
    try {
      if (!(await writes.deleteProduct(db, request.params.id))) return response.status(404).json({ error: { code: "NOT_FOUND", message: "Product not found." } });
      return response.status(204).end();
    } catch (error) {
      if (["23503", "23001"].includes(error.code)) return response.status(409).json({ error: {
        code: "PRODUCT_HAS_DEPENDENCIES", message: "This product has related records and cannot be deleted. Archive it instead."
      } });
      return next(error);
    }
  });

  app.patch("/api/admin/products/:id/variants/:variantId/deactivate", adminOnly, async (request, response, next) => {
    if (!/^[1-9][0-9]*$/.test(request.params.variantId)) return response.status(400).json({ error: {
      code: "INVALID_VARIANT_ID", message: "Invalid variant ID."
    } });
    try {
      const variant = await deactivateVariant(db, request.params.id, request.params.variantId);
      if (!variant) return response.status(404).json({ error: { code: "NOT_FOUND", message: "Variant not found for this product." } });
      return response.json(variant);
    } catch (error) { return next(error); }
  });

  app.use((_request, response) => response.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found." } }));
  app.use((error, _request, response, _next) => {
    if (error.type === "entity.parse.failed") return response.status(400).json({ error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } });
    console.error("API request failed:", error.message);
    return response.status(500).json({ error: { code: "INTERNAL_ERROR", message: "The request could not be completed." } });
  });
  return app;
}


async function startServer() {
  const port = Number(process.env.PORT) || 3000;

  const connectDatabase =
    process.env.NODE_ENV === "production"
      ? connectProductionVerified
      : connectVerified;

  const { pool, client } = await connectDatabase();

  // Release the verification client exactly once.
  client.release();

  const Store = require("connect-pg-simple")(require("express-session"));

  const sessionStore = new Store({
    pool,
    tableName: "admin_sessions",
    createTableIfMissing: false,
    pruneSessionInterval: 15 * 60
  });

  const app = createApp({
    db: pool,
    sessionStore,
    sessionSecret: process.env.SESSION_SECRET
  });

  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`Double Dot API is listening on port ${port}`);
  });

  // registerShutdown already registers SIGINT and SIGTERM handlers.
  const shutdown = registerShutdown(pool, null);

  server.on("error", (error) => {
    console.error(`Server error: ${error.message}`);
  });

  return { server, shutdown };
}


if (require.main === module) startServer().catch((error) => {
  console.error(`Could not start the server: ${error.message}`);
  process.exitCode = 1;
});

module.exports = { createApp, startServer };
