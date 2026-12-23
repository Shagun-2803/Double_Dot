exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE product_colors ADD COLUMN id bigint GENERATED ALWAYS AS IDENTITY;
    ALTER TABLE product_colors ADD CONSTRAINT product_colors_product_position_key UNIQUE (product_id, position);
    ALTER TABLE product_colors DROP CONSTRAINT product_colors_pkey;
    ALTER TABLE product_colors ADD CONSTRAINT product_colors_pkey PRIMARY KEY (id);
    ALTER TABLE product_colors ADD CONSTRAINT product_colors_product_id_id_key UNIQUE (product_id, id);
    ALTER TABLE product_variants ADD COLUMN color_id bigint;
    ALTER TABLE product_variants ADD CONSTRAINT product_variants_product_color_fk
      FOREIGN KEY (product_id, color_id) REFERENCES product_colors (product_id, id)
      ON DELETE RESTRICT ON UPDATE RESTRICT;
  `);
};

// Reverting would discard assigned identities and variant associations.
exports.down = () => {
  throw new Error('Stable colour identities require a separately reviewed forward recovery migration.');
};
