const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { connectVerified, registerShutdown } = require('../db/pool');
const fulfillment = require('../src/fulfillments/repository');

test('fulfillment allocations, tracking and retained history', async t => {
  const { pool, client } = await connectVerified();
  t.after(registerShutdown(pool, client));
  await client.query('BEGIN');
  let serial = 0;
  const db = { query:(...args) => client.query(...args), async connect() {
    const name = `fulfillment_fixture_${++serial}`;
    return { async query(sql, params) {
      if (sql === 'BEGIN') return client.query(`SAVEPOINT ${name}`);
      if (sql === 'COMMIT') return client.query(`RELEASE SAVEPOINT ${name}`);
      if (sql === 'ROLLBACK') { await client.query(`ROLLBACK TO SAVEPOINT ${name}`); return client.query(`RELEASE SAVEPOINT ${name}`); }
      return client.query(sql, params);
    }, release() {} };
  } };
  async function blocked(sql, params, codes) {
    await client.query('SAVEPOINT invalid_fulfillment');
    try { await assert.rejects(client.query(sql, params), e => codes.includes(e.code)); }
    finally { await client.query('ROLLBACK TO SAVEPOINT invalid_fulfillment'); await client.query('RELEASE SAVEPOINT invalid_fulfillment'); }
  }
  async function fixture() {
    const order = (await client.query(`INSERT INTO orders (contact_name,contact_email,contact_phone,subtotal_paise,total_paise,
      shipping_address_snapshot,billing_address_snapshot,checkout_key,request_fingerprint)
      VALUES ('Fixture','fixture@example.test','0000000000',300,300,'{}','{}',$1,'fixture') RETURNING id`, [randomUUID()])).rows[0];
    const item = (await client.query(`INSERT INTO order_items (order_id,product_name,product_details_snapshot,quantity,unit_price_paise,line_total_paise)
      VALUES ($1,'Fixture','{}',3,100,300) RETURNING id`, [order.id])).rows[0];
    return { orderId:order.id, orderItemId:item.id };
  }
  try {
    const first = await fixture(), other = await fixture();
    const a = await fulfillment.createFulfillment(db, { orderId:first.orderId, items:[{ orderItemId:first.orderItemId, quantity:1 }] });
    const b = await fulfillment.createFulfillment(db, { orderId:first.orderId, items:[{ orderItemId:first.orderItemId, quantity:1 }] });
    await fulfillment.allocateItems(db,b.id,[{ orderItemId:first.orderItemId, quantity:1 }]).then(
      () => assert.fail('Duplicate allocation should fail'), e => assert.equal(e.code,'23505'));
    await assert.rejects(fulfillment.allocateItems(db,a.id,[{ orderItemId:other.orderItemId, quantity:1 }]), e => e.code === '23503');
    await assert.rejects(fulfillment.createFulfillment(db,{ orderId:first.orderId, items:[{ orderItemId:first.orderItemId, quantity:2 }] }), e => e.code === '23514');
    await blocked(`INSERT INTO fulfillment_items (order_id,fulfillment_id,order_item_id,quantity) VALUES ($1,$2,$3,0)`,
      [other.orderId,a.id,other.orderItemId], ['23503','23514']);
    await blocked('DELETE FROM fulfillments WHERE id=$1',[a.id],['P0001']);
    await blocked('DELETE FROM fulfillment_items WHERE id=$1',[a.items[0].id],['P0001']);
    await blocked('DELETE FROM order_items WHERE id=$1',[first.orderItemId],['P0001']);
    await blocked('UPDATE order_items SET quantity=1 WHERE id=$1',[first.orderItemId],['P0001']);
    const tracked = await fulfillment.recordTracking(db,a.id,{ carrier:'Fixture carrier', trackingReference:'TEST-1', trackingUrl:'https://example.test/track/1',
      shippedAt:'2026-01-01T10:00:00Z', deliveredAt:'2026-01-02T10:00:00Z' });
    assert.equal(tracked.tracking_reference,'TEST-1');
    const updated = await fulfillment.updateFulfillmentStatus(db,a.id,'fulfilled');
    assert.equal(updated.change_history.length,2);
    assert.equal(updated.change_history[0].status,'unfulfilled');
    assert.equal(updated.change_history[1].tracking_reference,'TEST-1');
    await blocked('UPDATE fulfillments SET delivered_at=shipped_at - interval \'1 day\' WHERE id=$1',[a.id],['23514']);
    assert.equal((await fulfillment.getFulfillmentsForOrder(db,first.orderId)).length,2);
    assert.ok((await fulfillment.listFulfillments(db,{ limit:100 })).some(row => row.id === a.id));
    assert.equal((await client.query('SELECT fulfillment_status FROM orders WHERE id=$1',[first.orderId])).rows[0].fulfillment_status,'unfulfilled');
  } finally { await client.query('ROLLBACK'); }
});
