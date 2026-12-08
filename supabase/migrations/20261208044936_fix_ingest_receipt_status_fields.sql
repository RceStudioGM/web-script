-- Reconstructed local migration.
-- Creates the corrected receipt ingestion function.

CREATE OR REPLACE FUNCTION public.ingest_receipt(p_payload jsonb)
RETURNS TABLE(receipt_id uuid, duplicate boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_source_order_id uuid;
  v_order_code text;
  v_customer_name text;
  v_customer_phone text;
  v_event_id uuid;
  v_event_name text;
  v_order_created_at timestamptz;
  v_completed_at timestamptz;
  v_completed_by text;
  v_total_items integer;
  v_subtotal numeric;
  v_discount_total numeric;
  v_total_amount numeric;
  v_payment_status text;
  v_order_status text;
  v_items jsonb;
  v_items_subtotal numeric;
  v_items_quantity integer;
  v_free_items_value numeric;
  v_receipt_id uuid;
BEGIN
  IF p_payload IS NULL
     OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
  THEN
    RAISE EXCEPTION 'Invalid receipt payload';
  END IF;

  v_items := p_payload -> 'items';

  IF v_items IS NULL
     OR jsonb_typeof(v_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_items) = 0
  THEN
    RAISE EXCEPTION 'Receipt items must be a non-empty array';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_items) AS e(value)
    WHERE jsonb_typeof(e.value) IS DISTINCT FROM 'object'
  ) THEN
    RAISE EXCEPTION 'Invalid receipt item structure';
  END IF;

  v_source_order_id := (p_payload ->> 'source_order_id')::uuid;
  v_order_code := p_payload ->> 'order_code';
  v_customer_name := p_payload ->> 'customer_name';
  v_customer_phone := p_payload ->> 'customer_phone';
  v_event_id := (p_payload ->> 'event_id')::uuid;
  v_event_name := p_payload ->> 'event_name';
  v_order_created_at := (p_payload ->> 'order_created_at')::timestamptz;
  v_completed_at := (p_payload ->> 'completed_at')::timestamptz;
  v_completed_by := p_payload ->> 'completed_by';
  v_total_items := (p_payload ->> 'total_items')::integer;
  v_subtotal := (p_payload ->> 'subtotal')::numeric;
  v_total_amount := (p_payload ->> 'total_amount')::numeric;
  v_payment_status := p_payload ->> 'payment_status';
  v_order_status := p_payload ->> 'order_status';

  v_discount_total := COALESCE(
    NULLIF(p_payload ->> 'discount_total', '')::numeric,
    v_subtotal - v_total_amount
  );

  IF v_source_order_id IS NULL
     OR v_order_code IS NULL
     OR v_order_code = ''
     OR v_customer_name IS NULL
     OR v_customer_name = ''
     OR v_completed_at IS NULL
     OR v_total_items IS NULL
     OR v_subtotal IS NULL
     OR v_total_amount IS NULL
  THEN
    RAISE EXCEPTION 'Missing required receipt data';
  END IF;

  IF v_order_status IS DISTINCT FROM 'COMPLETED'
     OR v_payment_status IS DISTINCT FROM 'PAID'
  THEN
    RAISE EXCEPTION 'Only completed and paid orders can be ingested';
  END IF;

  IF v_total_items <= 0
     OR v_subtotal < 0
     OR v_discount_total < 0
     OR v_total_amount < 0
  THEN
    RAISE EXCEPTION 'Invalid receipt amount';
  END IF;

  IF v_discount_total > v_subtotal
     OR v_total_amount <> v_subtotal - v_discount_total
  THEN
    RAISE EXCEPTION 'Receipt discount calculation mismatch';
  END IF;

  SELECT
    COALESCE(SUM(i.line_total), 0),
    COALESCE(SUM(i.quantity), 0),
    COALESCE(
      SUM(
        CASE
          WHEN COALESCE(i.is_free_item, false)
          THEN i.line_total
          ELSE 0
        END
      ),
      0
    )
  INTO
    v_items_subtotal,
    v_items_quantity,
    v_free_items_value
  FROM jsonb_to_recordset(v_items) AS i(
    product_id uuid,
    product_name text,
    quantity integer,
    unit_price numeric,
    line_total numeric,
    is_free_item boolean
  );

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(v_items) AS i(
      product_id uuid,
      product_name text,
      quantity integer,
      unit_price numeric,
      line_total numeric,
      is_free_item boolean
    )
    WHERE i.product_name IS NULL
       OR i.product_name = ''
       OR i.quantity IS NULL
       OR i.quantity <= 0
       OR i.unit_price IS NULL
       OR i.unit_price < 0
       OR i.line_total IS NULL
       OR i.line_total < 0
       OR i.line_total <> i.unit_price * i.quantity
  ) THEN
    RAISE EXCEPTION 'Invalid receipt item values';
  END IF;

  IF v_items_quantity <> v_total_items
     OR v_items_subtotal <> v_subtotal
  THEN
    RAISE EXCEPTION 'Receipt item totals do not match header';
  END IF;

  IF v_free_items_value > v_discount_total THEN
    RAISE EXCEPTION 'Free item value is not fully included in discount';
  END IF;

  INSERT INTO public.receipts (
    source_order_id,
    order_code,
    customer_name,
    customer_phone,
    event_id,
    event_name,
    order_created_at,
    completed_at,
    completed_by,
    total_items,
    subtotal,
    discount_total,
    discount_code,
    discount_name,
    discount_type,
    discount_description,
    total_amount,
    payment_status,
    order_status
  )
  VALUES (
    v_source_order_id,
    v_order_code,
    v_customer_name,
    v_customer_phone,
    v_event_id,
    v_event_name,
    v_order_created_at,
    v_completed_at,
    v_completed_by,
    v_total_items,
    v_subtotal,
    v_discount_total,
    p_payload ->> 'discount_code',
    p_payload ->> 'discount_name',
    p_payload ->> 'discount_type',
    p_payload ->> 'discount_description',
    v_total_amount,
    v_payment_status,
    v_order_status
  )
  ON CONFLICT (source_order_id) DO NOTHING
  RETURNING id INTO v_receipt_id;

  IF v_receipt_id IS NULL THEN
    SELECT r.id
    INTO v_receipt_id
    FROM public.receipts AS r
    WHERE r.source_order_id = v_source_order_id;

    IF v_receipt_id IS NULL THEN
      RAISE EXCEPTION 'Receipt conflict could not be resolved';
    END IF;

    RETURN QUERY SELECT v_receipt_id, true;
    RETURN;
  END IF;

  INSERT INTO public.receipt_items (
    receipt_id,
    product_id,
    product_name,
    quantity,
    unit_price,
    line_total,
    is_free_item
  )
  SELECT
    v_receipt_id,
    i.product_id,
    i.product_name,
    i.quantity,
    i.unit_price,
    i.line_total,
    COALESCE(i.is_free_item, false)
  FROM jsonb_to_recordset(v_items) AS i(
    product_id uuid,
    product_name text,
    quantity integer,
    unit_price numeric,
    line_total numeric,
    is_free_item boolean
  );

  INSERT INTO public.sync_logs (
    source_order_id,
    event_type,
    status,
    attempts,
    synced_at
  )
  VALUES (
    v_source_order_id,
    'RECEIPT_INGESTED',
    'SUCCESS',
    1,
    now()
  );

  RETURN QUERY SELECT v_receipt_id, false;
END;
$function$;

REVOKE ALL ON FUNCTION public.ingest_receipt(jsonb)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.ingest_receipt(jsonb)
  TO service_role;
