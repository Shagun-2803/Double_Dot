const test = require('node:test');
const assert = require('node:assert/strict');
const { editColors, checkLegacyColors } = require('../src/catalog/color-repository');
const { validatePatch } = require('../src/catalog/service');

function fixture() {
  const rows = [
    { id: '11', position: 0, name: 'Blue', value: '#00f', source_snapshot: { name: 'Blue', value: '#00f', note: 'keep' } },
    { id: '12', position: 1, name: 'Red', value: null, source_snapshot: { name: 'Red' } }
  ];
  const calls = [];
  let next = 13;
  const tx = { async query(sql, args) {
    calls.push(sql);
    if (sql.startsWith('SELECT id::text')) return { rows: structuredClone(rows).sort((a,b) => a.position-b.position) };
    if (sql.startsWith('SELECT id FROM product_variants')) return { rowCount: args[1] === '11' ? 1 : 0 };
    if (sql.startsWith('DELETE FROM product_colors')) { rows.splice(rows.findIndex(r => r.id === args[1]), 1); return {}; }
    if (sql.startsWith('UPDATE product_colors SET position=$3,name=')) {
      Object.assign(rows.find(r => r.id === args[1]), { position: args[2], name: args[3], value: args[4], source_snapshot: JSON.parse(args[5]) });
      return {};
    }
    if (sql.startsWith('UPDATE product_colors SET position=')) { rows.find(r => r.id === args[1]).position = args[2]; return {}; }
    if (sql.startsWith('INSERT INTO product_colors')) {
      rows.push({ id: String(next++), position: args[1], name: args[2], value: args[3], source_snapshot: JSON.parse(args[4]) });
      return {};
    }
    throw new Error('Unexpected query');
  } };
  return { tx, rows, calls };
}

test('editing and reordering retain IDs and snapshot metadata; new colours get new IDs', async () => {
  const f = fixture();
  const edits = validatePatch('shirt', { colorEdits: [
    { id: '12', name: 'Crimson' }, { id: '11', name: 'Ocean', value: '#00f' }, { id: null, name: 'Green' }
  ] }).colorEdits;
  const snapshots = await editColors(f.tx, 'shirt', edits);
  assert.deepEqual(f.rows.map(r => [r.id, r.position]), [['11', 1], ['12', 0], ['13', 2]]);
  assert.deepEqual(snapshots[1], { note: 'keep', name: 'Ocean', value: '#00f' });
  assert.equal(f.calls.some(sql => sql.startsWith('DELETE')), false);
});

test('foreign IDs and removal of referenced colours are rejected', async () => {
  const f = fixture();
  await assert.rejects(editColors(f.tx, 'shirt', [{ id: '99', name: 'Other' }]), /belong/);
  await assert.rejects(editColors(f.tx, 'shirt', [{ id: '12', name: 'Red' }]), /referenced/);
  assert.equal(f.calls.some(sql => /^(DELETE|UPDATE|INSERT)/.test(sql)), false);
  assert.throws(() => validatePatch('shirt', { colorEdits: [{ id: '11', name: 'A' }, { id: '11', name: 'B' }] }));
});

test('legacy edits cannot replace existing identities', async () => {
  const f = fixture();
  await checkLegacyColors(f.tx, 'shirt', f.rows.map(r => r.source_snapshot));
  await assert.rejects(checkLegacyColors(f.tx, 'shirt', [{ name: 'Renamed' }]), /structured/);
});

test('migration declares a product-scoped colour reference and leaves variants unassigned', () => {
  let sql = '';
  require('../migrations/1780000003000_stable_color_identity').up({ sql(statement) { sql += statement; } });
  assert.match(sql, /PRIMARY KEY \(id\)/);
  assert.match(sql, /UNIQUE \(product_id, position\)/);
  assert.match(sql, /UNIQUE \(product_id, id\)/);
  assert.match(sql, /FOREIGN KEY \(product_id, color_id\) REFERENCES product_colors \(product_id, id\)/);
  assert.match(sql, /ON DELETE RESTRICT ON UPDATE RESTRICT/);
  assert.doesNotMatch(sql, /UPDATE product_variants/i);
});
