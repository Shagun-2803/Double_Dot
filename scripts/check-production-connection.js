
const {
  connectProductionVerified,
  registerShutdown
} = require("../db/pool");

(async () => {
  const { pool, client, identity } = await connectProductionVerified();
  const shutdown = registerShutdown(pool, client);

  try {
    console.log("Production database connection verified.");
    console.log("Database:", identity.database);
    console.log("SSL:", identity.ssl);
    console.log("User:", identity.username);
  } finally {
    await shutdown();
  }
})().catch((error) => {
  console.error("Production connection failed:", error.message);
  process.exitCode = 1;
});
