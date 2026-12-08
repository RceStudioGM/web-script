-- Reconstructed local migration.
-- Adds discount support and Buy X Get Y free item tracking.

ALTER TABLE public.receipts
  ADD COLUMN discount_total numeric NOT NULL DEFAULT 0,
  ADD COLUMN discount_code text,
  ADD COLUMN discount_name text,
  ADD COLUMN discount_type text,
  ADD COLUMN discount_description text;

ALTER TABLE public.receipt_items
  ADD COLUMN is_free_item boolean NOT NULL DEFAULT false;

ALTER TABLE public.receipts
  ADD CONSTRAINT receipts_discount_total_nonnegative
    CHECK (discount_total >= 0),
  ADD CONSTRAINT receipts_discount_not_above_subtotal
    CHECK (discount_total <= subtotal),
  ADD CONSTRAINT receipts_total_matches_discount
    CHECK (total_amount = subtotal - discount_total);
