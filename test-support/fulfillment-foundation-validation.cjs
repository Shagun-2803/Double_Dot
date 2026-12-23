// Run after the preceding validation scripts in a fresh disposable cluster.
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { Pool } = require('pg');
const { runner } = require('node-pg-migrate');

async function main() {
  const port = Number(process.argv[2]);
  assert.ok(Number.isInteger(port) && port >= 49152 && port <= 65535);
  const pool = new Pool({ host:'127.0.0.1', port, user:'postgres', database:'double_dot_phase1_test' });
  const client = await pool.connect();
  try {
    const read = async sql => (await client.query(sql)).rows;
    const identity = (await read('SELECT current_database() AS db, inet_server_port() AS port, version() AS version'))[0];
    assert.equal(identity.db,'double_dot_phase1_test'); assert.equal(identity.port,port);
    const tables = ['products','product_colors','product_variants','product_audiences','product_images','product_recommendations',
      'product_unconfirmed_fields','customers','customer_addresses','admins','admin_sessions','orders','order_items','order_status_history',
      'inventory_control','inventory_balances','inventory_movements','inventory_reservations','payment_provider_orders','payments','refunds','webhook_events'];
    async function snapshot() {
      const rows = [];
      for (const table of tables) rows.push(await read(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`));
      return rows;
    }
    const before = await snapshot();
    let sql;
    require('../migrations/1780000009000_create_fulfillment_tables').up({ sql(value) { sql = value; } });
    await client.query('BEGIN');
    try { await client.query(sql); await assert.rejects(client.query('SELECT 1/0')); }
    finally { await client.query('ROLLBACK'); }
    assert.equal((await read("SELECT to_regclass('fulfillments') AS t"))[0].t,null);
    assert.equal((await read("SELECT count(*) FROM pg_constraint WHERE conname='order_items_order_id_id_key'"))[0].count,'0');
    const applied = await runner({ dbClient:client, direction:'up', count:1, dir:path.join(__dirname,'..','migrations'),
      migrationsTable:'phase1a_migrations', singleTransaction:true, log:()=>{} });
    assert.equal(applied.length,1);
    assert.deepEqual(await snapshot(),before);
    assert.equal((await read('SELECT count(*) FROM fulfillments'))[0].count,'0');
    console.log(identity.version,'|',applied[0].name,'| existing records unchanged; rollback passed');
    // Committed synthetic records are confined to this disposable database.
    const order = (await client.query(`INSERT INTO orders (contact_name,contact_email,contact_phone,subtotal_paise,total_paise,
      shipping_address_snapshot,billing_address_snapshot,checkout_key,request_fingerprint)
      VALUES ('Fixture','fixture@example.test','0000000000',300,300,'{}','{}',$1,'fixture') RETURNING id`, [randomUUID()])).rows[0];
    const item = (await client.query(`INSERT INTO order_items (order_id,product_name,product_details_snapshot,quantity,unit_price_paise,line_total_paise)
      VALUES ($1,'Fixture','{}',3,100,300) RETURNING id`, [order.id])).rows[0];
    const shipments = (await client.query('INSERT INTO fulfillments (order_id) VALUES ($1),($1) RETURNING id', [order.id])).rows;
    const second = await pool.connect();
    try {
      await client.query('BEGIN'); await second.query('BEGIN');
      const insert = 'INSERT INTO fulfillment_items (order_id,fulfillment_id,order_item_id,quantity) VALUES ($1,$2,$3,2)';
      await client.query(insert,[order.id,shipments[0].id,item.id]);
      const competing = second.query(insert,[order.id,shipments[1].id,item.id]).then(() => null, error => error);
      await client.query('COMMIT');
      const error = await competing;
      assert.equal(error?.code,'23514');
      await second.query('ROLLBACK');
      console.log('Concurrent allocations: one accepted, one rejected; ordered quantity preserved');
    } finally {
      await client.query('ROLLBACK').catch(() => {}); await second.query('ROLLBACK').catch(() => {}); second.release();
    }
  } finally { client.release(); await pool.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
