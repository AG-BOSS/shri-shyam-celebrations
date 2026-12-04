import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  ShoppingCart,
  Phone,
  MessageCircle,
  Clock,
  ShieldAlert,
  Info
} from 'lucide-react';
import {
  fetchAbandonedCarts,
  type AbandonedCart
} from '../../services/adminCartService';

const SITE_URL = 'https://shri-shyam-celebrations-g2jm.vercel.app';

const formatMoney = (value: number): string =>
  `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

const relativeAge = (iso: string): string => {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const hours = Math.floor((Date.now() - then) / (60 * 60 * 1000));
  if (hours < 24) return `${Math.max(hours, 1)} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.floor(days / 30);
  return `${months} month${months === 1 ? '' : 's'} ago`;
};

/**
 * Normalise a stored phone to the wa.me form (country code + number, no
 * "+"). Indian numbers may be stored as 10 digits, with a leading 0, or
 * already prefixed with 91. Returns null when the number is not usable.
 */
const whatsAppNumber = (phone: string): string | null => {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.length === 10 ? `91${digits}` : null;
};

/**
 * Manual reminder link only — nothing is sent until the owner clicks and
 * confirms in WhatsApp. Only ever built for consenting customers.
 */
const reminderUrl = (cart: AbandonedCart): string | null => {
  if (!cart.marketingConsent || !cart.phone) return null;
  const number = whatsAppNumber(cart.phone);
  if (!number) return null;
  const firstName = cart.name?.trim().split(/\s+/)[0];
  const lines = [
    `Namaste${firstName ? ` ${firstName}` : ''}, this is Shri Shyam Celebrations.`,
    '',
    'You left a few items in your cart with us:',
    ...cart.items.map((item) => `• ${item.name} × ${item.quantity}`),
    '',
    `You can complete your order here: ${SITE_URL}`,
    'Reply to this message if you would like any help. No worries at all if you no longer need them.',
    '',
    'Thank you!'
  ];
  return `https://wa.me/${number}?text=${encodeURIComponent(lines.join('\n'))}`;
};

export const AdminCarts: React.FC = () => {
  const [carts, setCarts] = useState<AbandonedCart[]>([]);
  const [consentColumnMissing, setConsentColumnMissing] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCarts = useCallback(async () => {
    setLoading(true);
    const result = await fetchAbandonedCarts();
    setCarts(result.carts);
    setConsentColumnMissing(result.consentColumnMissing);
    setTableMissing(result.tableMissing === true);
    setError(result.error ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCarts();
  }, [loadCarts]);

  // Privacy rule: only customers who consented to marketing messages and
  // left a phone number are listed. Everyone else stays hidden — only
  // their count is shown, never names or numbers. When the consent
  // column has not been migrated yet, consent is unknown for all, so
  // nobody is listed and no reminder links are shown.
  const visibleCarts = useMemo(
    () =>
      consentColumnMissing
        ? []
        : carts.filter((cart) => cart.marketingConsent && cart.phone),
    [carts, consentColumnMissing]
  );
  const hiddenCount = carts.length - visibleCarts.length;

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
            <ShoppingCart className="w-7 h-7 text-[#C99A3E]" />
            Abandoned Carts
          </h1>
          <p className="text-xs text-white/50 mt-1">
            Saved carts not updated for over a day. Only customers who agreed to
            marketing messages and left a phone number are listed. Reminders are
            manual — nothing is sent until you click and confirm in WhatsApp.
          </p>
        </div>
        <button
          onClick={() => void loadCarts()}
          disabled={loading}
          className="p-2.5 rounded-xl bg-[#0A2540] border border-[#C99A3E]/30 text-white/80 hover:text-white hover:border-[#C99A3E] transition-all disabled:opacity-50 self-start sm:self-auto"
          title="Refresh abandoned carts"
          aria-label="Refresh abandoned carts"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#C99A3E]' : ''}`} />
        </button>
      </div>

      {/* Consent column not migrated yet: no links, run the migration */}
      {!loading && !error && consentColumnMissing && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-100 space-y-1">
            <p className="font-semibold">Marketing consent is not set up yet.</p>
            <p className="text-amber-100/80 text-xs">
              The <span className="font-mono">marketing_consent</span> column does not
              exist on customer profiles yet, so it is not known who agreed to
              reminders. No customers or reminder links are shown. Run the latest
              Supabase migration that adds this column, then refresh this page.
            </p>
          </div>
        </div>
      )}

      {/* Hidden-for-privacy count (no names/numbers for these customers) */}
      {!loading && !error && !consentColumnMissing && hiddenCount > 0 && (
        <div className="rounded-2xl border border-[#C99A3E]/25 bg-[#0A2540]/60 px-4 py-3 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#C99A3E] shrink-0 mt-0.5" />
          <p className="text-xs text-white/60">
            {hiddenCount} other abandoned cart{hiddenCount === 1 ? ' is' : 's are'} hidden
            for privacy — those customers have not agreed to marketing messages or have
            no phone number on file.
          </p>
        </div>
      )}

      {/* List / states */}
      {loading ? (
        <div className="bg-[#071A36] border border-[#C99A3E]/20 rounded-3xl py-16 text-center text-white/40 text-sm">
          Loading abandoned carts...
        </div>
      ) : error ? (
        <div className="bg-[#071A36] border border-rose-500/30 rounded-3xl p-6 text-center space-y-2">
          <p className="text-rose-300 font-semibold text-sm">
            Could not load abandoned carts.
          </p>
          <p className="text-white/50 text-xs max-w-md mx-auto">{error}</p>
          <p className="text-white/40 text-xs max-w-md mx-auto">
            {tableMissing
              ? 'The customer cart tables do not exist yet. Run the customer-login SQL migration in Supabase, then refresh.'
              : 'Check that your account is an admin and the latest SQL migrations have been run in Supabase.'}
          </p>
          <button
            onClick={() => void loadCarts()}
            className="mt-2 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#C99A3E] to-[#B3832B] text-[#071A36]"
          >
            Try Again
          </button>
        </div>
      ) : visibleCarts.length === 0 ? (
        <div className="bg-[#071A36] border border-[#C99A3E]/20 rounded-3xl py-16 text-center space-y-2 px-4">
          <ShoppingCart className="w-8 h-8 text-[#C99A3E]/50 mx-auto" />
          <p className="text-white/60 text-sm font-medium">
            {consentColumnMissing
              ? 'Reminder list is unavailable until marketing consent is set up (see above).'
              : carts.length === 0
                ? 'No abandoned carts. Saved carts untouched for over a day will appear here.'
                : 'No consenting customers to remind right now.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleCarts.map((cart) => {
            const url = reminderUrl(cart);
            const hasUnpricedItems = cart.items.some((item) => item.price === undefined);
            return (
              <div
                key={cart.userId}
                className="bg-[#071A36] border border-[#C99A3E]/20 rounded-2xl shadow-lg shadow-black/20 px-4 sm:px-5 py-4 space-y-3"
              >
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                  <div className="min-w-[160px] flex-1">
                    <p className="font-bold text-white text-sm">{cart.name || 'Customer'}</p>
                    {cart.phone && (
                      <p className="text-white/70 flex items-center gap-2 text-xs mt-0.5">
                        <Phone className="w-3.5 h-3.5 text-[#C99A3E]" />
                        <a
                          href={`tel:${cart.phone}`}
                          className="hover:text-[#C99A3E] transition-colors"
                        >
                          {cart.phone}
                        </a>
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#C99A3E]">
                      {cart.knownValue === null
                        ? 'Price on Request'
                        : formatMoney(cart.knownValue)}
                    </p>
                    <p className="text-[11px] text-white/40">
                      {cart.totalQuantity} item{cart.totalQuantity === 1 ? '' : 's'}
                      {cart.knownValue !== null && hasUnpricedItems
                        ? ' • plus Price on Request items'
                        : ''}
                    </p>
                  </div>
                </div>

                <ul className="divide-y divide-[#C99A3E]/10">
                  {cart.items.map((item) => (
                    <li
                      key={`${cart.userId}-${item.productId}`}
                      className="py-1.5 flex items-center gap-3 text-sm"
                    >
                      <span className="flex-1 min-w-0 text-white/85 truncate">
                        {item.name}
                      </span>
                      <span className="text-[11px] text-white/40">Qty {item.quantity}</span>
                      <span className="text-[#C99A3E] font-semibold text-xs w-24 text-right">
                        {item.price === undefined
                          ? 'Price on Request'
                          : formatMoney(item.price * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-3 border-t border-[#C99A3E]/15 pt-3">
                  <p className="text-[11px] text-white/40 flex items-center gap-1.5 flex-1 min-w-[180px]">
                    <Clock className="w-3.5 h-3.5 text-[#C99A3E]" />
                    Last updated {relativeAge(cart.lastUpdated)} •{' '}
                    {formatDateTime(cart.lastUpdated)}
                  </p>
                  {url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#25D366]/15 text-[#4ade80] border border-[#25D366]/40 hover:bg-[#25D366]/25 transition-all"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp Reminder
                    </a>
                  ) : (
                    <span className="text-[11px] text-amber-300/80">
                      Phone number is not usable for WhatsApp.
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminCarts;
