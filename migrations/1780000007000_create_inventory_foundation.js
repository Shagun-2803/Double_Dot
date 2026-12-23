exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE product_variants ADD COLUMN confirmed_at timestamptz;
    ALTER TABLE order_items ADD CONSTRAINT order_items_order_id_id_variant_key UNIQUE (order_id,id,variant_id);
    CREATE TABLE inventory_control (
      id integer PRIMARY KEY CHECK (id=1),
      authority text NOT NULL CHECK (authority IN ('legacy','balances')),
      cutover_at timestamptz, cutover_reference text,
      updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK ((authority='legacy' AND cutover_at IS NULL AND cutover_reference IS NULL) OR
        (authority='balances' AND cutover_at IS NOT NULL AND nullif(btrim(cutover_reference),'') IS NOT NULL))
    );
    INSERT INTO inventory_control (id,authority) VALUES (1,'legacy');
    CREATE TABLE inventory_balances (
      variant_id bigint PRIMARY KEY REFERENCES product_variants(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      on_hand_quantity integer, reserved_quantity integer NOT NULL DEFAULT 0,
      version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (reserved_quantity >= 0),
      CHECK ((on_hand_quantity IS NULL AND reserved_quantity=0) OR
        (on_hand_quantity IS NOT NULL AND on_hand_quantity >= reserved_quantity))
    );
    CREATE TABLE inventory_reservations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      order_item_id uuid NOT NULL UNIQUE,
      variant_id bigint NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      quantity integer NOT NULL CHECK (quantity > 0),
      status text NOT NULL CHECK (status IN ('held','consumed','released','expired')),
      expires_at timestamptz NOT NULL, resolved_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (variant_id,id), UNIQUE (id,order_item_id),
      FOREIGN KEY (order_id,order_item_id,variant_id) REFERENCES order_items(order_id,id,variant_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      CHECK ((status='held' AND resolved_at IS NULL) OR (status <> 'held' AND resolved_at IS NOT NULL))
    );
    CREATE INDEX inventory_reservations_expiry_idx ON inventory_reservations(status,expires_at);
    CREATE INDEX inventory_reservations_variant_idx ON inventory_reservations(variant_id);
    CREATE INDEX inventory_reservations_order_idx ON inventory_reservations(order_id);
    CREATE TABLE inventory_movements (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      variant_id bigint NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      reservation_id uuid, order_item_id uuid,
      movement_type text NOT NULL CHECK (movement_type IN ('opening','adjustment','reservation','release','sale','return')),
      on_hand_delta integer NOT NULL, reserved_delta integer NOT NULL,
      resulting_on_hand integer NOT NULL CHECK (resulting_on_hand >= 0),
      resulting_reserved integer NOT NULL CHECK (resulting_reserved >= 0 AND resulting_reserved <= resulting_on_hand),
      operation_key text NOT NULL UNIQUE CHECK (btrim(operation_key) <> ''),
      operation_fingerprint text NOT NULL, reason text NOT NULL CHECK (btrim(reason) <> ''), reference text,
      admin_id uuid REFERENCES admins(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      created_at timestamptz NOT NULL DEFAULT now(),
      FOREIGN KEY (variant_id,reservation_id) REFERENCES inventory_reservations(variant_id,id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      FOREIGN KEY (reservation_id,order_item_id) REFERENCES inventory_reservations(id,order_item_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      CHECK (order_item_id IS NULL OR reservation_id IS NOT NULL),
      CHECK (CASE movement_type
        WHEN 'opening' THEN on_hand_delta >= 0 AND reserved_delta=0
        WHEN 'adjustment' THEN on_hand_delta <> 0 AND reserved_delta=0
        WHEN 'reservation' THEN on_hand_delta=0 AND reserved_delta > 0 AND reservation_id IS NOT NULL
        WHEN 'release' THEN on_hand_delta=0 AND reserved_delta < 0 AND reservation_id IS NOT NULL
        WHEN 'sale' THEN on_hand_delta < 0 AND reserved_delta=on_hand_delta AND reservation_id IS NOT NULL
        WHEN 'return' THEN on_hand_delta > 0 AND reserved_delta=0
        ELSE false END)
    );
    CREATE UNIQUE INDEX inventory_one_opening_per_variant ON inventory_movements(variant_id) WHERE movement_type='opening';
    CREATE INDEX inventory_movements_variant_idx ON inventory_movements(variant_id,created_at,id);
    CREATE FUNCTION reject_inventory_movement_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Inventory movements are append-only'; END;
    $$;
    CREATE TRIGGER inventory_movement_immutable BEFORE UPDATE OR DELETE ON inventory_movements
      FOR EACH ROW EXECUTE FUNCTION reject_inventory_movement_mutation();
    CREATE TRIGGER inventory_movement_no_truncate BEFORE TRUNCATE ON inventory_movements
      FOR EACH STATEMENT EXECUTE FUNCTION reject_inventory_movement_mutation();
    CREATE FUNCTION freeze_legacy_stock_after_cutover() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF (TG_OP='INSERT' AND NEW.stock_quantity IS NOT NULL) OR
           (TG_OP='UPDATE' AND NEW.stock_quantity IS DISTINCT FROM OLD.stock_quantity) THEN
          IF EXISTS (SELECT 1 FROM inventory_control WHERE id=1 AND authority='balances') THEN
            RAISE EXCEPTION 'Legacy stock is read-only after inventory cutover';
          END IF;
        END IF;
        RETURN NEW;
      END;
    $$;
    CREATE TRIGGER product_variants_legacy_stock_frozen BEFORE INSERT OR UPDATE OF stock_quantity ON product_variants
      FOR EACH ROW EXECUTE FUNCTION freeze_legacy_stock_after_cutover();
    CREATE FUNCTION retain_inventory_authority() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP='TRUNCATE' THEN RAISE EXCEPTION 'Inventory control cannot be truncated'; END IF;
        IF OLD.authority='balances' AND (TG_OP='DELETE' OR NEW.authority <> 'balances') AND
          (EXISTS (SELECT 1 FROM orders) OR EXISTS (SELECT 1 FROM inventory_reservations)) THEN
          RAISE EXCEPTION 'Inventory authority cannot be reversed after commerce records exist';
        END IF;
        IF EXISTS (SELECT 1 FROM inventory_reservations) AND
          (TG_OP='DELETE' OR NEW.authority <> 'balances') THEN
          RAISE EXCEPTION 'Inventory authority cannot be reversed after reservations exist';
        END IF;
        IF TG_OP='DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END;
    $$;
    CREATE TRIGGER inventory_authority_retained BEFORE UPDATE OR DELETE ON inventory_control
      FOR EACH ROW EXECUTE FUNCTION retain_inventory_authority();
    CREATE TRIGGER inventory_control_no_truncate BEFORE TRUNCATE ON inventory_control
      FOR EACH STATEMENT EXECUTE FUNCTION retain_inventory_authority();
  `);
};

exports.down = () => { throw new Error('Inventory history requires a separately reviewed recovery migration.'); };
