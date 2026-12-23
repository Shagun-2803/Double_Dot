const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { connectVerified, registerShutdown } = require('../db/pool');
const payments = require('../src/payments/repository');

test('payment, refund and event records preserve relationships and history', async t => {
  const { pool, client } = await connectVerified();
  t.after(registerShutdown(pool, client));
  await client.query('BEGIN');
  let serial = 0;
  const db = { query: (...args) => client.query(...args), async connect() {
    const name = `payment_fixture_${++serial}`;
    return { async query(sql, params) {
      if (sql === 'BEGIN') return client.query(`SAVEPOINT ${name}`);
      if (sql === 'COMMIT') return client.query(`RELEASE SAVEPOINT ${name}`);
      if (sql === 'ROLLBACK') { await client.query(`ROLLBACK TO SAVEPOINT ${name}`); return client.query(`RELEASE SAVEPOINT ${name}`); }
      return client.query(sql, params);
    }, release() {} };
  } };
  async function blocked(sql, params, codes) {
    await client.query('SAVEPOINT invalid_payment');
    try { await assert.rejects(client.query(sql, params), e => codes.includes(e.code)); }
    finally { await client.query('ROLLBACK TO SAVEPOINT invalid_payment'); await client.query('RELEASE SAVEPOINT invalid_payment'); }
  }
  try {
    const order = (await client.query(`INSERT INTO orders (contact_name,contact_email,contact_phone,subtotal_paise,total_paise,
      shipping_address_snapshot,billing_address_snapshot,checkout_key,request_fingerprint)
      VALUES ('Fixture','fixture@example.test','0000000000',$1,$1,'{}','{}',$2,'fixture') RETURNING id`,
    ['9007199254740993',randomUUID()])).rows[0];
    const input = { orderId: order.id, providerOrderId: `order_${randomUUID()}`, requestKey: randomUUID() };
    const providerOrder = await payments.recordProviderOrder(db,input);
    assert.equal(providerOrder.amount_paise,'9007199254740993');
    assert.equal((await payments.recordProviderOrder(db,input)).id,providerOrder.id);
    await assert.rejects(payments.recordProviderOrder(db,{ ...input, providerOrderId:'different' }), /conflict/);
    await assert.rejects(payments.recordProviderOrder(db,{ ...input, requestKey:randomUUID() }), e => e.code === '23505');
    const a = await payments.recordPaymentAttempt(db,providerOrder.id,{ providerPaymentId:`pay_${randomUUID()}` });
    await payments.recordPaymentAttempt(db,providerOrder.id);
    assert.equal((await payments.paymentHistory(db,order.id)).length,2);
    await client.query('SAVEPOINT duplicate_attempt');
    try { await assert.rejects(payments.recordPaymentAttempt(db,providerOrder.id,{ providerPaymentId:a.provider_payment_id }), e => e.code === '23505'); }
    finally { await client.query('ROLLBACK TO SAVEPOINT duplicate_attempt'); await client.query('RELEASE SAVEPOINT duplicate_attempt'); }
    await blocked(`INSERT INTO payments (provider_order_id,provider,amount_paise,currency) VALUES ($1,'razorpay',1,'INR')`, [providerOrder.id], ['23503']);
    await blocked(`INSERT INTO payments (provider_order_id,provider,amount_paise,currency) VALUES ($1,'razorpay',$2,'USD')`, [providerOrder.id,providerOrder.amount_paise], ['23503','23514']);
    // Synthetic historical state for refund data tests. No payment is executed.
    await client.query("UPDATE payments SET status='paid' WHERE id=$1", [a.id]);
    const refundInput = { paymentId:a.id, amountPaise:'9007199254740992', requestKey:randomUUID(), providerRefundId:`refund_${randomUUID()}` };
    const refund = await payments.createRefundRecord(db,refundInput);
    assert.equal(refund.amount_paise,'9007199254740992');
    assert.equal((await payments.createRefundRecord(db,refundInput)).id,refund.id);
    await assert.rejects(payments.createRefundRecord(db,{ ...refundInput, amountPaise:'1' }), /conflict/);
    await assert.rejects(payments.createRefundRecord(db,{ ...refundInput, requestKey:randomUUID(), providerRefundId:null, amountPaise:'2' }), /exceeds/);
    await assert.rejects(payments.createRefundRecord(db,{ ...refundInput, requestKey:randomUUID(), amountPaise:'1' }), e => e.code === '23505');
    assert.equal((await payments.refundHistory(db,a.id)).length,1);
    const event = { eventId:`evt_${randomUUID()}`, eventType:'fixture.event', paymentId:a.id,
      snapshot:{ provider_payment_id:a.provider_payment_id, amount_paise:a.amount_paise, currency:'INR' } };
    const stored = await payments.storeProviderEvent(db,event);
    assert.equal((await payments.storeProviderEvent(db,event)).id,stored.id);
    assert.deepEqual(await payments.getProviderEvent(db,'razorpay',event.eventId),stored);
    await assert.rejects(payments.storeProviderEvent(db,{ ...event, eventType:'different' }), /conflicting/);
    await blocked('DELETE FROM refunds WHERE id=$1', [refund.id], ['P0001']);
    await blocked('DELETE FROM payments WHERE id=$1', [a.id], ['P0001']);
    await blocked('DELETE FROM orders WHERE id=$1', [order.id], ['P0001']);
  } finally { await client.query('ROLLBACK'); }
});
