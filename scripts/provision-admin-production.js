
const argon2 = require("argon2");

const {
  connectProductionVerified,
  registerShutdown
} = require("../db/pool");

const { ask, readHidden } = require("./provision-admin");

async function main() {
  const email = await ask("Production administrator email: ");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Enter a valid email address.");
  }

  const password = await readHidden("Password (minimum 12 characters): ");

  if (password.length < 12 || password.length > 1024) {
    throw new Error("Password must be between 12 and 1024 characters.");
  }

  const confirmation = await readHidden("Confirm password: ");

  if (password !== confirmation) {
    throw new Error("Passwords do not match.");
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id
  });

  const { pool, client, identity } = await connectProductionVerified();
  const shutdown = registerShutdown(pool, client);

  try {
    console.log(`Verified production database: ${identity.database}`);

    await client.query(
      "INSERT INTO admins (email, password_hash) VALUES ($1, $2)",
      [email, passwordHash]
    );

    console.log(`Production administrator ${email} provisioned successfully.`);
  } finally {
    await shutdown();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Production admin provisioning failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { main };
