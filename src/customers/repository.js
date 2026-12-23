const { z } = require('zod');

const text = z.string().trim().min(1);
const customerSchema = z.object({
  name: text.nullable().optional(),
  email: text.nullable().optional(),
  phone: text.nullable().optional(),
  account_status: z.enum(['active', 'disabled'])
}).strict();
const addressSchema = z.object({
  recipient_name: text, phone: text, line_1: text, line_2: text.nullable().optional(),
  city: text, state: text, postal_code: text, country_code: z.string().regex(/^[A-Z]{2}$/),
  is_default_shipping: z.boolean().optional(), is_default_billing: z.boolean().optional()
}).strict();

async function createCustomer(db, input) {
  const data = customerSchema.parse(input);
  const result = await db.query(`INSERT INTO customers (name,email,phone,account_status)
    VALUES ($1,$2,$3,$4) RETURNING *`, [data.name ?? null, data.email ?? null, data.phone ?? null, data.account_status]);
  return result.rows[0];
}

async function findCustomerById(db, id) {
  return (await db.query('SELECT * FROM customers WHERE id=$1', [id])).rows[0] ?? null;
}

async function findCustomerByEmail(db, email) {
  const value = text.parse(email);
  return (await db.query('SELECT * FROM customers WHERE lower(btrim(email))=lower(btrim($1))', [value])).rows[0] ?? null;
}

async function createAddress(db, customerId, input) {
  const a = addressSchema.parse(input);
  return (await db.query(`INSERT INTO customer_addresses
    (customer_id,recipient_name,phone,line_1,line_2,city,state,postal_code,country_code,is_default_shipping,is_default_billing)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
  [customerId,a.recipient_name,a.phone,a.line_1,a.line_2 ?? null,a.city,a.state,a.postal_code,a.country_code,
    a.is_default_shipping ?? false,a.is_default_billing ?? false])).rows[0];
}

async function listAddresses(db, customerId) {
  return (await db.query('SELECT * FROM customer_addresses WHERE customer_id=$1 ORDER BY created_at,id', [customerId])).rows;
}

async function updateAddress(db, customerId, addressId, input) {
  const fields = addressSchema.partial().parse(input);
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  if (!entries.length) throw new TypeError('At least one address field is required.');
  // Column names come exclusively from the strict address schema.
  const assignments = entries.map(([key], index) => `${key}=$${index + 3}`);
  return (await db.query(`UPDATE customer_addresses SET ${assignments.join(',')},updated_at=now()
    WHERE customer_id=$1 AND id=$2 RETURNING *`, [customerId,addressId,...entries.map(([, value]) => value)])).rows[0] ?? null;
}

async function deleteAddress(db, customerId, addressId) {
  return (await db.query('DELETE FROM customer_addresses WHERE customer_id=$1 AND id=$2', [customerId,addressId])).rowCount > 0;
}

// Switch one default atomically. The caller supplies a pool with connect().
async function setDefaultAddress(pool, customerId, addressId, kind) {
  if (!['shipping','billing'].includes(kind)) throw new TypeError('Invalid default address type.');
  const column = `is_default_${kind}`;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const owner = await client.query('SELECT id FROM customers WHERE id=$1 FOR UPDATE', [customerId]);
    const target = await client.query('SELECT id FROM customer_addresses WHERE customer_id=$1 AND id=$2 FOR UPDATE', [customerId,addressId]);
    if (!owner.rowCount || !target.rowCount) { await client.query('ROLLBACK'); return null; }
    await client.query(`UPDATE customer_addresses SET ${column}=false,updated_at=now() WHERE customer_id=$1 AND ${column}`, [customerId]);
    const result = await client.query(`UPDATE customer_addresses SET ${column}=true,updated_at=now()
      WHERE customer_id=$1 AND id=$2 RETURNING *`, [customerId,addressId]);
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

module.exports = { createCustomer, findCustomerById, findCustomerByEmail, createAddress, listAddresses,
  updateAddress, deleteAddress, setDefaultAddress };
