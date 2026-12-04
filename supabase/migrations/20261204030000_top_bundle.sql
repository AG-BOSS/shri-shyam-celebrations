-- ==============================================================================
-- SHRI SHYAM CELEBRATIONS – TOP BUNDLE (settings, reviews, coupons, stock,
-- saved addresses, marketing consent)
-- Run this in the Supabase SQL Editor. Safe to run more than once (idempotent).
--
-- Prerequisites:
--   * The original party-store schema (public.products must exist), and
--   * 20261204000000_customer_login.sql (creates customer_profiles,
--     customer_cart_items, customer_orders and customer_order_items).
--   This migration does NOT require 20261204010000_upi_payments.sql or
--   20261204020000_fix_all_gaps.sql: it re-asserts admin_users / is_admin()
--   and the order/profile/cart RLS policies itself, so it is standalone-safe
--   once the customer-login migration has run.
--
-- What this does:
--   1. Re-asserts public.admin_users + public.is_admin().
--   2. Adds public.site_settings (public read, admin write).
--   3. Adds public.product_reviews (public read of approved reviews only;
--      signed-in customers submit reviews that start unapproved; admins
--      approve/edit/delete).
--   4. Adds public.coupons (public read of active, unexpired coupons;
--      admin write).
--   5. Adds coupon_code / discount_amount / delivery_charge /
--      marketing_consent to customer_orders, marketing_consent to
--      customer_profiles, and stock_quantity to products.
--   6. Adds public.customer_addresses (owner-only, admins may read).
--   7. Re-asserts RLS on customer_cart_items, customer_profiles,
--      customer_orders and customer_order_items.
--
-- Notes:
--   * No default coupon or offer is seeded, and no site_settings rows are
--     inserted — the shop owner creates those in the admin panel.
--   * products.stock_quantity is NOT auto-decremented by orders or by any
--     trigger in this migration; it is maintained manually by the admin.
--     NULL means stock is not tracked for that product.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. ADMIN USERS + is_admin() (re-asserted, same as
--    20261204020000_fix_all_gaps.sql / customer-login migration)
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

-- Generic updated_at trigger function (existing convention in this project:
-- public.handle_updated_at(), from the original schema / customer-login
-- migration; re-asserted here so the triggers below always resolve).
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ------------------------------------------------------------------------------
-- 1. SITE SETTINGS (public read, admin write)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS update_site_settings_updated_at ON public.site_settings;
CREATE TRIGGER update_site_settings_updated_at
BEFORE UPDATE ON public.site_settings
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP POLICY IF EXISTS "Anyone can view site settings" ON public.site_settings;
CREATE POLICY "Anyone can view site settings"
ON public.site_settings FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can insert site settings" ON public.site_settings;
CREATE POLICY "Admins can insert site settings"
ON public.site_settings FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update site settings" ON public.site_settings;
CREATE POLICY "Admins can update site settings"
ON public.site_settings FOR UPDATE
TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete site settings" ON public.site_settings;
CREATE POLICY "Admins can delete site settings"
ON public.site_settings FOR DELETE
TO authenticated
USING (public.is_admin());

-- ------------------------------------------------------------------------------
-- 2. PRODUCT REVIEWS (approved reviews are public; new reviews start
--    unapproved and only admins can approve/edit/delete them)
--    product_id is TEXT: products may come from the local catalogue (slugs)
--    or from Supabase (UUIDs), same as customer_cart_items.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    customer_name TEXT NOT NULL,
    rating INT NOT NULL
        CONSTRAINT product_reviews_rating_check CHECK (rating >= 1 AND rating <= 5),
    review TEXT NOT NULL,
    approved BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Re-assert the rating check if the table pre-existed without it.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'product_reviews_rating_check'
      AND conrelid = 'public.product_reviews'::regclass
  ) THEN
    ALTER TABLE public.product_reviews
      ADD CONSTRAINT product_reviews_rating_check
      CHECK (rating >= 1 AND rating <= 5);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_product_reviews_product_approved
    ON public.product_reviews(product_id, approved);
CREATE INDEX IF NOT EXISTS idx_product_reviews_approved_created
    ON public.product_reviews(approved, created_at DESC);

ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view approved reviews" ON public.product_reviews;
CREATE POLICY "Anyone can view approved reviews"
ON public.product_reviews FOR SELECT
TO anon, authenticated
USING (approved = true OR public.is_admin());

DROP POLICY IF EXISTS "Customers can insert own reviews" ON public.product_reviews;
CREATE POLICY "Customers can insert own reviews"
ON public.product_reviews FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid() AND approved = false);

DROP POLICY IF EXISTS "Admins can update reviews" ON public.product_reviews;
CREATE POLICY "Admins can update reviews"
ON public.product_reviews FOR UPDATE
TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete reviews" ON public.product_reviews;
CREATE POLICY "Admins can delete reviews"
ON public.product_reviews FOR DELETE
TO authenticated
USING (public.is_admin());

-- ------------------------------------------------------------------------------
-- 3. COUPONS (active, unexpired coupons are public; admin write.
--    No coupon is seeded by this migration.)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    type TEXT NOT NULL
        CONSTRAINT coupons_type_check CHECK (type IN ('percent', 'flat')),
    value NUMERIC(12, 2) NOT NULL
        CONSTRAINT coupons_value_check CHECK (value > 0),
    min_order NUMERIC(12, 2) NOT NULL DEFAULT 0
        CONSTRAINT coupons_min_order_check CHECK (min_order >= 0),
    active BOOLEAN NOT NULL DEFAULT true,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT coupons_percent_value_check
        CHECK (type <> 'percent' OR value <= 100)
);

-- Re-assert the checks if the table pre-existed without them.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_type_check'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_type_check
      CHECK (type IN ('percent', 'flat'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_value_check'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_value_check
      CHECK (value > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_min_order_check'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_min_order_check
      CHECK (min_order >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_percent_value_check'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_percent_value_check
      CHECK (type <> 'percent' OR value <= 100);
  END IF;
END $$;

-- code is already covered by its UNIQUE constraint.
CREATE INDEX IF NOT EXISTS idx_coupons_active
    ON public.coupons(active);

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS update_coupons_updated_at ON public.coupons;
CREATE TRIGGER update_coupons_updated_at
BEFORE UPDATE ON public.coupons
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP POLICY IF EXISTS "Anyone can view active coupons" ON public.coupons;
CREATE POLICY "Anyone can view active coupons"
ON public.coupons FOR SELECT
TO anon, authenticated
USING (
    (active = true AND (expires_at IS NULL OR expires_at > NOW()))
    OR public.is_admin()
);

DROP POLICY IF EXISTS "Admins can insert coupons" ON public.coupons;
CREATE POLICY "Admins can insert coupons"
ON public.coupons FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update coupons" ON public.coupons;
CREATE POLICY "Admins can update coupons"
ON public.coupons FOR UPDATE
TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete coupons" ON public.coupons;
CREATE POLICY "Admins can delete coupons"
ON public.coupons FOR DELETE
TO authenticated
USING (public.is_admin());

-- ------------------------------------------------------------------------------
-- 4. NEW COLUMNS ON EXISTING TABLES
-- ------------------------------------------------------------------------------
ALTER TABLE public.customer_orders
  ADD COLUMN IF NOT EXISTS coupon_code TEXT,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS delivery_charge NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN;

COMMENT ON COLUMN public.customer_orders.coupon_code IS
  'Coupon code applied at checkout (snapshot). Null when no coupon was used.';
COMMENT ON COLUMN public.customer_orders.discount_amount IS
  'Discount amount applied at checkout (snapshot). Null for older orders.';
COMMENT ON COLUMN public.customer_orders.delivery_charge IS
  'Delivery charge applied at checkout (snapshot). Null for older orders.';
COMMENT ON COLUMN public.customer_orders.marketing_consent IS
  'Whether the customer consented to marketing messages at checkout.';

ALTER TABLE public.customer_profiles
  ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.customer_profiles.marketing_consent IS
  'Whether the customer consented to marketing messages (e.g. offers on WhatsApp).';

-- NULL stock_quantity means stock is not tracked for the product.
-- It is maintained manually by the admin and is not auto-decremented.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS stock_quantity INT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_stock_quantity_check'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_stock_quantity_check
      CHECK (stock_quantity IS NULL OR stock_quantity >= 0);
  END IF;
END $$;

COMMENT ON COLUMN public.products.stock_quantity IS
  'Tracked stock quantity, maintained manually by the admin (not auto-decremented by orders). NULL means stock is not tracked.';

-- ------------------------------------------------------------------------------
-- 5. CUSTOMER ADDRESSES (owner-only; admins may read)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    label TEXT,
    name TEXT,
    phone TEXT,
    address TEXT NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_user
    ON public.customer_addresses(user_id);

ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS update_customer_addresses_updated_at ON public.customer_addresses;
CREATE TRIGGER update_customer_addresses_updated_at
BEFORE UPDATE ON public.customer_addresses
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP POLICY IF EXISTS "Customers can view own addresses" ON public.customer_addresses;
CREATE POLICY "Customers can view own addresses"
ON public.customer_addresses FOR SELECT
TO authenticated
USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Customers can insert own addresses" ON public.customer_addresses;
CREATE POLICY "Customers can insert own addresses"
ON public.customer_addresses FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Customers can update own addresses" ON public.customer_addresses;
CREATE POLICY "Customers can update own addresses"
ON public.customer_addresses FOR UPDATE
TO authenticated
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Customers can delete own addresses" ON public.customer_addresses;
CREATE POLICY "Customers can delete own addresses"
ON public.customer_addresses FOR DELETE
TO authenticated
USING (user_id = auth.uid());

-- ------------------------------------------------------------------------------
-- 6. RE-ASSERT RLS ON CART / PROFILES / ORDERS / ORDER ITEMS
--    Policy names are kept identical to 20261204000000_customer_login.sql
--    and 20261204020000_fix_all_gaps.sql so re-running replaces, rather than
--    duplicates, the existing permissive policies. The one widening versus
--    the customer-login migration: admins may now also read saved carts.
-- ------------------------------------------------------------------------------
ALTER TABLE public.customer_cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_order_items ENABLE ROW LEVEL SECURITY;

-- Saved cart (owner writes; owner or admin reads)
DROP POLICY IF EXISTS "Customers can view own cart" ON public.customer_cart_items;
CREATE POLICY "Customers can view own cart"
ON public.customer_cart_items FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "Customers can insert own cart items" ON public.customer_cart_items;
CREATE POLICY "Customers can insert own cart items"
ON public.customer_cart_items FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "Customers can update own cart items" ON public.customer_cart_items;
CREATE POLICY "Customers can update own cart items"
ON public.customer_cart_items FOR UPDATE TO authenticated
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "Customers can delete own cart items" ON public.customer_cart_items;
CREATE POLICY "Customers can delete own cart items"
ON public.customer_cart_items FOR DELETE TO authenticated
USING (user_id = auth.uid());

-- Profiles (owner writes; owner or admin reads)
DROP POLICY IF EXISTS "Customers can view own profile" ON public.customer_profiles;
CREATE POLICY "Customers can view own profile"
ON public.customer_profiles FOR SELECT TO authenticated
USING (id = auth.uid() OR public.is_admin());
DROP POLICY IF EXISTS "Customers can insert own profile" ON public.customer_profiles;
CREATE POLICY "Customers can insert own profile"
ON public.customer_profiles FOR INSERT TO authenticated
WITH CHECK (id = auth.uid());
DROP POLICY IF EXISTS "Customers can update own profile" ON public.customer_profiles;
CREATE POLICY "Customers can update own profile"
ON public.customer_profiles FOR UPDATE TO authenticated
USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Orders (as in 20261204020000_fix_all_gaps.sql: owner or admin reads,
-- owner inserts, admin updates)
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

-- Order items (ownership comes from the parent order; admins may read)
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
