exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.createTable("admins", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    email: { type: "text", notNull: true, unique: true, check: "email = lower(email) AND email = btrim(email)" },
    password_hash: { type: "text", notNull: true, check: "password_hash LIKE '$argon2id$%'" },
    is_active: { type: "boolean", notNull: true, default: true },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    last_login_at: { type: "timestamptz" }
  });

  // connect-pg-simple compatible store. createTableIfMissing is disabled in the app.
  pgm.createTable("admin_sessions", {
    sid: { type: "varchar", primaryKey: true },
    sess: { type: "json", notNull: true },
    expire: { type: "timestamptz", notNull: true }
  });
  pgm.createIndex("admin_sessions", "expire");
};

exports.down = (pgm) => {
  pgm.dropTable("admin_sessions");
  pgm.dropTable("admins");
};
