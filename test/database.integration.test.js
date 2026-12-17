const test = require("node:test");
const assert = require("node:assert/strict");
const { connectVerified, registerShutdown } = require("../db/pool");
const { importProducts } = require("../src/catalog/import");
const { verifyDatabaseIdentity } = require("../db/pool");

test("database-backed Phase 1A safety checks use isolated transaction fixtures", async (t) => {
  const { pool, client } = await connectVerified();
  const shutdown = registerShutdown(pool, client);
  t.after(shutdown);
  const identity = await verifyDatabaseIdentity(client);
  assert.equal(identity.database, "double_dot_phase1_test");
  await client.query("BEGIN");
  try {
    const uniqueId = `phase1a-test-${require('node:crypto').randomUUID()}`;
    const product = { id: uniqueId, name: "Test fixture", images: ["fixture.png"], audience: "test", price: 123, originalPrice: null, colors: null, unconfirmedFields: [] };
    const inserted = await importProducts(client, [product], { manageTransaction: false, expectedCount: 1, startingCatalogPosition: 19 });
    assert.equal(inserted.imported, 1);
    const again = await importProducts(client, [product], { manageTransaction: false, expectedCount: 1, startingCatalogPosition: 19 });
    assert.equal(again.skipped, 1);
    await client.query("ROLLBACK");

    await client.query("BEGIN");
    await client.query("INSERT INTO products (id,name,status,catalog_position,source_snapshot,source_fields,source_hash,import_marker) VALUES ($1,$2,'active',19,$3::jsonb,'[]'::jsonb,'reviewed-hash','reviewed')", [uniqueId, "Reviewed fixture", JSON.stringify({ id: uniqueId })]);
    await assert.rejects(importProducts(client, [product], { manageTransaction: false, expectedCount: 1, startingCatalogPosition: 19 }), /Import conflict/);
    await client.query("ROLLBACK");

    await client.query("BEGIN");
    await assert.rejects(importProducts(client, [{ ...product, price: -1 }], { manageTransaction: false, expectedCount: 1 }));
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
});
