const test = require('node:test');
const assert = require('node:assert/strict');
const { adminListQuery, listAdminProducts, getAdminProduct } = require('../src/catalog/admin-repository');

const row = (status, position) => ({ source_snapshot: { id: `p${position}` }, status,
  catalog_position: position, created_at: 'created', updated_at: 'updated' });

test('admin query defaults and validates parameters', () => {
  assert.deepEqual(adminListQuery.parse({}), { page: 1, limit: 20 });
  for (const input of [{ status: 'unknown' }, { page: 0 }, { limit: 101 }, { page: '1.5' }, { extra: 'x' }]) {
    assert.throws(() => adminListQuery.parse(input));
  }
});

test('unfiltered listing includes every status and orders by catalog position', async () => {
  const calls = [];
  const db = { async query(sql, values) {
    calls.push({ sql, values });
    return sql.includes('count(*)') ? { rows: [{ total: '3' }] } :
      { rows: [row('draft', 0), row('active', 1), row('archived', 2)] };
  } };
  const result = await listAdminProducts(db, {});
  assert.deepEqual(result.products.map(p => p.status), ['draft', 'active', 'archived']);
  assert.deepEqual(result.pagination, { page: 1, limit: 20, total: 3, totalPages: 1 });
  assert.match(calls[1].sql, /ORDER BY catalog_position, id/);
  assert.deepEqual(calls[1].values, [20, 0]);
});

test('search, status and pagination use query parameters', async () => {
  const calls = [];
  const db = { async query(sql, values) {
    calls.push({ sql, values });
    return sql.includes('count(*)') ? { rows: [{ total: '5' }] } : { rows: [] };
  } };
  const result = await listAdminProducts(db, { search: ' cotton ', status: 'draft', page: '2', limit: '2' });
  assert.deepEqual(calls[0].values, ['draft', 'cotton']);
  assert.deepEqual(calls[1].values, ['draft', 'cotton', 2, 2]);
  assert.match(calls[1].sql, /LIMIT \$3 OFFSET \$4/);
  assert.equal(result.pagination.totalPages, 3);
});

test('detail maps administrative metadata and returns null when missing', async () => {
  const db = { async query(_sql, values) { return { rows: values[0] === 'p1' ? [row('active', 1)] : [] }; } };
  assert.deepEqual(await getAdminProduct(db, 'p1'), {
    product: { id: 'p1' }, status: 'active', catalog_position: 1, created_at: 'created', updated_at: 'updated', colorRecords: []
  });
  assert.equal(await getAdminProduct(db, 'missing'), null);
});
