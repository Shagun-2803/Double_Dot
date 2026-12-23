const { z } = require("zod");

const statusUpdateSchema = z.object({
  status: z.enum(["draft", "active", "archived"])
}).strict();
const catalogOrderSchema = z.object({
  productIds: z.array(z.string().min(1))
}).strict().refine(({ productIds }) => new Set(productIds).size === productIds.length, {
  message: "Product IDs must be unique."
});
const imageFilenameSchema = z.string()
  .min(1)
  .max(255)
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._-]*\.(png|jpg|jpeg)$/i,
    "Image must be a filename ending in .png, .jpg, or .jpeg."
  )
  .refine(
    (filename) => !filename.includes(".."),
    "Image filename cannot contain consecutive periods."
  );
const nullableText = z.string().nullable().optional();
// Prices are whole rupees in the API and safe integer paise in storage.
const maxPriceRupees = Math.floor(Number.MAX_SAFE_INTEGER / 100);
const nullablePrice = z.number().int().nonnegative().max(maxPriceRupees).nullable().optional();
const colorSchema = z.object({ name: z.string().optional(), value: z.string().optional() }).passthrough();
// PostgreSQL bigint identities travel as strings to avoid numeric precision loss.
const colorEditSchema = z.object({
  id: z.string().regex(/^[1-9][0-9]*$/).nullable(),
  name: z.string().nullable(),
  value: z.string().optional()
}).strict();
const colorEditsSchema = z.array(colorEditSchema).refine(rows => {
  const ids = rows.map(row => row.id).filter(id => id !== null);
  return new Set(ids).size === ids.length;
}, { message: 'Duplicate colour IDs.' });
const productSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
images: z.array(imageFilenameSchema),  audience: z.union([z.string(), z.array(z.string())]).nullable().optional(),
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

module.exports = { productSchema, statusUpdateSchema, catalogOrderSchema, colorEditsSchema, validateProduct, validateCatalog };
