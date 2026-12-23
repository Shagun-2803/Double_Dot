// Run after the previous validation scripts in a fresh disposable cluster.
const assert = require('node:assert/strict');
const path = require('node:path');
const { Pool } = require('pg');
const { runner } = require('node-pg-migrate');
const { createCustomer, createAddress } = require('../src/customers/repository');

async function main() {
  const port = Number(process.argv[2]);
  assert.ok(Number.isInteger(port) && port >= 49152 && port <= 65535);
  const pool = new Pool({ host: '127.0.0.1', port, user: 'postgres', database: 'double_dot_phase1_test' });
  const client = await pool.connect();
  try {
    const read = async sql => (await client.query(sql)).rows;
    const identity = (await read('SELECT current_database() AS db, inet_server_port() AS port, version() AS version'))[0];
    assert.equal(identity.db, 'double_dot_phase1_test');
    assert.equal(identity.port, port);
    const customer = await createCustomer(client, { name: 'Fixture', account_status: 'disabled' });
    await createAddress(client, customer.id, { recipient_name: 'Fixture', phone: '0000000000', line_1: 'Test',
      city: 'City', state: 'State', postal_code: '000000', country_code: 'IN' });
    const tables = ['products','product_colors','product_variants','product_audiences','product_images',
      'product_recommendations','product_unconfirmed_fields','customers','customer_addresses','admins','admin_sessions'];
    async function snapshot() {
      const result = [];
      for (const table of tables) result.push(await read(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`));
      return result;
    }
    const before = await snapshot();
    let sql;
    require('../migrations/1780000006000_create_order_foundation').up({ sql(value) { sql = value; } });
    await client.query('BEGIN');
    try { await client.query(sql); await assert.rejects(client.query('SELECT 1/0')); }
    finally { await client.query('ROLLBACK'); }
    assert.equal((await read("SELECT to_regclass('orders') AS orders, to_regclass('order_number_seq') AS seq"))[0].orders, null);
    assert.equal((await read("SELECT to_regclass('order_number_seq') AS seq"))[0].seq, null);
    const applied = await runner({ dbClient: client, direction: 'up', count: 1, dir: path.join(__dirname, '..', 'migrations'),
      migrationsTable: 'phase1a_migrations', singleTransaction: true, log: () => {} });
    assert.equal(applied.length, 1);
    assert.deepEqual(await snapshot(), before);
    assert.equal((await read('SELECT count(*)::int AS n FROM orders'))[0].n, 0);
    console.log(identity.version);
    console.log('Migration:', applied[0].name, '| catalog, customer and admin data unchanged | rollback passed');
  } finally { client.release(); await pool.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
