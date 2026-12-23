const { isDeepStrictEqual } = require('node:util');

async function readColors(tx, productId) {
  const result = await tx.query(`SELECT id::text AS id, position, name, value, source_snapshot
    FROM product_colors WHERE product_id=$1 ORDER BY position`, [productId]);
  return result.rows;
}

// The caller holds the product row lock for the entire edit.
async function editColors(tx, productId, edits) {
  const existing = await readColors(tx, productId);
  const byId = new Map(existing.map(row => [row.id, row]));
  const retained = new Set(edits.filter(row => row.id !== null).map(row => row.id));
  for (const id of retained) {
    if (!byId.has(id)) throw new TypeError('Colour does not belong to this product.');
  }
  if (retained.size !== edits.filter(row => row.id !== null).length) throw new TypeError('Duplicate colour IDs.');

  for (const row of existing) {
    if (!retained.has(row.id)) {
      const refs = await tx.query('SELECT id FROM product_variants WHERE product_id=$1 AND color_id=$2 LIMIT 1', [productId, row.id]);
      if (refs.rowCount) throw new TypeError('A colour referenced by a variant cannot be removed.');
    }
  }
  for (const row of existing) {
    if (!retained.has(row.id)) await tx.query('DELETE FROM product_colors WHERE product_id=$1 AND id=$2', [productId, row.id]);
  }
  // Move retained rows beyond all occupied and target positions before reordering.
  const start = Math.max(-1, edits.length - 1, ...existing.map(row => row.position)) + 1;
  if (start + retained.size > 2147483647) throw new RangeError('Colour position range exhausted.');
  let offset = 0;
  for (const id of retained) {
    await tx.query('UPDATE product_colors SET position=$3 WHERE product_id=$1 AND id=$2', [productId, id, start + offset++]);
  }
  const snapshots = [];
  for (const [position, edit] of edits.entries()) {
    const snapshot = { ...(edit.id === null ? {} : byId.get(edit.id).source_snapshot) };
    delete snapshot.id;
    const previous = edit.id === null ? null : byId.get(edit.id);
    if (!previous || previous.name !== edit.name) {
      delete snapshot.name;
      if (edit.name !== null) snapshot.name = edit.name;
    }
    if (!previous || (previous.value ?? undefined) !== edit.value) {
      delete snapshot.value;
      if (edit.value !== undefined) snapshot.value = edit.value;
    }
    snapshots.push(snapshot);
    if (edit.id === null) {
      await tx.query(`INSERT INTO product_colors (product_id,position,name,value,source_snapshot)
        VALUES ($1,$2,$3,$4,$5::jsonb)`, [productId, position, edit.name, edit.value ?? null, JSON.stringify(snapshot)]);
    } else {
      await tx.query(`UPDATE product_colors SET position=$3,name=$4,value=$5,source_snapshot=$6::jsonb
        WHERE product_id=$1 AND id=$2`, [productId, edit.id, position, edit.name, edit.value ?? null, JSON.stringify(snapshot)]);
    }
  }
  return snapshots;
}

async function checkLegacyColors(tx, productId, colors) {
  const existing = await readColors(tx, productId);
  if (isDeepStrictEqual(existing.map(row => row.source_snapshot), colors ?? [])) return;
  if (existing.length) throw new TypeError('Use the structured colour editor to change existing colours.');
  for (const [position, color] of (colors ?? []).entries()) {
    await tx.query(`INSERT INTO product_colors (product_id,position,name,value,source_snapshot)
      VALUES ($1,$2,$3,$4,$5::jsonb)`, [productId, position, color.name ?? null, color.value ?? null, JSON.stringify(color)]);
  }
}

module.exports = { readColors, editColors, checkLegacyColors };
