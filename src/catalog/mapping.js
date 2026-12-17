const { createHash } = require("node:crypto");

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }
  return value;
}

function sourceHash(product) {
  return createHash("sha256").update(JSON.stringify(canonicalize(product))).digest("hex");
}

function toPaise(rupees) {
  if (rupees == null) return null;
  const paise = rupees * 100;
  if (!Number.isSafeInteger(paise)) throw new RangeError("Price cannot be represented as safe integer paise.");
  return paise;
}

function mapProduct(product, catalogPosition = null) {
  const audiences = product.audience == null ? [] : Array.isArray(product.audience) ? product.audience : [product.audience];
  const colors = product.colors == null ? [] : product.colors;
  const images = product.images;
  const unconfirmedFields = product.unconfirmedFields == null ? [] : product.unconfirmedFields;
  return {
    product: {
      id: product.id,
      name: product.name,
      status: "draft",
      catalog_position: catalogPosition,
      theme: product.theme ?? null,
      fit: product.fit ?? null,
      description: product.description ?? null,
      fabric: product.fabric ?? null,
      care: product.care ?? null,
      model_notes: product.modelNotes ?? null,
      price_paise: toPaise(product.price),
      original_price_paise: toPaise(product.originalPrice),
      source_snapshot: product,
      source_fields: Object.keys(product),
      source_hash: sourceHash(product),
      import_marker: "phase1a-v1"
    },
    audiences: audiences.map((audience, position) => ({ position, audience })),
    colors: colors.map((color, position) => ({ position, name: color.name ?? null, value: color.value ?? null, source_snapshot: color })),
    images: images.map((filename, position) => ({ position, filename })),
    unconfirmedFields: unconfirmedFields.map((field_name, position) => ({ position, field_name })),
    variants: [],
    recommendations: (product.recommendations ?? []).map((recommended_product_id, position) => ({ recommended_product_id, position }))
  };
}

module.exports = { canonicalize, sourceHash, toPaise, mapProduct };
