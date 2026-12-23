// Run only against a newly initialized, disposable loopback PostgreSQL cluster.
const assert = require('node:assert/strict');
const path = require('node:path');
const { Pool } = require('pg');
const { runner } = require('node-pg-migrate');
const { patchProduct } = require('../src/catalog/write-repository');

async function main() {
  const port = Number(process.argv[2]);
  assert.ok(Number.isInteger(port) && port >= 49152 && port <= 65535);
  const pool = new Pool({ host: '127.0.0.1', port, user: 'postgres', database: 'double_dot_phase1_test' });
  const client = await pool.connect();
  try {
    const identity = (await client.query('SELECT current_database() AS db, inet_server_port() AS port, version() AS version')).rows[0];
    assert.equal(identity.db, 'double_dot_phase1_test');
    assert.equal(identity.port, port);
    console.log('PostgreSQL:', identity.version);
    const options = { dbClient: client, dir: path.join(__dirname, '..', 'migrations'), migrationsTable: 'phase1a_migrations', singleTransaction: true, log: () => {} };
    const baseline = await runner({ ...options, direction: 'up', count: 3 });
    assert.equal(baseline.length, 3);
    for (const id of ['fixture-a', 'fixture-b']) {
      await client.query(`INSERT INTO products (id,name,source_snapshot,source_fields,source_hash,catalog_position)
        VALUES ($1,$1,$2::jsonb,'[]','fixture',$3)`, [id, JSON.stringify({ id, name: id, images: [], colors: [{ name: 'Blue' }, { name: 'Red' }] }), id === 'fixture-a' ? 0 : 1]);
      for (const [position, name] of ['Blue', 'Red'].entries()) {
        await client.query('INSERT INTO product_colors (product_id,position,name,value,source_snapshot) VALUES ($1,$2,$3,$4,$5::jsonb)', [id, position, name, `value-${position}`, JSON.stringify({ name, extra: position })]);
      }
      await client.query('INSERT INTO product_variants (product_id,size) VALUES ($1,$2)', [id, 'fixture-size']);
    }
    const read = async (sql) => (await client.query(sql)).rows;
    const colors = () => read("SELECT to_jsonb(c) - 'id' AS row FROM product_colors c ORDER BY product_id,position");
    const variants = () => read("SELECT to_jsonb(v) - 'color_id' AS row FROM product_variants v ORDER BY id");
    const products = () => read('SELECT * FROM products ORDER BY id');
    const before = [await colors(), await variants(), await products()];

    // Exercise the complete migration DDL followed by a failure in one transaction.
    let migrationSql;
    require('../migrations/1780000003000_stable_color_identity').up({ sql(sql) { migrationSql = sql; } });
    await client.query('BEGIN');
    try {
      await client.query(migrationSql);
      await assert.rejects(client.query('SELECT 1 / 0'));
    } finally { await client.query('ROLLBACK'); }
    assert.equal((await read("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name='product_colors' AND column_name='id'"))[0].n, 0);
    assert.equal((await read("SELECT conkey::text AS keys FROM pg_constraint WHERE conrelid='product_colors'::regclass AND contype='p'"))[0].keys, '{1,2}');
    const applied = await runner({ ...options, direction: 'up', count: 1 });
    assert.equal(applied.length, 1);
    assert.deepEqual([await colors(), await variants(), await products()], before);
    const ids = await read('SELECT id, product_id FROM product_colors ORDER BY product_id,position');
    assert.equal(new Set(ids.map(r => r.id)).size, 4);
    assert.ok(ids.every(r => r.id !== null));
    assert.equal((await read('SELECT count(*)::int AS n FROM product_variants WHERE color_id IS NULL'))[0].n, 2);
    console.log('Migration:', applied[0].name, '| preservation: 2 products, 4 colours, 2 variants; snapshots unchanged');

    async function rejected(sql, params, code) {
      await client.query('SAVEPOINT validation');
      try { await assert.rejects(client.query(sql, params), error => (Array.isArray(code) ? code : [code]).includes(error.code)); }
      finally { await client.query('ROLLBACK TO SAVEPOINT validation'); await client.query('RELEASE SAVEPOINT validation'); }
    }
    await client.query('BEGIN');
    try {
      await rejected('INSERT INTO product_colors (product_id,position,source_snapshot) VALUES ($1,0,\'{}\')', ['fixture-a'], '23505');
      await rejected('INSERT INTO product_colors (id,product_id,position,source_snapshot) OVERRIDING SYSTEM VALUE VALUES ($1,$2,9,\'{}\')', [ids[0].id, 'fixture-a'], '23505');
      await client.query('UPDATE product_variants SET color_id=$1 WHERE product_id=$2', [ids[0].id, 'fixture-a']);
      await rejected('UPDATE product_variants SET color_id=$1 WHERE product_id=$2', [ids[0].id, 'fixture-b'], '23503');
      await rejected('DELETE FROM product_colors WHERE id=$1', [ids[0].id], ['23001', '23503']);
      await rejected('UPDATE product_colors SET id=99999 WHERE id=$1', [ids[0].id], '428C9');
      await rejected('UPDATE product_colors SET id=DEFAULT WHERE id=$1', [ids[0].id], ['23001', '23503']);
      console.log('Constraints: position, ID, own/cross-product, NULL, referenced deletion and ID update passed');
    } finally { await client.query('ROLLBACK'); }

    await patchProduct(pool, 'fixture-a', { colorEdits: [
      { id: ids[1].id, name: 'Crimson', value: 'value-1' },
      { id: ids[0].id, name: 'Ocean', value: 'value-0' },
      { id: null, name: 'Green' }
    ] });
    const current = await read("SELECT id, name FROM product_colors WHERE product_id='fixture-a' ORDER BY position");
    assert.deepEqual(current.slice(0, 2).map(r => r.id), [ids[1].id, ids[0].id]);
    assert.ok(!ids.some(r => r.id === current[2].id));
    await patchProduct(pool, 'fixture-a', { name: 'Renamed product' });
    assert.deepEqual(await read("SELECT id, name FROM product_colors WHERE product_id='fixture-a' ORDER BY position"), current);
    await patchProduct(pool, 'fixture-a', { colorEdits: [{ id: ids[0].id, name: 'Ocean', value: 'value-0' }] });
    await pool.query('INSERT INTO product_variants (product_id,color_id) VALUES ($1,$2)', ['fixture-a', ids[0].id]);
    await assert.rejects(patchProduct(pool, 'fixture-a', { colorEdits: [] }), /referenced/);
    await assert.rejects(patchProduct(pool, 'fixture-a', { colors: [{ name: 'Legacy rename' }] }), /structured/);
    console.log('Repository: rename, reorder, add, unrelated edit, removal, referenced removal and legacy rejection passed');
  } finally { client.release(); await pool.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
