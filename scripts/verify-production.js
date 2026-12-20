
const {
  connectProductionVerified,
  registerShutdown
} = require("../db/pool");

async function main() {
  const { pool, client, identity } = await connectProductionVerified();
  const shutdown = registerShutdown(pool, client);

  try {
    const products = await client.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'draft')::int AS drafts
      FROM products
    `);

    const admins = await client.query(`
      SELECT COUNT(*)::int AS total
      FROM admins
    `);

    console.log("Production verification:");
    console.log(JSON.stringify({
      database: identity.database,
      ssl: identity.ssl,
      products: products.rows[0],
      administrators: admins.rows[0]
    }, null, 2));
  } finally {
    await shutdown();
  }
}

main().catch((error) => {
  console.error(`Production verification failed: ${error.message}`);
  process.exitCode = 1;
});
