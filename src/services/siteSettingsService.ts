import { supabase, isSupabaseConfigured, isMissingTableError } from '../lib/supabase';
import type { DeliverySettings, OfferBannerSettings } from '../types';
import type { Json } from '../types/database.types';

/**
 * Site settings (site_settings key/value table), currently just the
 * admin-editable offers banner shown under the navbar on the home page.
 * Table + RLS are created by
 * supabase/migrations/20261204030000_top_bundle.sql: anyone may read,
 * only admins (public.is_admin()) may write.
 *
 * Everything fails soft: before the migration runs the banner simply stays
 * hidden and the admin page shows a "run the migration" note. There is no
 * default/invented offer — the banner appears only when the owner saves
 * text and enables it.
 */

export const OFFERS_BANNER_KEY = 'offers_banner';

const warn = (where: string, message: string) =>
  console.warn(`[site-settings] ${where}: ${message}`);

export interface OfferBannerResult {
  /** Null when no banner has been saved yet (or it could not be loaded). */
  settings: OfferBannerSettings | null;
  /** True when the site_settings table does not exist yet. */
  tableMissing?: boolean;
  error?: string;
}

function parseOfferBanner(value: Json | null | undefined): OfferBannerSettings | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, Json | undefined>;
  return {
    text: typeof v.text === 'string' ? v.text : '',
    link: typeof v.link === 'string' ? v.link : '',
    enabled: v.enabled === true
  };
}

export async function fetchOfferBanner(): Promise<OfferBannerResult> {
  if (!isSupabaseConfigured()) return { settings: null, error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', OFFERS_BANNER_KEY)
      .maybeSingle();
    if (error) {
      warn('fetchOfferBanner', error.message);
      return { settings: null, tableMissing: isMissingTableError(error), error: error.message };
    }
    return { settings: parseOfferBanner(data?.value) };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('fetchOfferBanner', message);
    return { settings: null, error: message };
  }
}

export async function saveOfferBanner(
  settings: OfferBannerSettings
): Promise<{ success: boolean; tableMissing?: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { success: false, error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .upsert(
        {
          key: OFFERS_BANNER_KEY,
          value: {
            text: settings.text.trim(),
            link: settings.link.trim(),
            enabled: settings.enabled
          } as unknown as Json,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'key' }
      )
      .select('key');
    if (error) {
      warn('saveOfferBanner', error.message);
      return { success: false, tableMissing: isMissingTableError(error), error: error.message };
    }
    if (!data || data.length === 0) {
      // RLS silently filters writes the user is not allowed to make.
      return {
        success: false,
        error:
          'Banner was not saved. Check that your account is an admin and the top-bundle migration has been run.'
      };
    }
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('saveOfferBanner', message);
    return { success: false, error: message };
  }
}

/** Only http(s) links and same-site paths are rendered as banner links. */
export const isSafeBannerLink = (link: string): boolean =>
  /^https?:\/\//i.test(link.trim()) || link.trim().startsWith('/');

export const DELIVERY_CHARGE_KEY = 'delivery_charge';
export const FREE_DELIVERY_ABOVE_KEY = 'free_delivery_above';
export const INSTAGRAM_URL_KEY = 'instagram_url';

/** Generic single-key read. Value may be a number, string, or object. */
export async function fetchSiteSetting(
  key: string
): Promise<{ value: Json | null; tableMissing?: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { value: null, error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error) {
      warn('fetchSiteSetting', error.message);
      return { value: null, tableMissing: isMissingTableError(error), error: error.message };
    }
    return { value: data?.value ?? null };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('fetchSiteSetting', message);
    return { value: null, error: message };
  }
}

export async function saveSiteSetting(
  key: string,
  value: Json
): Promise<{ success: boolean; tableMissing?: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { success: false, error: 'Supabase is not configured yet.' };
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .upsert(
        { key, value, updated_at: new Date().toISOString() },
        { onConflict: 'key' }
      )
      .select('key');
    if (error) {
      warn('saveSiteSetting', error.message);
      return { success: false, tableMissing: isMissingTableError(error), error: error.message };
    }
    if (!data || data.length === 0) {
      return {
        success: false,
        error:
          'Setting was not saved. Check that your account is an admin and the top-bundle migration has been run.'
      };
    }
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('saveSiteSetting', message);
    return { success: false, error: message };
  }
}

const asNonNegativeNumber = (value: Json | null): number => {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * Delivery pricing. Defaults are 0/0 (no delivery charge, no threshold)
 * until the owner sets values in Admin → Settings — nothing is invented.
 */
export async function fetchDeliverySettings(): Promise<{
  settings: DeliverySettings;
  tableMissing?: boolean;
  error?: string;
}> {
  const [charge, freeAbove] = await Promise.all([
    fetchSiteSetting(DELIVERY_CHARGE_KEY),
    fetchSiteSetting(FREE_DELIVERY_ABOVE_KEY)
  ]);
  return {
    settings: {
      deliveryCharge: asNonNegativeNumber(charge.value),
      freeDeliveryAbove: asNonNegativeNumber(freeAbove.value)
    },
    tableMissing: charge.tableMissing || freeAbove.tableMissing,
    error: charge.error ?? freeAbove.error
  };
}

export async function saveDeliverySettings(
  settings: DeliverySettings
): Promise<{ success: boolean; tableMissing?: boolean; error?: string }> {
  const charge = await saveSiteSetting(
    DELIVERY_CHARGE_KEY,
    Math.max(0, settings.deliveryCharge || 0)
  );
  if (!charge.success) return charge;
  return saveSiteSetting(FREE_DELIVERY_ABOVE_KEY, Math.max(0, settings.freeDeliveryAbove || 0));
}

/**
 * Delivery fee for an order: only for delivery fulfilment, free at/above
 * the owner's threshold (when set). Pickup is always free.
 */
export const computeDeliveryCharge = (
  settings: DeliverySettings,
  fulfilmentType: 'pickup' | 'delivery',
  itemsSubtotalAfterDiscount: number
): number => {
  if (fulfilmentType !== 'delivery' || settings.deliveryCharge <= 0) return 0;
  if (settings.freeDeliveryAbove > 0 && itemsSubtotalAfterDiscount >= settings.freeDeliveryAbove) {
    return 0;
  }
  return settings.deliveryCharge;
};

/** Instagram profile URL set by the owner; null when unset (link hidden). */
export async function fetchInstagramUrl(): Promise<string | null> {
  const { value } = await fetchSiteSetting(INSTAGRAM_URL_KEY);
  if (typeof value !== 'string') return null;
  const url = value.trim();
  return /^https?:\/\/(www\.)?instagram\.com\//i.test(url) ? url : null;
}

export async function saveInstagramUrl(
  url: string
): Promise<{ success: boolean; tableMissing?: boolean; error?: string }> {
  return saveSiteSetting(INSTAGRAM_URL_KEY, url.trim());
}
