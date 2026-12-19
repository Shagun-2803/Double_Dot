const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const session = require("express-session");
const argon2 = require("argon2");
const connectPgSimple = require("connect-pg-simple");
const { connectVerified, registerShutdown, verifyDatabaseIdentity } = require("../db/pool");

test("Phase 3 admin schema and PostgreSQL session persistence use isolated rollback fixtures", async (t) => {
  const { pool, client, identity } = await connectVerified();
  const shutdown = registerShutdown(pool, client);
  t.after(shutdown);
  assert.equal(identity.database, "double_dot_phase1_test");
  await verifyDatabaseIdentity(client);

  await client.query("BEGIN");
  try {
    const email = `phase3-${randomUUID()}@example.test`;
    const password = randomBytes(32).toString("base64url");
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    const admin = await client.query("INSERT INTO admins (email,password_hash) VALUES ($1,$2) RETURNING id,email,password_hash", [email, passwordHash]);
    assert.match(admin.rows[0].password_hash, /^\$argon2id\$/);
    assert.notEqual(admin.rows[0].password_hash, password);

    const Store = connectPgSimple(session);
    const store = new Store({ pool: client, tableName: "admin_sessions", createTableIfMissing: false, pruneSessionInterval: false });
    const sid = randomUUID();
    const storedSession = { adminId: admin.rows[0].id, role: "admin", cookie: { expires: new Date(Date.now() + 60_000) } };
    await new Promise((resolve, reject) => store.set(sid, storedSession, (error) => error ? reject(error) : resolve()));
    const retrieved = await new Promise((resolve, reject) => store.get(sid, (error, value) => error ? reject(error) : resolve(value)));
    assert.equal(retrieved.adminId, admin.rows[0].id);
    await new Promise((resolve, reject) => store.destroy(sid, (error) => error ? reject(error) : resolve()));
    assert.equal(await new Promise((resolve, reject) => store.get(sid, (error, value) => error ? reject(error) : resolve(value))) == null, true);
  } finally {
    await client.query("ROLLBACK").catch(() => { });
  }
});
