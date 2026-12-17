const { z } = require("zod");

const nullableText = z.string().nullable().optional();
const nullablePrice = z.number().int().nonnegative().nullable().optional();
const colorSchema = z.object({ name: z.string().optional(), value: z.string().optional() }).passthrough();
const productSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  images: z.array(z.string()),
  audience: z.union([z.string(), z.array(z.string())]).nullable().optional(),
  colors: z.array(colorSchema).nullable().optional(),
  price: nullablePrice,
  originalPrice: nullablePrice,
  theme: nullableText,
  fit: nullableText,
  description: nullableText,
  fabric: nullableText,
  care: nullableText,
  sizes: z.array(z.string()).nullable().optional(),
  modelNotes: nullableText,
  unconfirmedFields: z.array(z.string()).nullable().optional()
  ,recommendations: z.array(z.string().min(1)).nullable().optional()
}).passthrough();

function validateProduct(product) {
  return productSchema.parse(product);
}

function validateCatalog(catalog, expectedCount = 19) {
  if (!Array.isArray(catalog)) throw new TypeError("Product catalog must be an array.");
  if (catalog.length !== expectedCount) {
    throw new Error(`Expected ${expectedCount} source products; found ${catalog.length}.`);
  }
  const validated = catalog.map(validateProduct);
  const ids = new Set();
  for (const product of validated) {
    if (ids.has(product.id)) throw new Error(`Duplicate product id: ${product.id}`);
    ids.add(product.id);
  }
  return validated;
}

module.exports = { productSchema, validateProduct, validateCatalog };
