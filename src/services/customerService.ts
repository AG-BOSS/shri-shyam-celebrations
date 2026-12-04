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

async function insertCustomerOrder(
  userId: string,
  items: CartItem[],
  totalKnownValue: number | null,
  status: string,
  paymentFields?: { payment_method: string; payment_status: string }
): Promise<string | null> {
  if (!isSupabaseConfigured() || items.length === 0) return null;
  try {
    let { data: order, error } = await supabase
      .from('customer_orders')
      .insert({
        user_id: userId,
        status,
        total_known_value: totalKnownValue,
        ...(paymentFields ?? {})
      })
      .select('id')
      .single();
    if ((error || !order) && paymentFields) {
      // Payment columns may not exist yet (UPI migration not run) — retry
      // without them so the order itself is still recorded.
      warn('insertCustomerOrder payment fields', error?.message ?? 'no order returned');
      ({ data: order, error } = await supabase
        .from('customer_orders')
        .insert({ user_id: userId, status, total_known_value: totalKnownValue })
        .select('id')
        .single());
    }
    if (error || !order) {
      warn('insertCustomerOrder', error?.message ?? 'no order returned');
      return null;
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
      warn('insertCustomerOrder items', itemsError.message);
      return null;
    }
    return order.id;
  } catch (err) {
    warn('insertCustomerOrder', err instanceof Error ? err.message : 'unknown error');
    return null;
  }
}

/** Saves a WhatsApp enquiry as an order so it appears in the customer's history. */
export async function saveCustomerOrder(
  userId: string,
  items: CartItem[],
  totalKnownValue: number | null
): Promise<boolean> {
  return (await insertCustomerOrder(userId, items, totalKnownValue, 'enquiry')) !== null;
}

/**
 * Creates a payment-pending order before opening the customer's UPI app.
 * Returns the order id (used as the payment reference), or null on failure.
 */
export async function createUpiPaymentOrder(
  userId: string,
  items: CartItem[],
  totalAmount: number
): Promise<string | null> {
  return insertCustomerOrder(userId, items, totalAmount, 'payment_pending', {
    payment_method: 'upi',
    payment_status: 'pending'
  });
}

/**
 * Customer says they paid via UPI. This only marks the order as
 * 'paid_unverified' — UPI deep links cannot confirm payment, so the shop
 * owner must verify it in their GPay/PhonePe app before confirming.
 */
export async function markOrderPaidUnverified(
  userId: string,
  orderId: string,
  utr: string,
  method: string
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { error } = await supabase
    .from('customer_orders')
    .update({
      payment_status: 'paid_unverified',
      payment_reference: utr.trim() || null,
      payment_method: method
    })
    .eq('id', orderId)
    .eq('user_id', userId);
  if (error) {
    warn('markOrderPaidUnverified', error.message);
    return false;
  }
  return true;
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
    payment_method: order.payment_method ?? null,
    payment_reference: order.payment_reference ?? null,
    payment_status: order.payment_status ?? null,
    created_at: order.created_at,
    items: (orderItems ?? []).filter((i) => i.order_id === order.id)
  }));
}
