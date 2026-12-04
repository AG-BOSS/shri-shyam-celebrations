import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { CartItem, CustomerOrder, CustomerProfile, Product } from '../types';
import type { Json } from '../types/database.types';

/**
 * Customer account data access (profile, saved cart, order history).
 * Every function fails soft: if the customer tables have not been created yet
 * (migration not run) or the network is down, callers get null/false and the
 * shop keeps working with the local cart.
 */

const warn = (where: string, message: string) =>
  console.warn(`[customer] ${where}: ${message}`);

export async function fetchCustomerProfile(userId: string): Promise<CustomerProfile | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase
    .from('customer_profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    warn('fetchCustomerProfile', error.message);
    return null;
  }
  return data;
}

export async function upsertCustomerProfile(
  userId: string,
  fields: { name?: string | null; phone?: string | null; address?: string | null }
): Promise<{ profile: CustomerProfile | null; error?: string }> {
  if (!isSupabaseConfigured()) return { profile: null, error: 'Accounts are not set up yet.' };
  const { data, error } = await supabase
    .from('customer_profiles')
    .upsert({ id: userId, ...fields }, { onConflict: 'id' })
    .select('*')
    .single();
  if (error) {
    warn('upsertCustomerProfile', error.message);
    return { profile: null, error: error.message };
  }
  return { profile: data };
}

function snapshotToProduct(snapshot: Json, productId: string): Product | null {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
  const p = snapshot as Record<string, Json | undefined>;
  if (typeof p.name !== 'string' || !p.name) return null;
  const str = (v: Json | undefined, fallback: string) =>
    typeof v === 'string' && v ? v : fallback;
  return {
    id: productId,
    name: p.name,
    mainCategory: str(p.mainCategory, 'Birthday & Party Items') as Product['mainCategory'],
    subCategory: str(p.subCategory, ''),
    price: str(p.price, 'Price on Request'),
    numericPrice: typeof p.numericPrice === 'number' ? p.numericPrice : 0,
    unit: str(p.unit, '1 Piece'),
    availability: str(p.availability, 'In Stock') as Product['availability'],
    inStock: typeof p.inStock === 'boolean' ? p.inStock : true,
    description: str(p.description, ''),
    features: Array.isArray(p.features)
      ? p.features.filter((f): f is string => typeof f === 'string')
      : [],
    image: str(p.image, ''),
    isBestSeller: p.isBestSeller === true,
    isFeatured: p.isFeatured === true,
    isNew: p.isNew === true
  };
}

/** Returns null when the saved cart could not be loaded (tables missing/offline). */
export async function fetchSavedCart(userId: string): Promise<CartItem[] | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase
    .from('customer_cart_items')
    .select('product_id, product_snapshot, quantity')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (error) {
    warn('fetchSavedCart', error.message);
    return null;
  }
  const items: CartItem[] = [];
  for (const row of data ?? []) {
    const product = snapshotToProduct(row.product_snapshot, row.product_id);
    if (product && row.quantity > 0) items.push({ product, quantity: row.quantity });
  }
  return items;
}

/** Makes the database cart match `items` exactly (upsert present, delete removed). */
export async function syncSavedCart(userId: string, items: CartItem[]): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    if (items.length > 0) {
      const { error } = await supabase.from('customer_cart_items').upsert(
        items.map((item) => ({
          user_id: userId,
          product_id: item.product.id,
          product_snapshot: item.product as unknown as Json,
          quantity: item.quantity
        })),
        { onConflict: 'user_id,product_id' }
      );
      if (error) {
        warn('syncSavedCart upsert', error.message);
        return false;
      }
    }
    const { data: existing, error: fetchError } = await supabase
      .from('customer_cart_items')
      .select('product_id')
      .eq('user_id', userId);
    if (fetchError) {
      warn('syncSavedCart fetch', fetchError.message);
      return false;
    }
    const keep = new Set(items.map((i) => i.product.id));
    const removed = (existing ?? []).map((r) => r.product_id).filter((id) => !keep.has(id));
    if (removed.length > 0) {
      const { error } = await supabase
        .from('customer_cart_items')
        .delete()
        .eq('user_id', userId)
        .in('product_id', removed);
      if (error) {
        warn('syncSavedCart delete', error.message);
        return false;
      }
    }
    return true;
  } catch (err) {
    warn('syncSavedCart', err instanceof Error ? err.message : 'unknown error');
    return false;
  }
}

/** Saves a WhatsApp enquiry as an order so it appears in the customer's history. */
export async function saveCustomerOrder(
  userId: string,
  items: CartItem[],
  totalKnownValue: number | null
): Promise<boolean> {
  if (!isSupabaseConfigured() || items.length === 0) return false;
  try {
    const { data: order, error } = await supabase
      .from('customer_orders')
      .insert({ user_id: userId, status: 'enquiry', total_known_value: totalKnownValue })
      .select('id')
      .single();
    if (error || !order) {
      warn('saveCustomerOrder', error?.message ?? 'no order returned');
      return false;
    }
    const { error: itemsError } = await supabase.from('customer_order_items').insert(
      items.map((item) => {
        const hasPrice =
          item.product.numericPrice > 0 && item.product.price !== 'Price on Request';
        return {
          order_id: order.id,
          product_id: item.product.id,
          product_name: item.product.name,
          quantity: item.quantity,
          unit: item.product.unit || null,
          price: hasPrice ? item.product.numericPrice : null,
          image_url: item.product.image || null
        };
      })
    );
    if (itemsError) {
      warn('saveCustomerOrder items', itemsError.message);
      return false;
    }
    return true;
  } catch (err) {
    warn('saveCustomerOrder', err instanceof Error ? err.message : 'unknown error');
    return false;
  }
}

export async function fetchCustomerOrders(userId: string): Promise<CustomerOrder[]> {
  if (!isSupabaseConfigured()) return [];
  const { data: orders, error } = await supabase
    .from('customer_orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) {
    warn('fetchCustomerOrders', error.message);
    return [];
  }
  if (!orders || orders.length === 0) return [];
  const { data: orderItems, error: itemsError } = await supabase
    .from('customer_order_items')
    .select('*')
    .in(
      'order_id',
      orders.map((o) => o.id)
    );
  if (itemsError) warn('fetchCustomerOrders items', itemsError.message);
  return orders.map((order) => ({
    id: order.id,
    user_id: order.user_id,
    status: order.status,
    total_known_value: order.total_known_value,
    created_at: order.created_at,
    items: (orderItems ?? []).filter((i) => i.order_id === order.id)
  }));
}
