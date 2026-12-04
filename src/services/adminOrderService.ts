import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { CustomerOrder, CustomerOrderItem } from '../types';

/**
 * Admin order management data access (orders list, status/payment updates,
 * dashboard stats). Relies on the admin RLS policies re-asserted in
 * supabase/migrations/20261204020000_fix_all_gaps.sql: admins (public.is_admin())
 * can read all orders/items/profiles and update orders. Non-admins get empty
 * results / errors from RLS, never other customers' data.
 *
 * Every function fails soft with an error string instead of throwing, so the
 * admin pages keep rendering if the migration has not been run yet.
 */

const warn = (where: string, message: string) =>
  console.warn(`[admin-orders] ${where}: ${message}`);

export type OrderStatus =
  | 'enquiry'
  | 'payment_pending'
  | 'confirmed'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'paid_unverified' | 'verified' | 'rejected';

export interface AdminOrderProfile {
  name: string | null;
  phone: string | null;
  address: string | null;
}

/** A customer order plus its items and the customer's profile (if any). */
export interface AdminOrder extends CustomerOrder {
  items: CustomerOrderItem[];
  profile: AdminOrderProfile | null;
}

export interface AdminOrdersResult {
  orders: AdminOrder[];
  error?: string;
}

export interface OrderUpdateResult {
  success: boolean;
  error?: string;
}

export interface OrderStats {
  totalOrders: number;
  /** Orders where the customer says they paid via UPI and the owner still
   *  has to verify it (payment_status = 'paid_unverified'). */
  pendingVerification: number;
  /**
   * Sum of total_known_value for orders that count as real revenue:
   * payment_status = 'verified' OR status in ('confirmed', 'delivered').
   * Enquiries and unverified/cancelled orders are excluded, as are orders
   * whose total is unknown (Price on Request items only).
   */
  revenue: number;
  error?: string;
}

const NOT_CONFIGURED = 'Supabase is not configured yet.';

export async function fetchAdminOrders(): Promise<AdminOrdersResult> {
  if (!isSupabaseConfigured()) return { orders: [], error: NOT_CONFIGURED };
  try {
    const { data: orders, error } = await supabase
      .from('customer_orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) {
      warn('fetchAdminOrders', error.message);
      return { orders: [], error: error.message };
    }
    if (!orders || orders.length === 0) return { orders: [] };

    const orderIds = orders.map((o) => o.id);
    const userIds = [...new Set(orders.map((o) => o.user_id))];

    const [{ data: orderItems, error: itemsError }, { data: profiles, error: profilesError }] =
      await Promise.all([
        supabase.from('customer_order_items').select('*').in('order_id', orderIds),
        supabase.from('customer_profiles').select('id, name, phone, address').in('id', userIds)
      ]);
    // Items/profiles are best-effort: still show the orders if either fails.
    if (itemsError) warn('fetchAdminOrders items', itemsError.message);
    if (profilesError) warn('fetchAdminOrders profiles', profilesError.message);

    const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
    return {
      orders: orders.map((order) => {
        const profile = profileById.get(order.user_id);
        return {
          id: order.id,
          user_id: order.user_id,
          status: order.status,
          total_known_value: order.total_known_value,
          payment_method: order.payment_method ?? null,
          payment_reference: order.payment_reference ?? null,
          payment_status: order.payment_status ?? null,
          customer_name: order.customer_name ?? null,
          customer_phone: order.customer_phone ?? null,
          fulfilment_type: order.fulfilment_type ?? null,
          delivery_address: order.delivery_address ?? null,
          needed_date: order.needed_date ?? null,
          order_notes: order.order_notes ?? null,
          coupon_code: order.coupon_code ?? null,
          discount_amount: order.discount_amount ?? null,
          delivery_charge: order.delivery_charge ?? null,
          marketing_consent: order.marketing_consent ?? null,
          points_redeemed: order.points_redeemed ?? null,
          points_discount: order.points_discount ?? null,
          referral_discount: order.referral_discount ?? null,
          referral_code_used: order.referral_code_used ?? null,
          created_at: order.created_at,
          items: (orderItems ?? []).filter((i) => i.order_id === order.id),
          profile: profile
            ? { name: profile.name, phone: profile.phone, address: profile.address }
            : null
        };
      })
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('fetchAdminOrders', message);
    return { orders: [], error: message };
  }
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<OrderUpdateResult> {
  if (!isSupabaseConfigured()) return { success: false, error: NOT_CONFIGURED };
  try {
    const { data, error } = await supabase
      .from('customer_orders')
      .update({ status })
      .eq('id', orderId)
      .select('id');
    if (error) {
      warn('updateOrderStatus', error.message);
      return { success: false, error: error.message };
    }
    if (!data || data.length === 0) {
      // RLS silently filters rows the admin cannot update.
      return {
        success: false,
        error: 'Order was not updated. Check that your account is an admin and the latest migration has been run.'
      };
    }
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('updateOrderStatus', message);
    return { success: false, error: message };
  }
}

export async function updatePaymentStatus(
  orderId: string,
  paymentStatus: PaymentStatus
): Promise<OrderUpdateResult> {
  if (!isSupabaseConfigured()) return { success: false, error: NOT_CONFIGURED };
  try {
    const { data, error } = await supabase
      .from('customer_orders')
      .update({ payment_status: paymentStatus })
      .eq('id', orderId)
      .select('id');
    if (error) {
      warn('updatePaymentStatus', error.message);
      return { success: false, error: error.message };
    }
    if (!data || data.length === 0) {
      return {
        success: false,
        error: 'Payment status was not updated. Check that your account is an admin and the latest migration has been run.'
      };
    }
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('updatePaymentStatus', message);
    return { success: false, error: message };
  }
}

export async function fetchOrderStats(): Promise<OrderStats> {
  const empty: OrderStats = { totalOrders: 0, pendingVerification: 0, revenue: 0 };
  if (!isSupabaseConfigured()) return { ...empty, error: NOT_CONFIGURED };
  try {
    const { data, error } = await supabase
      .from('customer_orders')
      .select('status, payment_status, total_known_value')
      .limit(1000);
    if (error) {
      warn('fetchOrderStats', error.message);
      return { ...empty, error: error.message };
    }
    const rows = data ?? [];
    return {
      totalOrders: rows.length,
      pendingVerification: rows.filter((r) => r.payment_status === 'paid_unverified').length,
      // Revenue = verified payments, plus confirmed/delivered orders (which
      // the owner has accepted as real even if payment was taken offline).
      revenue: rows
        .filter(
          (r) =>
            r.payment_status === 'verified' ||
            r.status === 'confirmed' ||
            r.status === 'delivered'
        )
        .reduce((sum, r) => sum + (r.total_known_value ?? 0), 0)
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    warn('fetchOrderStats', message);
    return { ...empty, error: message };
  }
}
