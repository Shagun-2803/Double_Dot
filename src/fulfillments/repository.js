const { z } = require('zod');

const uuid = z.string().uuid();
const status = z.enum(['unfulfilled','partially_fulfilled','fulfilled','returned']);
const itemsSchema = z.array(z.object({ orderItemId:uuid, quantity:z.number().int().positive().max(2147483647) }).strict())
  .min(1).refine(items => new Set(items.map(item => item.orderItemId)).size === items.length, 'Duplicate order item');
const trackingSchema = z.object({ carrier:z.string().trim().min(1).nullable().optional(),
  trackingReference:z.string().trim().min(1).nullable().optional(), trackingUrl:z.string().trim().min(1).nullable().optional(),
  shippedAt:z.string().datetime({ offset:true }).nullable().optional(), deliveredAt:z.string().datetime({ offset:true }).nullable().optional() }).strict();

async function transaction(pool, work) {
  const client = await pool.connect();
  try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}

async function insertItems(client, fulfillment, items) {
  const result = [];
  // Consistent ordering reduces deadlocks when allocating multiple order items.
  for (const item of [...items].sort((a,b) => a.orderItemId.localeCompare(b.orderItemId))) {
    result.push((await client.query(`INSERT INTO fulfillment_items (order_id,fulfillment_id,order_item_id,quantity)
      VALUES ($1,$2,$3,$4) RETURNING *`, [fulfillment.order_id,fulfillment.id,item.orderItemId,item.quantity])).rows[0]);
  }
  return result;
}

async function createFulfillment(pool, { orderId, items }) {
  uuid.parse(orderId); items = itemsSchema.parse(items);
  return transaction(pool, async client => {
    const fulfillment = (await client.query('INSERT INTO fulfillments (order_id) VALUES ($1) RETURNING *', [orderId])).rows[0];
    return { ...fulfillment, items:await insertItems(client, fulfillment, items) };
  });
}

async function allocateItems(pool, fulfillmentId, items) {
  uuid.parse(fulfillmentId); items = itemsSchema.parse(items);
  return transaction(pool, async client => {
    const fulfillment = (await client.query('SELECT * FROM fulfillments WHERE id=$1 FOR UPDATE', [fulfillmentId])).rows[0];
    if (!fulfillment) throw new Error('Fulfillment not found.');
    return insertItems(client, fulfillment, items);
  });
}

async function withItems(db, rows) {
  if (!rows.length) return [];
  const items = (await db.query('SELECT * FROM fulfillment_items WHERE fulfillment_id=ANY($1::uuid[]) ORDER BY created_at,id', [rows.map(row => row.id)])).rows;
  const grouped = new Map(rows.map(row => [row.id, []]));
  for (const item of items) grouped.get(item.fulfillment_id).push(item);
  return rows.map(row => ({ ...row, items:grouped.get(row.id) }));
}

async function getFulfillmentsForOrder(db, orderId) {
  uuid.parse(orderId);
  return withItems(db, (await db.query('SELECT * FROM fulfillments WHERE order_id=$1 ORDER BY created_at,id', [orderId])).rows);
}

async function listFulfillments(db, { page=1, limit=20 } = {}) {
  z.number().int().min(1).max(1000000).parse(page); z.number().int().min(1).max(100).parse(limit);
  return withItems(db, (await db.query('SELECT * FROM fulfillments ORDER BY created_at DESC,id DESC LIMIT $1 OFFSET $2', [limit,(page-1)*limit])).rows);
}

async function updateFulfillmentStatus(db, fulfillmentId, nextStatus) {
  uuid.parse(fulfillmentId); status.parse(nextStatus);
  return (await db.query('UPDATE fulfillments SET status=$2 WHERE id=$1 RETURNING *', [fulfillmentId,nextStatus])).rows[0] ?? null;
}

async function recordTracking(db, fulfillmentId, input) {
  uuid.parse(fulfillmentId); const data = trackingSchema.parse(input);
  // Omitted fields remain unchanged. Explicit null clears a field and retains its prior value in history.
  const columns = { carrier:'carrier', trackingReference:'tracking_reference', trackingUrl:'tracking_url', shippedAt:'shipped_at', deliveredAt:'delivered_at' };
  const entries = Object.entries(data).filter(([,value]) => value !== undefined);
  if (!entries.length) throw new TypeError('Tracking fields required.');
  const assignments = entries.map(([key],i) => `${columns[key]}=$${i+2}`);
  return (await db.query(`UPDATE fulfillments SET ${assignments.join(',')} WHERE id=$1 RETURNING *`, [fulfillmentId,...entries.map(([,value]) => value)])).rows[0] ?? null;
}

module.exports = { createFulfillment, allocateItems, getFulfillmentsForOrder, listFulfillments, updateFulfillmentStatus, recordTracking };
