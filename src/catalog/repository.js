const { connectVerified, registerShutdown } = require("../../db/pool");

let databasePromise;

function getDatabase() {
  if (!databasePromise) {
    databasePromise = connectVerified().then(({ pool, client }) => {
      registerShutdown(pool, client);
      return client;
    });
  }
  return databasePromise;
}

const PRODUCT_QUERY = `
  SELECT p.source_snapshot
  FROM products AS p
  WHERE p.status = 'active'
  ORDER BY p.catalog_position
`;

const PRODUCT_BY_ID_QUERY = `
  SELECT p.source_snapshot
  FROM products AS p
  WHERE p.id = $1 AND p.status = 'active'
`;

async function getProducts(database) {
  const client = database || await getDatabase();
  const result = await client.query(PRODUCT_QUERY);
  return result.rows.map(({ source_snapshot: product }) => product);
}

async function getProductById(id, database) {
  const client = database || await getDatabase();
  const result = await client.query(PRODUCT_BY_ID_QUERY, [id]);
  return result.rows[0]?.source_snapshot ?? null;
}

module.exports = { getProducts, getProductById };
