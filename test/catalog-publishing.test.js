const test = require('node:test');
const assert = require('node:assert/strict');
const { getProducts, getProductById } = require('../src/catalog/repository');
const { updateProductStatus, getAdminProduct } = require('../src/catalog/admin-repository');
const { ZodError } = require('zod');

test('status updates validate input and return administrative metadata', async () => {
  const calls = [];
  const row = { source_snapshot: { id: 'shirt', images: ['shirt.png'] },
    status: 'active', catalog_position: 3, created_at: 'created', updated_at: 'updated' };
  const db = { async query(sql, values) {
    calls.push({ sql, values });
    return { rows: [row] };
  } };
  for (const status of ['draft', 'active', 'archived', 'active']) {
    const result = await updateProductStatus(db, 'shirt', { status });
    assert.deepEqual(result.product, row.source_snapshot);
    assert.equal(result.catalog_position, 3);
    assert.deepEqual(calls.at(-1).values, ['shirt', status]);
  }
  const count = calls.length;
  for (const input of [{}, { status: 'published' }, { status: 'active', extra: true }]) {
    await assert.rejects(updateProductStatus(db, 'shirt', input), ZodError);
  }
  assert.equal(calls.length, count);
  assert.match(calls[0].sql, /SET status = \$2, updated_at = now\(\)/);
});

test('status update reports missing products and propagates database failures', async () => {
  assert.equal(await updateProductStatus({ query: async () => ({ rows: [] }) }, 'missing', { status: 'active' }), null);
  await assert.rejects(updateProductStatus({ query: async () => { throw new Error('write failed'); } },
    'shirt', { status: 'active' }), /write failed/);
});

test('public reads request active products in catalog order', async () => {
  const calls = [];
  const product = { id: 'shirt' };
  const db = { async query(sql, values) {
    calls.push({ sql, values });
    return { rows: [{ source_snapshot: product }] };
  } };
  assert.deepEqual(await getProducts(db), [product]);
  assert.deepEqual(await getProductById('shirt', db), product);
  assert.match(calls[0].sql, /WHERE p.status = 'active'/);
  assert.match(calls[0].sql, /ORDER BY p.catalog_position/);
  assert.match(calls[1].sql, /AND p.status = 'active'/);
  assert.deepEqual(calls[1].values, ['shirt']);
  assert.equal(await getProductById('draft', { query: async () => ({ rows: [] }) }), null);
});

test('administrative detail retains draft metadata', async () => {
  const result = await getAdminProduct({ query: async () => ({ rows: [{
    source_snapshot: { id: 'draft' }, status: 'draft', catalog_position: 0
  }] }) }, 'draft');
  assert.equal(result.status, 'draft');
  assert.equal(result.product.id, 'draft');
});
