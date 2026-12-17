const { connectVerified, registerShutdown } = require("../db/pool");

(async () => {
  const { pool, client, identity } = await connectVerified();
  const shutdown = registerShutdown(pool, client);
  console.log(JSON.stringify({ connected: true, database: identity.database, address: identity.address, port: Number(identity.port) }));
  await shutdown();
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
