exports.shorthands = undefined;

const catalogOrder = [
  "retro-muse",
  "everyday-cap-sleeve",
  "relaxed-cotton-linen",
  "everyday-overshirt",
  "straight-fit-trousers",
  "brain-blossom-heavyweight-drape",
  "vintage-phone-whimsy",
  "dotted-geometry",
  "studio-pleated-typography",
  "studio-pleated-retro",
  "studio-pleated-typography-2",
  "women-retro-muse",
  "women-everyday-top",
  "women-relaxed-shirt",
  "women-graphic-tee",
  "women-tattoo-tee",
  "women-typography-tee",
  "women-retro-tee",
  "women-typography-tee-2"
];

exports.up = (pgm) => {
  pgm.addColumn("products", {
    catalog_position: { type: "integer" }
  });

  const values = catalogOrder
    .map((id, position) => `('${id}', ${position})`)
    .join(", ");

  pgm.sql(`
    UPDATE products AS p
    SET catalog_position = ordered.position
    FROM (VALUES ${values}) AS ordered(id, position)
    WHERE p.id = ordered.id
  `);

  pgm.alterColumn("products", "catalog_position", { notNull: true });
  pgm.addConstraint("products", "products_catalog_position_key", {
    unique: ["catalog_position"]
  });
  pgm.addConstraint("products", "products_catalog_position_nonnegative", {
    check: "catalog_position >= 0"
  });
};

exports.down = (pgm) => {
  pgm.dropConstraint("products", "products_catalog_position_nonnegative");
  pgm.dropConstraint("products", "products_catalog_position_key");
  pgm.dropColumn("products", "catalog_position");
};
