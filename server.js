const express = require("express");
const { getProducts, getProductById } = require("./src/catalog/repository");

const app = express();
const port = Number(process.env.PORT) || 3000;
const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use((request, response, next) => {
  const origin = request.get("Origin");
  response.vary("Origin");

  if (origin && allowedOrigins.includes(origin)) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }

  if (request.method === "OPTIONS") {
    if (origin && !allowedOrigins.includes(origin)) {
      return response.sendStatus(403);
    }

    return response.sendStatus(204);
  }

  next();
});

app.get("/health", (request, response) => {
  response.json({ status: "ok" });
});

app.get("/api/products", async (request, response) => {
  try {
    const products = await getProducts();
    response.json(products);
  } catch (error) {
    console.error("Could not load the product catalog:", error.message);
    response.status(500).json({
      error: "The product catalog could not be loaded."
    });
  }
});

app.get("/api/products/:id", async (request, response) => {
  try {
    const product = await getProductById(request.params.id);

    if (!product) {
      return response.status(404).json({
        error: "Product not found."
      });
    }

    return response.json(product);
  } catch (error) {
    console.error("Could not load the product catalog:", error.message);
    return response.status(500).json({
      error: "The product catalog could not be loaded."
    });
  }
});

// Phase 2 write boundary: enable only after Phase 3 authentication is installed.
const writesDisabled = (_request, response) => response.status(501).json({ error: "Product write operations are not available." });
app.post("/api/products", writesDisabled);
app.put("/api/products/:id", writesDisabled);
app.patch("/api/products/:id", writesDisabled);
app.delete("/api/products/:id", writesDisabled);

app.use((request, response) => {
  response.status(404).json({
    error: "Route not found."
  });
});

const server = app.listen(port, "0.0.0.0", () => {
  console.log(`Double Dot API is listening on port ${port}`);
});

server.on("error", (error) => {
  console.error(`Could not start the server: ${error.message}`);
});
