
const fs = require("node:fs");
const path = require("node:path");

const {
  connectProductionVerified,
  registerShutdown
} = require("../db/pool");

const { validateCatalog } = require("../src/catalog/schema");
const { importProducts } = require("../src/catalog/import");

async function main() {
  const sourcePath = path.join(__dirname, "..", "data", "products.json");

  const source = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
  const catalog = validateCatalog(source, 19);

  console.log(`Validated ${catalog.length} source products.`);

  const { pool, client, identity } = await connectProductionVerified();
  const shutdown = registerShutdown(pool, client);

  try {
    console.log(`Verified production database: ${identity.database}`);

    const result = await importProducts(client, catalog, {
      manageTransaction: true,
      expectedCount: 19,
      startingCatalogPosition: 0
    });

    console.log("Production catalog import completed.");
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await shutdown();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Production catalog import failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { main };
