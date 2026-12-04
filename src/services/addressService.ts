import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured, isMissingTableError } from '../lib/supabase';

/**
 * Saved delivery addresses (customer_addresses table, created by
 * supabase/migrations/20261204030000_top_bundle.sql).
 *
 * RLS is own-only: a logged-in customer can read/write only rows whose
 * user_id is their own. The Account page manages the list through
 * SavedAddresses; checkout prefills from fetchDefaultAddress.
 *
 * Everything fails soft before the migration runs: fetches return an empty
 * list flagged tableMissing, and mutations return success: false with an
 * error string instead of throwing.
 */

// Type alias (not interface) so it satisfies Supabase's table-row constraint
// when used as the Row type in AddressDatabase below.
export type SavedAddress = {
  id: string;
  user_id: string;
  label: string;
  name: string;
  phone: string;
  address: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

export interface SavedAddressInput {
  label?: string;
  name: string;
  phone: string;
  address: string;
  is_default?: boolean;
}

export interface AddressesResult {
  addresses: SavedAddress[];
  tableMissing?: boolean;
  error?: string;
}

export interface AddressMutationResult {
  success: boolean;
  address?: SavedAddress;
  tableMissing?: boolean;
  error?: string;
}

// customer_addresses is not in the generated Database types yet (migration
// pending), so type just this table locally and view the shared client
// through it. This keeps every query below fully typed without editing
// src/types/database.types.ts.
interface AddressDatabase {
  public: {
    Tables: {
      customer_addresses: {
        Row: SavedAddress;
        Insert: {
          id?: string;
          user_id: string;
          label?: string;
          name: string;
          phone: string;
          address: string;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          label?: string;
          name?: string;
          phone?: string;
          address?: string;
          is_default?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

const db = supabase as unknown as SupabaseClient<AddressDatabase>;

const warn = (where: string, message: string) => console.warn(`[addresses] ${where}: ${message}`);

const NOT_CONFIGURED = 'Saved addresses are not set up yet. Please try again later.';
const NOT_SWITCHED_ON =
  'Saved addresses are not switched on yet. Please try again later.';

const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : 'unknown error';

/** Trim and validate form input; returns an error string or the clean fields. */
const cleanInput = (
  input: SavedAddressInput
): { fields: { label: string; name: string; phone: string; address: string } } | { error: string } => {
  const name = input.name?.trim() ?? '';
  const phone = input.phone?.trim() ?? '';
  const address = input.address?.trim() ?? '';
  if (!name) return { error: 'Please enter the name for this address.' };
  if (!phone) return { error: 'Please enter a phone number for this address.' };
  if (!address) return { error: 'Please enter the address.' };
  return {
    fields: {
      label: input.label?.trim() || 'Home',
      name,
      phone,
      address
    }
  };
};

/**
 * Clear is_default on the user's addresses (optionally sparing one row).
 * Returns the failure on error, null on success. A single UPDATE is
 * atomic, so a failure here leaves the previous default untouched.
 */
async function unsetDefaults(
  userId: string,
  exceptId?: string
): Promise<{ error: string; tableMissing?: boolean } | null> {
  let query = db
    .from('customer_addresses')
    .update({ is_default: false })
    .eq('user_id', userId)
    .eq('is_default', true);
  if (exceptId) query = query.neq('id', exceptId);
  const { error } = await query.select('id');
  if (error) {
    warn('unsetDefaults', error.message);
    return {
      error: isMissingTableError(error) ? NOT_SWITCHED_ON : error.message,
      tableMissing: isMissingTableError(error)
    };
  }
  return null;
}

/** The user's saved addresses, default first, then oldest first. */
export async function fetchAddresses(userId: string): Promise<AddressesResult> {
  if (!isSupabaseConfigured()) return { addresses: [], error: NOT_CONFIGURED };
  try {
    const { data, error } = await db
      .from('customer_addresses')
      .select('*')
      .eq('user_id', userId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: true });
    if (error) {
      warn('fetchAddresses', error.message);
      return { addresses: [], tableMissing: isMissingTableError(error), error: error.message };
    }
    return { addresses: data ?? [] };
  } catch (err) {
    const message = errorMessage(err);
    warn('fetchAddresses', message);
    return { addresses: [], error: message };
  }
}

/**
 * Address to prefill at checkout: the one marked default, or — if none is
 * marked — the earliest saved address, so a single saved address still
 * prefills. Null when the user has saved none (or on any failure).
 */
export async function fetchDefaultAddress(userId: string): Promise<SavedAddress | null> {
  const { addresses } = await fetchAddresses(userId);
  return addresses[0] ?? null;
}

export async function createAddress(
  userId: string,
  input: SavedAddressInput
): Promise<AddressMutationResult> {
  if (!isSupabaseConfigured()) return { success: false, error: NOT_CONFIGURED };
  const cleaned = cleanInput(input);
  if ('error' in cleaned) return { success: false, error: cleaned.error };
  const makeDefault = input.is_default === true;
  try {
    // Clear the old default first so there is never more than one.
    if (makeDefault) {
      const unsetError = await unsetDefaults(userId);
      if (unsetError) return { success: false, ...unsetError };
    }
    const { data, error } = await db
      .from('customer_addresses')
      .insert({ user_id: userId, ...cleaned.fields, is_default: makeDefault })
      .select('*');
    if (error) {
      warn('createAddress', error.message);
      const base = isMissingTableError(error) ? NOT_SWITCHED_ON : error.message;
      return {
        success: false,
        tableMissing: isMissingTableError(error),
        // Honest partial failure: the previous default is already cleared.
        error: makeDefault
          ? `Your previous default address was cleared, but the new address could not be saved: ${base} Please set a default address again.`
          : base
      };
    }
    if (!data || data.length === 0) {
      return {
        success: false,
        error: makeDefault
          ? 'Your previous default address was cleared, but the new address was not saved. Please set a default address again.'
          : 'The address was not saved. Please try again.'
      };
    }
    return { success: true, address: data[0] };
  } catch (err) {
    const message = errorMessage(err);
    warn('createAddress', message);
    return {
      success: false,
      error: makeDefault
        ? `Your previous default address may have been cleared, but the new address could not be saved: ${message} Please check your saved addresses.`
        : message
    };
  }
}

export async function updateAddress(
  id: string,
  input: SavedAddressInput
): Promise<AddressMutationResult> {
  if (!isSupabaseConfigured()) return { success: false, error: NOT_CONFIGURED };
  const cleaned = cleanInput(input);
  if ('error' in cleaned) return { success: false, error: cleaned.error };
  const makeDefault = input.is_default === true;
  let clearedOthers = false;
  try {
    if (makeDefault) {
      // Need the owner to clear their other defaults (RLS keeps this own-only).
      const { data: existing, error: fetchError } = await db
        .from('customer_addresses')
        .select('user_id')
        .eq('id', id);
      if (fetchError) {
        warn('updateAddress', fetchError.message);
        return {
          success: false,
          tableMissing: isMissingTableError(fetchError),
          error: isMissingTableError(fetchError) ? NOT_SWITCHED_ON : fetchError.message
        };
      }
      if (!existing || existing.length === 0) {
        return { success: false, error: 'This address could not be found. It may have been deleted.' };
      }
      const unsetError = await unsetDefaults(existing[0].user_id, id);
      if (unsetError) return { success: false, ...unsetError };
      clearedOthers = true;
    }
    const { data, error } = await db
      .from('customer_addresses')
      .update({
        ...cleaned.fields,
        // Leave is_default untouched unless the caller specified it.
        ...(input.is_default === undefined ? {} : { is_default: makeDefault })
      })
      .eq('id', id)
      .select('*');
    if (error) {
      warn('updateAddress', error.message);
      const base = isMissingTableError(error) ? NOT_SWITCHED_ON : error.message;
      return {
        success: false,
        tableMissing: isMissingTableError(error),
        error: clearedOthers
          ? `Your previous default address was cleared, but this address could not be updated: ${base} Please set a default address again.`
          : base
      };
    }
    if (!data || data.length === 0) {
      return {
        success: false,
        error: clearedOthers
          ? 'Your previous default address was cleared, but this address was not updated. It may have been deleted — please set a default address again.'
          : 'This address was not updated. It may have been deleted.'
      };
    }
    return { success: true, address: data[0] };
  } catch (err) {
    const message = errorMessage(err);
    warn('updateAddress', message);
    return {
      success: false,
      error: clearedOthers
        ? `Your previous default address was cleared, but this address could not be updated: ${message} Please set a default address again.`
        : message
    };
  }
}

export async function deleteAddress(id: string): Promise<AddressMutationResult> {
  if (!isSupabaseConfigured()) return { success: false, error: NOT_CONFIGURED };
  try {
    const { data, error } = await db
      .from('customer_addresses')
      .delete()
      .eq('id', id)
      .select('id');
    if (error) {
      warn('deleteAddress', error.message);
      return {
        success: false,
        tableMissing: isMissingTableError(error),
        error: isMissingTableError(error) ? NOT_SWITCHED_ON : error.message
      };
    }
    if (!data || data.length === 0) {
      return {
        success: false,
        error: 'This address was not deleted. It may have already been removed.'
      };
    }
    return { success: true };
  } catch (err) {
    const message = errorMessage(err);
    warn('deleteAddress', message);
    return { success: false, error: message };
  }
}

/**
 * Make one address the default: clear the user's other defaults first, then
 * set this one. If the second step fails, the error says plainly that the
 * previous default was cleared and no default is set now.
 */
export async function setDefaultAddress(
  userId: string,
  id: string
): Promise<AddressMutationResult> {
  if (!isSupabaseConfigured()) return { success: false, error: NOT_CONFIGURED };
  try {
    const unsetError = await unsetDefaults(userId, id);
    if (unsetError) return { success: false, ...unsetError };

    const { data, error } = await db
      .from('customer_addresses')
      .update({ is_default: true })
      .eq('id', id)
      .eq('user_id', userId)
      .select('*');
    if (error) {
      warn('setDefaultAddress', error.message);
      const base = isMissingTableError(error) ? NOT_SWITCHED_ON : error.message;
      return {
        success: false,
        tableMissing: isMissingTableError(error),
        error: `Your previous default address was cleared, but the new default could not be set: ${base} Please try setting a default again.`
      };
    }
    if (!data || data.length === 0) {
      return {
        success: false,
        error:
          'Your previous default address was cleared, but this address could not be found, so no default is set now. Please set a default address again.'
      };
    }
    return { success: true, address: data[0] };
  } catch (err) {
    const message = errorMessage(err);
    warn('setDefaultAddress', message);
    return {
      success: false,
      error: `Your previous default address may have been cleared, but the new default could not be set: ${message} Please check your saved addresses.`
    };
  }
}
