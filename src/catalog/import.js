const { validateCatalog } = require("./schema");
const { mapProduct } = require("./mapping");
const { isDeepStrictEqual } = require("node:util");

const childTables = [
  ["product_audiences", "audience", "audiences"],
  ["product_colors", "color", "colors"],
  ["product_images", "image", "images"],
  ["product_unconfirmed_fields", "unconfirmed", "unconfirmedFields"]
];

async function insertChildren(client, productId, mapped) {
  for (const row of mapped.audiences) await client.query("INSERT INTO product_audiences (product_id, position, audience) VALUES ($1,$2,$3)", [productId, row.position, row.audience]);
  for (const row of mapped.colors) await client.query("INSERT INTO product_colors (product_id, position, name, value, source_snapshot) VALUES ($1,$2,$3,$4,$5::jsonb)", [productId, row.position, row.name, row.value, JSON.stringify(row.source_snapshot)]);
  for (const row of mapped.images) await client.query("INSERT INTO product_images (product_id, position, filename) VALUES ($1,$2,$3)", [productId, row.position, row.filename]);
  for (const row of mapped.unconfirmedFields) await client.query("INSERT INTO product_unconfirmed_fields (product_id, position, field_name) VALUES ($1,$2,$3)", [productId, row.position, row.field_name]);
}

async function childrenMatch(client, id, mapped) {
  const queries = [
    ["product_audiences", "position, audience", mapped.audiences.map(({ position, audience }) => ({ position, audience }))],
    ["product_colors", "position, name, value", mapped.colors.map(({ position, name, value }) => ({ position, name, value }))],
    ["product_images", "position, filename", mapped.images.map(({ position, filename }) => ({ position, filename }))],
    ["product_unconfirmed_fields", "position, field_name", mapped.unconfirmedFields.map(({ position, field_name }) => ({ position, field_name }))],
    ["product_variants", "id", []],
    ["product_recommendations", "product_id", []]
  ];
  for (const [table, columns, expected] of queries) {
    const result = await client.query(`SELECT ${columns} FROM ${table} WHERE product_id = $1 ORDER BY ${columns.split(", ")[0]}`, [id]);
    if (JSON.stringify(result.rows) !== JSON.stringify(expected)) return false;
  }
  return true;
}

function productRowMatches(row, expected) {
  return row.status === "draft"
    && row.import_marker === "phase1a-v1"
    && row.source_hash === expected.source_hash
    && row.name === expected.name
    && row.theme === expected.theme
    && row.fit === expected.fit
    && row.description === expected.description
    && row.fabric === expected.fabric
    && row.care === expected.care
    && row.model_notes === expected.model_notes
    && (row.price_paise == null ? null : Number(row.price_paise)) === expected.price_paise
    && (row.original_price_paise == null ? null : Number(row.original_price_paise)) === expected.original_price_paise
    && isDeepStrictEqual(row.source_snapshot, expected.source_snapshot)
    && isDeepStrictEqual(row.source_fields, expected.source_fields);
}

async function importProducts(client, rawCatalog, { manageTransaction = true, expectedCount = 19, startingCatalogPosition = 0 } = {}) {
  const catalog = validateCatalog(rawCatalog, expectedCount);
  const mappedCatalog = catalog.map((product, index) => ({ source: product, mapped: mapProduct(product, startingCatalogPosition + index) }));
  if (manageTransaction) await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('double-dot-phase1a-catalog-import'))");
    let imported = 0;
    let skipped = 0;
    for (const { mapped } of mappedCatalog) {
      const p = mapped.product;
      const existing = await client.query("SELECT status, catalog_position, source_hash, import_marker, name, theme, fit, description, fabric, care, model_notes, price_paise, original_price_paise, source_snapshot, source_fields FROM products WHERE id = $1 FOR UPDATE", [p.id]);
      if (existing.rowCount) {
        const row = existing.rows[0];
        if (productRowMatches(row, p) && row.catalog_position === p.catalog_position && await childrenMatch(client, p.id, mapped)) {
          skipped += 1;
          continue;
        }
        throw new Error(`Import conflict for ${p.id}; existing or reviewed data was left unchanged.`);
      }
      await client.query(
        `INSERT INTO products (id,name,status,catalog_position,theme,fit,description,fabric,care,model_notes,price_paise,original_price_paise,source_snapshot,source_fields,source_hash,import_marker)
         VALUES ($1,$2,'draft',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,'phase1a-v1')`,
        [p.id,p.name,p.catalog_position,p.theme,p.fit,p.description,p.fabric,p.care,p.model_notes,p.price_paise,p.original_price_paise,JSON.stringify(p.source_snapshot),JSON.stringify(p.source_fields),p.source_hash]
      );
      await insertChildren(client, p.id, mapped);
      imported += 1;
    }
    if (manageTransaction) await client.query("COMMIT");
    return { imported, skipped, total: catalog.length };
  } catch (error) {
    if (manageTransaction) await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

module.exports = { importProducts, childrenMatch, productRowMatches };
