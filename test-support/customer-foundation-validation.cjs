// Run after the two catalog validation scripts in a fresh disposable cluster.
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
    assert.equal(identity.db, 'double_dot_phase1_test');
    assert.equal(identity.port, port);
    const tables = ['products','product_colors','product_variants','product_audiences','product_images',
      'product_recommendations','product_unconfirmed_fields','admins','admin_sessions'];
    async function snapshot() {
      const result = [];
      for (const table of tables) result.push(await read(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`));
      return result;
    }
    const before = await snapshot();
    let sql;
    require('../migrations/1780000005000_create_customer_tables').up({ sql(value) { sql = value; } });
    await client.query('BEGIN');
    try { await client.query(sql); await assert.rejects(client.query('SELECT 1/0')); }
    finally { await client.query('ROLLBACK'); }
    assert.equal((await read("SELECT to_regclass('customers') AS c, to_regclass('customer_addresses') AS a"))[0].c, null);
    assert.equal((await read("SELECT to_regclass('customer_addresses') AS a"))[0].a, null);
    const applied = await runner({ dbClient: client, direction: 'up', count: 1, dir: path.join(__dirname, '..', 'migrations'),
      migrationsTable: 'phase1a_migrations', singleTransaction: true, log: () => {} });
    assert.equal(applied.length, 1);
    assert.deepEqual(await snapshot(), before);
    assert.equal((await read('SELECT count(*)::int AS n FROM customers'))[0].n, 0);
    console.log(identity.version);
    console.log('Migration:', applied[0].name, '| catalog and admin unchanged | rollback passed');
  } finally { client.release(); await pool.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
