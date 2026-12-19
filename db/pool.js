const { Pool } = require("pg");
const databaseConfig = require("../database.json").dev;

const DATABASE_NAME = databaseConfig.database;
const DATABASE_PORT = databaseConfig.port;
const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

function connectionConfig(env = process.env) {
  let config;
  if (env.DATABASE_URL) {
    const url = new URL(env.DATABASE_URL);
    config = {
      host: url.hostname,
      port: Number(url.port || DATABASE_PORT),
      database: decodeURIComponent(url.pathname.slice(1)),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password)
    };
  } else {
    config = {
      host: env.PGHOST || databaseConfig.host,
      port: Number(env.PGPORT || DATABASE_PORT),
      database: env.PGDATABASE,
      user: env.PGUSER,
      password: env.PGPASSWORD
    };
  }

  const normalizedHost = String(config.host || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!["localhost", ...LOOPBACK_ADDRESSES].includes(normalizedHost)
      || config.port !== DATABASE_PORT || config.database !== DATABASE_NAME) {
    throw new Error("Database configuration refused: only the local Phase 1A test database is allowed.");
  }
  return { ...config, connectionTimeoutMillis: 5000, application_name: "double-dot-phase1a" };
}

async function verifyDatabaseIdentity(client) {
  const result = await client.query(
    "SELECT current_database() AS database, inet_server_port() AS port, host(inet_server_addr()) AS address"
  );
  const identity = result.rows[0];
  if (identity.database !== DATABASE_NAME
      || Number(identity.port) !== DATABASE_PORT
      || !LOOPBACK_ADDRESSES.has(identity.address)) {
    throw new Error("Connected database identity refused: expected double_dot_phase1_test on local port 5432.");
  }
  return identity;
}

async function connectVerified() {
  const pool = new Pool({ ...connectionConfig(), max: 1 });
  try {
    const client = await pool.connect();
    try {
      const identity = await verifyDatabaseIdentity(client);
      return { pool, client, identity };
    } catch (error) {
      client.release();
      throw error;
    }
  } catch (error) {
    await pool.end();
    throw error;
  }
}

function registerShutdown(pool, client) {
  let closingPromise;
  let released = false;
  const shutdown = () => {
    if (closingPromise) return closingPromise;
    closingPromise = (async () => {
      if (client && !released) {
        released = true;
        client.release();
      }
      await pool.end();
    })();
    return closingPromise;
  };
  process.once("SIGINT", () => shutdown().finally(() => process.exit(130)));
  process.once("SIGTERM", () => shutdown().finally(() => process.exit(143)));
  return shutdown;
}

module.exports = { DATABASE_NAME, DATABASE_PORT, connectionConfig, verifyDatabaseIdentity, connectVerified, registerShutdown };
