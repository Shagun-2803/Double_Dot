exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE order_items ADD CONSTRAINT order_items_order_id_id_key UNIQUE (order_id,id);
    CREATE TABLE fulfillments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      status text NOT NULL DEFAULT 'unfulfilled' CHECK (status IN ('unfulfilled','partially_fulfilled','fulfilled','returned')),
      carrier text, tracking_reference text, tracking_url text,
      shipped_at timestamptz, delivered_at timestamptz,
      change_history jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(change_history)='array'),
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (delivered_at IS NULL OR (shipped_at IS NOT NULL AND delivered_at >= shipped_at)),
      UNIQUE (id,order_id)
    );
    CREATE INDEX fulfillments_order_idx ON fulfillments(order_id,created_at,id);
    CREATE TABLE fulfillment_items (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id uuid NOT NULL, fulfillment_id uuid NOT NULL, order_item_id uuid NOT NULL,
      quantity integer NOT NULL CHECK (quantity > 0), created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (fulfillment_id,order_item_id),
      FOREIGN KEY (fulfillment_id,order_id) REFERENCES fulfillments(id,order_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
      FOREIGN KEY (order_id,order_item_id) REFERENCES order_items(order_id,id) ON DELETE RESTRICT ON UPDATE RESTRICT
    );
    CREATE INDEX fulfillment_items_order_item_idx ON fulfillment_items(order_id,order_item_id);
    CREATE FUNCTION retain_fulfillment_records() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Fulfillment records must be retained'; END;
    $$;
    CREATE TRIGGER fulfillments_no_delete BEFORE DELETE OR TRUNCATE ON fulfillments
      FOR EACH STATEMENT EXECUTE FUNCTION retain_fulfillment_records();
    CREATE TRIGGER fulfillment_items_no_delete BEFORE DELETE OR TRUNCATE ON fulfillment_items
      FOR EACH STATEMENT EXECUTE FUNCTION retain_fulfillment_records();
    CREATE TRIGGER fulfillment_items_no_update BEFORE UPDATE ON fulfillment_items
      FOR EACH ROW EXECUTE FUNCTION retain_fulfillment_records();
    CREATE FUNCTION check_fulfillment_allocation() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE ordered integer; allocated bigint;
      BEGIN
        SELECT quantity INTO ordered FROM order_items WHERE id=NEW.order_item_id AND order_id=NEW.order_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Order item does not belong to order' USING ERRCODE='23503'; END IF;
        SELECT COALESCE(sum(quantity),0) INTO allocated FROM fulfillment_items WHERE order_item_id=NEW.order_item_id;
        IF allocated + NEW.quantity > ordered THEN
          RAISE EXCEPTION 'Allocation exceeds ordered quantity' USING ERRCODE='23514';
        END IF;
        RETURN NEW;
      END;
    $$;
    CREATE TRIGGER fulfillment_items_check_allocation BEFORE INSERT ON fulfillment_items
      FOR EACH ROW EXECUTE FUNCTION check_fulfillment_allocation();
    CREATE FUNCTION retain_allocated_order_quantity() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.quantity IS DISTINCT FROM OLD.quantity AND EXISTS (SELECT 1 FROM fulfillment_items WHERE order_item_id=OLD.id) THEN
          RAISE EXCEPTION 'Allocated order quantity must be retained';
        END IF;
        RETURN NEW;
      END;
    $$;
    CREATE TRIGGER order_items_retain_allocated_quantity BEFORE UPDATE OF quantity ON order_items
      FOR EACH ROW EXECUTE FUNCTION retain_allocated_order_quantity();
    CREATE FUNCTION retain_fulfillment_changes() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.id IS DISTINCT FROM OLD.id OR NEW.order_id IS DISTINCT FROM OLD.order_id OR
           NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.change_history IS DISTINCT FROM OLD.change_history THEN
          RAISE EXCEPTION 'Fulfillment identity and history must be retained';
        END IF;
        IF ROW(NEW.status,NEW.carrier,NEW.tracking_reference,NEW.tracking_url,NEW.shipped_at,NEW.delivered_at)
          IS DISTINCT FROM ROW(OLD.status,OLD.carrier,OLD.tracking_reference,OLD.tracking_url,OLD.shipped_at,OLD.delivered_at) THEN
          NEW.change_history := OLD.change_history || jsonb_build_array(to_jsonb(OLD) - 'change_history');
          NEW.updated_at := now();
        ELSE
          NEW.updated_at := OLD.updated_at;
        END IF;
        RETURN NEW;
      END;
    $$;
    CREATE TRIGGER fulfillments_retain_changes BEFORE UPDATE ON fulfillments
      FOR EACH ROW EXECUTE FUNCTION retain_fulfillment_changes();
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    LOCK TABLE fulfillments, fulfillment_items IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM fulfillments) OR EXISTS (SELECT 1 FROM fulfillment_items) THEN
        RAISE EXCEPTION 'Fulfillment records exist; use a reviewed recovery plan';
      END IF;
    END $$;
    DROP TRIGGER order_items_retain_allocated_quantity ON order_items;
    DROP TABLE fulfillment_items, fulfillments;
    DROP FUNCTION retain_fulfillment_changes(), retain_allocated_order_quantity(), check_fulfillment_allocation(), retain_fulfillment_records();
    ALTER TABLE order_items DROP CONSTRAINT order_items_order_id_id_key;
  `);
};
