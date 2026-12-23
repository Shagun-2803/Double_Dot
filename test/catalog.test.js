const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { validateCatalog, validateProduct } = require("../src/catalog/schema");
const { mapProduct, sourceHash, toPaise } = require("../src/catalog/mapping");
const { connectionConfig, DATABASE_PORT } = require("../db/pool");
const { validateCreate, validateUpdate } = require("../src/catalog/service");

const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "products.json"), "utf8"));

test("validates all 19 source records and unique IDs", () => {
  assert.equal(validateCatalog(catalog).length, 19);
  assert.throws(() => validateCatalog([{ id: "duplicate", name: "A", images: [] }, { id: "duplicate", name: "B", images: [] }], 2), /Duplicate product id/);
});

test("rejects malformed fields and unsafe prices", () => {
  assert.throws(() => validateProduct({ id: "x", name: "x", images: "not-array" }));
  assert.throws(() => toPaise(Number.MAX_SAFE_INTEGER));
});

test("maps rupees to integer paise and unknown stock to no variants", () => {
  const mapped = mapProduct(catalog.find((product) => product.id === "everyday-cap-sleeve"));
  assert.equal(mapped.product.price_paise, 99900);
  assert.equal(mapped.product.status, "draft");
  assert.deepEqual(mapped.variants, []);
});

test("preserves image order, missing-versus-null fields, and source snapshot", () => {
  const product = catalog.find((item) => item.id === "retro-muse");
  const mapped = mapProduct(product);
  assert.deepEqual(mapped.images.map((image) => image.filename), product.images);
  assert.equal(Object.hasOwn(mapped.product.source_snapshot, "description"), false);
  assert.equal(Object.hasOwn(mapped.product.source_snapshot, "theme"), true);
  assert.equal(mapped.product.source_snapshot.theme, null);
  assert.deepEqual(mapped.product.source_fields, Object.keys(product));
});

test("source hash is stable for object key order and changes with content", () => {
  assert.equal(sourceHash({ b: 2, a: 1 }), sourceHash({ a: 1, b: 2 }));
  assert.notEqual(sourceHash({ a: 1 }), sourceHash({ a: 2 }));
});

test("database configuration guard accepts only the local Phase 1A target", () => {
  assert.equal(connectionConfig({ PGHOST: "localhost", PGPORT: String(DATABASE_PORT), PGDATABASE: "double_dot_phase1_test" }).host, "localhost");
  assert.throws(() => connectionConfig({ PGHOST: "remote.example", PGPORT: String(DATABASE_PORT), PGDATABASE: "double_dot_phase1_test" }), /only the local Phase 1A test database/);
  assert.throws(() => connectionConfig({ PGHOST: "localhost", PGPORT: String(DATABASE_PORT), PGDATABASE: "production" }), /only the local Phase 1A test database/);
});

test("CRUD validation preserves omitted and explicit null source fields", () => {
  const base = { id: "new", name: "New", images: [] };
  assert.equal(Object.hasOwn(validateCreate(base), "theme"), false);
  assert.equal(validateUpdate("new", { ...base, theme: null }).theme, null);
  assert.throws(() => validateUpdate("new", { ...base, id: "other" }), /cannot be changed/);
  assert.throws(() => validateCreate({ ...base, price: -1 }));
});
