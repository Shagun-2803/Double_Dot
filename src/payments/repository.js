const { isDeepStrictEqual } = require('node:util');
const { z } = require('zod');
const text = z.string().trim().min(1);
const uuid = z.string().uuid();
const money = z.union([z.string().regex(/^[0-9]+$/), z.number().int().positive().max(Number.MAX_SAFE_INTEGER)])
  .transform(v => BigInt(v).toString()).refine(v => BigInt(v) > 0n && BigInt(v) <= 9223372036854775807n);
const metadata = z.object({ receipt: text.optional() }).strict();
const eventSnapshot = z.object({ provider_order_id: text.optional(), provider_payment_id: text.optional(),
  provider_refund_id: text.optional(), amount_paise: money.optional(), currency: z.literal('INR').optional() }).strict();
class PaymentRecordConflict extends Error {}

async function transaction(pool, work) {
  const client = await pool.connect();
  try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}

// Records an already assigned provider reference. No provider calls are made.
async function recordProviderOrder(pool, { orderId, provider = 'razorpay', providerOrderId, requestKey, providerMetadata = {} }) {
  uuid.parse(orderId); provider = text.parse(provider); providerOrderId = text.parse(providerOrderId);
  requestKey = text.parse(requestKey); providerMetadata = metadata.parse(providerMetadata);
  return transaction(pool, async client => {
    const order = (await client.query('SELECT total_paise,currency FROM orders WHERE id=$1 FOR SHARE', [orderId])).rows[0];
    if (!order || BigInt(order.total_paise) <= 0n) throw new PaymentRecordConflict('Order has no payable amount.');
    const inserted = await client.query(`INSERT INTO payment_provider_orders
      (order_id,provider,provider_order_id,amount_paise,currency,request_key,provider_metadata)
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) ON CONFLICT (request_key) DO NOTHING RETURNING *`,
    [orderId,provider,providerOrderId,order.total_paise,order.currency,requestKey,JSON.stringify(providerMetadata)]);
    if (inserted.rowCount) return inserted.rows[0];
    const prior = (await client.query('SELECT * FROM payment_provider_orders WHERE request_key=$1', [requestKey])).rows[0];
    if (prior.order_id !== orderId || prior.provider !== provider || prior.provider_order_id !== providerOrderId ||
        !isDeepStrictEqual(prior.provider_metadata, providerMetadata)) throw new PaymentRecordConflict('Provider order request key conflict.');
    return prior;
  });
}

// New attempts are stored as pending. Status changes are outside this data model step.
async function recordPaymentAttempt(db, providerOrderId, { providerPaymentId = null } = {}) {
  uuid.parse(providerOrderId); if (providerPaymentId !== null) providerPaymentId = text.parse(providerPaymentId);
  const result = await db.query(`INSERT INTO payments (provider_order_id,provider,provider_payment_id,amount_paise,currency)
    SELECT id,provider,$2,amount_paise,currency FROM payment_provider_orders WHERE id=$1 RETURNING *`, [providerOrderId,providerPaymentId]);
  if (!result.rowCount) throw new PaymentRecordConflict('Provider order not found.');
  return result.rows[0];
}

async function createRefundRecord(pool, { paymentId, amountPaise, requestKey, providerRefundId = null, reason = null }) {
  uuid.parse(paymentId); amountPaise = money.parse(amountPaise); requestKey = text.parse(requestKey);
  if (providerRefundId !== null) providerRefundId = text.parse(providerRefundId);
  if (reason !== null) reason = text.parse(reason);
  return transaction(pool, async client => {
    // Serialize requests for the same payment while checking the recorded total.
    const payment = (await client.query('SELECT * FROM payments WHERE id=$1 FOR UPDATE', [paymentId])).rows[0];
    if (!payment) throw new PaymentRecordConflict('Payment not found.');
    const prior = (await client.query('SELECT * FROM refunds WHERE request_key=$1', [requestKey])).rows[0];
    if (prior) {
      if (prior.payment_id !== paymentId || prior.amount_paise !== amountPaise || prior.provider_refund_id !== providerRefundId || prior.reason !== reason)
        throw new PaymentRecordConflict('Refund request key conflict.');
      return prior;
    }
    if (!['paid','partially_refunded'].includes(payment.status)) throw new PaymentRecordConflict('Payment has no recorded refundable amount.');
    const total = (await client.query(`SELECT COALESCE(sum(amount_paise),0)::text AS amount FROM refunds
      WHERE payment_id=$1 AND status IN ('pending','processed')`, [paymentId])).rows[0].amount;
    if (BigInt(total) + BigInt(amountPaise) > BigInt(payment.amount_paise)) throw new PaymentRecordConflict('Refund amount exceeds remaining recorded payment.');
    return (await client.query(`INSERT INTO refunds (payment_id,provider,provider_refund_id,amount_paise,currency,request_key,reason)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [paymentId,payment.provider,providerRefundId,amountPaise,payment.currency,requestKey,reason])).rows[0];
  });
}

async function paymentHistory(db, orderId) {
  uuid.parse(orderId);
  return (await db.query(`SELECT p.* FROM payments p JOIN payment_provider_orders o ON o.id=p.provider_order_id
    WHERE o.order_id=$1 ORDER BY p.created_at,p.id`, [orderId])).rows;
}
async function refundHistory(db, paymentId) {
  uuid.parse(paymentId);
  return (await db.query('SELECT * FROM refunds WHERE payment_id=$1 ORDER BY created_at,id', [paymentId])).rows;
}

// Storage only. Snapshots contain selected reference fields, never raw provider payloads.
async function storeProviderEvent(db, { provider = 'razorpay', eventId, eventType, paymentId = null, snapshot = {} }) {
  provider = text.parse(provider); eventId = text.parse(eventId); eventType = text.parse(eventType);
  if (paymentId !== null) uuid.parse(paymentId);
  snapshot = eventSnapshot.parse(snapshot);
  const result = await db.query(`INSERT INTO webhook_events (provider,provider_event_id,event_type,payment_id,payload_snapshot)
    VALUES ($1,$2,$3,$4,$5::jsonb) ON CONFLICT (provider,provider_event_id) DO NOTHING RETURNING *`,
  [provider,eventId,eventType,paymentId,JSON.stringify(snapshot)]);
  if (result.rowCount) return result.rows[0];
  const prior = (await db.query('SELECT * FROM webhook_events WHERE provider=$1 AND provider_event_id=$2', [provider,eventId])).rows[0];
  if (!prior || prior.event_type !== eventType || prior.payment_id !== paymentId || !isDeepStrictEqual(prior.payload_snapshot,snapshot))
    throw new PaymentRecordConflict('Provider event identifier has conflicting data.');
  return prior;
}
async function getProviderEvent(db, provider, eventId) {
  return (await db.query('SELECT * FROM webhook_events WHERE provider=$1 AND provider_event_id=$2', [text.parse(provider),text.parse(eventId)])).rows[0] ?? null;
}

module.exports = { recordProviderOrder, recordPaymentAttempt, paymentHistory, createRefundRecord, refundHistory,
  storeProviderEvent, getProviderEvent, PaymentRecordConflict };
