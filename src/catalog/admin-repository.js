const { z } = require('zod');
const { statusUpdateSchema } = require('./schema');

const adminListQuery = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(['draft', 'active', 'archived']).optional(),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
}).strict();

function mapAdminProduct(row) {
  return {
    product: row.source_snapshot,
    status: row.status,
    catalog_position: row.catalog_position,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

async function listAdminProducts(db, input) {
  const { search, status, page, limit } = adminListQuery.parse(input);
  const values = [];
  const conditions = [];
  if (status) {
    values.push(status);
    conditions.push(`status = $${values.length}`);
  }
  if (search) {
    values.push(search);
    conditions.push(`(strpos(lower(name), lower($${values.length})) > 0 OR strpos(lower(id), lower($${values.length})) > 0)`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await db.query(`SELECT count(*) AS total FROM products ${where}`, values);
  const total = Number(count.rows[0].total);
  const result = await db.query(`SELECT source_snapshot, status, catalog_position, created_at, updated_at
    FROM products ${where} ORDER BY catalog_position, id LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
  [...values, limit, (page - 1) * limit]);
  return { products: result.rows.map(mapAdminProduct), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function getAdminProduct(db, id) {
  const result = await db.query(`SELECT p.source_snapshot, p.status, p.catalog_position, p.created_at, p.updated_at,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id::text, 'name', c.name, 'value', c.value) ORDER BY c.position)
      FROM product_colors c WHERE c.product_id=p.id), '[]'::jsonb) AS color_records
    FROM products p WHERE p.id = $1`, [id]);
  return result.rows[0] ? { ...mapAdminProduct(result.rows[0]), colorRecords: result.rows[0].color_records ?? [] } : null;
}

async function updateProductStatus(db, id, input) {
  const { status } = statusUpdateSchema.parse(input);
  const result = await db.query(`UPDATE products SET status = $2, updated_at = now()
    WHERE id = $1 RETURNING source_snapshot, status, catalog_position, created_at, updated_at`, [id, status]);
  return result.rows[0] ? mapAdminProduct(result.rows[0]) : null;
}

module.exports = { adminListQuery, listAdminProducts, getAdminProduct, updateProductStatus };
