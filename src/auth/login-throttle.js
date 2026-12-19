const { createHash } = require("node:crypto");

class LoginThrottle {
  constructor({ limit = 5, windowMs = 15 * 60 * 1000, now = Date.now, maxEntries = 10000 } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
    this.maxEntries = maxEntries;
    this.entries = new Map();
  }

  key(email, ip) {
    return createHash("sha256").update(`${email}\0${ip}`).digest("hex");
  }

  blocked(email, ip) {
    const key = this.key(email, ip);
    const entry = this.entries.get(key);
    if (!entry) return false;
    if (entry.resetAt <= this.now()) {
      this.entries.delete(key);
      return false;
    }
    return entry.failures >= this.limit;
  }

  fail(email, ip) {
    const key = this.key(email, ip);
    const time = this.now();
    const entry = this.entries.get(key);
    if (!entry || entry.resetAt <= time) this.entries.set(key, { failures: 1, resetAt: time + this.windowMs });
    else entry.failures += 1;
    if (this.entries.size > this.maxEntries) {
      for (const [entryKey, value] of this.entries) if (value.resetAt <= time) this.entries.delete(entryKey);
      while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value);
    }
  }

  clear(email, ip) {
    this.entries.delete(this.key(email, ip));
  }
}

module.exports = { LoginThrottle };
