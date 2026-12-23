exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE product_colors DROP CONSTRAINT product_colors_product_id_fkey;
    ALTER TABLE product_colors ADD CONSTRAINT product_colors_product_id_fkey
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT ON UPDATE RESTRICT;
    ALTER TABLE product_variants DROP CONSTRAINT product_variants_product_id_fkey;
    ALTER TABLE product_variants ADD CONSTRAINT product_variants_product_id_fkey
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT ON UPDATE RESTRICT;
    ALTER TABLE product_variants ADD COLUMN is_active boolean NOT NULL DEFAULT false;
  `);
};

exports.down = () => {
  throw new Error('Catalog deletion protection requires a separately reviewed recovery migration.');
};
