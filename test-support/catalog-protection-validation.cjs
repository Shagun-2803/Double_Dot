// Run only after color-migration-validation in a fresh disposable cluster.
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
    const identity = (await client.query('SELECT current_database() AS db, inet_server_port() AS port')).rows[0];
    assert.equal(identity.db, 'double_dot_phase1_test');
    assert.equal(identity.port, port);
    const read = async sql => (await client.query(sql)).rows;
    const tables = ['products','product_colors','product_variants','product_audiences','product_images','product_recommendations','product_unconfirmed_fields'];
    const snapshot = async () => {
      const rows = [];
      for (const table of tables) rows.push(await read(`SELECT to_jsonb(t) ${table === 'product_variants' ? "- 'is_active'" : ''} AS row FROM ${table} t ORDER BY to_jsonb(t)::text`));
      return rows;
    };
    const before = await snapshot();
    const policies = () => read(`SELECT conname, confdeltype, confupdtype FROM pg_constraint
      WHERE conname IN ('product_colors_product_id_fkey','product_variants_product_id_fkey','product_variants_product_color_fk') ORDER BY conname`);
    const old = await policies();
    assert.equal(old.length, 3);
    assert.equal(old.find(r => r.conname === 'product_colors_product_id_fkey').confdeltype, 'c');
    let sql;
    require('../migrations/1780000004000_protect_catalog_dependencies').up({ sql(value) { sql = value; } });
    await client.query('BEGIN');
    try { await client.query(sql); await assert.rejects(client.query('SELECT 1/0')); }
    finally { await client.query('ROLLBACK'); }
    assert.deepEqual(await policies(), old);
    assert.deepEqual(await snapshot(), before);
    const applied = await runner({ dbClient: client, direction: 'up', count: 1, dir: path.join(__dirname, '..', 'migrations'), migrationsTable: 'phase1a_migrations', singleTransaction: true, log: () => {} });
    assert.equal(applied.length, 1);
    assert.deepEqual(await snapshot(), before);
    const after = await policies();
    assert.ok(after.every(r => r.confdeltype === 'r' && r.confupdtype === 'r'));
    assert.equal((await read('SELECT count(*)::int AS n FROM product_variants WHERE is_active'))[0].n, 0);
    console.log('Migration:', applied[0].name, '| catalog snapshots preserved | restrictive FKs and transactional rollback passed');
  } finally { client.release(); await pool.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
