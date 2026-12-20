const express = require("express");
const session = require("express-session");
const argon2 = require("argon2");
const { loginSchema } = require("./login-schema");
const { LoginThrottle } = require("./login-throttle");
const { requireAuthenticated } = require("./middleware");

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const DUMMY_HASH = "$argon2id$v=19$m=65536,t=3,p=4$yE/3t8SOISXwBlFZldH9tA$UpolRLPLz3s6tjygj1/qLIAzxMDOPMVtdZpLIa1kdI8";

function createSessionMiddleware({ store, secret, secureCookie = false }) {
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error("SESSION_SECRET must contain at least 32 bytes.");
  return session({
    name: "double_dot.sid",
    secret,
    store,
    resave: false,
    saveUninitialized: false,
    rolling: false,
cookie: {
  httpOnly: true,
  sameSite: secureCookie ? "none" : "lax",
  secure: secureCookie,
  maxAge: SESSION_TTL_MS,
  path: "/"
}  });
}

function createAuthRouter({ db, throttle = new LoginThrottle() }) {
  const router = express.Router();

  router.post("/login", async (request, response, next) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) return response.status(400).json({ error: { code: "INVALID_REQUEST", message: "A valid email and password are required." } });
    const { email, password } = parsed.data;
    const ip = request.ip || "unknown";
    if (throttle.blocked(email, ip)) {
      response.set("Retry-After", "900");
      return response.status(429).json({ error: { code: "LOGIN_THROTTLED", message: "Too many login attempts. Try again later." } });
    }

    try {
      const result = await db.query("SELECT id, email, password_hash, is_active FROM admins WHERE email = $1", [email]);
      const admin = result.rows[0];
      const validPassword = await argon2.verify(admin?.password_hash || DUMMY_HASH, password).catch(() => false);
      if (!admin || !admin.is_active || !validPassword) {
        throttle.fail(email, ip);
        return response.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } });
      }

      throttle.clear(email, ip);
      await new Promise((resolve, reject) => request.session.regenerate((error) => error ? reject(error) : resolve()));
      request.session.adminId = admin.id;
      request.session.role = "admin";
      await new Promise((resolve, reject) => request.session.save((error) => error ? reject(error) : resolve()));
      await db.query("UPDATE admins SET last_login_at = now() WHERE id = $1", [admin.id]);
      return response.json({ admin: { id: admin.id, email: admin.email } });
    } catch (error) {
      return next(error);
    }
  });

  router.post("/logout", (request, response, next) => {
    if (!request.sessionID || !request.session?.adminId) {
      response.clearCookie("double_dot.sid", { httpOnly: true, sameSite: request.app.get("secureCookies") ? "none" : "lax", secure: request.app.get("secureCookies"), path: "/" });
      return response.status(204).end();
    }
    request.session.destroy((error) => {
      if (error) return next(error);
      response.clearCookie("double_dot.sid", { httpOnly: true, sameSite: request.app.get("secureCookies") ? "none" : "lax", secure: request.app.get("secureCookies"), path: "/" });
      return response.status(204).end();
    });
  });

  router.get("/me", requireAuthenticated, async (request, response, next) => {
    try {
      const result = await db.query("SELECT id, email, is_active FROM admins WHERE id = $1", [request.session.adminId]);
      const admin = result.rows[0];
      if (!admin || !admin.is_active) {
        return request.session.destroy((error) => error ? next(error) : response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication is required." } }));
      }
      return response.json({ admin: { id: admin.id, email: admin.email } });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { SESSION_TTL_MS, createSessionMiddleware, createAuthRouter };
