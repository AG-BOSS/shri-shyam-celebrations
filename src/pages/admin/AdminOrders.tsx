import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  ShoppingBag,
  ChevronDown,
  ChevronUp,
  Phone,
  MapPin,
  CalendarDays,
  StickyNote,
  CheckCircle2,
  XCircle,
  Clock,
  HelpCircle,
  FileText,
  MessageCircle,
  Printer,
  X
} from 'lucide-react';
import {
  fetchAdminOrders,
  updateOrderStatus,
  updatePaymentStatus,
  type AdminOrder,
  type OrderStatus,
  type PaymentStatus
} from '../../services/adminOrderService';
import {
  awardLoyaltyForOrder,
  refundPointsForOrder
} from '../../services/loyaltyService';

const STATUS_OPTIONS: Array<{ value: OrderStatus; label: string }> = [
  { value: 'enquiry', label: 'Enquiry' },
  { value: 'payment_pending', label: 'Payment Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' }
];

const statusLabel = (status: string): string =>
  STATUS_OPTIONS.find((s) => s.value === status)?.label ?? status;

const statusBadgeClass = (status: string): string => {
  switch (status) {
    case 'confirmed':
      return 'bg-[#277A45]/20 text-[#4ade80] border-[#277A45]/40';
    case 'delivered':
      return 'bg-blue-500/20 text-blue-300 border-blue-500/40';
    case 'payment_pending':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'cancelled':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    default:
      return 'bg-[#0A2540] text-[#F8F3E8] border-[#C99A3E]/30';
  }
};

const paymentLabel = (order: AdminOrder): string => {
  switch (order.payment_status) {
    case 'paid_unverified':
      return 'Paid — verify in UPI app';
    case 'verified':
      return 'Payment verified';
    case 'rejected':
      return 'Payment rejected';
    case 'pending':
      return 'Payment pending';
    default:
      return order.payment_method ? 'Payment not confirmed' : 'No online payment';
  }
};

const paymentBadgeClass = (order: AdminOrder): string => {
  switch (order.payment_status) {
    case 'verified':
      return 'bg-[#277A45]/20 text-[#4ade80] border-[#277A45]/40';
    case 'paid_unverified':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'rejected':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    default:
      return 'bg-white/5 text-white/60 border-white/15';
  }
};

const formatMoney = (value: number | null | undefined): string =>
  value === null || value === undefined
    ? 'Price on Request'
    : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

const formatDate = (iso: string): string => {
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString('en-IN', { dateStyle: 'medium' });
};

/**
 * Optional order fields added by the top-bundle work (coupon / delivery /
 * marketing consent). Declared locally as an intersection so this page does
 * not depend on them existing in src/types.ts yet; orders placed before
 * those columns existed simply have them undefined/null.
 */
type InvoiceOrderExtras = {
  coupon_code?: string | null;
  discount_amount?: number | null;
  delivery_charge?: number | null;
  marketing_consent?: boolean | null;
};

type InvoiceOrder = AdminOrder & InvoiceOrderExtras;

interface InvoiceTotals {
  /** Sum of price * quantity over priced items only. */
  itemsSubtotal: number;
  hasPricedItems: boolean;
  hasPriceOnRequestItems: boolean;
  discount: number;
  delivery: number;
  /** Null when nothing is priced and no known total was stored. */
  grandTotal: number | null;
}

const nonNegativeAmount = (value: number | null | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

/**
 * Invoice money maths. Price-on-Request items (price = null) are excluded
 * from every figure. When there is a priced subtotal the payable total is
 * recomputed as subtotal - discount + delivery (never below zero); with no
 * priced subtotal we fall back to the stored total_known_value, whose
 * semantics differ between older orders (items only) and newer ones
 * (payable total including delivery/discount).
 */
const computeInvoiceTotals = (order: AdminOrder): InvoiceTotals => {
  const ext = order as InvoiceOrder;
  const itemsSubtotal = order.items.reduce(
    (sum, item) => (item.price === null ? sum : sum + item.price * item.quantity),
    0
  );
  const discount = nonNegativeAmount(ext.discount_amount);
  const delivery = nonNegativeAmount(ext.delivery_charge);
  return {
    itemsSubtotal,
    hasPricedItems: order.items.some((item) => item.price !== null),
    hasPriceOnRequestItems: order.items.some((item) => item.price === null),
    discount,
    delivery,
    grandTotal:
      itemsSubtotal > 0
        ? Math.max(0, itemsSubtotal - discount + delivery)
        : order.total_known_value
  };
};

const fulfilmentLabel = (order: AdminOrder): string =>
  order.fulfilment_type === 'delivery'
    ? 'Delivery'
    : order.fulfilment_type === 'pickup'
      ? 'Store pickup'
      : 'Pickup/delivery not specified';

/** Normalize an Indian phone number to wa.me form (91 + 10 digits). */
const normalizeIndianPhone = (phone: string | null | undefined): string | null => {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  // "+91 0XXXXXXXXXX" style numbers.
  if (digits.length === 13 && digits.startsWith('910')) digits = `91${digits.slice(3)}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length === 10) return `91${digits}`;
  // Already carries some other country code; pass through if plausible.
  return digits.length > 10 ? digits : null;
};

/** wa.me link with a plain-text invoice summary, or null without a phone. */
const whatsappInvoiceUrl = (order: AdminOrder): string | null => {
  const phone = normalizeIndianPhone(order.customer_phone || order.profile?.phone);
  if (!phone) return null;
  const ext = order as InvoiceOrder;
  const totals = computeInvoiceTotals(order);
  const lines: string[] = [
    'Shri Shyam Celebrations — Invoice',
    `Order: #${order.id.slice(0, 8)} (${formatDateTime(order.created_at)})`,
    '',
    ...order.items.map(
      (item) =>
        `• ${item.product_name}${item.unit ? ` (${item.unit})` : ''} x ${item.quantity} — ${
          item.price === null ? 'Price on Request' : formatMoney(item.price * item.quantity)
        }`
    ),
    ''
  ];
  if (totals.hasPricedItems) lines.push(`Subtotal: ${formatMoney(totals.itemsSubtotal)}`);
  if (ext.coupon_code || totals.discount > 0) {
    lines.push(
      `Coupon${ext.coupon_code ? ` (${ext.coupon_code})` : ''}: -${formatMoney(totals.discount)}`
    );
  }
  if (ext.delivery_charge !== null && ext.delivery_charge !== undefined) {
    lines.push(`Delivery: ${totals.delivery === 0 ? 'Free' : formatMoney(totals.delivery)}`);
  }
  lines.push(`Total: ${formatMoney(totals.grandTotal)}`);
  if (totals.hasPriceOnRequestItems) {
    lines.push('(Price-on-Request items are not included in the total.)');
  }
  lines.push(
    `Payment: ${paymentLabel(order)}${order.payment_method ? ` via ${order.payment_method}` : ''}`
  );
  if (order.payment_reference) lines.push(`UTR / reference: ${order.payment_reference}`);
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
};

/** Print-friendly (white sheet) invoice body, shared by modal + print area. */
const InvoiceSheet: React.FC<{ order: AdminOrder }> = ({ order }) => {
  const ext = order as InvoiceOrder;
  const totals = computeInvoiceTotals(order);
  const customerName = order.customer_name || order.profile?.name || 'Customer';
  const customerPhone = order.customer_phone || order.profile?.phone || null;
  const customerAddress = order.delivery_address || order.profile?.address || null;
  const couponCode = ext.coupon_code?.trim() ? ext.coupon_code.trim() : null;
  const showDiscountLine = couponCode !== null || totals.discount > 0;
  const showDeliveryLine =
    ext.delivery_charge !== null &&
    ext.delivery_charge !== undefined &&
    Number.isFinite(ext.delivery_charge);

  return (
    <div className="bg-white text-neutral-900 p-6 sm:p-8 text-sm">
      {/* Shop + order ref */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-neutral-900 pb-4">
        <div>
          <p className="text-xl font-extrabold tracking-tight">Shri Shyam Celebrations</p>
          <p className="text-xs uppercase tracking-widest text-neutral-500 mt-0.5">Invoice</p>
        </div>
        <div className="text-right">
          <p className="font-bold">Order #{order.id.slice(0, 8)}</p>
          <p className="text-[11px] text-neutral-500 font-mono break-all">{order.id}</p>
          <p className="text-xs text-neutral-600 mt-1">{formatDateTime(order.created_at)}</p>
          <p className="text-xs text-neutral-600">Status: {statusLabel(order.status)}</p>
        </div>
      </div>

      {/* Customer */}
      <div className="py-4 space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
          Customer
        </p>
        <p className="font-semibold">{customerName}</p>
        {customerPhone && <p className="text-neutral-700">{customerPhone}</p>}
        {customerAddress && <p className="text-neutral-700">{customerAddress}</p>}
        <p className="text-neutral-700">{fulfilmentLabel(order)}</p>
        {order.needed_date && (
          <p className="text-neutral-700">Needed by {formatDate(order.needed_date)}</p>
        )}
      </div>

      {/* Items */}
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-y border-neutral-300 text-[11px] uppercase tracking-wider text-neutral-500">
            <th className="py-2 pr-2 font-bold">Item</th>
            <th className="py-2 pr-2 font-bold">Unit</th>
            <th className="py-2 pr-2 font-bold text-right">Qty</th>
            <th className="py-2 pr-2 font-bold text-right">Rate</th>
            <th className="py-2 font-bold text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.items.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-3 text-neutral-500">
                No items recorded for this order.
              </td>
            </tr>
          ) : (
            order.items.map((item) => (
              <tr
                key={`${item.order_id}-${item.product_id}`}
                className="border-b border-neutral-200 align-top"
              >
                <td className="py-2 pr-2 font-medium">{item.product_name}</td>
                <td className="py-2 pr-2 text-neutral-600">{item.unit || '—'}</td>
                <td className="py-2 pr-2 text-right">{item.quantity}</td>
                <td className="py-2 pr-2 text-right">
                  {item.price === null ? 'Price on Request' : formatMoney(item.price)}
                </td>
                <td className="py-2 text-right font-medium">
                  {item.price === null
                    ? 'Price on Request'
                    : formatMoney(item.price * item.quantity)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* Totals */}
      <div className="flex justify-end pt-4">
        <dl className="w-full max-w-xs space-y-1.5">
          <div className="flex justify-between gap-4">
            <dt className="text-neutral-600">Subtotal</dt>
            <dd className="font-medium">
              {totals.hasPricedItems ? formatMoney(totals.itemsSubtotal) : 'Price on Request'}
            </dd>
          </div>
          {showDiscountLine && (
            <div className="flex justify-between gap-4">
              <dt className="text-neutral-600">
                Coupon discount{couponCode ? ` (${couponCode})` : ''}
              </dt>
              <dd className="font-medium">-{formatMoney(totals.discount)}</dd>
            </div>
          )}
          {showDeliveryLine && (
            <div className="flex justify-between gap-4">
              <dt className="text-neutral-600">Delivery charge</dt>
              <dd className="font-medium">
                {totals.delivery === 0 ? 'Free' : formatMoney(totals.delivery)}
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-4 border-t border-neutral-900 pt-2 text-base font-extrabold">
            <dt>Total</dt>
            <dd>{formatMoney(totals.grandTotal)}</dd>
          </div>
        </dl>
      </div>
      {totals.hasPriceOnRequestItems && (
        <p className="text-xs text-neutral-500 pt-2 text-right">
          Price-on-Request items are not included in the total; their price will be
          confirmed separately.
        </p>
      )}

      {/* Payment */}
      <div className="border-t border-neutral-300 mt-5 pt-4 space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
          Payment
        </p>
        <p>
          {paymentLabel(order)}
          {order.payment_method && (
            <span className="text-neutral-600"> via {order.payment_method}</span>
          )}
        </p>
        {order.payment_reference && (
          <p className="text-neutral-700">
            UTR / reference: <span className="font-mono break-all">{order.payment_reference}</span>
          </p>
        )}
      </div>

      <p className="text-xs text-neutral-500 mt-6">Thank you for shopping with us!</p>
    </div>
  );
};

export const AdminOrders: React.FC = () => {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [invoiceOrderId, setInvoiceOrderId] = useState<string | null>(null);

  // Derived from `orders` so status/payment edits reflect in an open invoice.
  const invoiceOrder = useMemo(
    () => orders.find((order) => order.id === invoiceOrderId) ?? null,
    [orders, invoiceOrderId]
  );
  const invoiceOrderWhatsAppUrl = invoiceOrder ? whatsappInvoiceUrl(invoiceOrder) : null;

  useEffect(() => {
    if (!invoiceOrderId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setInvoiceOrderId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [invoiceOrderId]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const result = await fetchAdminOrders();
    setOrders(result.orders);
    setError(result.error ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const visibleOrders = useMemo(
    () =>
      statusFilter === 'all'
        ? orders
        : orders.filter((order) => order.status === statusFilter),
    [orders, statusFilter]
  );

  const pendingVerificationCount = useMemo(
    () => orders.filter((o) => o.payment_status === 'paid_unverified').length,
    [orders]
  );

  const handleStatusChange = async (order: AdminOrder, status: OrderStatus) => {
    if (status === order.status) return;
    setUpdatingId(order.id);
    setActionError(null);
    setActionNotice(null);
    const result = await updateOrderStatus(order.id, status);
    if (!result.success) {
      setUpdatingId(null);
      setActionError(result.error ?? 'Could not update the order status.');
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status } : o)));
    // Loyalty: award earn points (+ one-time referral bonus) on
    // confirmed/delivered; return redeemed points on cancellation. Both
    // RPCs are idempotent, so re-saving the same status never double-pays.
    if (status === 'confirmed' || status === 'delivered') {
      const awarded = await awardLoyaltyForOrder(order.id);
      if (awarded.success) {
        const parts: string[] = [];
        if ((awarded.points_awarded ?? 0) > 0) {
          parts.push(`${awarded.points_awarded} loyalty points awarded`);
        }
        if (awarded.referral_bonus_awarded) {
          parts.push(
            `referral bonus of ${awarded.referral_bonus_points ?? 0} points given to both customers`
          );
        }
        if (parts.length > 0) setActionNotice(`Order ${status}: ${parts.join('; ')}.`);
      } else {
        setActionError(
          `Order marked ${status}, but loyalty points were not awarded: ${awarded.error ?? 'unknown error'}`
        );
      }
    } else if (status === 'cancelled' && (order.points_redeemed ?? 0) > 0) {
      const refunded = await refundPointsForOrder(order.id);
      if (refunded.success && (refunded.points_refunded ?? 0) > 0) {
        setActionNotice(
          `Order cancelled: ${refunded.points_refunded} redeemed points returned to the customer.`
        );
      } else if (!refunded.success) {
        setActionError(
          `Order cancelled, but points were not returned: ${refunded.error ?? 'unknown error'}`
        );
      }
    }
    setUpdatingId(null);
  };

  const handlePaymentChange = async (order: AdminOrder, paymentStatus: PaymentStatus) => {
    setUpdatingId(order.id);
    setActionError(null);
    const result = await updatePaymentStatus(order.id, paymentStatus);
    setUpdatingId(null);
    if (result.success) {
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, payment_status: paymentStatus } : o))
      );
    } else {
      setActionError(result.error ?? 'Could not update the payment status.');
    }
  };

  return (
    <div className="space-y-6 admin-orders-root">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#C99A3E]/15 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-xs font-bold uppercase tracking-widest text-[#C99A3E]">
              Shri Shyam Celebrations
            </span>
            <span className="text-white/30">•</span>
            <span className="text-xs text-white/50">Store Management</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <ShoppingBag className="w-7 h-7 text-[#C99A3E]" />
            Orders
          </h1>
          <p className="text-xs text-white/50 mt-1">
            WhatsApp enquiries and UPI orders from customer accounts.
            {pendingVerificationCount > 0 && (
              <span className="text-amber-300 font-semibold">
                {' '}
                {pendingVerificationCount} payment{pendingVerificationCount === 1 ? '' : 's'}{' '}
                waiting for verification.
              </span>
            )}
          </p>
        </div>
        <button
          onClick={() => void loadOrders()}
          disabled={loading}
          className="p-2.5 rounded-xl bg-[#0A2540] border border-[#C99A3E]/30 text-white/80 hover:text-white hover:border-[#C99A3E] transition-all disabled:opacity-50 self-start sm:self-auto"
          title="Refresh orders"
          aria-label="Refresh orders"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#C99A3E]' : ''}`} />
        </button>
      </div>

      {/* Status filter */}
      <div className="flex flex-wrap gap-2">
        {[{ value: 'all' as const, label: 'All Orders' }, ...STATUS_OPTIONS].map((option) => (
          <button
            key={option.value}
            onClick={() => setStatusFilter(option.value)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
              statusFilter === option.value
                ? 'bg-gradient-to-r from-[#C99A3E] to-[#B3832B] text-[#071A36] border-[#C99A3E]'
                : 'bg-[#0A2540] text-white/70 border-[#C99A3E]/25 hover:text-white hover:border-[#C99A3E]/60'
            }`}
          >
            {option.label}
            {option.value !== 'all' && (
              <span className="opacity-70">
                {' '}
                ({orders.filter((o) => o.status === option.value).length})
              </span>
            )}
          </button>
        ))}
      </div>

      {actionError && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {actionError}
        </div>
      )}
      {actionNotice && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {actionNotice}
        </div>
      )}

      {/* List / states */}
      {loading ? (
        <div className="bg-[#071A36] border border-[#C99A3E]/20 rounded-3xl py-16 text-center text-white/40 text-sm">
          Loading orders...
        </div>
      ) : error ? (
        <div className="bg-[#071A36] border border-rose-500/30 rounded-3xl p-6 text-center space-y-2">
          <p className="text-rose-300 font-semibold text-sm">Could not load orders.</p>
          <p className="text-white/50 text-xs max-w-md mx-auto">{error}</p>
          <p className="text-white/40 text-xs max-w-md mx-auto">
            If this is the first time, make sure the customer-login and fix-all-gaps SQL
            migrations have been run in Supabase (see FIXES_SETUP.md).
          </p>
          <button
            onClick={() => void loadOrders()}
            className="mt-2 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#C99A3E] to-[#B3832B] text-[#071A36]"
          >
            Try Again
          </button>
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="bg-[#071A36] border border-[#C99A3E]/20 rounded-3xl py-16 text-center space-y-2">
          <ShoppingBag className="w-8 h-8 text-[#C99A3E]/50 mx-auto" />
          <p className="text-white/60 text-sm font-medium">
            {orders.length === 0
              ? 'No orders yet. Customer enquiries and UPI orders will appear here.'
              : `No ${statusLabel(statusFilter).toLowerCase()} orders.`}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleOrders.map((order) => {
            const expanded = expandedId === order.id;
            const customerName =
              order.customer_name || order.profile?.name || 'Customer';
            const customerPhone = order.customer_phone || order.profile?.phone || null;
            const itemCount = order.items.reduce((sum, i) => sum + i.quantity, 0);
            const updating = updatingId === order.id;
            const invoiceWhatsAppUrl = whatsappInvoiceUrl(order);
            return (
              <div
                key={order.id}
                className="bg-[#071A36] border border-[#C99A3E]/20 rounded-2xl shadow-lg shadow-black/20 overflow-hidden"
              >
                {/* Summary row */}
                <button
                  onClick={() => setExpandedId(expanded ? null : order.id)}
                  className="w-full text-left px-4 sm:px-5 py-4 flex flex-wrap items-center gap-x-4 gap-y-2 hover:bg-[#0A2540]/50 transition-colors"
                  aria-expanded={expanded}
                >
                  <div className="min-w-[160px] flex-1">
                    <p className="font-bold text-white text-sm">{customerName}</p>
                    <p className="text-[11px] text-white/40">
                      {formatDateTime(order.created_at)} • #{order.id.slice(0, 8)}
                    </p>
                  </div>
                  <span className="text-xs text-white/60">
                    {itemCount} item{itemCount === 1 ? '' : 's'}
                  </span>
                  <span className="text-sm font-bold text-[#C99A3E]">
                    {formatMoney(order.total_known_value)}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${statusBadgeClass(order.status)}`}
                  >
                    {statusLabel(order.status)}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${paymentBadgeClass(order)}`}
                  >
                    {paymentLabel(order)}
                  </span>
                  {expanded ? (
                    <ChevronUp className="w-4 h-4 text-white/50" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-white/50" />
                  )}
                </button>

                {/* Detail */}
                {expanded && (
                  <div className="border-t border-[#C99A3E]/15 px-4 sm:px-5 py-4 space-y-5 bg-[#06162D]/60">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {/* Customer / checkout */}
                      <div className="space-y-2 text-sm">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">
                          Customer &amp; Checkout
                        </h3>
                        <p className="text-white font-semibold">{customerName}</p>
                        {customerPhone && (
                          <p className="text-white/70 flex items-center gap-2 text-xs">
                            <Phone className="w-3.5 h-3.5 text-[#C99A3E]" />
                            <a
                              href={`tel:${customerPhone}`}
                              className="hover:text-[#C99A3E] transition-colors"
                            >
                              {customerPhone}
                            </a>
                          </p>
                        )}
                        <p className="text-white/70 text-xs">
                          {order.fulfilment_type === 'delivery'
                            ? 'Delivery'
                            : order.fulfilment_type === 'pickup'
                              ? 'Store pickup'
                              : 'Pickup/delivery not specified'}
                        </p>
                        {(order.delivery_address || order.profile?.address) && (
                          <p className="text-white/70 flex items-start gap-2 text-xs">
                            <MapPin className="w-3.5 h-3.5 text-[#C99A3E] shrink-0 mt-0.5" />
                            <span>{order.delivery_address || order.profile?.address}</span>
                          </p>
                        )}
                        {order.needed_date && (
                          <p className="text-white/70 flex items-center gap-2 text-xs">
                            <CalendarDays className="w-3.5 h-3.5 text-[#C99A3E]" />
                            Needed by {formatDate(order.needed_date)}
                          </p>
                        )}
                        {order.order_notes && (
                          <p className="text-white/70 flex items-start gap-2 text-xs">
                            <StickyNote className="w-3.5 h-3.5 text-[#C99A3E] shrink-0 mt-0.5" />
                            <span>{order.order_notes}</span>
                          </p>
                        )}
                        {!order.customer_name && !order.customer_phone && (
                          <p className="text-white/40 text-[11px] flex items-center gap-1.5">
                            <HelpCircle className="w-3.5 h-3.5" />
                            No checkout details on this order (placed before they were
                            collected).
                          </p>
                        )}
                      </div>

                      {/* Payment */}
                      <div className="space-y-2 text-sm">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">
                          Payment
                        </h3>
                        <p className="text-white/80 text-xs flex items-center gap-2">
                          {order.payment_status === 'verified' ? (
                            <CheckCircle2 className="w-4 h-4 text-[#4ade80]" />
                          ) : order.payment_status === 'rejected' ? (
                            <XCircle className="w-4 h-4 text-rose-300" />
                          ) : (
                            <Clock className="w-4 h-4 text-amber-300" />
                          )}
                          {paymentLabel(order)}
                          {order.payment_method && (
                            <span className="text-white/40">via {order.payment_method}</span>
                          )}
                        </p>
                        {order.payment_reference && (
                          <p className="text-white/70 text-xs">
                            UTR / reference:{' '}
                            <span className="font-mono text-[#F8F3E8] break-all">
                              {order.payment_reference}
                            </span>
                          </p>
                        )}
                        {order.payment_status === 'paid_unverified' && (
                          <p className="text-amber-200/80 text-[11px]">
                            Check this payment in your GPay/PhonePe app, then mark it
                            verified or rejected.
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            onClick={() => void handlePaymentChange(order, 'verified')}
                            disabled={updating || order.payment_status === 'verified'}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#277A45]/20 text-[#4ade80] border border-[#277A45]/50 hover:bg-[#277A45]/30 transition-all disabled:opacity-40"
                          >
                            Mark Payment Verified
                          </button>
                          <button
                            onClick={() => void handlePaymentChange(order, 'rejected')}
                            disabled={updating || order.payment_status === 'rejected'}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-500/10 text-rose-300 border border-rose-500/40 hover:bg-rose-500/20 transition-all disabled:opacity-40"
                          >
                            Reject Payment
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Items */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">
                        Items
                      </h3>
                      {order.items.length === 0 ? (
                        <p className="text-white/40 text-xs">No items recorded for this order.</p>
                      ) : (
                        <ul className="divide-y divide-[#C99A3E]/10">
                          {order.items.map((item) => (
                            <li
                              key={`${item.order_id}-${item.product_id}`}
                              className="py-2 flex items-center gap-3 text-sm"
                            >
                              {item.image_url && !item.image_url.startsWith('data:') && (
                                <img
                                  src={item.image_url}
                                  alt={item.product_name}
                                  className="w-10 h-10 rounded-lg object-cover bg-black/40 border border-[#C99A3E]/20 shrink-0"
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = 'none';
                                  }}
                                />
                              )}
                              <div className="flex-1 min-w-0">
                                <p className="text-white font-medium truncate">
                                  {item.product_name}
                                </p>
                                <p className="text-[11px] text-white/40">
                                  Qty {item.quantity}
                                  {item.unit ? ` • ${item.unit}` : ''}
                                </p>
                              </div>
                              <span className="text-[#C99A3E] font-semibold text-xs">
                                {item.price === null
                                  ? 'Price on Request'
                                  : formatMoney(item.price * item.quantity)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="text-right text-sm text-white/70">
                        Known total:{' '}
                        <span className="font-bold text-[#C99A3E]">
                          {formatMoney(order.total_known_value)}
                        </span>
                      </p>
                      {((order.points_redeemed ?? 0) > 0 ||
                        order.referral_code_used ||
                        order.coupon_code) && (
                        <p className="text-right text-[11px] text-white/50">
                          {order.coupon_code
                            ? `Coupon ${order.coupon_code}${order.discount_amount ? ` (−${formatMoney(order.discount_amount)})` : ''}`
                            : ''}
                          {order.coupon_code && (order.referral_code_used || (order.points_redeemed ?? 0) > 0)
                            ? ' • '
                            : ''}
                          {order.referral_code_used
                            ? `Referral ${order.referral_code_used}${order.referral_discount ? ` (−${formatMoney(order.referral_discount)})` : ''}`
                            : ''}
                          {order.referral_code_used && (order.points_redeemed ?? 0) > 0 ? ' • ' : ''}
                          {(order.points_redeemed ?? 0) > 0
                            ? `${order.points_redeemed} points redeemed${order.points_discount ? ` (−${formatMoney(order.points_discount)})` : ''}`
                            : ''}
                        </p>
                      )}
                    </div>

                    {/* Status action */}
                    <div className="flex flex-wrap items-center gap-3 border-t border-[#C99A3E]/15 pt-4">
                      <label
                        htmlFor={`order-status-${order.id}`}
                        className="text-xs font-bold uppercase tracking-wider text-white/60"
                      >
                        Order Status
                      </label>
                      <select
                        id={`order-status-${order.id}`}
                        value={order.status}
                        disabled={updating}
                        onChange={(e) =>
                          void handleStatusChange(order, e.target.value as OrderStatus)
                        }
                        className="bg-[#0A2540] border border-[#C99A3E]/30 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#C99A3E] disabled:opacity-50"
                      >
                        {!STATUS_OPTIONS.some((s) => s.value === order.status) && (
                          <option value={order.status}>{statusLabel(order.status)}</option>
                        )}
                        {STATUS_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      {updating && <span className="text-xs text-white/40">Updating...</span>}
                      <div className="flex flex-wrap gap-2 sm:ml-auto">
                        <button
                          onClick={() => setInvoiceOrderId(order.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#C99A3E]/15 text-[#C99A3E] border border-[#C99A3E]/50 hover:bg-[#C99A3E]/25 transition-all flex items-center gap-1.5"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Invoice
                        </button>
                        {invoiceWhatsAppUrl && (
                          <a
                            href={invoiceWhatsAppUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#277A45]/15 text-[#4ade80] border border-[#277A45]/50 hover:bg-[#277A45]/25 transition-all flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            WhatsApp invoice summary
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Invoice modal + print-only invoice section. The <style> block is
          only rendered while an invoice is open, so printing the orders
          page normally is unaffected. Print uses the visibility technique:
          everything is hidden except #invoice-print-section, which is
          pulled to the top-left of the page; this page's own non-invoice
          children are also display:none in print to avoid blank pages. */}
      {invoiceOrder && (
        <>
          <style>{`
            @media print {
              @page { margin: 12mm; }
              body * { visibility: hidden; }
              #invoice-print-section, #invoice-print-section * { visibility: visible; }
              #invoice-print-section {
                display: block !important;
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                margin: 0 !important;
              }
              .admin-orders-root > *:not(#invoice-print-section) { display: none !important; }
            }
          `}</style>

          <div
            className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/70 p-3 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={`Invoice for order ${invoiceOrder.id.slice(0, 8)}`}
            onClick={() => setInvoiceOrderId(null)}
          >
            <div
              className="w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl shadow-black/50 my-auto"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex flex-wrap items-center gap-2 bg-[#071A36] border-b border-[#C99A3E]/25 px-4 py-3">
                <p className="text-sm font-bold text-white flex items-center gap-2 mr-auto">
                  <FileText className="w-4 h-4 text-[#C99A3E]" />
                  Invoice #{invoiceOrder.id.slice(0, 8)}
                </p>
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-[#C99A3E] to-[#B3832B] text-[#071A36] hover:opacity-90 transition-all flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
                {invoiceOrderWhatsAppUrl && (
                  <a
                    href={invoiceOrderWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#277A45]/15 text-[#4ade80] border border-[#277A45]/50 hover:bg-[#277A45]/25 transition-all flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp invoice summary
                  </a>
                )}
                <button
                  onClick={() => setInvoiceOrderId(null)}
                  className="p-1.5 rounded-lg text-white/70 hover:text-white border border-white/15 hover:border-white/40 transition-all"
                  aria-label="Close invoice"
                  title="Close invoice"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-[75vh] overflow-y-auto">
                <InvoiceSheet order={invoiceOrder} />
              </div>
            </div>
          </div>

          <section id="invoice-print-section" className="hidden" aria-hidden="true">
            <InvoiceSheet order={invoiceOrder} />
          </section>
        </>
      )}
    </div>
  );
};
