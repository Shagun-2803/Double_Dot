exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE product_variants ADD CONSTRAINT product_variants_product_id_id_key UNIQUE (product_id,id);
    CREATE SEQUENCE order_number_seq;
    CREATE TABLE orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_number text NOT NULL UNIQUE DEFAULT ('DD-' || nextval('order_number_seq')::text),
      customer_id uuid REFERENCES customers(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      contact_name text NOT NULL, contact_email text NOT NULL, contact_phone text NOT NULL,
      order_status text NOT NULL DEFAULT 'pending' CHECK (order_status IN ('pending','confirmed','cancelled','completed')),
      payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','authorized','paid','failed','partially_refunded','refunded')),
      fulfillment_status text NOT NULL DEFAULT 'unfulfilled' CHECK (fulfillment_status IN ('unfulfilled','partially_fulfilled','fulfilled','returned')),
      currency char(3) NOT NULL DEFAULT 'INR' CHECK (currency='INR'),
      subtotal_paise bigint NOT NULL CHECK (subtotal_paise >= 0),
      discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0 AND discount_paise <= subtotal_paise),
      shipping_paise bigint NOT NULL DEFAULT 0 CHECK (shipping_paise >= 0),
      tax_paise bigint NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
      total_paise bigint NOT NULL CHECK (total_paise >= 0),
      shipping_address_snapshot jsonb NOT NULL CHECK (jsonb_typeof(shipping_address_snapshot)='object'),
      billing_address_snapshot jsonb NOT NULL CHECK (jsonb_typeof(billing_address_snapshot)='object'),
      customer_notes text,
      checkout_key text NOT NULL UNIQUE CHECK (btrim(checkout_key) <> ''),
      request_fingerprint text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (total_paise::numeric = subtotal_paise::numeric - discount_paise + shipping_paise + tax_paise)
    );
    ALTER SEQUENCE order_number_seq OWNED BY orders.order_number;
    CREATE INDEX orders_customer_created_idx ON orders(customer_id,created_at DESC);
    CREATE INDEX orders_status_created_idx ON orders(order_status,created_at DESC);
    CREATE TABLE order_items (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      product_id text REFERENCES products(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      variant_id bigint,
      product_name text NOT NULL, sku text, size text, colour text,
      product_details_snapshot jsonb NOT NULL CHECK (jsonb_typeof(product_details_snapshot)='object'),
      image_reference text,
      quantity integer NOT NULL CHECK (quantity > 0),
      unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
      line_total_paise bigint NOT NULL CHECK (line_total_paise >= 0),
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT order_items_variant_requires_product CHECK (variant_id IS NULL OR product_id IS NOT NULL),
      CONSTRAINT order_items_product_variant_fk FOREIGN KEY (product_id,variant_id)
        REFERENCES product_variants(product_id,id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      CHECK (line_total_paise::numeric = unit_price_paise::numeric * quantity)
    );
    CREATE INDEX order_items_order_idx ON order_items(order_id);
    CREATE INDEX order_items_product_variant_idx ON order_items(product_id,variant_id);
    CREATE TABLE order_status_history (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      dimension text NOT NULL CHECK (dimension IN ('order','payment','fulfillment')),
      previous_status text, new_status text NOT NULL, reason text,
      admin_id uuid REFERENCES admins(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      created_at timestamptz NOT NULL DEFAULT now(),
      CHECK (CASE dimension
        WHEN 'order' THEN new_status IN ('pending','confirmed','cancelled','completed') AND
          (previous_status IS NULL OR previous_status IN ('pending','confirmed','cancelled','completed'))
        WHEN 'payment' THEN new_status IN ('pending','authorized','paid','failed','partially_refunded','refunded') AND
          (previous_status IS NULL OR previous_status IN ('pending','authorized','paid','failed','partially_refunded','refunded'))
        WHEN 'fulfillment' THEN new_status IN ('unfulfilled','partially_fulfilled','fulfilled','returned') AND
          (previous_status IS NULL OR previous_status IN ('unfulfilled','partially_fulfilled','fulfilled','returned'))
        ELSE false END)
    );
    CREATE INDEX order_status_history_order_idx ON order_status_history(order_id,created_at,id);
    CREATE FUNCTION reject_order_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Order status history is append-only'; END;
    $$;
    CREATE TRIGGER order_history_immutable BEFORE UPDATE OR DELETE ON order_status_history
      FOR EACH ROW EXECUTE FUNCTION reject_order_history_mutation();
    CREATE TRIGGER order_history_no_truncate BEFORE TRUNCATE ON order_status_history
      FOR EACH STATEMENT EXECUTE FUNCTION reject_order_history_mutation();
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    LOCK TABLE orders, order_items, order_status_history IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM orders) OR EXISTS (SELECT 1 FROM order_items) OR EXISTS (SELECT 1 FROM order_status_history) THEN
        RAISE EXCEPTION 'Order records exist; use a reviewed recovery plan';
      END IF;
    END $$;
    DROP TABLE order_status_history;
    DROP FUNCTION reject_order_history_mutation();
    DROP TABLE order_items;
    DROP TABLE orders;
    ALTER TABLE product_variants DROP CONSTRAINT product_variants_product_id_id_key;
  `);
};
