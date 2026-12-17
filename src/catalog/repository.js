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
  ORDER BY p.catalog_position
`;

const PRODUCT_BY_ID_QUERY = `
  SELECT p.source_snapshot
  FROM products AS p
  WHERE p.id = $1
`;

async function getProducts() {
  const client = await getDatabase();
  const result = await client.query(PRODUCT_QUERY);
  return result.rows.map(({ source_snapshot: product }) => product);
}

async function getProductById(id) {
  const client = await getDatabase();
  const result = await client.query(PRODUCT_BY_ID_QUERY, [id]);
  return result.rows[0]?.source_snapshot ?? null;
}

module.exports = { getProducts, getProductById };
