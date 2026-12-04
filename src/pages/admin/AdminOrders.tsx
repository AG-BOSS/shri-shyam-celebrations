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
  HelpCircle
} from 'lucide-react';
import {
  fetchAdminOrders,
  updateOrderStatus,
  updatePaymentStatus,
  type AdminOrder,
  type OrderStatus,
  type PaymentStatus
} from '../../services/adminOrderService';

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

export const AdminOrders: React.FC = () => {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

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
    const result = await updateOrderStatus(order.id, status);
    setUpdatingId(null);
    if (result.success) {
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status } : o)));
    } else {
      setActionError(result.error ?? 'Could not update the order status.');
    }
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
    <div className="space-y-6">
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
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
