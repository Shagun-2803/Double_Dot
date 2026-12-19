const { mapProduct } = require('./mapping');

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
    const position = await tx.query('SELECT COALESCE(MAX(catalog_position), -1) + 1 AS next FROM products');
    const p = mapped.product;
    await validateRecommendations(tx, p.id, mapped.recommendations);
    await tx.query(`INSERT INTO products (id,name,status,catalog_position,theme,fit,description,fabric,care,model_notes,price_paise,original_price_paise,source_snapshot,source_fields,source_hash,import_marker) VALUES ($1,$2,'draft',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,'phase2-crud')`, [p.id,p.name,Number(position.rows[0].next),p.theme,p.fit,p.description,p.fabric,p.care,p.model_notes,p.price_paise,p.original_price_paise,JSON.stringify(p.source_snapshot),JSON.stringify(p.source_fields),p.source_hash]);
    await insertChildren(tx, mapped);
    return product;
  });
}

async function insertChildren(tx, m) {
  for (const [table, rows, fields] of [['product_audiences',m.audiences,['audience']],['product_colors',m.colors,['name','value','source_snapshot']],['product_images',m.images,['filename']],['product_unconfirmed_fields',m.unconfirmedFields,['field_name']]]) {
    for (const row of rows) await tx.query(`INSERT INTO ${table} (product_id,position,${fields.join(',')}) VALUES ($1,$2,${fields.map((_,i)=>`$${i+3}`).join(',')})`, [m.product.id,row.position,...fields.map(f=>f==='source_snapshot'?JSON.stringify(row[f]):row[f])]);
  }
  for (const row of m.recommendations) await tx.query('INSERT INTO product_recommendations (product_id,recommended_product_id,position) VALUES ($1,$2,$3)', [m.product.id,row.recommended_product_id,row.position]);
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
  const m = mapProduct(product);
  return transaction(db, async tx => {
    const old = await tx.query('SELECT catalog_position FROM products WHERE id=$1 FOR UPDATE',[id]);
    if (!old.rowCount) return null;
    await validateRecommendations(tx, id, m.recommendations);
    const p=m.product;
    await tx.query(`UPDATE products SET name=$2,theme=$3,fit=$4,description=$5,fabric=$6,care=$7,model_notes=$8,price_paise=$9,original_price_paise=$10,source_snapshot=$11::jsonb,source_fields=$12::jsonb,source_hash=$13,updated_at=now() WHERE id=$1`,[id,p.name,p.theme,p.fit,p.description,p.fabric,p.care,p.model_notes,p.price_paise,p.original_price_paise,JSON.stringify(product),JSON.stringify(Object.keys(product)),p.source_hash]);
    for (const t of ['product_audiences','product_colors','product_images','product_unconfirmed_fields','product_recommendations']) await tx.query(`DELETE FROM ${t} WHERE product_id=$1`,[id]);
    await insertChildren(tx,m); return product;
  });
}

async function deleteProduct(db,id) { return transaction(db,async tx=>{const r=await tx.query('DELETE FROM products WHERE id=$1',[id]);return r.rowCount>0;}); }
module.exports={transaction,insertProduct,updateProduct,deleteProduct};
