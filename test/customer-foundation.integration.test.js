const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { connectVerified, registerShutdown } = require('../db/pool');
const repo = require('../src/customers/repository');

test('customer profiles and owned addresses remain separate and respect deletion rules', async (t) => {
  const { pool, client } = await connectVerified();
  t.after(registerShutdown(pool, client));
  await client.query('BEGIN');
  try {
    const adminCount = (await client.query('SELECT count(*) FROM admins')).rows[0].count;
    const first = await repo.createCustomer(client, { name: 'Fixture A', email: 'fixture-a@example.test', account_status: 'disabled' });
    const second = await repo.createCustomer(client, { account_status: 'disabled' });
    assert.equal((await repo.findCustomerById(client, first.id)).id, first.id);
    assert.equal((await repo.findCustomerByEmail(client, ' FIXTURE-A@example.test ')).id, first.id);
    const address = { recipient_name: 'Fixture', phone: '0000000000', line_1: 'Test line', city: 'Test city', state: 'Test state', postal_code: '000000', country_code: 'IN' };
    const a = await repo.createAddress(client, first.id, { ...address, is_default_shipping: true });
    const b = await repo.createAddress(client, first.id, { ...address, line_1: 'Second line' });
    assert.equal((await repo.listAddresses(client, first.id)).length, 2);
    assert.equal(await repo.updateAddress(client, second.id, a.id, { city: 'Other' }), null);
    assert.equal(await repo.deleteAddress(client, second.id, a.id), false);
    await repo.updateAddress(client, first.id, a.id, { city: 'Updated' });
    assert.equal((await repo.listAddresses(client, first.id)).find(r => r.id === b.id).city, address.city);
    let serial = 0;
    const savepointPool = { async connect() {
      const name = `customer_default_${++serial}`;
      return { async query(sql, params) {
        if (sql === 'BEGIN') return client.query(`SAVEPOINT ${name}`);
        if (sql === 'COMMIT') return client.query(`RELEASE SAVEPOINT ${name}`);
        if (sql === 'ROLLBACK') { await client.query(`ROLLBACK TO SAVEPOINT ${name}`); return client.query(`RELEASE SAVEPOINT ${name}`); }
        return client.query(sql, params);
      }, release() {} };
    } };
    assert.equal((await repo.setDefaultAddress(savepointPool, first.id, b.id, 'shipping')).id, b.id);
    assert.equal(await repo.setDefaultAddress(savepointPool, second.id, b.id, 'billing'), null);
    const rows = await repo.listAddresses(client, first.id);
    assert.equal(rows.find(r => r.id === a.id).is_default_shipping, false);
    assert.equal(rows.find(r => r.id === b.id).is_default_shipping, true);
    async function rejected(action, codes) {
      await client.query('SAVEPOINT invalid_customer_data');
      try { await assert.rejects(action(), e => codes.includes(e.code)); }
      finally { await client.query('ROLLBACK TO SAVEPOINT invalid_customer_data'); await client.query('RELEASE SAVEPOINT invalid_customer_data'); }
    }
    await rejected(() => repo.createAddress(client, randomUUID(), address), ['23503']);
    await rejected(() => repo.createCustomer(client, { email: 'FIXTURE-A@example.test', account_status: 'disabled' }), ['23505']);
    await rejected(() => client.query('DELETE FROM customers WHERE id=$1', [first.id]), ['23503','23001']);
    assert.equal(await repo.deleteAddress(client, first.id, a.id), true);
    assert.equal((await repo.listAddresses(client, first.id)).length, 1);
    assert.equal((await client.query('SELECT count(*) FROM admins')).rows[0].count, adminCount);
  } finally { await client.query('ROLLBACK'); }
});
