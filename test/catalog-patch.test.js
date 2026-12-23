const test = require('node:test');
const assert = require('node:assert/strict');
const { patchProduct, updateProduct } = require('../src/catalog/write-repository');
const { validateUpdate } = require('../src/catalog/service');

function fixture() {
  const product = { id: 'shirt', name: 'Shirt', images: ['front.png', 'back.png'],
    price: 999, description: 'Cotton', theme: null, audience: ['adult'],
    colors: [{ name: 'Blue' }], recommendations: ['other'], unconfirmedFields: ['fit'] };
  let state = { snapshot: product, position: 7, children: {
    product_images: ['front.png', 'back.png'], product_audiences: ['adult'],
    product_colors: [{ name: 'Blue' }], product_recommendations: ['other'],
    product_unconfirmed_fields: ['fit']
  } };
  let backup;
  let failInsert = false;
  const calls = [];
  const db = { async query(sql, values = []) {
    calls.push(sql);
    if (sql === 'BEGIN') { backup = structuredClone(state); return {}; }
    if (sql === 'LOCK TABLE products IN ROW EXCLUSIVE MODE') return {};
    if (sql === 'COMMIT') { backup = null; return {}; }
    if (sql === 'ROLLBACK') { state = backup; return {}; }
    if (sql.startsWith('SELECT source_snapshot')) return { rowCount: values[0] === 'shirt' ? 1 : 0, rows: [{ source_snapshot: structuredClone(state.snapshot) }] };
    if (sql.startsWith('SELECT catalog_position')) return { rowCount: 1, rows: [{ catalog_position: state.position, source_snapshot: structuredClone(state.snapshot) }] };
    if (sql.startsWith('SELECT id::text AS id')) return { rows: state.children.product_colors.map((color, position) => ({ id: String(position + 1), position, name: color.name ?? null, value: color.value ?? null, source_snapshot: color })) };
    if (sql.startsWith('SELECT id FROM products')) return { rowCount: values[0].filter(id => id === 'other').length };
    if (sql.startsWith('UPDATE products')) { state.snapshot = JSON.parse(values.at(-3)); return {}; }
    const deletion = sql.match(/^DELETE FROM (product_\w+)/);
    if (deletion) { state.children[deletion[1]] = []; return {}; }
    const insertion = sql.match(/^INSERT INTO (product_\w+)/);
    if (insertion) {
      if (failInsert) throw new Error('Injected insert failure');
      const table = insertion[1];
      const value = table === 'product_recommendations' ? values[1] :
        table === 'product_colors' ? JSON.parse(values[4]) : values[2];
      state.children[table].push(value);
      return {};
    }
    throw new Error('Unexpected query');
  } };
  return { db, calls, state: () => structuredClone(state), fail: () => { failInsert = true; } };
}

test('name-only patch retains omitted data and does not rewrite children', async () => {
  const f = fixture();
  const before = f.state();
  const result = await patchProduct(f.db, 'shirt', { name: 'New name' });
  assert.deepEqual(result, { ...before.snapshot, name: 'New name' });
  assert.deepEqual(f.state().children, before.children);
  assert.equal(f.state().position, 7);
  assert.equal(f.calls.some(sql => sql.startsWith('DELETE')), false);
  const update = f.calls.find(sql => sql.startsWith('UPDATE products'));
  assert.match(update, /name=\$2/);
  assert.doesNotMatch(update, /price_paise=|description=|catalog_position=/);
  assert.equal(Object.hasOwn(result, 'fit'), false);
  assert.equal(result.theme, null);
});

test('explicit null and empty arrays replace only supplied fields', async () => {
  const f = fixture();
  const before = f.state();
  const result = await patchProduct(f.db, 'shirt', { description: null, images: [] });
  assert.equal(result.description, null);
  assert.deepEqual(f.state().children.product_images, []);
  assert.deepEqual(f.state().children.product_colors, before.children.product_colors);
  assert.deepEqual(f.state().children.product_audiences, before.children.product_audiences);
  assert.deepEqual(f.state().children.product_recommendations, before.children.product_recommendations);
});

test('image additions, removals and reordering preserve array order', async () => {
  const f = fixture();
  for (const images of [
    ['front.png', 'back.png', 'detail.png'],
    ['detail.png', 'front.png'],
    ['front.png', 'detail.png']
  ]) {
    const result = await patchProduct(f.db, 'shirt', { images });
    assert.deepEqual(result.images, images);
    assert.deepEqual(f.state().snapshot.images, images);
    assert.deepEqual(f.state().children.product_images, images);
  }
  const before = f.state();
  await patchProduct(f.db, 'shirt', { name: 'Renamed' });
  assert.deepEqual(f.state().children.product_images, before.children.product_images);
});

test('patch rejects changed IDs and invalid child data', async () => {
  const f = fixture();
  await assert.rejects(patchProduct(f.db, 'shirt', { id: 'other' }), /cannot be changed/);
  await assert.rejects(patchProduct(f.db, 'shirt', { images: [42] }));
  await assert.rejects(patchProduct(f.db, 'shirt', { variants: [] }));
});

test('invalid recommendations and failed child inserts leave the entire product unchanged', async () => {
  const f = fixture();
  const before = f.state();
  for (const recommendations of [['shirt'], ['other', 'other'], ['missing']]) {
    await assert.rejects(patchProduct(f.db, 'shirt', { name: 'Changed', recommendations }));
    assert.deepEqual(f.state(), before);
  }
  f.fail();
  await assert.rejects(patchProduct(f.db, 'shirt', { name: 'Changed', images: ['new.png'] }), /Injected/);
  assert.deepEqual(f.state(), before);
});

test('PUT requires a full product and preserves omitted colour identities', async () => {
  const f = fixture();
  assert.throws(() => validateUpdate('shirt', { name: 'New' }));
  const replacement = validateUpdate('shirt', { name: 'New', images: [] });
  await updateProduct(f.db, 'shirt', replacement);
  assert.deepEqual(f.state().snapshot, { ...replacement, colors: [{ name: 'Blue' }] });
  assert.deepEqual(f.state().children.product_audiences, []);
  assert.deepEqual(f.state().children.product_recommendations, []);
  assert.equal(f.state().position, 7);
});
