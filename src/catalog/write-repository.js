const { mapProduct } = require('./mapping');
const { validatePatch } = require('./service');
const { validateProduct, catalogOrderSchema } = require('./schema');
const { editColors, checkLegacyColors } = require('./color-repository');

const POSTGRES_INTEGER_MAX = 2147483647;
const lockCatalog = tx => tx.query('LOCK TABLE products IN SHARE ROW EXCLUSIVE MODE');

class InvalidCatalogOrderError extends Error {}

async function transaction(db, callback) {
  const tx = typeof db.connect === 'function' ? await db.connect() : db;
  try {
    await tx.query('BEGIN');
    const value = await callback(tx);
    await tx.query('COMMIT');
    return value;
  } catch (error) {
    await tx.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    if (tx !== db) tx.release();
  }
}

async function insertProduct(db, product) {
  const mapped = mapProduct(product);
  return transaction(db, async (tx) => {
    await lockCatalog(tx);
    const position = await tx.query('SELECT COALESCE(MAX(catalog_position), -1) + 1 AS next FROM products');
    const p = mapped.product;
    await validateRecommendations(tx, p.id, mapped.recommendations);
    await tx.query(`INSERT INTO products (id,name,status,catalog_position,theme,fit,description,fabric,care,model_notes,price_paise,original_price_paise,source_snapshot,source_fields,source_hash,import_marker) VALUES ($1,$2,'draft',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,'phase2-crud')`, [p.id,p.name,Number(position.rows[0].next),p.theme,p.fit,p.description,p.fabric,p.care,p.model_notes,p.price_paise,p.original_price_paise,JSON.stringify(p.source_snapshot),JSON.stringify(p.source_fields),p.source_hash]);
    await insertChildren(tx, mapped);
    return product;
  });
}

async function reorderCatalog(db, input) {
  const { productIds } = catalogOrderSchema.parse(input);
  return transaction(db, async tx => {
    await lockCatalog(tx);
    const catalog = await tx.query('SELECT id, catalog_position FROM products');
    const existing = new Set(catalog.rows.map(row => row.id));
    if (productIds.length !== existing.size || productIds.some(id => !existing.has(id))) {
      throw new InvalidCatalogOrderError('Product IDs must include every catalog product exactly once.');
    }
    if (!productIds.length) return { productIds };

    const maximum = catalog.rows.reduce((max, row) => Math.max(max, row.catalog_position), -1);
    if (maximum > POSTGRES_INTEGER_MAX - productIds.length) {
      throw new RangeError('Insufficient integer positions for catalog reordering.');
    }
    const temporary = productIds.map((_, index) => maximum + 1 + index);
    const final = productIds.map((_, index) => index);
    const assign = `UPDATE products AS p SET catalog_position = positions.position
      FROM unnest($1::text[], $2::integer[]) AS positions(id, position)
      WHERE p.id = positions.id`;
    for (const positions of [temporary, final]) {
      const result = await tx.query(assign, [productIds, positions]);
      if (result.rowCount !== productIds.length) throw new Error('Catalog changed during reordering.');
    }
    return { productIds };
  });
}

async function insertChildren(tx, m, collections = null) {
  for (const [table, rows, fields, key] of [['product_audiences',m.audiences,['audience'],'audience'],['product_colors',m.colors,['name','value','source_snapshot'],'colors'],['product_images',m.images,['filename'],'images'],['product_unconfirmed_fields',m.unconfirmedFields,['field_name'],'unconfirmedFields']]) {
    if (collections && !collections.has(key)) continue;
    for (const row of rows) await tx.query(`INSERT INTO ${table} (product_id,position,${fields.join(',')}) VALUES ($1,$2,${fields.map((_,i)=>`$${i+3}`).join(',')})`, [m.product.id,row.position,...fields.map(f=>f==='source_snapshot'?JSON.stringify(row[f]):row[f])]);
  }
  if (!collections || collections.has('recommendations')) {
    for (const row of m.recommendations) await tx.query('INSERT INTO product_recommendations (product_id,recommended_product_id,position) VALUES ($1,$2,$3)', [m.product.id,row.recommended_product_id,row.position]);
  }
}

async function validateRecommendations(tx, id, recommendations) {
  const ids = recommendations.map(row => row.recommended_product_id);
  if (new Set(ids).size !== ids.length) throw new TypeError('Duplicate product recommendation.');
  if (ids.includes(id)) throw new TypeError('A product cannot recommend itself.');
  if (!ids.length) return;
  const found = await tx.query('SELECT id FROM products WHERE id = ANY($1::text[]) FOR KEY SHARE', [ids]);
  if (found.rowCount !== ids.length) throw new TypeError('Recommendation references a nonexistent product.');
}

async function updateProduct(db, id, product) {
  return transaction(db, async tx => {
    await tx.query('LOCK TABLE products IN ROW EXCLUSIVE MODE');
    const old = await tx.query('SELECT catalog_position, source_snapshot FROM products WHERE id=$1 FOR UPDATE',[id]);
    if (!old.rowCount) return null;
    if (!Object.hasOwn(product, 'colors') && Object.hasOwn(old.rows[0].source_snapshot || {}, 'colors')) {
      product = { ...product, colors: old.rows[0].source_snapshot.colors };
    }
    return persistProduct(tx, id, product);
  });
}

const childCollections = [
  ['audience', 'product_audiences'],
  ['images', 'product_images'], ['unconfirmedFields', 'product_unconfirmed_fields'],
  ['recommendations', 'product_recommendations']
];

async function persistProduct(tx, id, product, collections = null, colorsAlreadyEdited = false) {
  if ((!collections || collections.has('colors')) && !colorsAlreadyEdited) {
    await checkLegacyColors(tx, id, product.colors);
  }
  const m = mapProduct(product);
  if (!collections || collections.has('recommendations')) await validateRecommendations(tx, id, m.recommendations);
  const p=m.product;
  if (collections) {
    const columns = [
      ['name','name'], ['theme','theme'], ['fit','fit'], ['description','description'],
      ['fabric','fabric'], ['care','care'], ['modelNotes','model_notes'],
      ['price','price_paise'], ['originalPrice','original_price_paise']
    ];
    const values = [id];
    const assignments = [];
    for (const [field, column] of columns) {
      if (!collections.has(field)) continue;
      values.push(p[column]);
      assignments.push(`${column}=$${values.length}`);
    }
    for (const [column, value, cast] of [
      ['source_snapshot', JSON.stringify(product), '::jsonb'],
      ['source_fields', JSON.stringify(Object.keys(product)), '::jsonb'],
      ['source_hash', p.source_hash, '']
    ]) {
      values.push(value);
      assignments.push(`${column}=$${values.length}${cast}`);
    }
    await tx.query(`UPDATE products SET ${assignments.join(',')},updated_at=now() WHERE id=$1`, values);
  } else {
    await tx.query(`UPDATE products SET name=$2,theme=$3,fit=$4,description=$5,fabric=$6,care=$7,model_notes=$8,price_paise=$9,original_price_paise=$10,source_snapshot=$11::jsonb,source_fields=$12::jsonb,source_hash=$13,updated_at=now() WHERE id=$1`,[id,p.name,p.theme,p.fit,p.description,p.fabric,p.care,p.model_notes,p.price_paise,p.original_price_paise,JSON.stringify(product),JSON.stringify(Object.keys(product)),p.source_hash]);
  }
  for (const [key, table] of childCollections) {
    if (!collections || collections.has(key)) await tx.query(`DELETE FROM ${table} WHERE product_id=$1`,[id]);
  }
  const otherCollections = collections ? new Set([...collections].filter(key => key !== 'colors')) :
    new Set(['audience', 'images', 'unconfirmedFields', 'recommendations']);
  await insertChildren(tx,m,otherCollections);
  return product;
}

async function patchProduct(db, id, input) {
  const patch = validatePatch(id, input);
  return transaction(db, async tx => {
    await tx.query('LOCK TABLE products IN ROW EXCLUSIVE MODE');
    const old = await tx.query('SELECT source_snapshot FROM products WHERE id=$1 FOR UPDATE', [id]);
    if (!old.rowCount) return null;
    const { colorEdits, ...fields } = patch;
    if (colorEdits !== undefined) fields.colors = await editColors(tx, id, colorEdits);
    const product = validateProduct({ ...old.rows[0].source_snapshot, ...fields, id });
    return persistProduct(tx, id, product, new Set(Object.keys(fields)), colorEdits !== undefined);
  });
}

async function deleteProduct(db,id) { return transaction(db,async tx=>{const r=await tx.query('DELETE FROM products WHERE id=$1',[id]);return r.rowCount>0;}); }
async function deactivateVariant(db, productId, variantId) {
  if (!/^[1-9][0-9]*$/.test(String(variantId))) throw new TypeError('Invalid variant ID.');
  const result = await db.query(`UPDATE product_variants SET is_active=false
    WHERE product_id=$1 AND id=$2 RETURNING id::text AS id, product_id, is_active`, [productId, variantId]);
  return result.rows[0] ?? null;
}
module.exports={transaction,insertProduct,updateProduct,patchProduct,deleteProduct,deactivateVariant,reorderCatalog,InvalidCatalogOrderError};
