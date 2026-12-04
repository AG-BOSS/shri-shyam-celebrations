-- ==============================================================================
-- SHRI SHYAM CELEBRATIONS – LOYALTY POINTS + REFERRAL
-- Run this in the Supabase SQL Editor. Safe to run more than once (idempotent).
--
-- Prerequisites: 20261204000000_customer_login.sql (customer_profiles /
-- customer_orders). Run after 20261204030000_top_bundle.sql in the normal
-- order (see FIXES_SETUP.md); this file re-asserts is_admin() and
-- site_settings so it is also safe if run right after customer-login.
--
-- What this does:
--   1. customer_profiles: referral_code (unique), referred_by, referred_code,
--      loyalty_points balance. Existing customers are backfilled a code.
--   2. loyalty_transactions ledger (own-read / admin-read; NO direct writes —
--      every balance change goes through the SECURITY DEFINER RPCs below).
--   3. customer_orders: points_redeemed, points_discount, referral_discount,
--      referral_code_used snapshot columns.
--   4. A trigger stops customers editing their own loyalty_points /
--      referral_code / referred_by directly through the API (RLS alone
--      cannot restrict single columns). Only admins and the RPCs may.
--   5. RPCs: ensure_referral_code, claim_referral, redeem_points_for_order
--      (customer, own order, balance-checked), award_loyalty_for_order,
--      refund_points_for_order, adjust_loyalty_points (admin only).
--      Earn/referral-bonus/redeem/refund are idempotent per order via
--      partial unique indexes on the ledger.
--   6. Seeds loyalty settings in site_settings (owner-editable in
--      Admin → Settings): points_per_100_rupees=1, point_value_rupees=1,
--      referral_bonus_points=50, referee_discount_percent=5.
--
-- Honest limit: order totals/discounts are still computed by the website
-- and verified manually by the owner (same trust model as coupons/UPI).
-- What IS enforced here: points can only be created by an admin action,
-- redemption is balance-checked and deducted atomically server-side, and
-- referral bonus is paid once per referee.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. ADMIN USERS + is_admin() (re-asserted) + site_settings (re-asserted)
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

CREATE TABLE IF NOT EXISTS public.site_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view site settings" ON public.site_settings;
CREATE POLICY "Anyone can view site settings"
ON public.site_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admins can insert site settings" ON public.site_settings;
CREATE POLICY "Admins can insert site settings"
ON public.site_settings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can update site settings" ON public.site_settings;
CREATE POLICY "Admins can update site settings"
ON public.site_settings FOR UPDATE TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "Admins can delete site settings" ON public.site_settings;
CREATE POLICY "Admins can delete site settings"
ON public.site_settings FOR DELETE TO authenticated USING (public.is_admin());

-- Loyalty defaults (owner-editable in Admin → Settings; not overwritten on re-run)
INSERT INTO public.site_settings (key, value) VALUES
  ('points_per_100_rupees', '1'::jsonb),
  ('point_value_rupees', '1'::jsonb),
  ('referral_bonus_points', '50'::jsonb),
  ('referee_discount_percent', '5'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Numeric loyalty setting with fallback default.
CREATE OR REPLACE FUNCTION public.loyalty_setting(p_key TEXT, p_default NUMERIC)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT CASE WHEN jsonb_typeof(value) = 'number' THEN (value)::text::numeric END
     FROM public.site_settings WHERE key = p_key),
    p_default
  );
$$;

-- ------------------------------------------------------------------------------
-- 1. PROFILE + ORDER COLUMNS
-- ------------------------------------------------------------------------------
ALTER TABLE public.customer_profiles
  ADD COLUMN IF NOT EXISTS referral_code TEXT,
  ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS referred_code TEXT,
  ADD COLUMN IF NOT EXISTS loyalty_points INT NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'customer_profiles_loyalty_points_check'
      AND conrelid = 'public.customer_profiles'::regclass
  ) THEN
    ALTER TABLE public.customer_profiles
      ADD CONSTRAINT customer_profiles_loyalty_points_check
      CHECK (loyalty_points >= 0);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_profiles_referral_code
  ON public.customer_profiles (UPPER(referral_code))
  WHERE referral_code IS NOT NULL;

ALTER TABLE public.customer_orders
  ADD COLUMN IF NOT EXISTS points_redeemed INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS points_discount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS referral_discount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS referral_code_used TEXT;

COMMENT ON COLUMN public.customer_profiles.loyalty_points IS
  'Loyalty points balance. Changed only by loyalty RPCs / admin (trigger-enforced).';
COMMENT ON COLUMN public.customer_orders.points_redeemed IS
  'Loyalty points redeemed on this order (set by redeem_points_for_order RPC).';
COMMENT ON COLUMN public.customer_orders.referral_code_used IS
  'Referral code whose first-order discount was applied to this order, if any.';

-- ------------------------------------------------------------------------------
-- 2. LOYALTY LEDGER
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loyalty_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    order_id UUID REFERENCES public.customer_orders(id) ON DELETE SET NULL,
    points INT NOT NULL,
    reason TEXT NOT NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_transactions_user
  ON public.loyalty_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_loyalty_transactions_order
  ON public.loyalty_transactions(order_id);

-- Idempotency: one earn / redeem / refund per order, one referral bonus
-- per customer (as referee and as referrer separately).
CREATE UNIQUE INDEX IF NOT EXISTS uq_loyalty_order_earn
  ON public.loyalty_transactions(order_id)
  WHERE order_id IS NOT NULL AND reason = 'order_earn';
CREATE UNIQUE INDEX IF NOT EXISTS uq_loyalty_points_redeemed
  ON public.loyalty_transactions(order_id)
  WHERE order_id IS NOT NULL AND reason = 'points_redeemed';
CREATE UNIQUE INDEX IF NOT EXISTS uq_loyalty_points_refund
  ON public.loyalty_transactions(order_id)
  WHERE order_id IS NOT NULL AND reason = 'points_refund';
CREATE UNIQUE INDEX IF NOT EXISTS uq_loyalty_referral_bonus_referee
  ON public.loyalty_transactions(user_id)
  WHERE reason = 'referral_bonus_referee';
-- Referrer bonus is once per referred friend's first order (keyed by order),
-- so a customer who refers several friends earns the bonus each time.
CREATE UNIQUE INDEX IF NOT EXISTS uq_loyalty_referral_bonus_referrer
  ON public.loyalty_transactions(order_id)
  WHERE order_id IS NOT NULL AND reason = 'referral_bonus_referrer';

ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers can view own loyalty transactions" ON public.loyalty_transactions;
CREATE POLICY "Customers can view own loyalty transactions"
ON public.loyalty_transactions FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_admin());
-- No INSERT/UPDATE/DELETE policies: writes happen only inside the
-- SECURITY DEFINER RPCs below, so customers cannot mint points.

-- ------------------------------------------------------------------------------
-- 3. PROTECT LOYALTY COLUMNS ON customer_profiles
--    Customers may update their own profile row (name/phone/...), but the
--    loyalty/referral columns are reset unless the caller is an admin or
--    one of the RPCs (which sets app.loyalty_rpc = 'on' for its transaction).
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_loyalty_profile_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(current_setting('app.loyalty_rpc', true), '') = 'on'
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.loyalty_points := 0;
    NEW.referral_code := NULL;
    NEW.referred_by := NULL;
    NEW.referred_code := NULL;
  ELSE
    NEW.loyalty_points := OLD.loyalty_points;
    NEW.referral_code := OLD.referral_code;
    NEW.referred_by := OLD.referred_by;
    NEW.referred_code := OLD.referred_code;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_loyalty_profile_columns ON public.customer_profiles;
CREATE TRIGGER protect_loyalty_profile_columns
BEFORE INSERT OR UPDATE ON public.customer_profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_loyalty_profile_columns();

-- Backfill referral codes for existing customers.
DO $$
DECLARE
  r RECORD;
  v_code TEXT;
BEGIN
  PERFORM set_config('app.loyalty_rpc', 'on', true);
  FOR r IN SELECT id FROM public.customer_profiles WHERE referral_code IS NULL LOOP
    LOOP
      v_code := 'SS' || UPPER(SUBSTRING(MD5(RANDOM()::text || r.id::text), 1, 6));
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.customer_profiles WHERE UPPER(referral_code) = v_code
      );
    END LOOP;
    UPDATE public.customer_profiles SET referral_code = v_code WHERE id = r.id;
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 4. RPCs
-- ------------------------------------------------------------------------------

-- Returns the caller's referral code, creating the profile row / code if needed.
CREATE OR REPLACE FUNCTION public.ensure_referral_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT;
BEGIN
  IF v_uid IS NULL THEN RETURN NULL; END IF;
  PERFORM set_config('app.loyalty_rpc', 'on', true);
  INSERT INTO public.customer_profiles (id) VALUES (v_uid)
  ON CONFLICT (id) DO NOTHING;
  SELECT referral_code INTO v_code FROM public.customer_profiles WHERE id = v_uid;
  IF v_code IS NULL THEN
    LOOP
      v_code := 'SS' || UPPER(SUBSTRING(MD5(RANDOM()::text || v_uid::text), 1, 6));
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.customer_profiles WHERE UPPER(referral_code) = v_code
      );
    END LOOP;
    UPDATE public.customer_profiles SET referral_code = v_code WHERE id = v_uid;
  END IF;
  RETURN v_code;
END;
$$;

-- Applies a referral code to the caller (sign-up / first visit). Returns a
-- status string: claimed | already_referred | invalid_code | self | has_orders.
CREATE OR REPLACE FUNCTION public.claim_referral(p_code TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_referrer UUID;
  v_existing UUID;
BEGIN
  IF v_uid IS NULL OR p_code IS NULL OR TRIM(p_code) = '' THEN
    RETURN 'invalid_code';
  END IF;
  PERFORM set_config('app.loyalty_rpc', 'on', true);
  INSERT INTO public.customer_profiles (id) VALUES (v_uid)
  ON CONFLICT (id) DO NOTHING;
  SELECT referred_by INTO v_existing FROM public.customer_profiles WHERE id = v_uid;
  IF v_existing IS NOT NULL THEN RETURN 'already_referred'; END IF;
  SELECT id INTO v_referrer FROM public.customer_profiles
   WHERE UPPER(referral_code) = UPPER(TRIM(p_code));
  IF v_referrer IS NULL THEN RETURN 'invalid_code'; END IF;
  IF v_referrer = v_uid THEN RETURN 'self'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.customer_orders
     WHERE user_id = v_uid AND status <> 'cancelled'
  ) THEN
    RETURN 'has_orders';
  END IF;
  UPDATE public.customer_profiles
     SET referred_by = v_referrer, referred_code = UPPER(TRIM(p_code))
   WHERE id = v_uid;
  RETURN 'claimed';
END;
$$;

-- Redeems points against the caller's own just-placed order. The order row
-- is inserted first with the pre-points total; this RPC balance-checks,
-- deducts, records the ledger entry and reduces the order total atomically.
CREATE OR REPLACE FUNCTION public.redeem_points_for_order(p_order_id UUID, p_points INT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.customer_orders%ROWTYPE;
  v_balance INT;
  v_value NUMERIC := public.loyalty_setting('point_value_rupees', 1);
  v_discount NUMERIC;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Please log in first.');
  END IF;
  IF p_points IS NULL OR p_points <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Enter points above 0.');
  END IF;
  PERFORM set_config('app.loyalty_rpc', 'on', true);
  SELECT * INTO v_order FROM public.customer_orders
   WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.user_id <> v_uid THEN
    RETURN jsonb_build_object('success', false, 'error', 'Order not found.');
  END IF;
  IF v_order.status = 'cancelled' THEN
    RETURN jsonb_build_object('success', false, 'error', 'This order is cancelled.');
  END IF;
  IF COALESCE(v_order.points_redeemed, 0) > 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Points were already redeemed on this order.');
  END IF;
  IF v_order.total_known_value IS NULL OR v_order.total_known_value <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Points can only be used on priced orders.');
  END IF;
  SELECT loyalty_points INTO v_balance FROM public.customer_profiles
   WHERE id = v_uid FOR UPDATE;
  IF v_balance IS NULL OR v_balance < p_points THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not enough points balance.');
  END IF;
  v_discount := ROUND(p_points * v_value, 2);
  IF v_discount > v_order.total_known_value THEN
    RETURN jsonb_build_object('success', false, 'error', 'Points discount cannot be more than the order total.');
  END IF;
  UPDATE public.customer_profiles
     SET loyalty_points = loyalty_points - p_points WHERE id = v_uid;
  INSERT INTO public.loyalty_transactions (user_id, order_id, points, reason, note)
  VALUES (v_uid, p_order_id, -p_points, 'points_redeemed',
          'Redeemed on order #' || SUBSTRING(p_order_id::text, 1, 8));
  UPDATE public.customer_orders
     SET points_redeemed = p_points,
         points_discount = v_discount,
         total_known_value = total_known_value - v_discount
   WHERE id = p_order_id;
  RETURN jsonb_build_object(
    'success', true,
    'points_redeemed', p_points,
    'points_discount', v_discount,
    'new_balance', v_balance - p_points,
    'new_total', v_order.total_known_value - v_discount
  );
END;
$$;

-- Admin: award earn-points for a confirmed/delivered order, plus the
-- one-time referral bonus (both sides) on the referee's first such order.
CREATE OR REPLACE FUNCTION public.award_loyalty_for_order(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.customer_orders%ROWTYPE;
  v_rate NUMERIC := public.loyalty_setting('points_per_100_rupees', 1);
  v_bonus INT := FLOOR(public.loyalty_setting('referral_bonus_points', 50))::INT;
  v_earn INT;
  v_awarded INT := 0;
  v_referral_awarded BOOLEAN := false;
  v_referrer UUID;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admins only.');
  END IF;
  PERFORM set_config('app.loyalty_rpc', 'on', true);
  SELECT * INTO v_order FROM public.customer_orders
   WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Order not found.');
  END IF;
  IF v_order.status NOT IN ('confirmed', 'delivered') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Points are awarded when the order is confirmed or delivered.');
  END IF;
  INSERT INTO public.customer_profiles (id) VALUES (v_order.user_id)
  ON CONFLICT (id) DO NOTHING;

  v_earn := FLOOR(COALESCE(v_order.total_known_value, 0) / 100 * v_rate)::INT;
  IF v_earn > 0 AND NOT EXISTS (
    SELECT 1 FROM public.loyalty_transactions
     WHERE order_id = p_order_id AND reason = 'order_earn'
  ) THEN
    INSERT INTO public.loyalty_transactions (user_id, order_id, points, reason, note)
    VALUES (v_order.user_id, p_order_id, v_earn, 'order_earn',
            'Earned on order #' || SUBSTRING(p_order_id::text, 1, 8));
    UPDATE public.customer_profiles
       SET loyalty_points = loyalty_points + v_earn WHERE id = v_order.user_id;
    v_awarded := v_earn;
  END IF;

  SELECT referred_by INTO v_referrer FROM public.customer_profiles
   WHERE id = v_order.user_id;
  IF v_referrer IS NOT NULL AND v_bonus > 0 AND NOT EXISTS (
    SELECT 1 FROM public.loyalty_transactions
     WHERE user_id = v_order.user_id AND reason = 'referral_bonus_referee'
  ) THEN
    INSERT INTO public.customer_profiles (id) VALUES (v_referrer)
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.loyalty_transactions (user_id, order_id, points, reason, note)
    VALUES (v_order.user_id, p_order_id, v_bonus, 'referral_bonus_referee',
            'Referral bonus on first confirmed order');
    UPDATE public.customer_profiles
       SET loyalty_points = loyalty_points + v_bonus WHERE id = v_order.user_id;
    IF NOT EXISTS (
      SELECT 1 FROM public.loyalty_transactions
       WHERE order_id = p_order_id AND reason = 'referral_bonus_referrer'
    ) THEN
      INSERT INTO public.loyalty_transactions (user_id, order_id, points, reason, note)
      VALUES (v_referrer, p_order_id, v_bonus, 'referral_bonus_referrer',
              'Your friend placed their first confirmed order');
      UPDATE public.customer_profiles
         SET loyalty_points = loyalty_points + v_bonus WHERE id = v_referrer;
    END IF;
    v_referral_awarded := true;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'points_awarded', v_awarded,
    'referral_bonus_awarded', v_referral_awarded,
    'referral_bonus_points', CASE WHEN v_referral_awarded THEN v_bonus ELSE 0 END
  );
END;
$$;

-- Admin: give redeemed points back when an order is cancelled.
CREATE OR REPLACE FUNCTION public.refund_points_for_order(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.customer_orders%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admins only.');
  END IF;
  PERFORM set_config('app.loyalty_rpc', 'on', true);
  SELECT * INTO v_order FROM public.customer_orders
   WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Order not found.');
  END IF;
  IF COALESCE(v_order.points_redeemed, 0) <= 0 OR EXISTS (
    SELECT 1 FROM public.loyalty_transactions
     WHERE order_id = p_order_id AND reason = 'points_refund'
  ) THEN
    RETURN jsonb_build_object('success', true, 'points_refunded', 0);
  END IF;
  INSERT INTO public.customer_profiles (id) VALUES (v_order.user_id)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.loyalty_transactions (user_id, order_id, points, reason, note)
  VALUES (v_order.user_id, p_order_id, v_order.points_redeemed, 'points_refund',
          'Points returned — order #' || SUBSTRING(p_order_id::text, 1, 8) || ' cancelled');
  UPDATE public.customer_profiles
     SET loyalty_points = loyalty_points + v_order.points_redeemed
   WHERE id = v_order.user_id;
  RETURN jsonb_build_object('success', true, 'points_refunded', v_order.points_redeemed);
END;
$$;

-- Admin: manual points adjustment with a reason (balance never goes below 0).
CREATE OR REPLACE FUNCTION public.adjust_loyalty_points(
  p_user_id UUID, p_points INT, p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance INT;
BEGIN
  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admins only.');
  END IF;
  IF p_points IS NULL OR p_points = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Enter points other than 0.');
  END IF;
  IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Enter a reason for the adjustment.');
  END IF;
  PERFORM set_config('app.loyalty_rpc', 'on', true);
  INSERT INTO public.customer_profiles (id) VALUES (p_user_id)
  ON CONFLICT (id) DO NOTHING;
  SELECT loyalty_points INTO v_balance FROM public.customer_profiles
   WHERE id = p_user_id FOR UPDATE;
  IF v_balance + p_points < 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Balance cannot go below 0.');
  END IF;
  INSERT INTO public.loyalty_transactions (user_id, points, reason, note)
  VALUES (p_user_id, p_points, 'manual_adjustment', TRIM(p_reason));
  UPDATE public.customer_profiles
     SET loyalty_points = loyalty_points + p_points WHERE id = p_user_id;
  RETURN jsonb_build_object('success', true, 'new_balance', v_balance + p_points);
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_referral_code() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_referral(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.redeem_points_for_order(UUID, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.award_loyalty_for_order(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.refund_points_for_order(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.adjust_loyalty_points(UUID, INT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_referral_code() TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_referral(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_points_for_order(UUID, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.award_loyalty_for_order(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.refund_points_for_order(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_loyalty_points(UUID, INT, TEXT) TO authenticated;
