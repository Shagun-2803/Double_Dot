const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { connectVerified, registerShutdown } = require('../db/pool');
const { createOrder } = require('../src/orders/repository');
const inv = require('../src/inventory/repository');

test('inventory lifecycle, authority, ledger and rollback on isolated fixtures', async t => {
  const { pool, client } = await connectVerified();
  t.after(registerShutdown(pool, client));
  await client.query('BEGIN');
  let serial = 0;
  function fixturePool(fail = () => false) {
    return { query: (...args) => client.query(...args), async connect() {
      const name = `inventory_fixture_${++serial}`;
      return { async query(sql, params) {
        if (sql === 'BEGIN') return client.query(`SAVEPOINT ${name}`);
        if (sql === 'COMMIT') return client.query(`RELEASE SAVEPOINT ${name}`);
        if (sql === 'ROLLBACK') { await client.query(`ROLLBACK TO SAVEPOINT ${name}`); return client.query(`RELEASE SAVEPOINT ${name}`); }
        if (fail(sql)) throw new Error('Injected movement failure');
        return client.query(sql, params);
      }, release() {} };
    } };
  }
  const db = fixturePool();
  try {
    // Synthetic rows start in their fixture states; no existing catalog record is activated.
    await client.query('LOCK TABLE products IN SHARE ROW EXCLUSIVE MODE');
    const product = `inventory-fixture-${randomUUID()}`;
    await client.query(`INSERT INTO products (id,name,status,price_paise,source_snapshot,source_fields,source_hash,catalog_position)
      SELECT $1,'Fixture','active',100,'{}','[]','fixture',COALESCE(max(catalog_position),-1)+1 FROM products`, [product]);
    const makeVariant = async (active, confirmed = active) => (await client.query(`INSERT INTO product_variants (product_id,stock_quantity,is_active,confirmed_at)
      VALUES ($1,7,$2,CASE WHEN $3 THEN now() ELSE NULL END) RETURNING id`, [product,active,confirmed])).rows[0].id;
    const id = await makeVariant(true), zero = await makeVariant(true), inactive = await makeVariant(false), unknown = await makeVariant(true);
    const unconfirmedVariant = await makeVariant(true, false);
    const address = { recipient_name: 'Fixture', phone: '0000000000', line_1: 'Test', city: 'City', state: 'State', postal_code: '000000', country_code: 'IN' };
    async function order(variantId, qty = 2) {
      const result = await createOrder(db, { contact_name: 'Fixture', contact_email: 'fixture@example.test', contact_phone: '0000000000',
        shipping_address_snapshot: address, billing_address_snapshot: address, checkout_key: randomUUID(),
        items: [{ product_id: product, variant_id: variantId, quantity: qty }] });
      return { orderId: result.id, orderItemId: result.items[0].id, variantId, quantity: qty,
        expiresAt: new Date(Date.now()+3600000).toISOString(), operationKey: randomUUID() };
    }
    const first = await order(id), second = await order(id), third = await order(id), tooMany = await order(id, 10);
    const unknownOrder = await order(unknown), inactiveOrder = await order(inactive), zeroOrder = await order(zero), archivedOrder = await order(id);
    const unconfirmedOrder = await order(unconfirmedVariant);
    assert.equal((await inv.readAuthority(db)).authority, 'legacy');
    await blocked("UPDATE inventory_control SET authority='balances' WHERE id=1");
    await assert.rejects(inv.reserveStock(db, first), /authority/);
    await client.query('SAVEPOINT missing_control');
    await client.query('DELETE FROM inventory_control WHERE id=1');
    assert.equal(await inv.readAuthority(db), null);
    await assert.rejects(inv.reserveStock(db, first), /authority/);
    await client.query('ROLLBACK TO SAVEPOINT missing_control');
    await client.query('RELEASE SAVEPOINT missing_control');
    assert.equal(await inv.readBalance(db,id), null);
    const opening = { onHand: 8, reason: 'Fixture count', reference: 'fixture-count' };
    const opened = await inv.recordOpening(db,id,opening);
    assert.equal((await inv.recordOpening(db,id,opening)).movement.id, opened.movement.id);
    await assert.rejects(inv.recordOpening(db,id,{ ...opening, onHand: 9 }), /different/);
    await inv.recordOpening(db,zero,{ onHand: 0, reason: 'Fixture zero', reference: 'fixture-zero' });
    assert.equal((await inv.readBalance(db,zero)).on_hand_quantity, 0);
    await inv.recordOpening(db,inactive,{ onHand: 3, reason: 'Fixture count', reference: 'fixture-inactive' });
    await inv.recordOpening(db,unconfirmedVariant,{ onHand: 3, reason: 'Fixture count', reference: 'fixture-unconfirmed' });
    await client.query('INSERT INTO inventory_balances (variant_id,on_hand_quantity) VALUES ($1,NULL)', [unknown]);
    assert.equal((await inv.readBalance(db,unknown)).on_hand_quantity, null);
    // Simulate an approved cutover only inside this rolled-back fixture transaction.
    await client.query("UPDATE inventory_control SET authority='balances',cutover_at=now(),cutover_reference='fixture-only' WHERE id=1");
    await blocked("UPDATE inventory_control SET authority='legacy',cutover_at=NULL,cutover_reference=NULL WHERE id=1");
    await assert.rejects(inv.reserveStock(db, unknownOrder), /unconfirmed/);
    await assert.rejects(inv.reserveStock(db, zeroOrder), /Insufficient/);
    await assert.rejects(inv.reserveStock(db, inactiveOrder), /eligible/);
    await assert.rejects(inv.reserveStock(db, unconfirmedOrder), /eligible/);
    await assert.rejects(inv.reserveStock(db, tooMany), /Insufficient/);
    const adjustment = { delta: 1, operationKey: randomUUID(), reason: 'Fixture adjustment' };
    await inv.adjustStock(db,id,adjustment);
    await inv.adjustStock(db,id,adjustment);
    await assert.rejects(inv.adjustStock(db,id,{ ...adjustment, delta: 2 }), /different/);
    await assert.rejects(inv.adjustStock(fixturePool(sql => sql.startsWith('INSERT INTO inventory_movements')),id,
      { delta: 1, operationKey: randomUUID(), reason: 'Fixture failure' }), /Injected/);
    assert.equal((await inv.readBalance(db,id)).on_hand_quantity, 9);
    const a = (await inv.reserveStock(db, first)).reservation;
    assert.equal((await inv.reserveStock(db, first)).reservation.id, a.id);
    const b = (await inv.reserveStock(db, second)).reservation;
    const c = (await inv.reserveStock(db, third)).reservation;
    await client.query("UPDATE products SET status='archived' WHERE id=$1", [product]);
    await assert.rejects(inv.reserveStock(db, archivedOrder), /eligible/);
    await client.query('UPDATE product_variants SET is_active=false WHERE id=$1', [id]);
    await inv.consumeReservation(db,a.id);
    await inv.consumeReservation(db,a.id);
    await inv.releaseReservation(db,b.id);
    await inv.releaseReservation(db,b.id);
    await client.query("UPDATE inventory_reservations SET expires_at=now()-interval '1 minute' WHERE id=$1", [c.id]);
    assert.equal((await inv.expireReservations(db)).length, 1);
    assert.equal((await inv.expireReservations(db)).length, 0);
    const balance = await inv.readBalance(db,id);
    assert.equal(balance.on_hand_quantity, 7); assert.equal(balance.reserved_quantity, 0);
    assert.equal((await client.query('SELECT stock_quantity FROM product_variants WHERE id=$1', [id])).rows[0].stock_quantity, 7);
    assert.equal((await client.query('SELECT count(*) FROM inventory_reservations WHERE variant_id=$1', [id])).rows[0].count, '3');
    const history = await inv.movementHistory(db,id);
    assert.equal(history.length, 8);
    const returned = { delta: 1, operationKey: randomUUID(), reason: 'Fixture physical return' };
    await inv.recordReturn(db,id,returned);
    await inv.recordReturn(db,id,returned);
    assert.equal((await inv.readBalance(db,id)).on_hand_quantity, 8);
    await assert.rejects(inv.recordReturn(db,id,{ ...returned, delta: -1 }), /increase/);
    async function blocked(sql, params) {
      await client.query('SAVEPOINT blocked_inventory');
      try { await assert.rejects(client.query(sql,params)); }
      finally { await client.query('ROLLBACK TO SAVEPOINT blocked_inventory'); await client.query('RELEASE SAVEPOINT blocked_inventory'); }
    }
    await blocked('UPDATE inventory_movements SET reason=$1 WHERE id=$2', ['changed',opened.movement.id]);
    await blocked('DELETE FROM inventory_movements WHERE id=$1', [opened.movement.id]);
    await blocked('UPDATE product_variants SET stock_quantity=9 WHERE id=$1', [id]);
    await blocked("UPDATE inventory_control SET authority='legacy',cutover_at=NULL,cutover_reference=NULL WHERE id=1");
  } finally { await client.query('ROLLBACK'); }
});
