const test = require('node:test');
const assert = require('node:assert/strict');
const { ZodError } = require('zod');
const { validateProduct } = require('../src/catalog/schema');
const { validatePatch, validateUpdate } = require('../src/catalog/service');
const { toPaise } = require('../src/catalog/mapping');

const base = { id: 'price-test', name: 'Test', images: [] };
const maxRupees = Math.floor(Number.MAX_SAFE_INTEGER / 100);

for (const field of ['price', 'originalPrice']) {
  test(`${field} accepts whole rupees and the largest safe boundary`, () => {
    for (const value of [999, maxRupees]) {
      assert.equal(validateProduct({ ...base, [field]: value })[field], value);
      assert.equal(validatePatch(base.id, { [field]: value })[field], value);
      assert.equal(toPaise(value), value * 100);
      assert.ok(Number.isSafeInteger(toPaise(value)));
    }
  });

  test(`${field} rejects unsafe paise as a validation error`, () => {
    for (const value of [maxRupees + 1, 90071992547410, Number.MAX_SAFE_INTEGER]) {
      assert.throws(() => validateProduct({ ...base, [field]: value }), ZodError);
      assert.throws(() => validateUpdate(base.id, { ...base, [field]: value }), ZodError);
      assert.throws(() => validatePatch(base.id, { [field]: value }), ZodError);
    }
    assert.equal(validateProduct({ ...base, [field]: null })[field], null);
  });
}
