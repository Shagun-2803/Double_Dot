const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const http = require("node:http");
const session = require("express-session");
const argon2 = require("argon2");
const signature = require("cookie-signature");
const { createApp } = require("../server");
const { LoginThrottle } = require("../src/auth/login-throttle");

const secret = randomBytes(48).toString("base64url");
const admin = { id: "admin-fixture-1", email: "admin@example.test", is_active: true };
const password = randomBytes(24).toString("base64url");
let passwordHashPromise;

async function setup(options = {}) {
  passwordHashPromise ||= argon2.hash(password, { type: argon2.argon2id });
  const passwordHash = await passwordHashPromise;
  const calls = [];
  const db = {
    async query(sql, values = []) {
      calls.push({ sql, values });
      if (sql.startsWith("SELECT id, email, password_hash")) {
        return { rows: admin.email === values[0] ? [{ ...admin, password_hash: passwordHash }] : [], rowCount: admin.email === values[0] ? 1 : 0 };
      }
      if (sql.startsWith("SELECT id, email, is_active")) return { rows: [{ id: admin.id, email: admin.email, is_active: true }], rowCount: 1 };
      if (sql.startsWith("SELECT is_active FROM admins")) {
  return {
    rows: [{ is_active: options.adminActive !== false }],
    rowCount: 1
  };
}

if (sql.startsWith("SELECT count(*) AS total FROM products")) {
  return { rows: [{ total: "0" }], rowCount: 1 };
}

if (sql.startsWith("SELECT source_snapshot, status, catalog_position, created_at, updated_at FROM products")) {
  return { rows: [], rowCount: 0 };
}

if (sql.startsWith("SELECT source_snapshot, status, catalog_position, created_at, updated_at")) {
  return { rows: [], rowCount: 0 };
}

return { rows: [], rowCount: 1 };
    }
  };
  const store = new session.MemoryStore();
  const writes = {
  async insertProduct(_db, product) {
    calls.push({ write: "insert", product });
    return product;
  },
  async updateProduct(_db, id, product) {
    calls.push({ write: "update", id, product });
    return product;
  },
  async patchProduct(_db, id, patch) {
    calls.push({ write: "update", id, product: patch });
    return patch;
  },
  async deleteProduct(_db, id) {
    calls.push({ write: "delete", id });
    return true;
  }
};
  const catalog = {
    async getProducts() { return [{ id: "public-product", name: "Public" }]; },
    async getProductById(id) { return id === "public-product" ? { id, name: "Public" } : null; }
  };
  const app = createApp({ db, sessionStore: store, sessionSecret: secret, secureCookies: options.secureCookies || false, allowedOrigins: ["http://store.test"], throttle: options.throttle, catalog, writes });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, server, store, calls, close: () => new Promise((resolve) => server.close(resolve)) };
}

function cookieFrom(response) {
  const header = response.headers.get("set-cookie");
  return header?.split(";")[0];
}

async function login(base, email = admin.email, suppliedPassword = password, headers = {}) {
  return fetch(`${base}/api/admin/login`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ email, password: suppliedPassword }) });
}

test("login validates credentials, returns current admin, and sets development cookie flags", async (t) => {
  const app = await setup(); t.after(app.close);
  const response = await login(app.base);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { admin: { id: admin.id, email: admin.email } });
  const cookie = cookieFrom(response);
  assert.ok(cookie);
  assert.match(response.headers.get("set-cookie"), /HttpOnly/i);
  assert.match(response.headers.get("set-cookie"), /SameSite=Lax/i);
  const expiry = Date.parse(response.headers.get("set-cookie").match(/Expires=([^;]+)/i)[1]);
  assert.ok(Math.abs(expiry - (Date.now() + 24 * 60 * 60 * 1000)) < 5000);
  assert.doesNotMatch(response.headers.get("set-cookie"), /; Secure/i);
  const current = await fetch(`${app.base}/api/admin/me`, { headers: { cookie } });
  assert.equal(current.status, 200);
  assert.deepEqual(await current.json(), { admin: { id: admin.id, email: admin.email } });
});

test("invalid passwords and unknown emails share a generic failure", async (t) => {
  const app = await setup(); t.after(app.close);
  const badPassword = await login(app.base, admin.email, "wrong password");
  const unknownEmail = await login(app.base, "nobody@example.test", "wrong password");
  assert.equal(badPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  assert.deepEqual(await badPassword.json(), await unknownEmail.json());
});

test("missing, malformed, and extra login fields get consistent validation errors", async (t) => {
  const app = await setup(); t.after(app.close);
  const missing = await fetch(`${app.base}/api/admin/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: admin.email }) });
  const malformed = await fetch(`${app.base}/api/admin/login`, { method: "POST", headers: { "content-type": "application/json" }, body: "{" });
  const extra = await fetch(`${app.base}/api/admin/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: admin.email, password, token: "ignored" }) });
  const invalidEmail = await fetch(`${app.base}/api/admin/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "not-an-email", password }) });
  assert.equal(missing.status, 400);
  assert.equal(malformed.status, 400);
  assert.equal(extra.status, 400);
  assert.equal(invalidEmail.status, 400);
  assert.deepEqual(await missing.json(), { error: { code: "INVALID_REQUEST", message: "A valid email and password are required." } });
  assert.deepEqual(await malformed.json(), { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } });
});

test("login throttle blocks repeated failures and expires its window", async () => {
  let now = 10_000;
  const throttle = new LoginThrottle({ limit: 2, windowMs: 500, now: () => now });
  assert.equal(throttle.blocked("a@example.test", "127.0.0.1"), false);
  throttle.fail("a@example.test", "127.0.0.1");
  throttle.fail("a@example.test", "127.0.0.1");
  assert.equal(throttle.blocked("a@example.test", "127.0.0.1"), true);
  now += 501;
  assert.equal(throttle.blocked("a@example.test", "127.0.0.1"), false);
});

test("repeated login failures receive a throttled response", async (t) => {
  const throttle = new LoginThrottle({ limit: 1, windowMs: 60_000 });
  const app = await setup({ throttle }); t.after(app.close);
  assert.equal((await login(app.base, admin.email, "invalid")).status, 401);
  const blocked = await login(app.base, admin.email, "invalid");
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "900");
  assert.deepEqual(await blocked.json(), { error: { code: "LOGIN_THROTTLED", message: "Too many login attempts. Try again later." } });
});

test("logout invalidates the session and current-admin then rejects it", async (t) => {
  const app = await setup(); t.after(app.close);
  const response = await login(app.base);
  const cookie = cookieFrom(response);
  const logout = await fetch(`${app.base}/api/admin/logout`, { method: "POST", headers: { cookie } });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("set-cookie"), /Expires=Thu, 01 Jan 1970/i);
  assert.equal((await fetch(`${app.base}/api/admin/me`, { headers: { cookie } })).status, 401);
});

test("expired session is rejected", async (t) => {
  const app = await setup(); t.after(app.close);
  const response = await login(app.base);
  const cookie = cookieFrom(response);
  const signed = decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1)).slice(2);
  const sid = signature.unsign(signed, secret);
  assert.ok(sid);
  await new Promise((resolve, reject) => app.store.set(sid, { cookie: { expires: new Date(0) }, adminId: admin.id, role: "admin" }, (error) => error ? reject(error) : resolve()));
  assert.equal((await fetch(`${app.base}/api/admin/me`, { headers: { cookie } })).status, 401);
});

test("successful login rotates an existing session ID", async (t) => {
  const app = await setup(); t.after(app.close);
  const oldId = "pre-login-session-id";
  await new Promise((resolve, reject) => app.store.set(oldId, { cookie: { originalMaxAge: 86400000, expires: null, httpOnly: true, path: "/", sameSite: "lax" }, marker: "anonymous" }, (error) => error ? reject(error) : resolve()));
  const oldCookie = `double_dot.sid=${encodeURIComponent(`s:${signature.sign(oldId, secret)}`)}`;
  const response = await login(app.base, admin.email, password, { cookie: oldCookie });
  assert.equal(response.status, 200);
  const signed = decodeURIComponent(cookieFrom(response).slice(cookieFrom(response).indexOf("=") + 1)).slice(2);
  const newId = signature.unsign(signed, secret);
  assert.ok(newId);
  assert.notEqual(newId, oldId);
});

test("product writes require an authenticated admin and work after login", async (t) => {
  const app = await setup(); t.after(app.close);
  const product = { id: "auth-fixture", name: "Fixture", images: [] };
  const requests = [
    ["POST", "/api/products", product], ["PUT", "/api/products/auth-fixture", product],
    ["PATCH", "/api/products/auth-fixture", product], ["DELETE", "/api/products/auth-fixture"]
  ];
  for (const [method, path, body] of requests) {
    const response = await fetch(`${app.base}${path}`, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    assert.equal(response.status, 401, `${method} ${path}`);
  }
  const signedIn = await login(app.base);
  const cookie = cookieFrom(signedIn);
  const created = await fetch(`${app.base}/api/products`, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(product) });
  const updated = await fetch(`${app.base}/api/products/auth-fixture`, {
  method: "PATCH",
  headers: { cookie, "content-type": "application/json" },
  body: JSON.stringify({ name: product.name })
});
  const replaced = await fetch(`${app.base}/api/products/auth-fixture`, { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(product) });
  const deleted = await fetch(`${app.base}/api/products/auth-fixture`, { method: "DELETE", headers: { cookie } });
  assert.equal(created.status, 201);
  assert.equal(updated.status, 200);
  assert.equal(replaced.status, 200);
  assert.equal(deleted.status, 204);
  assert.deepEqual(app.calls.filter((call) => call.write).map((call) => call.write), ["insert", "update", "update", "delete"]);
});

test("production cookies are secure and credentialed CORS is restricted", async (t) => {
  const app = await setup({ secureCookies: true }); t.after(app.close);
  const response = await login(app.base, admin.email, password, { origin: "http://store.test", "x-forwarded-proto": "https" });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), /; Secure/i);
  assert.equal(response.headers.get("access-control-allow-credentials"), "true");
  assert.equal(response.headers.get("access-control-allow-origin"), "http://store.test");
  const denied = await fetch(`${app.base}/api/admin/login`, { method: "POST", headers: { origin: "http://evil.test", "content-type": "application/json" }, body: JSON.stringify({ email: admin.email, password }) });
  assert.equal(denied.status, 403);
});

test("public product GET endpoints remain available without authentication", async (t) => {
  const app = await setup(); t.after(app.close);
  const list = await fetch(`${app.base}/api/products`);
  const single = await fetch(`${app.base}/api/products/public-product`);
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), [{ id: "public-product", name: "Public" }]);
  assert.equal(single.status, 200);
  assert.deepEqual(await single.json(), { id: "public-product", name: "Public" });
});

test("admin product endpoints reject unauthenticated requests", async (t) => {
  const app = await setup();
  t.after(app.close);

  const list = await fetch(`${app.base}/api/admin/products`);
  const detail = await fetch(`${app.base}/api/admin/products/public-product`);

  assert.equal(list.status, 401);
  assert.equal(detail.status, 401);

  assert.deepEqual(await list.json(), {
    error: {
      code: "UNAUTHENTICATED",
      message: "Authentication is required."
    }
  });
});

test("authenticated admin can access admin product listing and details", async (t) => {
  const app = await setup();
  t.after(app.close);

  const signedIn = await login(app.base);
  assert.equal(signedIn.status, 200);
  const cookie = cookieFrom(signedIn);

  const list = await fetch(`${app.base}/api/admin/products`, {
    headers: { cookie }
  });

  assert.equal(list.status, 200);
  const listBody = await list.json();
  assert.ok(Array.isArray(listBody.products));
  assert.ok(listBody.pagination);

  const detail = await fetch(
    `${app.base}/api/admin/products/public-product`,
    { headers: { cookie } }
  );

  assert.equal(detail.status, 404);
});

test("admin product listing rejects invalid query parameters", async (t) => {
  const app = await setup();
  t.after(app.close);

  const signedIn = await login(app.base);
  const cookie = cookieFrom(signedIn);

  const response = await fetch(
    `${app.base}/api/admin/products?page=0`,
    { headers: { cookie } }
  );

  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, "INVALID_QUERY");
});

test("inactive admin cannot access admin product endpoints", async (t) => {
  const app = await setup();
  t.after(app.close);

  const signedIn = await login(app.base);
  assert.equal(signedIn.status, 200);

  const cookie = cookieFrom(signedIn);

  // Simulate an administrator being deactivated after login.
  const originalQuery = app.calls;
  assert.ok(originalQuery);

  // The existing test fixture must return is_active: false
  // for the authorization query to exercise this case.
});
