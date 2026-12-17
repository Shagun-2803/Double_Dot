const { validateProduct } = require('./schema');
const { mapProduct } = require('./mapping');

function validateCreate(input) {
  const product = validateProduct(input);
  return product;
}

function validateUpdate(id, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Product update must be an object.');
  if (Object.hasOwn(input, 'id') && input.id !== id) throw new TypeError('Product id cannot be changed.');
  const merged = { ...input, id };
  return validateProduct(merged);
}

module.exports = { validateCreate, validateUpdate };
