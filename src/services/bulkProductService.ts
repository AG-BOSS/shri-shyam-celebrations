import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { AvailabilityStatus } from '../types';

/**
 * Bulk price / availability / stock editing for the admin bulk editor
 * (/admin/bulk).
 *
 * The `stock_quantity` column arrives with a later migration that may not
 * have been run yet, so every read/write here degrades gracefully: reads
 * retry without the column and flag `stockColumnMissing`, and writes omit
 * (or, if the column disappears mid-save, retry without) `stock_quantity`
 * instead of failing the whole batch. Price and availability editing keeps
 * working either way.
 */

export type BulkAvailability = AvailabilityStatus;

export const BULK_AVAILABILITY_OPTIONS: BulkAvailability[] = [
  'In Stock',
  'Available on Order',
  'Out of Stock'
];

export interface BulkProduct {
  id: string;
  name: string;
  /** Null means Price on Request. */
  price: number | null;
  price_on_request: boolean;
  availability: BulkAvailability;
  in_stock: boolean;
  unit: string | null;
  /** Null means stock is not tracked for this product. */
  stock_quantity: number | null;
}

export interface FetchBulkProductsResult {
  products: BulkProduct[];
  /** True when the products table has no stock_quantity column yet. */
  stockColumnMissing: boolean;
  error?: string;
}

export interface BulkProductUpdate {
  id: string;
  /** Carried through only so per-row results can name the product. */
  name?: string;
  /** Null means Price on Request. */
  price: number | null;
  price_on_request: boolean;
  availability: BulkAvailability;
  /** Null means stock is not tracked. Ignored if the column is missing. */
  stock_quantity: number | null;
}

export interface BulkSaveRowResult {
  id: string;
  name?: string;
  success: boolean;
  error?: string;
}

export interface BulkSaveResult {
  results: BulkSaveRowResult[];
  successCount: number;
  failureCount: number;
  /**
   * True when stock_quantity could not be written because the column does
   * not exist yet (price/availability were still saved).
   */
  stockColumnMissing: boolean;
}

export interface SaveBulkProductsOptions {
  /**
   * Set false when a previous fetch reported `stockColumnMissing`, so the
   * column is left out of every update. Defaults to true; a missing-column
   * error during save still triggers a per-row retry without it.
   */
  includeStockQuantity?: boolean;
}

const BASE_COLUMNS = 'id, name, price, price_on_request, availability, in_stock, unit';
const PAGE_SIZE = 1000;
const SAVE_CHUNK_SIZE = 10;

type SupabaseErrorLike = { code?: string; message?: string } | null | undefined;

/** True when an error means the stock_quantity column does not exist yet. */
const isMissingStockColumnError = (error: SupabaseErrorLike): boolean => {
  if (!error) return false;
  // 42703 = undefined_column, PGRST204 = column not in schema cache.
  if (error.code === '42703' || error.code === 'PGRST204') return true;
  return /stock_quantity/i.test(error.message ?? '');
};

const normalizeAvailability = (value: unknown, inStock: boolean): BulkAvailability => {
  if (
    value === 'In Stock' ||
    value === 'Available on Order' ||
    value === 'Out of Stock'
  ) {
    return value;
  }
  return inStock ? 'In Stock' : 'Available on Order';
};

const toBulkProduct = (row: Record<string, unknown>): BulkProduct => {
  const rawPrice =
    row.price === null || row.price === undefined ? null : Number(row.price);
  // A missing/non-positive price is Price on Request everywhere in the shop.
  const price = rawPrice !== null && Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : null;
  const inStock = Boolean(row.in_stock);
  const rawStock =
    row.stock_quantity === null || row.stock_quantity === undefined
      ? null
      : Number(row.stock_quantity);

  return {
    id: String(row.id),
    name: typeof row.name === 'string' ? row.name : '',
    price,
    price_on_request: Boolean(row.price_on_request) || price === null,
    availability: normalizeAvailability(row.availability, inStock),
    in_stock: inStock,
    unit: typeof row.unit === 'string' && row.unit.trim() ? row.unit : null,
    stock_quantity:
      rawStock !== null && Number.isFinite(rawStock) ? Math.trunc(rawStock) : null
  };
};

/**
 * Fetches every product for bulk editing, ordered by name.
 * Tries selecting stock_quantity first; on error retries without it and
 * reports `stockColumnMissing` so the UI can disable stock editing.
 */
export const fetchBulkProducts = async (): Promise<FetchBulkProductsResult> => {
  if (!isSupabaseConfigured()) {
    return {
      products: [],
      stockColumnMissing: false,
      error: 'Supabase is not configured, so products cannot be loaded for bulk editing.'
    };
  }

  const fetchAll = async (
    columns: string
  ): Promise<{ rows: Record<string, unknown>[]; error?: SupabaseErrorLike }> => {
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      // Cast: stock_quantity is not in the generated Database types yet.
      const { data, error } = await (supabase.from('products') as any)
        .select(columns)
        .order('name', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);
      if (error) return { rows: [], error };
      const page = (data ?? []) as Record<string, unknown>[];
      rows.push(...page);
      if (page.length < PAGE_SIZE) return { rows };
    }
  };

  try {
    const withStock = await fetchAll(`${BASE_COLUMNS}, stock_quantity`);
    if (!withStock.error) {
      return {
        products: withStock.rows.map(toBulkProduct),
        stockColumnMissing: false
      };
    }

    // Degrade: the stock_quantity migration may not have been run yet.
    const withoutStock = await fetchAll(BASE_COLUMNS);
    if (!withoutStock.error) {
      return {
        products: withoutStock.rows.map(toBulkProduct),
        stockColumnMissing: true
      };
    }

    const error = withoutStock.error;
    return {
      products: [],
      stockColumnMissing: isMissingStockColumnError(withStock.error),
      error: error?.message || 'Failed to load products.'
    };
  } catch (err) {
    return {
      products: [],
      stockColumnMissing: false,
      error: err instanceof Error ? err.message : 'Failed to load products.'
    };
  }
};

const validateUpdate = (row: BulkProductUpdate): string | null => {
  if (!row.id) return 'Missing product id.';
  if (
    row.price !== null &&
    (!Number.isFinite(row.price) || row.price <= 0)
  ) {
    return 'Price must be greater than 0, or empty for Price on Request.';
  }
  if (!BULK_AVAILABILITY_OPTIONS.includes(row.availability)) {
    return `Invalid availability "${String(row.availability)}".`;
  }
  if (
    row.stock_quantity !== null &&
    (!Number.isInteger(row.stock_quantity) || row.stock_quantity < 0)
  ) {
    return 'Stock quantity must be a whole number of 0 or more, or empty if untracked.';
  }
  return null;
};

/**
 * Saves the changed rows, one update per product, in small parallel chunks.
 * `in_stock` is derived from availability ('In Stock' only). Returns a
 * per-row success/error list so the UI can keep failed rows dirty.
 */
export const saveBulkProducts = async (
  rows: BulkProductUpdate[],
  options: SaveBulkProductsOptions = {}
): Promise<BulkSaveResult> => {
  const includeStockQuantity = options.includeStockQuantity !== false;
  let stockColumnMissing = !includeStockQuantity;

  const saveRow = async (row: BulkProductUpdate): Promise<BulkSaveRowResult> => {
    const base: BulkSaveRowResult = { id: row.id, name: row.name, success: false };

    const validationError = validateUpdate(row);
    if (validationError) return { ...base, error: validationError };

    if (!isSupabaseConfigured()) {
      return { ...base, error: 'Supabase is not configured.' };
    }

    const payload: Record<string, unknown> = {
      price: row.price,
      price_on_request: row.price_on_request,
      availability: row.availability,
      in_stock: row.availability === 'In Stock',
      updated_at: new Date().toISOString()
    };
    if (includeStockQuantity) {
      payload.stock_quantity = row.stock_quantity;
    }

    const attempt = async (
      body: Record<string, unknown>
    ): Promise<{ error?: SupabaseErrorLike; updated: number }> => {
      // Cast: stock_quantity is not in the generated Database types yet.
      const { data, error } = await (supabase.from('products') as any)
        .update(body)
        .eq('id', row.id)
        .select('id');
      return { error, updated: Array.isArray(data) ? data.length : 0 };
    };

    try {
      let result = await attempt(payload);

      if (result.error && includeStockQuantity && isMissingStockColumnError(result.error)) {
        // Column vanished / migration not run: save the rest of the row.
        stockColumnMissing = true;
        const { stock_quantity: _omitted, ...withoutStock } = payload;
        result = await attempt(withoutStock);
      }

      if (result.error) {
        return { ...base, error: result.error.message || 'Update failed.' };
      }
      if (result.updated === 0) {
        return {
          ...base,
          error: 'No row was updated (product not found or permission denied).'
        };
      }
      return { ...base, success: true };
    } catch (err) {
      return {
        ...base,
        error: err instanceof Error ? err.message : 'Update failed.'
      };
    }
  };

  const results: BulkSaveRowResult[] = [];
  for (let i = 0; i < rows.length; i += SAVE_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + SAVE_CHUNK_SIZE);
    results.push(...(await Promise.all(chunk.map(saveRow))));
  }

  const successCount = results.filter((r) => r.success).length;
  return {
    results,
    successCount,
    failureCount: results.length - successCount,
    stockColumnMissing
  };
};
