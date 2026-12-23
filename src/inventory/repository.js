const { createHash } = require('node:crypto');
const { z } = require('zod');
const text = z.string().trim().min(1);
const quantity = z.number().int().min(0).max(2147483647);
const variant = z.string().regex(/^[1-9][0-9]*$/);
const uuid = z.string().uuid();
class InventoryConflict extends Error {}

function authority(row) {
  if (!row || row.id !== 1) return null;
  if (row.authority === 'legacy' && row.cutover_at === null && row.cutover_reference === null) return row;
  if (row.authority === 'balances' && row.cutover_at && row.cutover_reference?.trim()) return row;
  return null;
}
async function readAuthority(db) {
  return authority((await db.query('SELECT * FROM inventory_control WHERE id=1')).rows[0]);
}
async function readBalance(db, variantId) {
  variant.parse(variantId);
  return (await db.query(`SELECT *,on_hand_quantity-reserved_quantity AS available_quantity
    FROM inventory_balances WHERE variant_id=$1`, [variantId])).rows[0] ?? null;
}
async function movementHistory(db, variantId, limit = 100) {
  variant.parse(variantId); z.number().int().min(1).max(1000).parse(limit);
  return (await db.query('SELECT * FROM inventory_movements WHERE variant_id=$1 ORDER BY created_at DESC,id DESC LIMIT $2', [variantId,limit])).rows;
}
async function transaction(pool, work) {
  const client = await pool.connect();
  try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}
async function lockAuthority(client, purchasing) {
  const control = authority((await client.query('SELECT * FROM inventory_control WHERE id=1 FOR SHARE')).rows[0]);
  if (!control || (purchasing && control.authority !== 'balances')) throw new InventoryConflict('Inventory authority unavailable for this operation.');
}
async function lockBalance(client, id) {
  const row = (await client.query('SELECT * FROM inventory_balances WHERE variant_id=$1 FOR UPDATE', [id])).rows[0];
  if (!row || row.on_hand_quantity === null) throw new InventoryConflict('Inventory is unconfirmed.');
  return row;
}
async function resultFor(client, movement) {
  const reservation = movement.reservation_id ? (await client.query('SELECT * FROM inventory_reservations WHERE id=$1', [movement.reservation_id])).rows[0] : null;
  return { movement, reservation };
}
async function operation(pool, key, intent, work) {
  key = text.parse(key);
  const fingerprint = createHash('sha256').update(JSON.stringify(intent)).digest('hex');
  return transaction(pool, async client => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [key]);
    const prior = (await client.query('SELECT * FROM inventory_movements WHERE operation_key=$1', [key])).rows[0];
    if (prior) {
      if (prior.operation_fingerprint !== fingerprint) throw new InventoryConflict('Operation key was used for a different inventory change.');
      return resultFor(client, prior);
    }
    const movement = await work(client, key, fingerprint);
    return movement ? resultFor(client, movement) : null;
  });
}
async function move(client, { id, type, hand, reserved, key, fingerprint, reason, reference = null, adminId = null, reservation = null }) {
  const balance = (await client.query(`UPDATE inventory_balances SET on_hand_quantity=on_hand_quantity+$2,
    reserved_quantity=reserved_quantity+$3,version=version+1,updated_at=now() WHERE variant_id=$1 RETURNING *`, [id,hand,reserved])).rows[0];
  return (await client.query(`INSERT INTO inventory_movements (variant_id,reservation_id,order_item_id,movement_type,
    on_hand_delta,reserved_delta,resulting_on_hand,resulting_reserved,operation_key,operation_fingerprint,reason,reference,admin_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
  [id,reservation?.id ?? null,reservation?.order_item_id ?? null,type,hand,reserved,balance.on_hand_quantity,
    balance.reserved_quantity,key,fingerprint,reason,reference,adminId])).rows[0];
}
async function recordOpening(pool, variantId, { onHand, reason, reference, operationKey = `opening:variant:${variantId}`, adminId = null }) {
  const id = variant.parse(variantId); const amount = quantity.parse(onHand);
  reason = text.parse(reason); reference = text.parse(reference); if (adminId) uuid.parse(adminId);
  return operation(pool, operationKey, ['opening',id,amount,reason,reference,adminId], async (client,key,fingerprint) => {
    await lockAuthority(client, false);
    await client.query('INSERT INTO inventory_balances (variant_id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
    const row = (await client.query('SELECT * FROM inventory_balances WHERE variant_id=$1 FOR UPDATE', [id])).rows[0];
    if (row.on_hand_quantity !== null || row.reserved_quantity !== 0) throw new InventoryConflict('Opening balance already exists.');
    await client.query('UPDATE inventory_balances SET on_hand_quantity=0 WHERE variant_id=$1', [id]);
    return move(client, { id, type:'opening', hand:amount, reserved:0, key, fingerprint, reason, reference, adminId });
  });
}
async function changeStock(pool, variantId, { delta, operationKey, reason, reference = null, adminId = null }, type) {
  const id = variant.parse(variantId);
  z.number().int().min(-2147483647).max(2147483647).refine(v => v !== 0).parse(delta);
  if (type === 'return' && delta < 0) throw new TypeError('A physical return must increase stock.');
  reason = text.parse(reason); if (adminId) uuid.parse(adminId);
  return operation(pool, operationKey, [type,id,delta,reason,reference,adminId], async (client,key,fingerprint) => {
    await lockAuthority(client, false); const row = await lockBalance(client,id);
    const next = row.on_hand_quantity + delta;
    if (next < row.reserved_quantity || next > 2147483647) throw new InventoryConflict('Adjustment violates stock limits.');
    return move(client, { id, type, hand:delta, reserved:0, key, fingerprint, reason, reference, adminId });
  });
}
async function reserveStock(pool, { orderId, orderItemId, variantId, quantity: qty, expiresAt, operationKey }) {
  uuid.parse(orderId); uuid.parse(orderItemId); const id = variant.parse(variantId);
  z.number().int().positive().max(2147483647).parse(qty);
  const expiry = z.string().datetime({ offset:true }).parse(expiresAt);
  return operation(pool, operationKey, ['reservation',orderId,orderItemId,id,qty,expiry], async (client,key,fingerprint) => {
    await lockAuthority(client, true); const balance = await lockBalance(client,id);
    const eligible = (await client.query(`SELECT i.quantity,p.status,p.price_paise,v.is_active,v.confirmed_at
      FROM order_items i JOIN product_variants v ON v.id=i.variant_id AND v.product_id=i.product_id
      JOIN products p ON p.id=v.product_id WHERE i.order_id=$1 AND i.id=$2 AND v.id=$3 FOR SHARE OF p,v`, [orderId,orderItemId,id])).rows[0];
    if (!eligible || eligible.quantity !== qty || eligible.status !== 'active' || !eligible.is_active || !eligible.confirmed_at ||
        eligible.price_paise === null || BigInt(eligible.price_paise) < 0n) throw new InventoryConflict('Order item is not eligible for reservation.');
    if (balance.on_hand_quantity - balance.reserved_quantity < qty) throw new InventoryConflict('Insufficient available stock.');
    if (!(await client.query('SELECT $1::timestamptz > clock_timestamp() AS valid', [expiry])).rows[0].valid) throw new InventoryConflict('Reservation expiry must be in the future.');
    const reservation = (await client.query(`INSERT INTO inventory_reservations (order_id,order_item_id,variant_id,quantity,status,expires_at)
      VALUES ($1,$2,$3,$4,'held',$5) RETURNING *`, [orderId,orderItemId,id,qty,expiry])).rows[0];
    return move(client, { id, type:'reservation', hand:0, reserved:qty, key, fingerprint, reason:'Order reservation', reservation });
  });
}
async function resolveReservation(pool, reservationId, target) {
  uuid.parse(reservationId);
  if (!['released','consumed','expired'].includes(target)) throw new TypeError('Invalid reservation resolution.');
  return operation(pool, `${target}:${reservationId}`, [target,reservationId], async (client,key,fingerprint) => {
    await lockAuthority(client, true);
    const initial = (await client.query('SELECT variant_id FROM inventory_reservations WHERE id=$1', [reservationId])).rows[0];
    if (!initial) throw new InventoryConflict('Reservation not found.');
    await lockBalance(client,initial.variant_id);
    const row = (await client.query(`SELECT *,expires_at <= clock_timestamp() AS expired FROM inventory_reservations WHERE id=$1 FOR UPDATE`, [reservationId])).rows[0];
    if (target === 'expired' && (row.status !== 'held' || !row.expired)) return null;
    if (row.status !== 'held' || (target === 'consumed' && row.expired)) throw new InventoryConflict('Reservation cannot be resolved this way.');
    await client.query('UPDATE inventory_reservations SET status=$2,resolved_at=now(),updated_at=now() WHERE id=$1', [reservationId,target]);
    return move(client, { id:row.variant_id, type:target === 'consumed' ? 'sale' : 'release',
      hand:target === 'consumed' ? -row.quantity : 0, reserved:-row.quantity, key, fingerprint,
      reason:`Reservation ${target}`, reservation:row });
  });
}
async function expireReservations(pool, limit = 100) {
  z.number().int().min(1).max(1000).parse(limit);
  const rows = (await pool.query(`SELECT id FROM inventory_reservations WHERE status='held' AND expires_at<=clock_timestamp()
    ORDER BY expires_at LIMIT $1`, [limit])).rows;
  const results = [];
  for (const row of rows) { const result = await resolveReservation(pool,row.id,'expired'); if (result) results.push(result); }
  return results;
}
module.exports = { readAuthority, readBalance, movementHistory, recordOpening,
  adjustStock: (pool,id,input) => changeStock(pool,id,input,'adjustment'),
  recordReturn: (pool,id,input) => changeStock(pool,id,input,'return'), reserveStock,
  releaseReservation: (pool,id) => resolveReservation(pool,id,'released'),
  consumeReservation: (pool,id) => resolveReservation(pool,id,'consumed'), expireReservations, InventoryConflict };
