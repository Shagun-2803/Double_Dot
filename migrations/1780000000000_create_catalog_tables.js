exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.createTable("products", {
    id: { type: "text", primaryKey: true },
    name: { type: "text", notNull: true },
    status: { type: "text", notNull: true, default: "draft", check: "status IN ('draft', 'active', 'archived')" },
    theme: { type: "text" },
    fit: { type: "text" },
    description: { type: "text" },
    fabric: { type: "text" },
    care: { type: "text" },
    model_notes: { type: "text" },
    price_paise: { type: "bigint" },
    original_price_paise: { type: "bigint" },
    source_snapshot: { type: "jsonb", notNull: true },
    source_fields: { type: "jsonb", notNull: true },
    source_hash: { type: "text", notNull: true },
    import_marker: { type: "text", notNull: true, default: "phase1a-v1" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") }
  });
  pgm.createTable("product_audiences", {
    product_id: { type: "text", notNull: true, references: '"products"', onDelete: "cascade" },
    position: { type: "integer", notNull: true },
    audience: { type: "text", notNull: true }
  }, {
    constraints: { primaryKey: ["product_id", "position"] }
  });
  pgm.createTable("product_colors", {
    product_id: { type: "text", notNull: true, references: '"products"', onDelete: "cascade" },
    position: { type: "integer", notNull: true },
    name: { type: "text" },
    value: { type: "text" },
    source_snapshot: { type: "jsonb", notNull: true }
  }, {
    constraints: { primaryKey: ["product_id", "position"] }
  });
  pgm.createTable("product_variants", {
    id: { type: "bigserial", primaryKey: true },
    product_id: { type: "text", notNull: true, references: '"products"', onDelete: "cascade" },
    sku: { type: "text", unique: true },
    size: { type: "text" },
    stock_quantity: { type: "integer" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") }
  }, {
    constraints: { check: "stock_quantity IS NULL OR stock_quantity >= 0" }
  });
  pgm.createTable("product_images", {
    product_id: { type: "text", notNull: true, references: '"products"', onDelete: "cascade" },
    position: { type: "integer", notNull: true },
    filename: { type: "text", notNull: true }
  }, {
    constraints: { primaryKey: ["product_id", "position"] }
  });
  pgm.createTable("product_recommendations", {
    product_id: { type: "text", notNull: true, references: '"products"', onDelete: "cascade" },
    recommended_product_id: { type: "text", notNull: true, references: '"products"', onDelete: "cascade" },
    position: { type: "integer", notNull: true }
  }, {
    constraints: { primaryKey: ["product_id", "recommended_product_id"], unique: [["product_id", "position"]] }
  });
  pgm.createTable("product_unconfirmed_fields", {
    product_id: { type: "text", notNull: true, references: '"products"', onDelete: "cascade" },
    position: { type: "integer", notNull: true },
    field_name: { type: "text", notNull: true }
  }, {
    constraints: { primaryKey: ["product_id", "position"] }
  });
};

exports.down = (pgm) => {
  // Drop only these seven Phase 1A objects; omit CASCADE so unrelated dependencies stop rollback.
  for (const table of ["product_unconfirmed_fields", "product_recommendations", "product_images", "product_variants", "product_colors", "product_audiences", "products"]) {
    pgm.dropTable(table);
  }
};
