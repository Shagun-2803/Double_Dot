// Run only on a newly created, empty disposable database in the temporary cluster.
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { Pool } = require('pg');
const { runner } = require('node-pg-migrate');
const { createOrder } = require('../src/orders/repository');
const inv = require('../src/inventory/repository');

async function main() {
  const port = Number(process.argv[2]);
  assert.ok(Number.isInteger(port) && port >= 49152 && port <= 65535);
  const pool = new Pool({ host:'127.0.0.1', port, user:'postgres', database:'double_dot_inventory_concurrency_test', max:5 });
  try {
    const identity = (await pool.query('SELECT current_database() AS db, inet_server_port() AS port')).rows[0];
    assert.equal(identity.db, 'double_dot_inventory_concurrency_test'); assert.equal(identity.port, port);
    assert.equal((await pool.query("SELECT to_regclass('public.products') AS t")).rows[0].t, null);
    const client = await pool.connect();
    try {
      const migrations = await runner({ dbClient:client, direction:'up', count:8, dir:path.join(__dirname,'..','migrations'),
        migrationsTable:'phase1a_migrations', singleTransaction:true, log:()=>{} });
      assert.equal(migrations.length, 8);
    } finally { client.release(); }
    // Synthetic initial states in this isolated database only.
    const product = `concurrency-fixture-${randomUUID()}`;
    await pool.query(`INSERT INTO products (id,name,status,price_paise,source_snapshot,source_fields,source_hash,catalog_position)
      VALUES ($1,'Fixture','active',100,'{}','[]','fixture',0)`, [product]);
    const id = (await pool.query(`INSERT INTO product_variants (product_id,is_active,confirmed_at,stock_quantity)
      VALUES ($1,true,now(),9) RETURNING id`, [product])).rows[0].id;
    const address = { recipient_name:'Fixture', phone:'0000000000', line_1:'Test', city:'City', state:'State', postal_code:'000000', country_code:'IN' };
    async function makeOrder() {
      const order = await createOrder(pool, { contact_name:'Fixture', contact_email:'fixture@example.test', contact_phone:'0000000000',
        shipping_address_snapshot:address, billing_address_snapshot:address, checkout_key:randomUUID(),
        items:[{ product_id:product, variant_id:id, quantity:4 }] });
      return { orderId:order.id, orderItemId:order.items[0].id, variantId:id, quantity:4,
        expiresAt:new Date(Date.now()+3600000).toISOString(), operationKey:randomUUID() };
    }
    const a = await makeOrder(), b = await makeOrder();
    await inv.recordOpening(pool,id,{ onHand:5, reason:'Fixture count', reference:'fixture-only' });
    await pool.query("UPDATE inventory_control SET authority='balances',cutover_at=now(),cutover_reference='fixture-only' WHERE id=1");
    const results = await Promise.allSettled([inv.reserveStock(pool,a),inv.reserveStock(pool,b)]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter(r => r.status === 'rejected' && r.reason instanceof inv.InventoryConflict).length, 1);
    const balance = await inv.readBalance(pool,id);
    assert.equal(balance.on_hand_quantity,5); assert.equal(balance.reserved_quantity,4);
    assert.equal((await inv.movementHistory(pool,id)).length,2);
    console.log('Concurrent reservations: one accepted, one rejected; no oversell');
  } finally { await pool.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
