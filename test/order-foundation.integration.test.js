const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { connectVerified, registerShutdown } = require('../db/pool');
const { insertProduct } = require('../src/catalog/write-repository');
const { createCustomer } = require('../src/customers/repository');
const { createOrder, getOrder, listOrders, recordStatusHistory, IdempotencyConflict } = require('../src/orders/repository');
const payments = require('../src/payments/repository');
const fulfillments = require('../src/fulfillments/repository');

test('order foundation preserves snapshots, references, amounts and history', async (t) => {
  const { pool, client } = await connectVerified();
  t.after(registerShutdown(pool, client));
  await client.query('BEGIN');
  let serial = 0;
  function fixturePool(fail = () => false) {
    return { async connect() {
      const name = `order_fixture_${++serial}`;
      return { async query(sql, params) {
        if (sql === 'BEGIN') return client.query(`SAVEPOINT ${name}`);
        if (sql === 'COMMIT') return client.query(`RELEASE SAVEPOINT ${name}`);
        if (sql === 'ROLLBACK') { await client.query(`ROLLBACK TO SAVEPOINT ${name}`); return client.query(`RELEASE SAVEPOINT ${name}`); }
        if (fail(sql)) throw new Error('Injected item failure');
        return client.query(sql, params);
      }, release() {} };
    } };
  }
  const db = { query: (...args) => client.query(...args) };
  const orders = fixturePool();
  const productId = `order-fixture-${randomUUID()}`;
  const productPool = await orders.connect();
  // insertProduct owns its transaction, so use the same savepoint adapter.
  const catalogPool = { connect: async () => productPool };
  try {
    await insertProduct(catalogPool, { id: productId, name: 'Fixture shirt', images: ['fixture.png'], colors: [{ name: 'Blue' }], price: 10 });
    const colorId = (await client.query('SELECT id FROM product_colors WHERE product_id=$1', [productId])).rows[0].id;
    const variant = (await client.query('INSERT INTO product_variants (product_id,color_id,sku,size) VALUES ($1,$2,$3,$4) RETURNING id',
      [productId,colorId,`fixture-${randomUUID()}`,'M'])).rows[0].id;
    const customer = await createCustomer(client, { account_status: 'disabled' });
    const address = { recipient_name: 'Fixture', phone: '0000000000', line_1: 'Shipping', city: 'City', state: 'State', postal_code: '000000', country_code: 'IN' };
    const input = { contact_name: 'Fixture', contact_email: 'fixture@example.test', contact_phone: '0000000000',
      shipping_address_snapshot: address, billing_address_snapshot: { ...address, line_1: 'Billing' },
      checkout_key: randomUUID(), items: [{ product_id: productId, variant_id: variant, quantity: 2 },
        { product_id: productId, variant_id: variant, quantity: 1 }], shipping_paise: '1' };
    const guest = await createOrder(orders, input);
    assert.equal(guest.customer_id, null);
    assert.equal(guest.items.length, 2);
    assert.equal(guest.total_paise, '3001');
    assert.equal(guest.history.length, 3);
    assert.equal((await createOrder(orders, input)).id, guest.id);
    await assert.rejects(createOrder(orders, { ...input, customer_id: customer.id }), IdempotencyConflict);
    const linked = await createOrder(orders, { ...input, checkout_key: randomUUID(), customer_id: customer.id });
    assert.equal(linked.customer_id, customer.id);
    const failedKey = randomUUID();
    let inserts = 0;
    await assert.rejects(createOrder(fixturePool(sql => sql.startsWith('INSERT INTO order_items') && ++inserts === 2),
      { ...input, checkout_key: failedKey }), /Injected/);
    assert.equal((await client.query('SELECT count(*) FROM orders WHERE checkout_key=$1', [failedKey])).rows[0].count, '0');
    async function rejected(sql, params, codes) {
      await client.query('SAVEPOINT invalid_order');
      try { await assert.rejects(client.query(sql, params), e => codes.includes(e.code)); }
      finally { await client.query('ROLLBACK TO SAVEPOINT invalid_order'); await client.query('RELEASE SAVEPOINT invalid_order'); }
    }
    await assert.rejects(createOrder(orders, { ...input, customer_id: randomUUID(), checkout_key: randomUUID() }), e => e.code === '23503');
    const otherProduct = `order-fixture-${randomUUID()}`;
    await insertProduct(catalogPool, { id: otherProduct, name: 'Other fixture', images: [], price: 5 });
    await assert.rejects(createOrder(orders, { ...input, checkout_key: randomUUID(),
      items: [{ product_id: otherProduct, variant_id: variant, quantity: 1 }] }), /unavailable/);
    await rejected(`INSERT INTO order_items (order_id,product_id,variant_id,product_name,product_details_snapshot,quantity,unit_price_paise,line_total_paise)
      VALUES ($1,$2,$3,'Fixture','{}',1,1,1)`, [guest.id,otherProduct,variant], ['23503']);
    await rejected('DELETE FROM product_variants WHERE id=$1', [variant], ['23503','23001']);
    await rejected('DELETE FROM products WHERE id=$1', [productId], ['23503','23001']);
    await rejected('UPDATE order_status_history SET reason=$1 WHERE order_id=$2', ['changed',guest.id], ['P0001']);
    await rejected('DELETE FROM order_status_history WHERE order_id=$1', [guest.id], ['P0001']);
    await recordStatusHistory(db, guest.id, 'order', 'pending', 'cancelled', { reason: 'Fixture event' });
    await client.query('UPDATE products SET name=$1,price_paise=$2 WHERE id=$3', ['Changed','9007199254740993',productId]);
    await client.query('UPDATE product_colors SET name=$1 WHERE id=$2', ['Changed colour',colorId]);
    address.line_1 = 'Changed input';
    const saved = await getOrder(db, guest.id);
    assert.equal(saved.items[0].product_name, 'Fixture shirt');
    assert.equal(saved.items[0].colour, 'Blue');
    assert.equal(saved.shipping_address_snapshot.line_1, 'Shipping');
    assert.equal(saved.billing_address_snapshot.line_1, 'Billing');
    const precise = await createOrder(orders, { ...input, checkout_key: randomUUID(), items: [{ product_id: productId, variant_id: variant, quantity: 1 }] });
    assert.equal(precise.subtotal_paise, '9007199254740993');
    assert.ok((await listOrders(db, { page: 1, limit: 100 })).some(row => row.id === guest.id));
  } finally { await client.query('ROLLBACK'); }
});

test('direct SQL cannot rewrite or delete order history while statuses remain operational', async t => {
  const { pool, client } = await connectVerified();
  t.after(registerShutdown(pool, client));
  await client.query('BEGIN');
  let serial = 0;
  const db = { query:(...args) => client.query(...args), async connect() {
    const name = `immutable_order_${++serial}`;
    return { async query(sql, params) {
      if (sql === 'BEGIN') return client.query(`SAVEPOINT ${name}`);
      if (sql === 'COMMIT') return client.query(`RELEASE SAVEPOINT ${name}`);
      if (sql === 'ROLLBACK') { await client.query(`ROLLBACK TO SAVEPOINT ${name}`); return client.query(`RELEASE SAVEPOINT ${name}`); }
      return client.query(sql, params);
    }, release() {} };
  } };
  const productId = `immutable-${randomUUID()}`;
  const input = { contact_name:'Fixture', contact_email:'immutable@example.test', contact_phone:'0000000000',
    shipping_address_snapshot:{recipient_name:'Ship',phone:'0000000000',line_1:'Ship address',city:'City',state:'State',postal_code:'000000',country_code:'IN'},
    billing_address_snapshot:{recipient_name:'Bill',phone:'0000000000',line_1:'Bill address',city:'City',state:'State',postal_code:'000000',country_code:'IN'},
    items:[{product_id:productId,variant_id:'1',quantity:2}],checkout_key:randomUUID() };
  try {
    await insertProduct(db,{id:productId,name:'Original product',images:['original.png'],price:10});
    const variantId=(await client.query('INSERT INTO product_variants (product_id) VALUES ($1) RETURNING id',[productId])).rows[0].id.toString();
    input.items[0].variant_id=variantId;
    const guest = await createOrder(db,input);
    const customer = await createCustomer(db,{account_status:'active',email:'customer@example.test'});
    const linked = await createOrder(db,{...input,customer_id:customer.id,checkout_key:randomUUID()});
    assert.equal(guest.customer_id,null); assert.equal(linked.customer_id,customer.id);
    const item = guest.items[0];
    const providerOrder=await payments.recordProviderOrder(db,{orderId:guest.id,providerOrderId:randomUUID(),requestKey:randomUUID()});
    await payments.recordPaymentAttempt(db,providerOrder.id);
    await client.query(`INSERT INTO inventory_reservations (order_id,order_item_id,variant_id,quantity,status,expires_at)
      VALUES ($1,$2,$3,2,'held','2099-01-01T00:00:00Z')`,[guest.id,item.id,variantId]);
    await fulfillments.createFulfillment(db,{orderId:guest.id,items:[{orderItemId:item.id,quantity:1}]});
    async function rejected(sql,params=[]) {
      await client.query('SAVEPOINT immutable_attempt');
      try { await assert.rejects(client.query(sql,params), error => error.code === 'P0001'); }
      finally { await client.query('ROLLBACK TO SAVEPOINT immutable_attempt'); await client.query('RELEASE SAVEPOINT immutable_attempt'); }
    }
    for (const [sql,params] of [
      ['UPDATE order_items SET product_name=$2 WHERE id=$1',[item.id,'Changed']],
      ['UPDATE order_items SET product_id=$2 WHERE id=$1',[item.id,'changed-product']],
      ['UPDATE order_items SET variant_id=$2 WHERE id=$1',[item.id,123]],
      ['UPDATE order_items SET sku=$2,size=$3,colour=$4 WHERE id=$1',[item.id,'Changed SKU','XL','Red']],
      ["UPDATE order_items SET product_details_snapshot='{"+"\"description\":\"changed\"}'::jsonb WHERE id=$1",[item.id]],
      ['UPDATE order_items SET image_reference=$2 WHERE id=$1',[item.id,'changed.png']],
      ['UPDATE order_items SET quantity=quantity+1 WHERE id=$1',[item.id]],
      ['UPDATE order_items SET unit_price_paise=unit_price_paise+1 WHERE id=$1',[item.id]],
      ['UPDATE order_items SET line_total_paise=line_total_paise+2 WHERE id=$1',[item.id]],
      ['DELETE FROM order_items WHERE id=$1',[item.id]],
      ['UPDATE orders SET order_number=$2 WHERE id=$1',[guest.id,'Changed order number']],
      ['UPDATE orders SET customer_id=$2 WHERE id=$1',[guest.id,customer.id]],
      ['UPDATE orders SET contact_name=$2,contact_email=$3,contact_phone=$4 WHERE id=$1',[guest.id,'Changed','changed@example.test','111']],
      ["UPDATE orders SET shipping_address_snapshot='{"+"\"line_1\":\"Changed\"}'::jsonb WHERE id=$1",[guest.id]],
      ["UPDATE orders SET billing_address_snapshot='{"+"\"line_1\":\"Changed\"}'::jsonb WHERE id=$1",[guest.id]],
      ['UPDATE orders SET currency=$2 WHERE id=$1',[guest.id,'USD']],
      ['UPDATE orders SET subtotal_paise=subtotal_paise+1 WHERE id=$1',[guest.id]],
      ['UPDATE orders SET discount_paise=discount_paise+1 WHERE id=$1',[guest.id]],
      ['UPDATE orders SET shipping_paise=shipping_paise+1 WHERE id=$1',[guest.id]],
      ['UPDATE orders SET tax_paise=tax_paise+1 WHERE id=$1',[guest.id]],
      ['UPDATE orders SET total_paise=total_paise+1 WHERE id=$1',[guest.id]],
      ['UPDATE orders SET customer_notes=$2 WHERE id=$1',[guest.id,'Changed']],
      ['UPDATE orders SET checkout_key=$2 WHERE id=$1',[guest.id,randomUUID()]],
      ['UPDATE orders SET request_fingerprint=$2 WHERE id=$1',[guest.id,'Changed']],
      ['DELETE FROM orders WHERE id=$1',[guest.id]]
    ]) await rejected(sql,params);
    const untouched = await getOrder(db,guest.id);
    assert.equal(untouched.items[0].product_name,'Original product');
    assert.equal(untouched.shipping_address_snapshot.line_1,'Ship address');
    assert.equal(untouched.billing_address_snapshot.line_1,'Bill address');
    assert.equal(untouched.total_paise,'2000');
    await client.query("UPDATE orders SET order_status='confirmed',payment_status='authorized',fulfillment_status='partially_fulfilled',updated_at=now() WHERE id=$1",[guest.id]);
    await recordStatusHistory(db,guest.id,'order','pending','confirmed',{reason:'Accepted fixture'});
    await assert.rejects(recordStatusHistory(db,guest.id,'order','pending','not-a-status'), /Invalid status/);
    await rejected('UPDATE order_status_history SET reason=$2 WHERE order_id=$1',[guest.id,'changed']);
    await rejected('DELETE FROM order_status_history WHERE order_id=$1',[guest.id]);
    await client.query('SAVEPOINT invalid_history');
    try { await assert.rejects(client.query("INSERT INTO order_status_history (order_id,dimension,new_status) VALUES ($1,'order','not-a-status')",[guest.id]),e=>e.code==='23514'); }
    finally { await client.query('ROLLBACK TO SAVEPOINT invalid_history'); await client.query('RELEASE SAVEPOINT invalid_history'); }
    assert.equal((await getOrder(db,guest.id)).order_status,'confirmed');
    assert.ok((await listOrders(db,{page:1,limit:100})).some(row=>row.id===guest.id));
    assert.equal((await client.query('SELECT count(*) FROM fulfillment_items WHERE order_id=$1',[guest.id])).rows[0].count,'1');
    assert.equal((await client.query('SELECT count(*) FROM payment_provider_orders WHERE order_id=$1',[guest.id])).rows[0].count,'1');
    assert.equal((await client.query('SELECT count(*) FROM inventory_reservations WHERE order_id=$1',[guest.id])).rows[0].count,'1');
  } finally { await client.query('ROLLBACK'); }
});
