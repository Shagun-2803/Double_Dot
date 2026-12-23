const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { connectVerified, registerShutdown, verifyDatabaseIdentity } = require('../db/pool');
const { insertProduct, updateProduct, patchProduct, deleteProduct, deactivateVariant, reorderCatalog, InvalidCatalogOrderError } = require('../src/catalog/write-repository');
const { updateProductStatus } = require('../src/catalog/admin-repository');
const { importProducts } = require('../src/catalog/import');

const fixtureId = () => `phase2-test-${randomUUID()}`;
function isolated(db, failWhen = () => false) {
  let serial = 0;
  return { query(sql, values) {
    const command = sql.trim().toUpperCase();
    if (command === 'BEGIN') return db.query(`SAVEPOINT phase2_sp_${++serial}`);
    if (command === 'COMMIT') return db.query(`RELEASE SAVEPOINT phase2_sp_${serial}`);
    if (command === 'ROLLBACK') return db.query(`ROLLBACK TO SAVEPOINT phase2_sp_${serial}`);
    if (failWhen(sql)) throw new Error('Injected child write failure');
    return db.query(sql, values);
  } };
}
function product(id, extra = {}) { return { id, name: 'Fixture', images: ['one.png'], audience: ['adult'], colors: [{name:'Blue',value:'#00f'}], unconfirmedFields:['fit'], ...extra }; }

test('catalog protection retains references through archival and deactivation', async (t) => {
  const { pool, client } = await connectVerified();
  t.after(registerShutdown(pool, client));
  await client.query('BEGIN');
  const db = isolated(client);
  const protectedId = fixtureId();
  const emptyId = fixtureId();
  const variantOnlyId = fixtureId();
  try {
    await insertProduct(db, product(protectedId));
    await insertProduct(db, product(emptyId, { colors: [] }));
    await insertProduct(db, product(variantOnlyId, { colors: [] }));
    const standaloneVariant = (await client.query('INSERT INTO product_variants (product_id) VALUES ($1) RETURNING id', [variantOnlyId])).rows[0].id;
    const colorId = (await client.query('SELECT id FROM product_colors WHERE product_id=$1', [protectedId])).rows[0].id;
    const variantId = (await client.query('INSERT INTO product_variants (product_id,color_id,is_active) VALUES ($1,$2,true) RETURNING id', [protectedId, colorId])).rows[0].id;
    await client.query('CREATE TABLE validation_variant_refs (variant_id bigint REFERENCES product_variants(id) ON DELETE RESTRICT)');
    await client.query('INSERT INTO validation_variant_refs VALUES ($1)', [variantId]);
    async function blocked(sql, args) {
      await client.query('SAVEPOINT blocked_delete');
      try { await assert.rejects(client.query(sql, args), e => ['23503','23001'].includes(e.code)); }
      finally { await client.query('ROLLBACK TO SAVEPOINT blocked_delete'); await client.query('RELEASE SAVEPOINT blocked_delete'); }
    }
    await blocked('DELETE FROM product_colors WHERE id=$1', [colorId]);
    await blocked('DELETE FROM product_variants WHERE id=$1', [variantId]);
    await assert.rejects(deleteProduct(db, protectedId), e => ['23503','23001'].includes(e.code));
    await assert.rejects(deleteProduct(db, variantOnlyId), e => ['23503','23001'].includes(e.code));
    assert.equal((await client.query('DELETE FROM product_variants WHERE id=$1', [standaloneVariant])).rowCount, 1);
    assert.equal(await deleteProduct(db, variantOnlyId), true);
    assert.equal(await deleteProduct(db, emptyId), true);
    assert.equal((await updateProductStatus(db, protectedId, { status: 'archived' })).status, 'archived');
    assert.equal((await deactivateVariant(db, protectedId, variantId)).is_active, false);
    assert.equal((await client.query('SELECT color_id FROM product_variants WHERE id=$1', [variantId])).rows[0].color_id, colorId);
    assert.equal((await client.query('SELECT count(*) FROM validation_variant_refs')).rows[0].count, '1');
    await patchProduct(db, protectedId, { name: 'Edited archived fixture' });
    assert.equal((await client.query('SELECT status FROM products WHERE id=$1', [protectedId])).rows[0].status, 'archived');
  } finally { await client.query('ROLLBACK'); }
});

test('stable colours retain identity and reject cross-product variant references', async (t) => {
  const { pool, client } = await connectVerified();
  t.after(registerShutdown(pool, client));
  await client.query('BEGIN');
  const db = isolated(client);
  const first = fixtureId();
  const second = fixtureId();
  try {
    await insertProduct(db, product(first));
    await insertProduct(db, product(second));
    const color = (await client.query('SELECT id FROM product_colors WHERE product_id=$1', [first])).rows[0].id;
    await client.query('INSERT INTO product_variants (product_id,color_id) VALUES ($1,$2)', [first, color]);
    await patchProduct(db, first, { colorEdits: [{ id: String(color), name: 'Ocean', value: '#00f' }, { id: null, name: 'Green' }] });
    const rows = (await client.query('SELECT id,name FROM product_colors WHERE product_id=$1 ORDER BY position', [first])).rows;
    assert.equal(rows[0].id, color);
    assert.equal(rows[0].name, 'Ocean');
    await assert.rejects(patchProduct(db, first, { colorEdits: [{ id: String(rows[1].id), name: 'Green' }] }), /referenced/);
    await client.query('SAVEPOINT cross_product');
    await assert.rejects(client.query('INSERT INTO product_variants (product_id,color_id) VALUES ($1,$2)', [second, color]), { code: '23503' });
    await client.query('ROLLBACK TO SAVEPOINT cross_product');
  } finally {
    await client.query('ROLLBACK');
  }
});

test('Stage 4 catalog ordering preserves data and rolls back failed reorders', async (t) => {
  const { pool, client } = await connectVerified();
  t.after(registerShutdown(pool, client));
  assert.equal((await verifyDatabaseIdentity(client)).database, 'double_dot_phase1_test');
  const read = async () => (await client.query(
    'SELECT id, catalog_position, to_jsonb(p) - \'catalog_position\' AS other FROM products p ORDER BY catalog_position'
  )).rows;
  const original = await read();
  await client.query('BEGIN');
  const db = isolated(client);
  try {
    const ids = original.map(row => row.id).reverse();
    assert.deepEqual(await reorderCatalog(db, { productIds: ids }), { productIds: ids });
    const reordered = await read();
    assert.deepEqual(reordered.map(row => row.id), ids);
    assert.deepEqual(reordered.map(row => row.catalog_position), ids.map((_, index) => index));
    assert.equal(new Set(reordered.map(row => row.catalog_position)).size, ids.length);
    const originalData = new Map(original.map(row => [row.id, row.other]));
    for (const row of reordered) assert.deepEqual(row.other, originalData.get(row.id));

    const invalid = [
      ids.slice(1),
      [...ids, fixtureId()],
      [...ids.slice(1), fixtureId()]
    ];
    for (const productIds of invalid) {
      await assert.rejects(reorderCatalog(db, { productIds }), InvalidCatalogOrderError);
      assert.deepEqual(await read(), reordered);
    }

    // Fail in PostgreSQL after the temporary assignment has succeeded.
    if (ids.length) {
      const savepoints = isolated(client);
      let assignments = 0;
      const failing = { async query(sql, values) {
        if (sql.startsWith('UPDATE products AS p') && ++assignments === 2) {
          return client.query('SELECT 1 / 0');
        }
        return savepoints.query(sql, values);
      } };
      await assert.rejects(reorderCatalog(failing, { productIds: [...ids].reverse() }), /division by zero/i);
      assert.deepEqual(await read(), reordered);
    }

    const newId = fixtureId();
    await insertProduct(db, product(newId));
    const appended = (await client.query('SELECT catalog_position FROM products WHERE id=$1', [newId])).rows[0];
    assert.equal(appended.catalog_position, ids.length);
    const positions = await client.query('SELECT count(*) AS total, count(DISTINCT catalog_position) AS distinct_count FROM products');
    assert.equal(positions.rows[0].total, positions.rows[0].distinct_count);
  } finally {
    await client.query('ROLLBACK');
  }
  assert.deepEqual(await read(), original);
});

test('Stage 2 PATCH preserves omitted data and rolls back failed child writes', async (t) => {
  const { pool, client } = await connectVerified();
  t.after(registerShutdown(pool, client));
  await client.query('BEGIN');
  const db = isolated(client);
  const reference = fixtureId();
  const id = fixtureId();
  try {
    await insertProduct(db, product(reference));
    await insertProduct(db, product(id, { price: 999, description: 'Cotton', recommendations: [reference] }));
    const read = async () => (await client.query(
      'SELECT source_snapshot, catalog_position FROM products WHERE id=$1', [id])).rows[0];
    const children = async () => {
      const result = {};
      for (const table of ['product_audiences', 'product_colors', 'product_images', 'product_recommendations', 'product_unconfirmed_fields', 'product_variants']) {
        result[table] = (await client.query(`SELECT * FROM ${table} WHERE product_id=$1 ORDER BY 1, 2`, [id])).rows;
      }
      return result;
    };
    const before = await read();
    const originalChildren = await children();
    await patchProduct(db, id, { name: 'Renamed' });
    const renamed = await read();
    assert.deepEqual(renamed.source_snapshot, { ...before.source_snapshot, name: 'Renamed' });
    assert.equal(renamed.catalog_position, before.catalog_position);
    assert.deepEqual(await children(), originalChildren);
    const colorId = originalChildren.product_colors[0].id;
    await patchProduct(db, id, { description: null, images: [], colorEdits: [{ id: String(colorId), name: 'Red', value: '#00f' }] });
    const changed = await read();
    const changedChildren = await children();
    assert.equal(changed.source_snapshot.description, null);
    assert.deepEqual(changedChildren.product_images, []);
    assert.deepEqual(changedChildren.product_audiences, originalChildren.product_audiences);
    assert.deepEqual(changedChildren.product_recommendations, originalChildren.product_recommendations);
    await assert.rejects(patchProduct(db, id, { recommendations: [id] }));
    const failing = isolated(client, sql => /^INSERT INTO product_images/i.test(sql));
    await assert.rejects(patchProduct(failing, id, { name: 'Failed', images: ['new.png'] }), /Injected/);
    assert.deepEqual(await read(), changed);
    assert.deepEqual(await children(), changedChildren);
  } finally {
    await client.query('ROLLBACK').catch(() => {});
  }
});

test('Phase 2 CRUD database integration preserves children, positions, references and rollback', async (t) => {
  let connected;
  try { connected = await connectVerified(); }
  catch (error) { if (error.message.startsWith('Database configuration refused:')) throw error; throw error; }
  const { pool, client } = connected;
  const shutdown = registerShutdown(pool, client);
  t.after(shutdown);
  assert.equal((await verifyDatabaseIdentity(client)).database, 'double_dot_phase1_test');
  const db = isolated(client);
  await client.query('BEGIN');
  const ids = [fixtureId(), fixtureId(), fixtureId()];
  try {
    const reference = product(ids[1]);
    await insertProduct(db, reference);
    const base = await client.query('SELECT catalog_position FROM products WHERE id=$1', [ids[1]]);
    await insertProduct(db, product(ids[2], { recommendations:[ids[1]], images:['a.png','b.png'], audience:['one','two'], colors:[{name:'Red'}, {value:'#000'}] }));
    const children = await client.query(`SELECT (SELECT count(*) FROM product_audiences WHERE product_id=$1) audiences,(SELECT count(*) FROM product_colors WHERE product_id=$1) colors,(SELECT count(*) FROM product_images WHERE product_id=$1) images,(SELECT count(*) FROM product_unconfirmed_fields WHERE product_id=$1) unconfirmed,(SELECT count(*) FROM product_recommendations WHERE product_id=$1) recommendations`, [ids[2]]);
    assert.deepEqual(Object.values(children.rows[0]).map(Number), [2,2,2,1,1]);
    const before = await client.query('SELECT catalog_position FROM products WHERE id=$1', [ids[2]]);
    const colors = (await client.query('SELECT id FROM product_colors WHERE product_id=$1 ORDER BY position', [ids[2]])).rows;
    await patchProduct(db, ids[2], { colorEdits: colors.map(row => ({ id: String(row.id), name: 'Retained' })) });
    const replacement = product(ids[2], { name:'Updated', theme:null, recommendations:[], images:['new.png'], audience:null, unconfirmedFields:[] });
    delete replacement.colors;
    await updateProduct(db, ids[2], replacement);
    const after = await client.query('SELECT catalog_position,source_snapshot FROM products WHERE id=$1', [ids[2]]);
    assert.equal(after.rows[0].catalog_position, before.rows[0].catalog_position);
    assert.equal(after.rows[0].source_snapshot.theme, null);
    assert.equal(Object.hasOwn(after.rows[0].source_snapshot, 'description'), false);
    assert.equal((await client.query('SELECT count(*) FROM product_recommendations WHERE product_id=$1',[ids[2]])).rows[0].count,'0');
    // ids[1] was inserted above; ids[0] is intentionally unused and cannot test a duplicate.
    await assert.rejects(insertProduct(db, product(ids[1])), /duplicate key/i);
    await assert.rejects(insertProduct(db, product(fixtureId(), { recommendations:[ids[1],ids[1]] })), /Duplicate product recommendation/);
    await assert.rejects(insertProduct(db, product(ids[1], { recommendations:[ids[1]] })), /self/);
    await assert.rejects(insertProduct(db, product(fixtureId(), { recommendations:[fixtureId()] })), /nonexistent product/);
    const failedId=fixtureId();
    const failingDb=isolated(client, sql => /^INSERT INTO product_images/i.test(sql));
    await assert.rejects(insertProduct(failingDb, product(failedId)), /Injected child write failure/);
    assert.equal((await client.query('SELECT count(*) FROM products WHERE id=$1',[failedId])).rows[0].count,'0');
    const maximumBeforeAppend = await client.query('SELECT COALESCE(max(catalog_position), -1) AS position FROM products');
    const nextId=fixtureId(); await insertProduct(db, product(nextId, { colors: [] }));
    const next=await client.query('SELECT catalog_position FROM products WHERE id=$1',[nextId]);
    assert.equal(next.rows[0].catalog_position, Number(maximumBeforeAppend.rows[0].position) + 1);
    await assert.rejects(deleteProduct(db, ids[2]), e => ['23503','23001'].includes(e.code));
    assert.equal(await deleteProduct(db, nextId), true);
    const reviewed=product(ids[1], {name:'Reviewed'});
    await client.query("UPDATE products SET status='active',name='Reviewed' WHERE id=$1",[ids[1]]);
    await assert.rejects(importProducts(client,[product(ids[1])],{manageTransaction:false,expectedCount:1}),/Import conflict/);
    assert.equal((await client.query('SELECT name FROM products WHERE id=$1',[ids[1]])).rows[0].name,'Reviewed');
    assert.equal(base.rows[0].catalog_position, (await client.query('SELECT catalog_position FROM products WHERE id=$1',[ids[1]])).rows[0].catalog_position);
  } finally {
    await client.query('ROLLBACK').catch(()=>{});
  }
});
