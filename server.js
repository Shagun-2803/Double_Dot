const express = require("express");
const fs = require("node:fs/promises");
const path = require("node:path");

const app = express();
const port = 3000;

const productsFilePath = path.join(
  __dirname,
  "data",
  "products.json"
);

app.get("/api/products", async (request, response) => {
  try {
    const fileContents = await fs.readFile(productsFilePath, "utf8");
    const products = JSON.parse(fileContents);
    response.json(products);
  } catch (error) {
    console.error("Could not load the product catalog:", error.message);
    response.status(500).json({
      error: "The product catalog could not be loaded."
    });
  }
});

app.use((request, response) => {
  response.status(404).json({
    error: "Route not found."
  });
});

const server = app.listen(port, () => {
  console.log(`Double Dot API is running at http://localhost:${port}`);
});

server.on("error", (error) => {
  console.error(`Could not start the server: ${error.message}`);
});
