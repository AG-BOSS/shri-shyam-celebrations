-- ==============================================================================
-- SHRI SHYAM CELEBRATIONS – FIX ALL GAPS
-- Run this in the Supabase SQL Editor. Safe to run more than once (idempotent).
--
-- Prerequisite: 20261204000000_customer_login.sql must have been run first
-- (it creates customer_orders / customer_order_items / customer_profiles and
-- public.is_admin()). This migration also re-asserts the payment columns from
-- 20261204010000_upi_payments.sql, so it is safe whether or not that one ran.
--
-- What this does:
--   1. Adds checkout snapshot columns to customer_orders (name, phone,
--      pickup/delivery, delivery address, needed date, notes).
--   2. Ensures the UPI payment columns exist.
--   3. Adds public.mark_order_paid_unverified(...) — a SECURITY DEFINER RPC so
--      a customer can mark THEIR OWN payment-pending order as paid (the old
--      direct UPDATE was blocked by RLS: only admins may update orders).
--   4. Re-asserts admin read/update policies on orders, order items and
--      customer profiles (so the admin Orders page can work).
--   5. Re-asserts ADMIN-ONLY storage write policies on the store-images
--      bucket (same as supabase/admin_setup.sql), replacing the permissive
--      "any authenticated user" policies from the old storage_setup.sql /
--      complete_setup.sql. Do NOT re-run those two old scripts.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. is_admin() (re-asserted from admin_setup.sql / customer-login migration,
--    so the policies below work even if admin_setup.sql was never run)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.admin_users
    WHERE (user_id IS NOT NULL AND user_id = auth.uid())
       OR (LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', '')))
  );
END;
$$;

DROP POLICY IF EXISTS "Admins can view admin_users" ON public.admin_users;
CREATE POLICY "Admins can view admin_users"
ON public.admin_users FOR SELECT
TO authenticated
USING (public.is_admin() OR LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', '')));

-- ------------------------------------------------------------------------------
-- 1. CHECKOUT SNAPSHOT + PAYMENT COLUMNS ON customer_orders
-- ------------------------------------------------------------------------------
ALTER TABLE public.customer_orders
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS customer_phone TEXT,
  ADD COLUMN IF NOT EXISTS fulfilment_type TEXT,
  ADD COLUMN IF NOT EXISTS delivery_address TEXT,
  ADD COLUMN IF NOT EXISTS needed_date DATE,
  ADD COLUMN IF NOT EXISTS order_notes TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT;

COMMENT ON COLUMN public.customer_orders.customer_name IS
  'Name entered at checkout (snapshot; may differ from the profile name).';
COMMENT ON COLUMN public.customer_orders.customer_phone IS
  'Phone/WhatsApp number entered at checkout (snapshot).';
COMMENT ON COLUMN public.customer_orders.fulfilment_type IS
  'pickup | delivery. Null for orders placed before checkout details existed.';
COMMENT ON COLUMN public.customer_orders.delivery_address IS
  'Delivery address entered at checkout; null for pickup orders.';
COMMENT ON COLUMN public.customer_orders.needed_date IS
  'Date the customer needs the order by.';
COMMENT ON COLUMN public.customer_orders.order_notes IS
  'Free-text notes entered at checkout.';
COMMENT ON COLUMN public.customer_orders.payment_method IS
  'How the customer paid, e.g. upi, gpay, phonepe. Null for WhatsApp enquiries.';
COMMENT ON COLUMN public.customer_orders.payment_reference IS
  'UTR / transaction id entered by the customer after paying (optional).';
COMMENT ON COLUMN public.customer_orders.payment_status IS
  'pending | paid_unverified | verified | rejected. paid_unverified means the customer claims they paid; owner must verify manually in their UPI app.';

-- fulfilment_type, when present, must be pickup or delivery.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'customer_orders_fulfilment_type_check'
      AND conrelid = 'public.customer_orders'::regclass
  ) THEN
    ALTER TABLE public.customer_orders
      ADD CONSTRAINT customer_orders_fulfilment_type_check
      CHECK (fulfilment_type IS NULL OR fulfilment_type IN ('pickup', 'delivery'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_customer_orders_status_created
    ON public.customer_orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_orders_payment_status
    ON public.customer_orders(payment_status);

-- ------------------------------------------------------------------------------
-- 2. RPC: customer marks their own payment-pending order as paid (unverified)
--
-- Customers have no UPDATE policy on customer_orders (admins only), so the
-- app calls this function instead of updating the table directly.
-- SECURITY DEFINER lets it bypass RLS, but the WHERE clause restricts it to:
--   * the order owner only (auth.uid() = user_id), and
--   * orders still in status = 'payment_pending'.
-- It can only set payment_status = 'paid_unverified' plus the UTR/method the
-- customer typed — it cannot confirm the order or mark payment verified.
-- Returns TRUE only if a row was actually updated.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_order_paid_unverified(
    p_order_id UUID,
    p_utr TEXT,
    p_method TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    updated_count INTEGER;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    UPDATE public.customer_orders
    SET payment_status = 'paid_unverified',
        payment_reference = NULLIF(BTRIM(COALESCE(p_utr, '')), ''),
        payment_method = COALESCE(
            NULLIF(BTRIM(COALESCE(p_method, '')), ''),
            payment_method,
            'upi'
        ),
        updated_at = NOW()
    WHERE id = p_order_id
      AND user_id = auth.uid()
      AND status = 'payment_pending';

    GET DIAGNOSTICS updated_count = ROW_COUNT;
    RETURN updated_count > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_order_paid_unverified(UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_order_paid_unverified(UUID, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.mark_order_paid_unverified(UUID, TEXT, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. ORDER / PROFILE RLS: customers see only their own rows; admins can read
--    orders, items and profiles and update orders (admin Orders page).
--    Re-asserted from 20261204000000_customer_login.sql.
-- ------------------------------------------------------------------------------
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers can view own profile" ON public.customer_profiles;
CREATE POLICY "Customers can view own profile"
ON public.customer_profiles FOR SELECT TO authenticated
USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Customers can view own orders" ON public.customer_orders;
CREATE POLICY "Customers can view own orders"
ON public.customer_orders FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Customers can insert own orders" ON public.customer_orders;
CREATE POLICY "Customers can insert own orders"
ON public.customer_orders FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins can update orders" ON public.customer_orders;
CREATE POLICY "Admins can update orders"
ON public.customer_orders FOR UPDATE TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Customers can view own order items" ON public.customer_order_items;
CREATE POLICY "Customers can view own order items"
ON public.customer_order_items FOR SELECT TO authenticated
USING (
    public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.customer_orders o
        WHERE o.id = order_id AND o.user_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Customers can insert own order items" ON public.customer_order_items;
CREATE POLICY "Customers can insert own order items"
ON public.customer_order_items FOR INSERT TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.customer_orders o
        WHERE o.id = order_id AND o.user_id = auth.uid()
    )
);

-- ------------------------------------------------------------------------------
-- 4. STORAGE RLS: PUBLIC READ, ADMIN-ONLY WRITE ON store-images
--    (same pattern as supabase/admin_setup.sql section 7; drops the old
--    permissive "Authenticated users can ..." policies so customer accounts
--    can never upload/update/delete product images)
-- ------------------------------------------------------------------------------
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Access store-images" ON storage.objects;
CREATE POLICY "Public Access store-images"
ON storage.objects FOR SELECT
USING (bucket_id = 'store-images');

DROP POLICY IF EXISTS "Authenticated users can upload store-images" ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload store-images" ON storage.objects;
CREATE POLICY "Admins can upload store-images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'store-images' AND public.is_admin());

DROP POLICY IF EXISTS "Authenticated users can update store-images" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update store-images" ON storage.objects;
CREATE POLICY "Admins can update store-images"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'store-images' AND public.is_admin())
WITH CHECK (bucket_id = 'store-images' AND public.is_admin());

DROP POLICY IF EXISTS "Authenticated users can delete store-images" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete store-images" ON storage.objects;
CREATE POLICY "Admins can delete store-images"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'store-images' AND public.is_admin());
