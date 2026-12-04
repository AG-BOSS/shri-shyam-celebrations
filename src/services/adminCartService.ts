import { supabase, isSupabaseConfigured, isMissingTableError } from '../lib/supabase';

/**
 * Abandoned saved carts for the admin reminder page.
 *
 * A cart counts as abandoned when the customer's most recent
 * customer_cart_items update is more than 24 hours old. Items are grouped
 * by user and joined with customer_profiles for name/phone/consent.
 *
 * Consent handling: customer_profiles.marketing_consent is added by a
 * migration that may not have run yet (and is not in database.types.ts
 * yet, hence the cast below). We select with the column first; on error
 * we retry without it and flag consentColumnMissing. In that state every
 * cart's marketingConsent is false — consent is unknown, so the page
 * must show no reminder links until the migration runs.
 *
 * Relies on admin RLS (public.is_admin()) to read all cart items and
 * profiles; non-admins get empty results / errors, never other
 * customers' data. Fails soft with an error string instead of throwing.
 */

const warn = (where: string, message: string) =>
  console.warn(`[admin-carts] ${where}: ${message}`);

const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;

export interface AbandonedCartItem {
  productId: string;
  name: string;
  quantity: number;
  /** Unit price in rupees when the snapshot carries a known price. */
  price?: number;
}

export interface AbandonedCart {
  userId: string;
  name: string | null;
  phone: string | null;
  /** True only when marketing_consent is explicitly true in the DB. */
  marketingConsent: boolean;
  items: AbandonedCartItem[];
  totalQuantity: number;
  /** Sum of price × quantity for priced items; null when none are priced. */
  knownValue: number | null;
  /** ISO timestamp of the cart's most recent item update. */
  lastUpdated: string;
}

export interface AbandonedCartsResult {
  /** Abandoned carts, longest-waiting (oldest last update) first. */
  carts: AbandonedCart[];
  /**
   * True when the marketing_consent column could not be read and the
   * profile query had to be retried without it. Consent is then unknown
   * for everyone: show no reminder links and prompt to run the migration.
   */
  consentColumnMissing: boolean;
  tableMissing?: boolean;
  error?: string;
}

interface ProfileRow {
  id: string;
  name: string | null;
  phone: string | null;
  address: string | null;
  marketing_consent?: boolean | null;
}

type ProfileQueryResult = {
  data: ProfileRow[] | null;
  error: { code?: string; message: string } | null;
};

const NOT_CONFIGURED = 'Supabase is not configured yet.';

/** Parse a price-ish value (number, "499", "₹499 / piece") defensively. */
function parsePrice(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }
  if (typeof value === 'string') {
    if (/price on request/i.test(value)) return undefined;
    const match = value.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
    if (!match) return undefined;
    const parsed = Number(match[0]);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
}

/**
 * Extract display name + unit price from a product_snapshot jsonb value.
 * Snapshots are Product objects (name / numericPrice / price), but older
 * or hand-edited rows may differ, so every field is checked. In this
 * codebase numericPrice = 0 (or price = "Price on Request") means the
 * price is unknown.
 */
function parseSnapshot(
  snapshot: unknown,
  productId: string
): { name: string; price?: number } {
  let value: unknown = snapshot;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      value = null;
    }
  }
  const record =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const name =
    typeof record.name === 'string' && record.name.trim()
      ? record.name.trim()
      : productId
        ? `Product ${productId}`
        : 'Saved item';
  const priceString = typeof record.price === 'string' ? record.price : undefined;
  const price =
    priceString && /price on request/i.test(priceString)
      ? undefined
      : (parsePrice(record.numericPrice) ?? parsePrice(record.price));
  return price === undefined ? { name } : { name, price };
}

async function fetchProfiles(
  userIds: string[]
): Promise<{ profiles: ProfileRow[]; consentColumnMissing: boolean; error?: string; tableMissing?: boolean }> {
  // marketing_consent is not in the generated DB types yet, so the query
  // result is cast to the row shape we actually read.
  const withConsent = (await supabase
    .from('customer_profiles')
    .select('id, name, phone, address, marketing_consent')
    .in('id', userIds)) as unknown as ProfileQueryResult;
  if (!withConsent.error) {
    return { profiles: withConsent.data ?? [], consentColumnMissing: false };
  }
  warn('fetchAbandonedCarts profiles with consent', withConsent.error.message);

  // Degrade: retry without the new column. If this succeeds, consent is
  // simply unknown (column not migrated yet); if it also fails, surface
  // the real error instead of blaming the column.
  const withoutConsent = (await supabase
    .from('customer_profiles')
    .select('id, name, phone, address')
    .in('id', userIds)) as unknown as ProfileQueryResult;
  if (withoutConsent.error) {
    warn('fetchAbandonedCarts profiles', withoutConsent.error.message);
    return {
      profiles: [],
      consentColumnMissing: false,
      tableMissing: isMissingTableError(withoutConsent.error),
      error: withoutConsent.error.message
    };
  }
  return { profiles: withoutConsent.data ?? [], consentColumnMissing: true };
}

export async function fetchAbandonedCarts(): Promise<AbandonedCartsResult> {
  if (!isSupabaseConfigured()) {
    return { carts: [], consentColumnMissing: false, error: NOT_CONFIGURED };
  }
  try {
    const { data: rows, error } = await supabase
      .from('customer_cart_items')
      .select('user_id, product_id, product_snapshot, quantity, created_at, updated_at')
      .order('updated_at', { ascending: false })
      .limit(5000);
    if (error) {
      warn('fetchAbandonedCarts cart items', error.message);
      return {
        carts: [],
        consentColumnMissing: false,
        tableMissing: isMissingTableError(error),
        error: error.message
      };
    }

    // Group by user, tracking each cart's latest update.
    const byUser = new Map<
      string,
      { items: AbandonedCartItem[]; lastUpdated: string; lastUpdatedMs: number }
    >();
    for (const row of rows ?? []) {
      if (!row.user_id || !(row.quantity > 0)) continue;
      const updatedMs = Date.parse(row.updated_at ?? '');
      const createdMs = Date.parse(row.created_at ?? '');
      const rowMs = Number.isFinite(updatedMs) ? updatedMs : createdMs;
      if (!Number.isFinite(rowMs)) continue;
      const { name, price } = parseSnapshot(row.product_snapshot, row.product_id);
      const item: AbandonedCartItem = {
        productId: row.product_id,
        name,
        quantity: row.quantity,
        ...(price === undefined ? {} : { price })
      };
      const entry = byUser.get(row.user_id);
      if (!entry) {
        byUser.set(row.user_id, {
          items: [item],
          lastUpdated: Number.isFinite(updatedMs) ? row.updated_at : row.created_at,
          lastUpdatedMs: rowMs
        });
      } else {
        entry.items.push(item);
        if (rowMs > entry.lastUpdatedMs) {
          entry.lastUpdatedMs = rowMs;
          entry.lastUpdated = Number.isFinite(updatedMs) ? row.updated_at : row.created_at;
        }
      }
    }

    const cutoff = Date.now() - ABANDONED_AFTER_MS;
    const abandoned = [...byUser.entries()].filter(
      ([, entry]) => entry.lastUpdatedMs < cutoff
    );
    if (abandoned.length === 0) return { carts: [], consentColumnMissing: false };

    const profileResult = await fetchProfiles(abandoned.map(([userId]) => userId));
    if (profileResult.error) {
      return {
        carts: [],
        consentColumnMissing: false,
        tableMissing: profileResult.tableMissing,
        error: profileResult.error
      };
    }
    const profileById = new Map(profileResult.profiles.map((p) => [p.id, p]));

    const carts: AbandonedCart[] = abandoned
      .map(([userId, entry]) => {
        const profile = profileById.get(userId);
        const pricedItems = entry.items.filter((item) => item.price !== undefined);
        return {
          userId,
          name: profile?.name?.trim() || null,
          phone: profile?.phone?.trim() || null,
          // Unknown consent (column missing) stays false: never remind.
          marketingConsent:
            !profileResult.consentColumnMissing && profile?.marketing_consent === true,
          items: entry.items,
          totalQuantity: entry.items.reduce((sum, item) => sum + item.quantity, 0),
          knownValue:
            pricedItems.length === 0
              ? null
              : pricedItems.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0),
          lastUpdated: entry.lastUpdated
        };
      })
      // Longest-waiting carts first: they are the reminder queue.
      .sort((a, b) => Date.parse(a.lastUpdated) - Date.parse(b.lastUpdated));

    return { carts, consentColumnMissing: profileResult.consentColumnMissing };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('fetchAbandonedCarts', message);
    return { carts: [], consentColumnMissing: false, error: message };
  }
}
