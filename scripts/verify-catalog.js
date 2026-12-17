const fs = require("node:fs");
const path = require("node:path");
const { connectVerified, registerShutdown } = require("../db/pool");
const { verifyCatalog } = require("../src/catalog/verify");

(async () => {
  const source = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "products.json"), "utf8"));
  const { pool, client } = await connectVerified();
  const shutdown = registerShutdown(pool, client);
  try {
    const result = await verifyCatalog(client, source);
    console.log(JSON.stringify({ verified: result.verified }));
  } finally {
    await shutdown();
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
