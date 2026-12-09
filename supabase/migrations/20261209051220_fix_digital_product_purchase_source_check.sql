-- Fix the stale source allow-list for digital product purchases.
-- XDigi settlement already inserts source='xdigitex'; the paired invariant
-- constraint permits mpesa, xdigitex and free while enforcing valid amounts
-- and payment transaction references. Remove only the redundant stale check.
alter table public.digital_product_purchases
  drop constraint if exists digital_product_purchases_source_check;
