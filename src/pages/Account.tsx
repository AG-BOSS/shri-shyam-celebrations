import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Loader2,
  LogOut,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  Heart,
  LogIn,
  RotateCcw,
  Check
} from 'lucide-react';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { fetchCustomerOrders } from '../services/customerService';
import { fetchProducts } from '../services/productService';
import { CartDrawer } from '../components/CartDrawer';
import { SavedAddresses } from '../components/SavedAddresses';
import { LoyaltyPanel } from '../components/LoyaltyPanel';
import type { CustomerOrder, CustomerOrderItem, Product } from '../types';

const inputClass =
  'w-full bg-[#071A36] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[#C99A3E] focus:ring-1 focus:ring-[#C99A3E]';
const labelClass = 'block text-xs font-semibold tracking-wide text-[#F8F3E8]/80 mb-1.5';
const cardClass = 'bg-[#0B2545]/60 border border-[#C99A3E]/25 rounded-3xl p-5 sm:p-6 shadow-xl';

const orderStatusLabel = (order: CustomerOrder): string => {
  if (order.payment_status === 'paid_unverified') return 'Payment pending verification';
  if (order.status === 'payment_pending') return 'Payment pending';
  if (order.status === 'enquiry') return 'Enquiry';
  return order.status.replace(/_/g, ' ');
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

const normalizeName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Product rebuilt from the order-item snapshot, used when the item is no
 * longer in the current catalog. Name/price/unit/image come from the order;
 * availability is 'Available on Order' so the shop confirms it on enquiry
 * rather than the site promising stock it cannot verify.
 */
const snapshotProduct = (item: CustomerOrderItem): Product => {
  const hasPrice = item.price != null && item.price > 0;
  return {
    id: item.product_id || `reorder-${normalizeName(item.product_name).replace(/\s+/g, '-')}`,
    name: item.product_name,
    mainCategory: 'Birthday & Party Items',
    subCategory: '',
    price: hasPrice ? `₹${item.price!.toLocaleString('en-IN')}` : 'Price on Request',
    numericPrice: hasPrice ? item.price! : 0,
    unit: item.unit || '1 Piece',
    availability: 'Available on Order',
    inStock: false,
    description: '',
    features: [],
    image: item.image_url || '/assets/category_cakes.jpg'
  };
};

export const Account: React.FC = () => {
  const { user, profile, displayName, loading, signOut, updateProfile } = useCustomerAuth();
  const { items, updateQuantity, removeItem, openCart, addToCart, addItemsToCart } = useCart();
  const { items: wishlistItems, remove: removeFromWishlist } = useWishlist();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [reorderMsg, setReorderMsg] = useState<Record<string, string>>({});

  useEffect(() => {
    if (profile) {
      setName(profile.name ?? '');
      setPhone(profile.phone ?? '');
      setAddress(profile.address ?? '');
      setMarketingConsent(Boolean(profile.marketing_consent));
    } else if (user) {
      const meta = user.user_metadata ?? {};
      setName(typeof meta.name === 'string' ? meta.name : '');
      setPhone(typeof meta.phone === 'string' ? meta.phone : '');
    }
  }, [profile, user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setOrdersLoading(true);
    fetchCustomerOrders(user.id).then((result) => {
      if (!cancelled) {
        setOrders(result);
        setOrdersLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Logged out: explain why, then send to login (link below works immediately).
  useEffect(() => {
    if (loading || user) return;
    const timer = window.setTimeout(() => {
      navigate('/login?message=login-required', {
        replace: true,
        state: { from: '/account' }
      });
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [loading, user, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#071A36] text-white flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#C99A3E]" />
        <span className="text-xs font-semibold uppercase tracking-widest text-[#C99A3E]">
          Loading your account...
        </span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#071A36] text-[#F8F3E8] flex flex-col">
        <header className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm text-[#F8F3E8]/80 hover:text-[#C99A3E] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to shop
          </Link>
        </header>
        <main className="flex-1 flex items-start sm:items-center justify-center px-4 pb-16">
          <div className="w-full max-w-md bg-[#0B2545]/60 border border-[#C99A3E]/30 rounded-3xl p-6 sm:p-8 shadow-2xl text-center">
            <h1 className="font-serif-display text-2xl font-bold text-white mb-2">
              Please log in first
            </h1>
            <p className="text-sm text-gray-300 leading-relaxed mb-6">
              Your account page shows your saved cart, wishlist and past orders, so you need to
              log in to view it. Taking you to the login page&hellip;
            </p>
            <Link
              to="/login?message=login-required"
              state={{ from: '/account' }}
              className="inline-flex items-center justify-center gap-2 w-full bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] font-bold py-3.5 rounded-xl shadow-lg transition-all text-sm"
            >
              <LogIn className="w-4 h-4" /> Go to log in
            </Link>
            <p className="text-xs text-gray-400 mt-4">
              New here? You can create an account on the login page.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setProfileMsg(null);
    const result = await updateProfile({
      name: name.trim() || null,
      phone: phone.trim() || null,
      address: address.trim() || null,
      marketing_consent: marketingConsent
    });
    setSaving(false);
    setProfileMsg(
      result.success
        ? { ok: true, text: 'Profile saved.' }
        : { ok: false, text: result.error ?? 'Could not save profile.' }
    );
  };

  const handleReorder = async (order: CustomerOrder) => {
    if (reorderingId) return;
    setReorderingId(order.id);
    try {
      const { products } = await fetchProducts();
      const byId = new Map(products.map((prod) => [prod.id, prod]));
      const byName = new Map(products.map((prod) => [normalizeName(prod.name), prod]));
      const entries: Array<{ product: Product; quantity: number }> = [];
      const fromSnapshot: string[] = [];
      const skipped: string[] = [];
      for (const item of order.items) {
        const qty = Math.max(1, Math.floor(item.quantity) || 1);
        const matched = byId.get(item.product_id) ?? byName.get(normalizeName(item.product_name));
        if (matched) {
          if (matched.availability === 'Out of Stock' || matched.stockQuantity === 0) {
            skipped.push(`${item.product_name} (out of stock)`);
          } else {
            entries.push({ product: matched, quantity: qty });
          }
        } else {
          entries.push({ product: snapshotProduct(item), quantity: qty });
          fromSnapshot.push(item.product_name);
        }
      }
      if (entries.length > 0) addItemsToCart(entries);
      const totalQty = entries.reduce((sum, e) => sum + e.quantity, 0);
      const parts = [
        entries.length > 0
          ? `Added ${totalQty} ${totalQty === 1 ? 'item' : 'items'} (${entries.length} ${entries.length === 1 ? 'product' : 'products'}) to your cart.`
          : 'Nothing could be added to your cart.'
      ];
      if (fromSnapshot.length > 0) {
        parts.push(`No longer in the catalog, added from your order details (shop will confirm): ${fromSnapshot.join(', ')}.`);
      }
      if (skipped.length > 0) parts.push(`Skipped: ${skipped.join(', ')}.`);
      setReorderMsg((prev) => ({ ...prev, [order.id]: parts.join(' ') }));
    } catch {
      setReorderMsg((prev) => ({ ...prev, [order.id]: 'Could not load the catalog to reorder. Please try again.' }));
    } finally {
      setReorderingId(null);
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#071A36] text-[#F8F3E8]">
      <header className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-[#F8F3E8]/80 hover:text-[#C99A3E] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to shop
        </Link>
        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-2 text-sm font-semibold text-gray-200 hover:text-white bg-[#0B2545] border border-white/10 hover:border-[#C99A3E]/50 px-4 py-2 rounded-full transition-colors"
        >
          <LogOut className="w-4 h-4 text-[#C99A3E]" /> Log out
        </button>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 space-y-6">
        <div>
          <h1 className="font-serif-display text-3xl font-bold text-white">
            Namaste{displayName ? `, ${displayName.split(' ')[0]}` : ''} 🙏
          </h1>
          <p className="text-sm text-gray-300 mt-1">
            Your saved cart and past orders are kept here for your next visit.
          </p>
        </div>

        {/* Saved cart */}
        <section className={cardClass}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="flex items-center gap-2 font-serif-display text-lg font-bold text-white">
              <ShoppingBag className="w-5 h-5 text-[#C99A3E]" /> Your saved cart
            </h2>
            {items.length > 0 && (
              <button
                onClick={openCart}
                className="text-xs font-bold bg-[#25D366] hover:bg-[#20ba5a] text-white px-4 py-2 rounded-full transition-colors"
              >
                Enquire on WhatsApp
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="text-sm text-gray-400">
              Your cart is empty.{' '}
              <Link to="/" className="text-[#C99A3E] hover:underline font-medium">
                Browse products
              </Link>{' '}
              and add items — they will be saved here automatically.
            </p>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => {
                const hasPrice =
                  item.product.numericPrice > 0 && item.product.price !== 'Price on Request';
                return (
                  <li
                    key={item.product.id}
                    className="flex items-center gap-3 bg-[#071A36] border border-white/10 rounded-2xl p-3"
                  >
                    <img
                      src={item.product.image}
                      alt={item.product.name}
                      className="w-14 h-14 rounded-xl object-contain bg-[#051329] border border-white/10 p-1 shrink-0"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/assets/category_cakes.jpg';
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-white truncate">{item.product.name}</p>
                      <p className="text-[11px] text-gray-400">
                        {item.product.unit}
                        {hasPrice
                          ? ` • ₹${item.product.numericPrice.toLocaleString('en-IN')}`
                          : ' • Price on Request'}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <div className="flex items-center bg-[#0B2545] border border-white/10 rounded-lg p-0.5">
                          <button
                            onClick={() => updateQuantity(item.product.id, -1)}
                            disabled={item.quantity <= 1}
                            aria-label={`Decrease quantity for ${item.product.name}`}
                            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-[#C99A3E] hover:text-[#071A36] transition-colors disabled:opacity-30"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-bold w-7 text-center">{item.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.product.id, 1)}
                            aria-label={`Increase quantity for ${item.product.name}`}
                            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-[#C99A3E] hover:text-[#071A36] transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => removeItem(item.product.id)}
                      aria-label={`Remove ${item.product.name} from cart`}
                      className="text-gray-400 hover:text-[#C2185B] p-2 rounded-lg hover:bg-white/5 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Wishlist */}
        <section className={cardClass}>
          <h2 className="flex items-center gap-2 font-serif-display text-lg font-bold text-white mb-4">
            <Heart className="w-5 h-5 text-[#C2185B]" /> Your wishlist
          </h2>
          {wishlistItems.length === 0 ? (
            <p className="text-sm text-gray-400">
              Nothing saved yet. Tap the heart on a product page to keep it here for later.
            </p>
          ) : (
            <ul className="space-y-3">
              {wishlistItems.map((product) => {
                const hasPrice =
                  product.numericPrice > 0 && !/price on request/i.test(product.price);
                return (
                  <li
                    key={product.id}
                    className="flex items-center gap-3 bg-[#071A36] border border-white/10 rounded-2xl p-3"
                  >
                    <img
                      src={product.image}
                      alt={product.name}
                      className="w-14 h-14 rounded-xl object-contain bg-[#051329] border border-white/10 p-1 shrink-0"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/assets/category_cakes.jpg';
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <Link
                        to={`/product/${encodeURIComponent(product.id)}`}
                        className="text-sm font-bold text-white hover:text-[#C99A3E] truncate block"
                      >
                        {product.name}
                      </Link>
                      <p className="text-[11px] text-gray-400">
                        {product.unit}
                        {hasPrice
                          ? ` • ₹${product.numericPrice.toLocaleString('en-IN')}`
                          : ' • Price on Request'}
                      </p>
                    </div>
                    <button
                      onClick={() => addToCart(product, 1)}
                      className="shrink-0 inline-flex items-center gap-1.5 text-xs font-bold bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] px-3 py-2 rounded-full transition-colors"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" /> Add to cart
                    </button>
                    <button
                      onClick={() => removeFromWishlist(product.id)}
                      aria-label={`Remove ${product.name} from wishlist`}
                      className="text-gray-400 hover:text-[#C2185B] p-2 rounded-lg hover:bg-white/5 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Order history */}
        <section className={cardClass}>
          <h2 className="flex items-center gap-2 font-serif-display text-lg font-bold text-white mb-4">
            <Package className="w-5 h-5 text-[#C99A3E]" /> Your past orders &amp; enquiries
          </h2>
          {ordersLoading ? (
            <p className="text-sm text-gray-400 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#C99A3E]" /> Loading orders...
            </p>
          ) : orders.length === 0 ? (
            <p className="text-sm text-gray-400">
              No orders yet. When you send a WhatsApp enquiry while logged in, it will be saved
              here.
            </p>
          ) : (
            <ul className="space-y-4">
              {orders.map((order) => (
                <li
                  key={order.id}
                  className="bg-[#071A36] border border-white/10 rounded-2xl p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="text-sm font-bold text-white">{formatDate(order.created_at)}</span>
                    <span className="text-[11px] font-bold uppercase tracking-wide bg-[#C99A3E]/15 text-[#C99A3E] border border-[#C99A3E]/30 px-2.5 py-1 rounded-full">
                      {orderStatusLabel(order)}
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {order.items.map((item) => (
                      <li
                        key={`${order.id}-${item.product_id}`}
                        className="flex items-center justify-between gap-3 text-xs text-gray-300"
                      >
                        <span className="truncate">
                          {item.product_name}
                          {item.unit ? <span className="text-gray-500"> ({item.unit})</span> : null}
                        </span>
                        <span className="shrink-0 font-semibold text-white">
                          × {item.quantity}
                          {item.price != null
                            ? ` • ₹${(item.price * item.quantity).toLocaleString('en-IN')}`
                            : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {order.payment_reference && (
                    <p className="mt-2 text-[11px] text-gray-400">
                      UTR: <span className="text-gray-200 font-semibold">{order.payment_reference}</span>
                    </p>
                  )}
                  {order.total_known_value != null && order.total_known_value > 0 && (
                    <p className="mt-3 pt-3 border-t border-white/5 text-xs text-gray-300 flex justify-between">
                      <span>Known item value</span>
                      <span className="font-bold text-[#C99A3E]">
                        ₹{order.total_known_value.toLocaleString('en-IN')}
                      </span>
                    </p>
                  )}
                  {((order.points_redeemed ?? 0) > 0 || order.referral_code_used) && (
                    <p className="mt-1.5 text-[11px] text-gray-400">
                      {(order.points_redeemed ?? 0) > 0
                        ? `${order.points_redeemed} points redeemed${order.points_discount ? ` (−₹${order.points_discount.toLocaleString('en-IN')})` : ''}`
                        : ''}
                      {(order.points_redeemed ?? 0) > 0 && order.referral_code_used ? ' • ' : ''}
                      {order.referral_code_used
                        ? `Referral ${order.referral_code_used}${order.referral_discount ? ` (−₹${order.referral_discount.toLocaleString('en-IN')})` : ''}`
                        : ''}
                    </p>
                  )}
                  {(order.coupon_code || order.delivery_charge) && (
                    <p className="mt-1.5 text-[11px] text-gray-400">
                      {order.coupon_code ? `Coupon ${order.coupon_code}${order.discount_amount ? ` (−₹${order.discount_amount.toLocaleString('en-IN')})` : ''}` : ''}
                      {order.coupon_code && order.delivery_charge ? ' • ' : ''}
                      {order.delivery_charge ? `Delivery ₹${order.delivery_charge.toLocaleString('en-IN')}` : ''}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => void handleReorder(order)}
                      disabled={reorderingId === order.id || order.items.length === 0}
                      className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 text-[#071A36] px-4 py-2.5 rounded-full transition-colors"
                    >
                      {reorderingId === order.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                      Reorder
                    </button>
                    {reorderMsg[order.id] && (
                      <button onClick={openCart} className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#25D366] hover:bg-[#20ba5a] text-white px-4 py-2.5 rounded-full transition-colors">
                        <ShoppingBag className="w-3.5 h-3.5" /> View cart
                      </button>
                    )}
                  </div>
                  {reorderMsg[order.id] && (
                    <p role="status" className="mt-2 text-[11px] text-emerald-300 flex items-start gap-1.5">
                      <Check className="w-3.5 h-3.5 shrink-0 mt-px" /> {reorderMsg[order.id]}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <LoyaltyPanel userId={user.id} />

        <SavedAddresses userId={user.id} />

        {/* Profile */}
        <section className={cardClass}>
          <h2 className="font-serif-display text-lg font-bold text-white mb-1">Your profile</h2>
          <p className="text-xs text-gray-400 mb-4">{user.email}</p>
          {profileMsg && (
            <div
              className={`mb-4 p-3 rounded-xl text-xs border ${
                profileMsg.ok
                  ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-950/60 border-red-500/40 text-red-200'
              }`}
            >
              {profileMsg.text}
            </div>
          )}
          <form onSubmit={handleSaveProfile} className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-name" className={labelClass}>Name</label>
              <input
                id="profile-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="profile-phone" className={labelClass}>Phone / WhatsApp</label>
              <input
                id="profile-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="profile-address" className={labelClass}>Address</label>
              <textarea
                id="profile-address"
                autoComplete="street-address"
                rows={2}
                placeholder="House / street / area for delivery"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className={inputClass}
              />
            </div>
            <label className="sm:col-span-2 flex items-start gap-2.5 cursor-pointer select-none text-xs text-gray-300 leading-relaxed">
              <input
                type="checkbox"
                checked={marketingConsent}
                onChange={(e) => setMarketingConsent(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-[#C99A3E] shrink-0"
              />
              <span>WhatsApp me offers and cart reminders</span>
            </label>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 text-[#071A36] font-bold px-6 py-3 rounded-xl shadow-lg transition-all active:scale-[0.98] text-sm"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save profile
              </button>
            </div>
          </form>
        </section>
      </main>
      <CartDrawer />
    </div>
  );
};
