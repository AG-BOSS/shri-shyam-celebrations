import { supabase, isSupabaseConfigured, isMissingTableError } from '../lib/supabase';
import type { LoyaltySettings, LoyaltyTransaction } from '../types';
import { fetchSiteSetting, saveSiteSetting } from './siteSettingsService';

/**
 * Loyalty points + referral (supabase/migrations/20261204040000_loyalty_referral.sql).
 *
 * Points can only be created by an admin action (award on confirmed/delivered
 * order, referral bonus, manual adjustment) — all balance changes go through
 * SECURITY DEFINER RPCs and a trigger stops customers editing their own
 * balance/referral columns. Redemption is balance-checked and deducted
 * atomically by redeem_points_for_order after the order row is inserted
 * (order total is stored pre-points; the RPC reduces it).
 *
 * Everything fails soft before the migration runs: settings fall back to the
 * documented defaults, balance/history come back empty, RPC calls return
 * { success: false } so checkout still works without points.
 */

const warn = (where: string, message: string) =>
  console.warn(`[loyalty] ${where}: ${message}`);

export const LOYALTY_SETTING_KEYS = {
  pointsPer100Rupees: 'points_per_100_rupees',
  pointValueRupees: 'point_value_rupees',
  referralBonusPoints: 'referral_bonus_points',
  refereeDiscountPercent: 'referee_discount_percent'
} as const;

export const DEFAULT_LOYALTY_SETTINGS: LoyaltySettings = {
  pointsPer100Rupees: 1,
  pointValueRupees: 1,
  referralBonusPoints: 50,
  refereeDiscountPercent: 5
};

const asSettingNumber = (value: unknown, fallback: number): number => {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export async function fetchLoyaltySettings(): Promise<{
  settings: LoyaltySettings;
  tableMissing?: boolean;
}> {
  const entries = await Promise.all(
    Object.entries(LOYALTY_SETTING_KEYS).map(async ([field, key]) => {
      const result = await fetchSiteSetting(key);
      return { field, ...result };
    })
  );
  const byField = new Map(entries.map((e) => [e.field, e.value]));
  return {
    settings: {
      pointsPer100Rupees: asSettingNumber(
        byField.get('pointsPer100Rupees'),
        DEFAULT_LOYALTY_SETTINGS.pointsPer100Rupees
      ),
      pointValueRupees: asSettingNumber(
        byField.get('pointValueRupees'),
        DEFAULT_LOYALTY_SETTINGS.pointValueRupees
      ),
      referralBonusPoints: asSettingNumber(
        byField.get('referralBonusPoints'),
        DEFAULT_LOYALTY_SETTINGS.referralBonusPoints
      ),
      refereeDiscountPercent: Math.min(
        100,
        asSettingNumber(
          byField.get('refereeDiscountPercent'),
          DEFAULT_LOYALTY_SETTINGS.refereeDiscountPercent
        )
      )
    },
    tableMissing: entries.some((e) => e.tableMissing)
  };
}

export async function saveLoyaltySettings(
  settings: LoyaltySettings
): Promise<{ success: boolean; tableMissing?: boolean; error?: string }> {
  const values: Array<[string, number]> = [
    [LOYALTY_SETTING_KEYS.pointsPer100Rupees, Math.max(0, settings.pointsPer100Rupees || 0)],
    [LOYALTY_SETTING_KEYS.pointValueRupees, Math.max(0, settings.pointValueRupees || 0)],
    [LOYALTY_SETTING_KEYS.referralBonusPoints, Math.max(0, Math.floor(settings.referralBonusPoints || 0))],
    [
      LOYALTY_SETTING_KEYS.refereeDiscountPercent,
      Math.min(100, Math.max(0, settings.refereeDiscountPercent || 0))
    ]
  ];
  for (const [key, value] of values) {
    const result = await saveSiteSetting(key, value);
    if (!result.success) return result;
  }
  return { success: true };
}

/** Caller's referral code (created server-side if needed); null pre-migration. */
export async function ensureReferralCode(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await supabase.rpc('ensure_referral_code');
    if (error) {
      warn('ensureReferralCode', error.message);
      return null;
    }
    return typeof data === 'string' && data ? data : null;
  } catch (err) {
    warn('ensureReferralCode', err instanceof Error ? err.message : 'unknown error');
    return null;
  }
}

export type ClaimReferralStatus =
  | 'claimed'
  | 'already_referred'
  | 'invalid_code'
  | 'self'
  | 'has_orders'
  | 'error';

/** Applies a friend's referral code to the signed-in customer (once). */
export async function claimReferral(code: string): Promise<ClaimReferralStatus> {
  if (!isSupabaseConfigured() || !code.trim()) return 'error';
  try {
    const { data, error } = await supabase.rpc('claim_referral', { p_code: code.trim() });
    if (error) {
      warn('claimReferral', error.message);
      return 'error';
    }
    return (data as ClaimReferralStatus) ?? 'error';
  } catch (err) {
    warn('claimReferral', err instanceof Error ? err.message : 'unknown error');
    return 'error';
  }
}

export interface LoyaltyAccount {
  balance: number;
  referralCode: string | null;
  referredCode: string | null;
  transactions: LoyaltyTransaction[];
  /** True when the loyalty migration has not run yet. */
  unavailable?: boolean;
}

export async function fetchLoyaltyAccount(userId: string): Promise<LoyaltyAccount> {
  const empty: LoyaltyAccount = {
    balance: 0,
    referralCode: null,
    referredCode: null,
    transactions: []
  };
  if (!isSupabaseConfigured() || !userId) return { ...empty, unavailable: true };
  try {
    const [{ data: profile, error: profileError }, { data: txns, error: txnError }] =
      await Promise.all([
        supabase
          .from('customer_profiles')
          .select('loyalty_points, referral_code, referred_code')
          .eq('id', userId)
          .maybeSingle(),
        supabase
          .from('loyalty_transactions')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(50)
      ]);
    if (profileError || txnError) {
      const error = profileError ?? txnError;
      warn('fetchLoyaltyAccount', error?.message ?? 'unknown error');
      return { ...empty, unavailable: isMissingTableError(error) || Boolean(error) };
    }
    return {
      balance: profile?.loyalty_points ?? 0,
      referralCode: profile?.referral_code ?? null,
      referredCode: profile?.referred_code ?? null,
      transactions: txns ?? []
    };
  } catch (err) {
    warn('fetchLoyaltyAccount', err instanceof Error ? err.message : 'unknown error');
    return { ...empty, unavailable: true };
  }
}

export interface ReferralEligibility {
  /** Referred customer who has not placed a (non-cancelled) order yet. */
  eligible: boolean;
  referralCode: string | null;
}

/**
 * First-order referral discount eligibility. The discount itself is computed
 * in the cart and snapshotted on the order (owner verifies manually, same
 * trust model as coupons); the bonus points are enforced server-side.
 */
export async function fetchReferralEligibility(
  userId: string
): Promise<ReferralEligibility> {
  if (!isSupabaseConfigured() || !userId) return { eligible: false, referralCode: null };
  try {
    const { data: profile, error } = await supabase
      .from('customer_profiles')
      .select('referred_by, referred_code')
      .eq('id', userId)
      .maybeSingle();
    if (error || !profile?.referred_by) {
      if (error) warn('fetchReferralEligibility', error.message);
      return { eligible: false, referralCode: null };
    }
    const { count, error: countError } = await supabase
      .from('customer_orders')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .neq('status', 'cancelled');
    if (countError) {
      warn('fetchReferralEligibility count', countError.message);
      return { eligible: false, referralCode: null };
    }
    return { eligible: (count ?? 0) === 0, referralCode: profile.referred_code ?? null };
  } catch (err) {
    warn('fetchReferralEligibility', err instanceof Error ? err.message : 'unknown error');
    return { eligible: false, referralCode: null };
  }
}

interface RpcResult {
  success: boolean;
  error?: string;
  [key: string]: unknown;
}

async function callLoyaltyRpc(
  name:
    | 'redeem_points_for_order'
    | 'award_loyalty_for_order'
    | 'refund_points_for_order'
    | 'adjust_loyalty_points',
  args: Record<string, unknown>
): Promise<RpcResult> {
  if (!isSupabaseConfigured()) return { success: false, error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase.rpc(name, args as never);
    if (error) {
      warn(name, error.message);
      return {
        success: false,
        error: isMissingTableError(error)
          ? 'Loyalty is not switched on yet (run the loyalty migration).'
          : error.message
      };
    }
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      return data as RpcResult;
    }
    return { success: false, error: 'Unexpected response from the server.' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn(name, message);
    return { success: false, error: message };
  }
}

export interface RedeemResult extends RpcResult {
  points_redeemed?: number;
  points_discount?: number;
  new_balance?: number;
  new_total?: number;
}

/** Deducts points for a just-placed order and reduces its stored total. */
export const redeemPointsForOrder = (orderId: string, points: number): Promise<RedeemResult> =>
  callLoyaltyRpc('redeem_points_for_order', { p_order_id: orderId, p_points: points });

export interface AwardResult extends RpcResult {
  points_awarded?: number;
  referral_bonus_awarded?: boolean;
  referral_bonus_points?: number;
}

/** Admin: earn points (+ one-time referral bonus) for a confirmed/delivered order. */
export const awardLoyaltyForOrder = (orderId: string): Promise<AwardResult> =>
  callLoyaltyRpc('award_loyalty_for_order', { p_order_id: orderId });

export interface RefundResult extends RpcResult {
  points_refunded?: number;
}

/** Admin: return redeemed points when an order is cancelled. */
export const refundPointsForOrder = (orderId: string): Promise<RefundResult> =>
  callLoyaltyRpc('refund_points_for_order', { p_order_id: orderId });

/** Admin: manual balance adjustment with a reason. */
export const adjustLoyaltyPoints = (
  userId: string,
  points: number,
  reason: string
): Promise<RpcResult & { new_balance?: number }> =>
  callLoyaltyRpc('adjust_loyalty_points', {
    p_user_id: userId,
    p_points: points,
    p_reason: reason
  });

export interface AdminLoyaltyOverview {
  customers: Array<{
    id: string;
    name: string | null;
    phone: string | null;
    loyalty_points: number;
    referral_code: string | null;
    referred_code: string | null;
  }>;
  transactions: LoyaltyTransaction[];
  unavailable?: boolean;
  error?: string;
}

/** Admin: all balances + recent ledger entries. */
export async function fetchAdminLoyaltyOverview(): Promise<AdminLoyaltyOverview> {
  if (!isSupabaseConfigured()) {
    return { customers: [], transactions: [], unavailable: true, error: 'Supabase is not configured yet.' };
  }
  try {
    const [{ data: customers, error: customersError }, { data: txns, error: txnError }] =
      await Promise.all([
        supabase
          .from('customer_profiles')
          .select('id, name, phone, loyalty_points, referral_code, referred_code')
          .order('loyalty_points', { ascending: false })
          .limit(500),
        supabase
          .from('loyalty_transactions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100)
      ]);
    const error = customersError ?? txnError;
    if (error) {
      warn('fetchAdminLoyaltyOverview', error.message);
      return {
        customers: [],
        transactions: [],
        unavailable: isMissingTableError(error),
        error: error.message
      };
    }
    return { customers: customers ?? [], transactions: txns ?? [] };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('fetchAdminLoyaltyOverview', message);
    return { customers: [], transactions: [], error: message };
  }
}

export const loyaltyReasonLabel = (reason: string): string => {
  switch (reason) {
    case 'order_earn':
      return 'Earned on order';
    case 'points_redeemed':
      return 'Redeemed on order';
    case 'points_refund':
      return 'Points returned (order cancelled)';
    case 'referral_bonus_referee':
      return 'Referral bonus (first order)';
    case 'referral_bonus_referrer':
      return 'Referral bonus (friend ordered)';
    case 'manual_adjustment':
      return 'Adjustment by shop';
    default:
      return reason.replace(/_/g, ' ');
  }
};
