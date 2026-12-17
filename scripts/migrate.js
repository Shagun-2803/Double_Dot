const path = require("node:path");
const { runner } = require("node-pg-migrate");
const { connectVerified, registerShutdown } = require("../db/pool");

(async () => {
  const direction = process.argv[2];
  if (!['up', 'down'].includes(direction)) throw new Error("Use up or down.");
  const { pool, client, identity } = await connectVerified();
  const shutdown = registerShutdown(pool, client);
  console.log(`Verified local database ${identity.database} at ${identity.address}:${identity.port}.`);
  try {
    const migrations = await runner({
      dbClient: client,
      direction,
      dir: path.join(__dirname, "..", "migrations"),
      migrationsTable: "phase1a_migrations",
      singleTransaction: true,
      checkOrder: true,
      log: (message) => console.log(message)
    });
    console.log(`${direction} complete (${migrations.length} migration(s)).`);
  } finally {
    await shutdown();
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
