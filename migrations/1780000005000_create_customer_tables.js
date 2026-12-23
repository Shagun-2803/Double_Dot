exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE customers (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text,
      email text,
      phone text,
      account_status text NOT NULL CHECK (account_status IN ('active', 'disabled')),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT customers_email_nonblank CHECK (email IS NULL OR btrim(email) <> '')
    );
    CREATE UNIQUE INDEX customers_normalized_email_key ON customers (lower(btrim(email))) WHERE email IS NOT NULL;
    CREATE TABLE customer_addresses (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      recipient_name text NOT NULL,
      phone text NOT NULL,
      line_1 text NOT NULL,
      line_2 text,
      city text NOT NULL,
      state text NOT NULL,
      postal_code text NOT NULL,
      country_code char(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
      is_default_shipping boolean NOT NULL DEFAULT false,
      is_default_billing boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX customer_addresses_customer_idx ON customer_addresses (customer_id);
    CREATE UNIQUE INDEX customer_addresses_default_shipping_key ON customer_addresses (customer_id) WHERE is_default_shipping;
    CREATE UNIQUE INDEX customer_addresses_default_billing_key ON customer_addresses (customer_id) WHERE is_default_billing;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    LOCK TABLE customers, customer_addresses IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM customers) OR EXISTS (SELECT 1 FROM customer_addresses) THEN
        RAISE EXCEPTION 'Customer tables contain data; use a reviewed recovery plan';
      END IF;
    END $$;
    DROP TABLE customer_addresses;
    DROP TABLE customers;
  `);
};
