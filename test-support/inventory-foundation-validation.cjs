// Run after order-foundation-validation in a fresh disposable cluster.
const assert = require('node:assert/strict');
const path = require('node:path');
const { Pool } = require('pg');
const { runner } = require('node-pg-migrate');

async function main() {
  const port = Number(process.argv[2]);
  assert.ok(Number.isInteger(port) && port >= 49152 && port <= 65535);
  const pool = new Pool({ host: '127.0.0.1', port, user: 'postgres', database: 'double_dot_phase1_test' });
  const client = await pool.connect();
  try {
    const read = async sql => (await client.query(sql)).rows;
    const identity = (await read('SELECT current_database() AS db, inet_server_port() AS port, version() AS version'))[0];
    assert.equal(identity.db, 'double_dot_phase1_test'); assert.equal(identity.port, port);
    await client.query(`INSERT INTO orders (contact_name,contact_email,contact_phone,subtotal_paise,total_paise,
      shipping_address_snapshot,billing_address_snapshot,checkout_key,request_fingerprint)
      VALUES ('Fixture','fixture@example.test','0000000000',0,0,'{}','{}','inventory-validation-fixture','fixture')`);
    const tables = ['products','product_colors','product_variants','product_audiences','product_images','product_recommendations',
      'product_unconfirmed_fields','customers','customer_addresses','admins','admin_sessions','orders','order_items','order_status_history'];
    async function snapshot() {
      const result = [];
      for (const table of tables) result.push(await read(`SELECT to_jsonb(t) ${table === 'product_variants' ? "- 'confirmed_at'" : ''} AS row
        FROM ${table} t ORDER BY to_jsonb(t)::text`));
      return result;
    }
    const before = await snapshot();
    let sql;
    require('../migrations/1780000007000_create_inventory_foundation').up({ sql(value) { sql = value; } });
    await client.query('BEGIN');
    try { await client.query(sql); await assert.rejects(client.query('SELECT 1/0')); }
    finally { await client.query('ROLLBACK'); }
    assert.equal((await read("SELECT to_regclass('inventory_control') AS t"))[0].t, null);
    const applied = await runner({ dbClient: client, direction: 'up', count: 1, dir: path.join(__dirname, '..', 'migrations'),
      migrationsTable: 'phase1a_migrations', singleTransaction: true, log: () => {} });
    assert.equal(applied.length, 1);
    assert.deepEqual(await snapshot(), before);
    assert.equal((await read('SELECT authority FROM inventory_control WHERE id=1'))[0].authority, 'legacy');
    assert.equal((await read('SELECT count(*) FROM inventory_balances'))[0].count, '0');
    assert.equal((await read('SELECT count(*) FROM inventory_movements'))[0].count, '0');
    console.log(identity.version, '|', applied[0].name, '| preservation and rollback passed; legacy authority, no stock backfill');
  } finally { client.release(); await pool.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
