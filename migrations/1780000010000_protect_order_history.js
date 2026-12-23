exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE FUNCTION protect_order_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF ROW(NEW.id,NEW.order_number,NEW.customer_id,NEW.contact_name,NEW.contact_email,NEW.contact_phone,
          NEW.currency,NEW.subtotal_paise,NEW.discount_paise,NEW.shipping_paise,NEW.tax_paise,NEW.total_paise,
          NEW.shipping_address_snapshot,NEW.billing_address_snapshot,NEW.customer_notes,NEW.checkout_key,
          NEW.request_fingerprint,NEW.created_at)
          IS DISTINCT FROM
          ROW(OLD.id,OLD.order_number,OLD.customer_id,OLD.contact_name,OLD.contact_email,OLD.contact_phone,
          OLD.currency,OLD.subtotal_paise,OLD.discount_paise,OLD.shipping_paise,OLD.tax_paise,OLD.total_paise,
          OLD.shipping_address_snapshot,OLD.billing_address_snapshot,OLD.customer_notes,OLD.checkout_key,
          OLD.request_fingerprint,OLD.created_at) THEN
          RAISE EXCEPTION 'Purchase-time order information is immutable' USING ERRCODE='P0001';
        END IF;
        RETURN NEW;
      END;
    $$;
    CREATE TRIGGER orders_snapshot_immutable BEFORE UPDATE ON orders
      FOR EACH ROW EXECUTE FUNCTION protect_order_snapshot();

    CREATE FUNCTION protect_order_item_history() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Order items are historical records and cannot be updated or deleted' USING ERRCODE='P0001';
      END;
    $$;
    CREATE TRIGGER order_items_immutable BEFORE UPDATE OR DELETE ON order_items
      FOR EACH ROW EXECUTE FUNCTION protect_order_item_history();
    CREATE TRIGGER order_items_no_truncate BEFORE TRUNCATE ON order_items
      FOR EACH STATEMENT EXECUTE FUNCTION protect_order_item_history();

    CREATE FUNCTION protect_order_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Orders are historical records and cannot be deleted' USING ERRCODE='P0001';
      END;
    $$;
    CREATE TRIGGER orders_no_delete BEFORE DELETE OR TRUNCATE ON orders
      FOR EACH STATEMENT EXECUTE FUNCTION protect_order_deletion();
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    LOCK TABLE orders, order_items, order_status_history IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM orders) OR EXISTS (SELECT 1 FROM order_items) OR EXISTS (SELECT 1 FROM order_status_history) THEN
        RAISE EXCEPTION 'Order history exists; use a separately reviewed recovery plan';
      END IF;
    END $$;
    DROP TRIGGER orders_no_delete ON orders;
    DROP TRIGGER order_items_no_truncate ON order_items;
    DROP TRIGGER order_items_immutable ON order_items;
    DROP TRIGGER orders_snapshot_immutable ON orders;
    DROP FUNCTION protect_order_deletion(), protect_order_item_history(), protect_order_snapshot();
  `);
};
