const fs = require("node:fs");
const path = require("node:path");
const { connectVerified, registerShutdown } = require("../db/pool");
const { validateCatalog } = require("../src/catalog/schema");
const { importProducts } = require("../src/catalog/import");

(async () => {
  const sourcePath = path.join(__dirname, "..", "data", "products.json");
  const source = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
  const catalog = validateCatalog(source);
  console.log(`Validated all ${catalog.length} source products before database transaction.`);
  const { pool, client } = await connectVerified();
  const shutdown = registerShutdown(pool, client);
  try {
    const result = await importProducts(client, catalog);
    console.log(JSON.stringify(result));
  } finally {
    await shutdown();
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
