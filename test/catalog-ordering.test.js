const test = require('node:test');
const assert = require('node:assert/strict');
const { reorderCatalog, insertProduct, InvalidCatalogOrderError } = require('../src/catalog/write-repository');
const { listAdminProducts } = require('../src/catalog/admin-repository');
const { getProducts } = require('../src/catalog/repository');
const { ZodError } = require('zod');

function catalogFixture(initial = [
  { id: 'a', catalog_position: 0, status: 'active' },
  { id: 'b', catalog_position: 4, status: 'draft' },
  { id: 'c', catalog_position: 9, status: 'active' }
]) {
  let rows = structuredClone(initial);
  let tail = Promise.resolve();
  let failurePhase = 0;
  const events = [];
  const db = {
    async connect() {
      let working;
      let unlock;
      let phase = 0;
      return {
        async query(sql, values = []) {
          if (sql === 'BEGIN') return {};
          if (sql.startsWith('LOCK TABLE')) {
            const previous = tail;
            tail = new Promise(resolve => { unlock = resolve; });
            await previous;
            working = structuredClone(rows);
            events.push('lock');
            return {};
          }
          if (sql === 'COMMIT' || sql === 'ROLLBACK') {
            if (sql === 'COMMIT') rows = working;
            events.push(sql);
            if (unlock) unlock();
            return {};
          }
          if (sql.startsWith('SELECT id, catalog_position')) return { rows: structuredClone(working) };
          if (sql.startsWith('SELECT COALESCE(MAX')) {
            events.push('max');
            return { rows: [{ next: Math.max(-1, ...working.map(r => r.catalog_position)) + 1 }] };
          }
          if (sql.startsWith('UPDATE products AS p')) {
            if (++phase === failurePhase) throw new Error('Injected position failure');
            const [ids, positions] = values;
            assert.equal(new Set(positions).size, positions.length);
            for (const position of positions) {
              assert.ok(position >= 0 && position <= 2147483647);
              assert.ok(!working.some(r => r.catalog_position === position));
            }
            ids.forEach((id, i) => { working.find(r => r.id === id).catalog_position = positions[i]; });
            return { rowCount: ids.length };
          }
          if (sql.startsWith('INSERT INTO products ')) {
            assert.ok(!working.some(r => r.catalog_position === values[2]));
            working.push({ id: values[0], catalog_position: values[2], status: 'draft' });
            return { rowCount: 1 };
          }
          throw new Error('Unexpected transaction query');
        },
        release() {}
      };
    },
    async query(sql) {
      if (sql.includes('count(*)')) return { rows: [{ total: String(rows.length) }] };
      const ordered = [...rows].sort((a, b) => a.catalog_position - b.catalog_position);
      if (sql.includes('source_snapshot')) return { rows: ordered
        .filter(r => !sql.includes("p.status = 'active'") || r.status === 'active')
        .map(r => ({ ...r, source_snapshot: { id: r.id } })) };
      throw new Error('Unexpected read query');
    }
  };
  return { db, events, rows: () => structuredClone(rows), fail: phase => { failurePhase = phase; } };
}

test('reorders swaps and reversals across gaps, preserving other fields and read order', async () => {
  const f = catalogFixture();
  const original = f.rows();
  assert.deepEqual(await reorderCatalog(f.db, { productIds: ['c', 'b', 'a'] }), { productIds: ['c', 'b', 'a'] });
  assert.deepEqual(f.rows().map(r => r.status), original.map(r => r.status));
  const admin = await listAdminProducts(f.db, {});
  assert.deepEqual(admin.products.map(p => p.product.id), ['c', 'b', 'a']);
  assert.deepEqual((await getProducts(f.db)).map(p => p.id), ['c', 'a']);
  await reorderCatalog(f.db, { productIds: ['a', 'c', 'b'] });
  assert.deepEqual((await listAdminProducts(f.db, {})).products.map(p => p.product.id), ['a', 'c', 'b']);
});

test('rejects malformed or incomplete orders without changes', async () => {
  const f = catalogFixture();
  const before = f.rows();
  for (const input of [null, {}, { productIds: 'a' }, { productIds: [''] },
    { productIds: ['a', 'a', 'c'] }, { productIds: [], extra: true }]) {
    await assert.rejects(reorderCatalog(f.db, input), ZodError);
  }
  for (const productIds of [['a', 'b'], ['a', 'b', 'unknown'], ['a', 'b', 'c', 'extra']]) {
    await assert.rejects(reorderCatalog(f.db, { productIds }), InvalidCatalogOrderError);
    assert.deepEqual(f.rows(), before);
  }
});

test('empty catalog accepts only an empty order', async () => {
  const f = catalogFixture([]);
  assert.deepEqual(await reorderCatalog(f.db, { productIds: [] }), { productIds: [] });
  await assert.rejects(reorderCatalog(f.db, { productIds: ['a'] }), InvalidCatalogOrderError);
});

test('integer overflow is rejected before position writes', async () => {
  const f = catalogFixture([{ id: 'a', catalog_position: 2147483647, status: 'draft' }]);
  await assert.rejects(reorderCatalog(f.db, { productIds: ['a'] }), RangeError);
  assert.equal(f.rows()[0].catalog_position, 2147483647);
});

for (const phase of [1, 2]) {
  test(`failure during position phase ${phase} rolls back`, async () => {
    const f = catalogFixture();
    const before = f.rows();
    f.fail(phase);
    await assert.rejects(reorderCatalog(f.db, { productIds: ['c', 'a', 'b'] }), /Injected/);
    assert.deepEqual(f.rows(), before);
    assert.equal(f.events.at(-1), 'ROLLBACK');
  });
}

test('creation and reordering serialize position allocation', async () => {
  const f = catalogFixture();
  await Promise.all([
    reorderCatalog(f.db, { productIds: ['c', 'b', 'a'] }),
    insertProduct(f.db, { id: 'd', name: 'D', images: [] })
  ]);
  assert.deepEqual(f.events, ['lock', 'COMMIT', 'lock', 'max', 'COMMIT']);
  assert.equal(f.rows().find(r => r.id === 'd').catalog_position, 3);
});
