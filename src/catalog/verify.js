const { validateCatalog } = require("./schema");
const { mapProduct } = require("./mapping");
const { childrenMatch } = require("./import");
const { isDeepStrictEqual } = require("node:util");

async function verifyCatalog(client, rawCatalog) {
  const catalog = validateCatalog(rawCatalog);
  const count = await client.query("SELECT count(*)::int AS count FROM products WHERE import_marker = 'phase1a-v1'");
  const results = [];
  for (const [catalogPosition, source] of catalog.entries()) {
    const mapped = mapProduct(source, catalogPosition);
    const result = await client.query("SELECT status, catalog_position, price_paise, original_price_paise, source_hash, source_snapshot, source_fields, import_marker FROM products WHERE id = $1", [source.id]);
    if (!result.rowCount) throw new Error(`Verification failed: product ${source.id} is missing.`);
    const row = result.rows[0];
    const fieldsMatch = JSON.stringify([...row.source_fields].sort()) === JSON.stringify([...mapped.product.source_fields].sort());
    const valuesMatch = row.status === "draft"
      && row.catalog_position === mapped.product.catalog_position
      && (row.price_paise == null ? null : Number(row.price_paise)) === mapped.product.price_paise
      && (row.original_price_paise == null ? null : Number(row.original_price_paise)) === mapped.product.original_price_paise
      && row.source_hash === mapped.product.source_hash
      && isDeepStrictEqual(row.source_snapshot, source)
      && fieldsMatch
      && row.import_marker === "phase1a-v1";
    if (!valuesMatch || !(await childrenMatch(client, source.id, mapped))) throw new Error(`Verification failed: product ${source.id} does not match its source.`);
    results.push(source.id);
  }
  if (count.rows[0].count !== catalog.length) throw new Error(`Verification failed: expected ${catalog.length} imported products, found ${count.rows[0].count}.`);
  return { verified: results.length, products: results };
}

module.exports = { verifyCatalog };
