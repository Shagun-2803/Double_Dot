
const path = require("node:path");
const { runner } = require("node-pg-migrate");
const {
  connectProductionVerified,
  registerShutdown
} = require("../db/pool");

(async () => {
  const direction = "up";

  const { pool, client, identity } = await connectProductionVerified();
  const shutdown = registerShutdown(pool, client);

  console.log(
    `Verified production database ${identity.database} using SSL.`
  );

  try {
    const migrations = await runner({
      dbClient: client,
      direction: "up",
      dir: path.join(__dirname, "..", "migrations"),
      migrationsTable: "phase1a_migrations",
      singleTransaction: true,
      checkOrder: true,
      log: (message) => console.log(message)
    });

    console.log(`Production migrations complete (${migrations.length} migration(s)).`);
  } finally {
    await shutdown();
  }
})().catch((error) => {
  console.error(`Production migration failed: ${error.message}`);
  process.exitCode = 1;
});
