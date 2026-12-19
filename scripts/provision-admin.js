const readline = require("node:readline");
const argon2 = require("argon2");
const { connectVerified, registerShutdown } = require("../db/pool");

function ask(question) {
  const interfaceHandle = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => interfaceHandle.question(question, (answer) => {
    interfaceHandle.close();
    resolve(answer.trim().toLowerCase());
  }));
}

function readHidden(prompt) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") throw new Error("Run this provisioning command from an interactive local terminal.");
  process.stdout.write(prompt);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    const cleanup = () => {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.removeListener("data", onData);
    };
    const onData = (buffer) => {
      for (const character of buffer.toString("utf8")) {
        if (character === "\u0003") { cleanup(); process.stdout.write("\n"); return reject(new Error("Provisioning cancelled.")); }
        if (character === "\r" || character === "\n") { cleanup(); process.stdout.write("\n"); return resolve(value); }
        if (character === "\u007f" || character === "\b") value = value.slice(0, -1);
        else if (character >= " ") value += character;
      }
    };
    process.stdin.on("data", onData);
  });
}

async function main() {
  const email = await ask("Administrator email: ");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error("Enter a valid email address.");
  const password = await readHidden("Password (minimum 12 characters): ");
  if (password.length < 12 || password.length > 1024) throw new Error("Password must be between 12 and 1024 characters.");
  const confirmation = await readHidden("Confirm password: ");
  if (password !== confirmation) throw new Error("Passwords do not match.");

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const { pool, client } = await connectVerified();
  const shutdown = registerShutdown(pool, client);
  try {
    await client.query("INSERT INTO admins (email, password_hash) VALUES ($1, $2)", [email, passwordHash]);
    console.log(`Administrator ${email} provisioned on the verified local database.`);
  } finally {
    await shutdown();
  }
}

if (require.main === module) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

module.exports = { ask, readHidden, main };
