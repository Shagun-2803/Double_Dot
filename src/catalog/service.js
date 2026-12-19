const { productSchema, validateProduct } = require('./schema');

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

function validatePatch(id, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Product patch must be an object.');
  if (Object.hasOwn(input, 'id') && input.id !== id) throw new TypeError('Product id cannot be changed.');
  return productSchema.partial().strict().parse(input);
}

module.exports = { validateCreate, validateUpdate, validatePatch };
