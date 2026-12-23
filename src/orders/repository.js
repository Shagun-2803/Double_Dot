const { createHash } = require('node:crypto');
const { z } = require('zod');
const { canonicalize } = require('../catalog/mapping');

const MAX_BIGINT = 9223372036854775807n;
const text = z.string().trim().min(1);
const paise = z.union([z.string().regex(/^[0-9]+$/), z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)])
  .transform(value => BigInt(value).toString()).refine(value => BigInt(value) <= MAX_BIGINT);
const address = z.object({ recipient_name: text, phone: text, line_1: text, line_2: text.nullable().optional(),
  city: text, state: text, postal_code: text, country_code: z.string().regex(/^[A-Z]{2}$/) }).strict();
const orderInput = z.object({
  customer_id: z.string().uuid().nullable().optional(), contact_name: text, contact_email: text, contact_phone: text,
  shipping_address_snapshot: address, billing_address_snapshot: address, customer_notes: text.nullable().optional(),
  checkout_key: text, discount_paise: paise.default('0'), shipping_paise: paise.default('0'), tax_paise: paise.default('0'),
  items: z.array(z.object({ product_id: text, variant_id: z.string().regex(/^[1-9][0-9]*$/)
    .refine(v => BigInt(v) <= MAX_BIGINT), quantity: z.number().int().positive().max(2147483647) }).strict()).min(1)
}).strict();
const statuses = {
  order: ['pending','confirmed','cancelled','completed'],
  payment: ['pending','authorized','paid','failed','partially_refunded','refunded'],
  fulfillment: ['unfulfilled','partially_fulfilled','fulfilled','returned']
};
class IdempotencyConflict extends Error {}

async function transaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const value = await work(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

async function getOrder(db, id) {
  const order = (await db.query('SELECT * FROM orders WHERE id=$1', [id])).rows[0];
  if (!order) return null;
  const items = (await db.query('SELECT * FROM order_items WHERE order_id=$1 ORDER BY created_at,id', [id])).rows;
  const history = (await db.query('SELECT * FROM order_status_history WHERE order_id=$1 ORDER BY created_at,id', [id])).rows;
  return { ...order, items, history };
}

async function insertOrderItems(client, orderId, items) {
  for (const item of items) {
    const details = Object.fromEntries(['description','theme','fit','fabric','care','model_notes'].map(key => [key,item[key]]));
    await client.query(`INSERT INTO order_items (order_id,product_id,variant_id,product_name,sku,size,colour,
      product_details_snapshot,image_reference,quantity,unit_price_paise,line_total_paise)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12)`,
    [orderId,item.product_id,item.variant_id,item.name,item.sku,item.size,item.colour,JSON.stringify(details),item.image_reference,
      item.quantity,item.unit.toString(),item.line.toString()]);
  }
}

// Internal foundation only. Shipping, tax and discount must come from trusted server policy.
// Sellability, inventory and payment orchestration belong to later checkout stages.
async function createOrder(pool, input) {
  const data = orderInput.parse(input);
  const { checkout_key, ...request } = data;
  const fingerprint = createHash('sha256').update(JSON.stringify(canonicalize(request))).digest('hex');
  return transaction(pool, async client => {
    async function replay() {
      const row = (await client.query('SELECT id,request_fingerprint FROM orders WHERE checkout_key=$1', [checkout_key])).rows[0];
      if (!row) return null;
      if (row.request_fingerprint !== fingerprint) throw new IdempotencyConflict('Checkout key was used for different order input.');
      return getOrder(client, row.id);
    }
    const existing = await replay();
    if (existing) return existing;
    const items = [];
    let subtotal = 0n;
    for (const item of data.items) {
      const row = (await client.query(`SELECT p.name,p.description,p.theme,p.fit,p.fabric,p.care,p.model_notes,p.price_paise,
          v.sku,v.size,c.name AS colour,
          (SELECT filename FROM product_images WHERE product_id=p.id ORDER BY position LIMIT 1) AS image_reference
        FROM products p JOIN product_variants v ON v.product_id=p.id
        LEFT JOIN product_colors c ON c.product_id=v.product_id AND c.id=v.color_id
        WHERE p.id=$1 AND v.id=$2 FOR SHARE OF p,v`, [item.product_id,item.variant_id])).rows[0];
      if (!row || row.price_paise == null) throw new TypeError('Product, variant or catalog price is unavailable.');
      const unit = BigInt(row.price_paise);
      const line = unit * BigInt(item.quantity);
      if (unit < 0n || line > MAX_BIGINT) throw new RangeError('Invalid order amount.');
      subtotal += line;
      items.push({ ...item, ...row, unit, line });
    }
    const discount = BigInt(data.discount_paise), shipping = BigInt(data.shipping_paise), tax = BigInt(data.tax_paise);
    const total = subtotal - discount + shipping + tax;
    if (subtotal > MAX_BIGINT || discount > subtotal || total > MAX_BIGINT) throw new RangeError('Invalid order totals.');
    const inserted = await client.query(`INSERT INTO orders (customer_id,contact_name,contact_email,contact_phone,
      subtotal_paise,discount_paise,shipping_paise,tax_paise,total_paise,shipping_address_snapshot,billing_address_snapshot,
      customer_notes,checkout_key,request_fingerprint) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13,$14)
      ON CONFLICT (checkout_key) DO NOTHING RETURNING id`, [data.customer_id ?? null,data.contact_name,data.contact_email,data.contact_phone,
      subtotal.toString(),discount.toString(),shipping.toString(),tax.toString(),total.toString(),
      JSON.stringify(data.shipping_address_snapshot),JSON.stringify(data.billing_address_snapshot),data.customer_notes ?? null,checkout_key,fingerprint]);
    if (!inserted.rowCount) {
      const result = await replay();
      if (!result) throw new Error('Unable to resolve concurrent order creation.');
      return result;
    }
    const id = inserted.rows[0].id;
    await insertOrderItems(client, id, items);
    for (const [dimension,status] of [['order','pending'],['payment','pending'],['fulfillment','unfulfilled']]) {
      await client.query('INSERT INTO order_status_history (order_id,dimension,new_status) VALUES ($1,$2,$3)', [id,dimension,status]);
    }
    return getOrder(client, id);
  });
}

async function listOrders(db, { page = 1, limit = 20 } = {}) {
  z.number().int().min(1).max(1000000).parse(page);
  z.number().int().min(1).max(100).parse(limit);
  return (await db.query('SELECT * FROM orders ORDER BY created_at DESC,id DESC LIMIT $1 OFFSET $2', [limit,(page-1)*limit])).rows;
}

// Call on the same transaction client as the future approved status transition.
// This function records an event and never changes payment or order state.
async function recordStatusHistory(db, orderId, dimension, previous, status, { reason = null, admin_id = null } = {}) {
  if (!Object.hasOwn(statuses, dimension) || !statuses[dimension].includes(status) ||
      (previous !== null && !statuses[dimension].includes(previous))) throw new TypeError('Invalid status.');
  return (await db.query(`INSERT INTO order_status_history (order_id,dimension,previous_status,new_status,reason,admin_id)
    VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [orderId,dimension,previous,status,reason,admin_id])).rows[0];
}

module.exports = { createOrder, getOrder, listOrders, recordStatusHistory, IdempotencyConflict };
