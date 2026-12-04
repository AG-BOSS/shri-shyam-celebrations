import { supabase, isSupabaseConfigured, isMissingTableError } from '../lib/supabase';
import type { Coupon } from '../types';

/**
 * Discount coupons (coupons table, 20261204030000_top_bundle.sql).
 * RLS: the public can read only active, unexpired coupons; only admins
 * can create/edit/delete. There is no default coupon — codes exist only
 * when the owner creates them in Admin → Settings.
 *
 * Discount is computed on the known (priced) item subtotal. Price-on-
 * Request items have no price to discount, so the shop confirms any
 * further adjustment on WhatsApp.
 */

const warn = (where: string, message: string) => console.warn(`[coupons] ${where}: ${message}`);

export const normalizeCouponCode = (code: string): string => code.trim().toUpperCase();

export interface CouponValidation {
  coupon: Coupon | null;
  discount: number;
  error?: string;
  tableMissing?: boolean;
}

/** Discount amount for a coupon against a priced subtotal (never > subtotal). */
export const computeDiscount = (coupon: Coupon, subtotal: number): number => {
  if (subtotal <= 0) return 0;
  const raw = coupon.type === 'percent' ? (subtotal * coupon.value) / 100 : coupon.value;
  return Math.min(subtotal, Math.max(0, Math.round(raw * 100) / 100));
};

export async function validateCoupon(
  rawCode: string,
  subtotal: number
): Promise<CouponValidation> {
  const code = normalizeCouponCode(rawCode);
  if (!code) return { coupon: null, discount: 0, error: 'Please enter a coupon code.' };
  if (!isSupabaseConfigured()) {
    return { coupon: null, discount: 0, error: 'Coupons are not available right now.' };
  }
  try {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .eq('code', code)
      .maybeSingle();
    if (error) {
      warn('validateCoupon', error.message);
      return {
        coupon: null,
        discount: 0,
        tableMissing: isMissingTableError(error),
        error: isMissingTableError(error)
          ? 'Coupons are not switched on yet.'
          : 'Could not check this coupon. Please try again.'
      };
    }
    // RLS hides inactive/expired coupons from the public, so "not found"
    // covers unknown, inactive and expired codes alike.
    if (!data) return { coupon: null, discount: 0, error: 'This coupon code is not valid.' };
    const coupon = data as Coupon;
    if (!coupon.active) return { coupon: null, discount: 0, error: 'This coupon is not active.' };
    if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
      return { coupon: null, discount: 0, error: 'This coupon has expired.' };
    }
    if (subtotal < (coupon.min_order || 0)) {
      return {
        coupon: null,
        discount: 0,
        error: `This coupon needs a minimum order of ₹${Number(coupon.min_order).toLocaleString('en-IN')}.`
      };
    }
    return { coupon, discount: computeDiscount(coupon, subtotal) };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('validateCoupon', message);
    return { coupon: null, discount: 0, error: 'Could not check this coupon. Please try again.' };
  }
}

// --- Admin CRUD ---------------------------------------------------------------

export async function fetchCouponsAdmin(): Promise<{
  coupons: Coupon[];
  tableMissing?: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) return { coupons: [], error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      warn('fetchCouponsAdmin', error.message);
      return { coupons: [], tableMissing: isMissingTableError(error), error: error.message };
    }
    return { coupons: (data ?? []) as Coupon[] };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('fetchCouponsAdmin', message);
    return { coupons: [], error: message };
  }
}

export interface CouponInput {
  code: string;
  type: 'percent' | 'flat';
  value: number;
  min_order: number;
  active: boolean;
  expires_at: string | null;
}

const couponPayload = (input: CouponInput) => ({
  code: normalizeCouponCode(input.code),
  type: input.type,
  value: input.value,
  min_order: Math.max(0, input.min_order || 0),
  active: input.active,
  expires_at: input.expires_at,
  updated_at: new Date().toISOString()
});

export async function createCoupon(
  input: CouponInput
): Promise<{ success: boolean; tableMissing?: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { success: false, error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase
      .from('coupons')
      .insert(couponPayload(input))
      .select('id');
    if (error) {
      warn('createCoupon', error.message);
      return {
        success: false,
        tableMissing: isMissingTableError(error),
        error: /duplicate|unique/i.test(error.message)
          ? 'A coupon with this code already exists.'
          : error.message
      };
    }
    if (!data || data.length === 0) {
      return { success: false, error: 'Coupon was not created. Check admin access and migration.' };
    }
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('createCoupon', message);
    return { success: false, error: message };
  }
}

export async function updateCoupon(
  id: string,
  input: CouponInput
): Promise<{ success: boolean; tableMissing?: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { success: false, error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase
      .from('coupons')
      .update(couponPayload(input))
      .eq('id', id)
      .select('id');
    if (error) {
      warn('updateCoupon', error.message);
      return {
        success: false,
        tableMissing: isMissingTableError(error),
        error: /duplicate|unique/i.test(error.message)
          ? 'A coupon with this code already exists.'
          : error.message
      };
    }
    if (!data || data.length === 0) {
      return { success: false, error: 'Coupon was not updated. Check admin access and migration.' };
    }
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('updateCoupon', message);
    return { success: false, error: message };
  }
}

export async function deleteCoupon(
  id: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { success: false, error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase.from('coupons').delete().eq('id', id).select('id');
    if (error) {
      warn('deleteCoupon', error.message);
      return { success: false, error: error.message };
    }
    if (!data || data.length === 0) {
      return { success: false, error: 'Coupon was not deleted. Check admin access and migration.' };
    }
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('deleteCoupon', message);
    return { success: false, error: message };
  }
}
