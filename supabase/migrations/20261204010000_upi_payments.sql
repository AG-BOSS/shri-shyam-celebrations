-- ==============================================================================
-- SHRI SHYAM CELEBRATIONS – UPI PAYMENTS (GPay / PhonePe deep links)
-- Run this in the Supabase SQL Editor. Safe to run more than once.
-- Adds payment tracking columns to customer_orders. Row Level Security is
-- unchanged: customers can only access their own orders (see
-- 20261204000000_customer_login.sql).
--
-- Note: a UPI deep link cannot confirm that a payment succeeded. Orders paid
-- this way are marked payment_status = 'paid_unverified' by the customer and
-- must be verified by the shop owner in their GPay/PhonePe app.
-- ==============================================================================

ALTER TABLE public.customer_orders
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT;

COMMENT ON COLUMN public.customer_orders.payment_method IS
  'How the customer paid, e.g. upi, gpay, phonepe. Null for WhatsApp enquiries.';
COMMENT ON COLUMN public.customer_orders.payment_reference IS
  'UTR / transaction id entered by the customer after paying (optional).';
COMMENT ON COLUMN public.customer_orders.payment_status IS
  'pending | paid_unverified. paid_unverified means the customer claims they paid; owner must verify manually.';
