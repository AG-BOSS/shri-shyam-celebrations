-- ==============================================================================
-- SHRI SHYAM CELEBRATIONS – CUSTOMER LOGIN, SAVED CART & ORDER HISTORY
-- Run this in the Supabase SQL Editor (safe to run more than once).
-- Also re-asserts admin-only catalogue write policies, so customer accounts
-- can never edit products/categories even if admin_setup.sql was never run.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. ADMIN USERS + is_admin() (same as supabase/admin_setup.sql)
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
-- 2. ADMIN-ONLY WRITE POLICIES ON THE CATALOGUE (public read stays)
-- ------------------------------------------------------------------------------
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subcategories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access on products" ON public.products;
CREATE POLICY "Allow public read access on products"
ON public.products FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow authenticated users to insert products" ON public.products;
DROP POLICY IF EXISTS "Allow admins to insert products" ON public.products;
CREATE POLICY "Allow admins to insert products"
ON public.products FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Allow authenticated users to update products" ON public.products;
DROP POLICY IF EXISTS "Allow admins to update products" ON public.products;
CREATE POLICY "Allow admins to update products"
ON public.products FOR UPDATE TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Allow authenticated users to delete products" ON public.products;
DROP POLICY IF EXISTS "Allow admins to delete products" ON public.products;
CREATE POLICY "Allow admins to delete products"
ON public.products FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Allow public read access on categories" ON public.categories;
CREATE POLICY "Allow public read access on categories"
ON public.categories FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow authenticated users to insert categories" ON public.categories;
DROP POLICY IF EXISTS "Allow admins to insert categories" ON public.categories;
CREATE POLICY "Allow admins to insert categories"
ON public.categories FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Allow authenticated users to update categories" ON public.categories;
DROP POLICY IF EXISTS "Allow admins to update categories" ON public.categories;
CREATE POLICY "Allow admins to update categories"
ON public.categories FOR UPDATE TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Allow authenticated users to delete categories" ON public.categories;
DROP POLICY IF EXISTS "Allow admins to delete categories" ON public.categories;
CREATE POLICY "Allow admins to delete categories"
ON public.categories FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Allow public read access on subcategories" ON public.subcategories;
CREATE POLICY "Allow public read access on subcategories"
ON public.subcategories FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow authenticated users to insert subcategories" ON public.subcategories;
DROP POLICY IF EXISTS "Allow admins to insert subcategories" ON public.subcategories;
CREATE POLICY "Allow admins to insert subcategories"
ON public.subcategories FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Allow authenticated users to update subcategories" ON public.subcategories;
DROP POLICY IF EXISTS "Allow admins to update subcategories" ON public.subcategories;
CREATE POLICY "Allow admins to update subcategories"
ON public.subcategories FOR UPDATE TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Allow authenticated users to delete subcategories" ON public.subcategories;
DROP POLICY IF EXISTS "Allow admins to delete subcategories" ON public.subcategories;
CREATE POLICY "Allow admins to delete subcategories"
ON public.subcategories FOR DELETE TO authenticated USING (public.is_admin());

-- ------------------------------------------------------------------------------
-- 3. CUSTOMER TABLES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT,
    phone TEXT,
    address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- product_id is TEXT: products may come from the local catalogue (slugs)
-- or from Supabase (UUIDs). product_snapshot keeps the full product as shown
-- to the customer so the saved cart renders even if the catalogue changes.
CREATE TABLE IF NOT EXISTS public.customer_cart_items (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    product_snapshot JSONB NOT NULL,
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.customer_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'enquiry',
    total_known_value NUMERIC(12, 2),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_order_items (
    order_id UUID NOT NULL REFERENCES public.customer_orders(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    unit TEXT,
    price NUMERIC(12, 2),
    image_url TEXT,
    PRIMARY KEY (order_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_cart_items_user
    ON public.customer_cart_items(user_id);
CREATE INDEX IF NOT EXISTS idx_customer_orders_user_created
    ON public.customer_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_order_items_order
    ON public.customer_order_items(order_id);

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_customer_profiles_updated_at ON public.customer_profiles;
CREATE TRIGGER update_customer_profiles_updated_at
BEFORE UPDATE ON public.customer_profiles
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS update_customer_cart_items_updated_at ON public.customer_cart_items;
CREATE TRIGGER update_customer_cart_items_updated_at
BEFORE UPDATE ON public.customer_cart_items
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS update_customer_orders_updated_at ON public.customer_orders;
CREATE TRIGGER update_customer_orders_updated_at
BEFORE UPDATE ON public.customer_orders
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY: customers see only their own rows; admins can read
-- ------------------------------------------------------------------------------
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_order_items ENABLE ROW LEVEL SECURITY;

-- Profiles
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

-- Saved cart (owner only, admins do not need cart access)
DROP POLICY IF EXISTS "Customers can view own cart" ON public.customer_cart_items;
CREATE POLICY "Customers can view own cart"
ON public.customer_cart_items FOR SELECT TO authenticated
USING (user_id = auth.uid());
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

-- Orders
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

-- Order items (ownership comes from the parent order)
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
-- 5. AUTO-CREATE A PROFILE WHEN A CUSTOMER SIGNS UP
--    (name/phone come from the sign-up form metadata)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_customer()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.customer_profiles (id, name, phone)
    VALUES (
        NEW.id,
        NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
        NULLIF(NEW.raw_user_meta_data ->> 'phone', '')
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_customer_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_customer_profile
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_customer();

-- Backfill profiles for any users who already exist
INSERT INTO public.customer_profiles (id, name, phone)
SELECT
    u.id,
    NULLIF(u.raw_user_meta_data ->> 'name', ''),
    NULLIF(u.raw_user_meta_data ->> 'phone', '')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;
