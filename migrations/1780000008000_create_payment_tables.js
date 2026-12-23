exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE orders ADD CONSTRAINT orders_id_total_currency_key UNIQUE (id,total_paise,currency);
    CREATE TABLE payment_provider_orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      provider text NOT NULL CHECK (btrim(provider) <> ''),
      provider_order_id text NOT NULL CHECK (btrim(provider_order_id) <> ''),
      amount_paise bigint NOT NULL CHECK (amount_paise > 0),
      currency char(3) NOT NULL CHECK (currency='INR'),
      status text NOT NULL DEFAULT 'created' CHECK (status IN ('created')),
      request_key text NOT NULL UNIQUE CHECK (btrim(request_key) <> ''),
      provider_metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(provider_metadata)='object'),
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (provider,provider_order_id), UNIQUE (id,provider), UNIQUE (id,provider,amount_paise,currency),
      FOREIGN KEY (order_id,amount_paise,currency) REFERENCES orders(id,total_paise,currency) ON DELETE RESTRICT ON UPDATE RESTRICT
    );
    CREATE INDEX payment_provider_orders_order_idx ON payment_provider_orders(order_id,created_at);
    CREATE TABLE payments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      provider_order_id uuid NOT NULL, provider text NOT NULL,
      provider_payment_id text CHECK (provider_payment_id IS NULL OR btrim(provider_payment_id) <> ''),
      amount_paise bigint NOT NULL CHECK (amount_paise > 0),
      currency char(3) NOT NULL CHECK (currency='INR'),
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','authorized','paid','failed','partially_refunded','refunded')),
      method text, failure_reason text, verified_at timestamptz,
      provider_metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(provider_metadata)='object'),
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      FOREIGN KEY (provider_order_id,provider,amount_paise,currency)
        REFERENCES payment_provider_orders(id,provider,amount_paise,currency) ON DELETE RESTRICT ON UPDATE RESTRICT,
      UNIQUE (provider,provider_payment_id), UNIQUE (id,provider), UNIQUE (id,provider,currency)
    );
    CREATE INDEX payments_provider_order_idx ON payments(provider_order_id,created_at);
    CREATE TABLE refunds (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      payment_id uuid NOT NULL, provider text NOT NULL,
      provider_refund_id text CHECK (provider_refund_id IS NULL OR btrim(provider_refund_id) <> ''),
      amount_paise bigint NOT NULL CHECK (amount_paise > 0),
      currency char(3) NOT NULL CHECK (currency='INR'),
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processed','failed')),
      request_key text NOT NULL UNIQUE CHECK (btrim(request_key) <> ''), reason text,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      FOREIGN KEY (payment_id,provider,currency) REFERENCES payments(id,provider,currency) ON DELETE RESTRICT ON UPDATE RESTRICT,
      UNIQUE (provider,provider_refund_id)
    );
    CREATE INDEX refunds_payment_idx ON refunds(payment_id,created_at);
    CREATE TABLE webhook_events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      provider text NOT NULL CHECK (btrim(provider) <> ''),
      provider_event_id text NOT NULL CHECK (btrim(provider_event_id) <> ''),
      event_type text NOT NULL CHECK (btrim(event_type) <> ''),
      payment_id uuid, 
      payload_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload_snapshot)='object'),
      processing_status text NOT NULL DEFAULT 'pending' CHECK (processing_status IN ('pending','processing','processed','failed')),
      attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
      received_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz, next_attempt_at timestamptz,
      UNIQUE (provider,provider_event_id),
      FOREIGN KEY (payment_id,provider) REFERENCES payments(id,provider) ON DELETE RESTRICT ON UPDATE RESTRICT
    );
    CREATE INDEX webhook_events_payment_idx ON webhook_events(payment_id);
    CREATE INDEX webhook_events_status_idx ON webhook_events(processing_status,next_attempt_at);
    CREATE FUNCTION retain_payment_records() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Payment records must be retained'; END;
    $$;
    CREATE TRIGGER provider_orders_no_delete BEFORE DELETE OR TRUNCATE ON payment_provider_orders
      FOR EACH STATEMENT EXECUTE FUNCTION retain_payment_records();
    CREATE TRIGGER payments_no_delete BEFORE DELETE OR TRUNCATE ON payments
      FOR EACH STATEMENT EXECUTE FUNCTION retain_payment_records();
    CREATE TRIGGER refunds_no_delete BEFORE DELETE OR TRUNCATE ON refunds
      FOR EACH STATEMENT EXECUTE FUNCTION retain_payment_records();
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    LOCK TABLE payment_provider_orders, payments, refunds, webhook_events IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM payment_provider_orders) OR EXISTS (SELECT 1 FROM payments) OR
         EXISTS (SELECT 1 FROM refunds) OR EXISTS (SELECT 1 FROM webhook_events) THEN
        RAISE EXCEPTION 'Payment records exist; use a reviewed recovery plan';
      END IF;
    END $$;
    DROP TABLE webhook_events, refunds, payments, payment_provider_orders;
    DROP FUNCTION retain_payment_records();
    ALTER TABLE orders DROP CONSTRAINT orders_id_total_currency_key;
  `);
};
