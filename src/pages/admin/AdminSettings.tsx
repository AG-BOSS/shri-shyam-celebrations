import React, { useEffect, useState } from 'react';
import { Check, Camera, Loader2, Megaphone, Pencil, Plus, Settings, Sparkles, TicketPercent, Trash2, Truck, X } from 'lucide-react';
import {
  fetchOfferBanner,
  saveOfferBanner,
  isSafeBannerLink,
  fetchDeliverySettings,
  saveDeliverySettings,
  fetchInstagramUrl,
  saveInstagramUrl
} from '../../services/siteSettingsService';
import {
  fetchCouponsAdmin,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  type CouponInput
} from '../../services/couponService';
import type { Coupon } from '../../types';
import {
  fetchLoyaltySettings,
  saveLoyaltySettings,
  DEFAULT_LOYALTY_SETTINGS
} from '../../services/loyaltyService';

const inputClass =
  'w-full bg-[#051329] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#C99A3E] focus:ring-1 focus:ring-[#C99A3E]';
const labelClass = 'block text-xs font-semibold tracking-wide text-white/70 mb-1.5';

/**
 * Store settings: the offers banner shown under the navbar on the home
 * page. The banner is hidden until text is saved here and "Show banner"
 * is on — there is no default offer.
 */
export const AdminSettings: React.FC = () => {
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchOfferBanner().then((result) => {
      if (cancelled) return;
      if (result.settings) {
        setText(result.settings.text);
        setLink(result.settings.link);
        setEnabled(result.settings.enabled);
      }
      setTableMissing(Boolean(result.tableMissing));
      if (result.error && !result.tableMissing) {
        setMsg({ ok: false, text: `Could not load the current banner: ${result.error}` });
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Delivery + Instagram + coupons
  const [deliveryCharge, setDeliveryCharge] = useState('');
  const [freeAbove, setFreeAbove] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [extraMsg, setExtraMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [extraSaving, setExtraSaving] = useState(false);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [couponsMissing, setCouponsMissing] = useState(false);
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [couponForm, setCouponForm] = useState({
    code: '', type: 'percent' as 'percent' | 'flat', value: '', minOrder: '', active: true, expiresAt: ''
  });

  // Loyalty + referral rates
  const [loyaltyForm, setLoyaltyForm] = useState({
    pointsPer100Rupees: String(DEFAULT_LOYALTY_SETTINGS.pointsPer100Rupees),
    pointValueRupees: String(DEFAULT_LOYALTY_SETTINGS.pointValueRupees),
    referralBonusPoints: String(DEFAULT_LOYALTY_SETTINGS.referralBonusPoints),
    refereeDiscountPercent: String(DEFAULT_LOYALTY_SETTINGS.refereeDiscountPercent)
  });
  const [loyaltyMsg, setLoyaltyMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [loyaltySaving, setLoyaltySaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchLoyaltySettings().then(({ settings }) => {
      if (cancelled) return;
      setLoyaltyForm({
        pointsPer100Rupees: String(settings.pointsPer100Rupees),
        pointValueRupees: String(settings.pointValueRupees),
        referralBonusPoints: String(settings.referralBonusPoints),
        refereeDiscountPercent: String(settings.refereeDiscountPercent)
      });
    });
    return () => { cancelled = true; };
  }, []);

  const handleSaveLoyalty = async (e: React.FormEvent) => {
    e.preventDefault();
    const values = {
      pointsPer100Rupees: Number(loyaltyForm.pointsPer100Rupees),
      pointValueRupees: Number(loyaltyForm.pointValueRupees),
      referralBonusPoints: Number(loyaltyForm.referralBonusPoints),
      refereeDiscountPercent: Number(loyaltyForm.refereeDiscountPercent)
    };
    if (Object.values(values).some((v) => !Number.isFinite(v) || v < 0)) {
      setLoyaltyMsg({ ok: false, text: 'All loyalty values must be numbers of 0 or more.' });
      return;
    }
    if (values.refereeDiscountPercent > 100) {
      setLoyaltyMsg({ ok: false, text: 'Referral discount cannot be above 100%.' });
      return;
    }
    setLoyaltySaving(true); setLoyaltyMsg(null);
    const result = await saveLoyaltySettings(values);
    setLoyaltySaving(false);
    if (result.success) {
      setLoyaltyMsg({ ok: true, text: 'Saved loyalty and referral rates.' });
    } else {
      if (result.tableMissing) setTableMissing(true);
      setLoyaltyMsg({ ok: false, text: result.error ?? 'Could not save loyalty rates.' });
    }
  };

  const loadCoupons = async () => {
    const result = await fetchCouponsAdmin();
    setCoupons(result.coupons);
    setCouponsMissing(Boolean(result.tableMissing));
    if (result.error && !result.tableMissing) setCouponMsg({ ok: false, text: result.error });
  };

  useEffect(() => {
    let cancelled = false;
    fetchDeliverySettings().then(({ settings }) => {
      if (cancelled) return;
      setDeliveryCharge(settings.deliveryCharge ? String(settings.deliveryCharge) : '');
      setFreeAbove(settings.freeDeliveryAbove ? String(settings.freeDeliveryAbove) : '');
    });
    fetchInstagramUrl().then((url) => {
      if (!cancelled && url) setInstagramUrl(url);
    });
    void loadCoupons();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveDeliveryInstagram = async (e: React.FormEvent) => {
    e.preventDefault();
    const ig = instagramUrl.trim();
    if (ig && !ig.toLowerCase().startsWith('https://instagram.com/') && !ig.toLowerCase().startsWith('https://www.instagram.com/')) {
      setExtraMsg({ ok: false, text: 'Instagram link must start with https://instagram.com/ (or leave empty to hide it).' });
      return;
    }
    setExtraSaving(true); setExtraMsg(null);
    const delivery = await saveDeliverySettings({
      deliveryCharge: Math.max(0, Number(deliveryCharge) || 0),
      freeDeliveryAbove: Math.max(0, Number(freeAbove) || 0)
    });
    const insta = delivery.success ? await saveInstagramUrl(ig) : delivery;
    setExtraSaving(false);
    if (delivery.success && insta.success) {
      setExtraMsg({ ok: true, text: 'Saved delivery charges and Instagram link.' });
    } else {
      if (delivery.tableMissing || insta.tableMissing) setTableMissing(true);
      setExtraMsg({ ok: false, text: delivery.error ?? insta.error ?? 'Could not save.' });
    }
  };

  const resetCouponForm = () => {
    setEditingCouponId(null);
    setCouponForm({ code: '', type: 'percent', value: '', minOrder: '', active: true, expiresAt: '' });
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(couponForm.value);
    if (!couponForm.code.trim()) { setCouponMsg({ ok: false, text: 'Enter a coupon code.' }); return; }
    if (!Number.isFinite(value) || value <= 0) { setCouponMsg({ ok: false, text: 'Enter a discount value above 0.' }); return; }
    if (couponForm.type === 'percent' && value > 100) { setCouponMsg({ ok: false, text: 'Percent discount cannot be above 100.' }); return; }
    const input: CouponInput = {
      code: couponForm.code,
      type: couponForm.type,
      value,
      min_order: Math.max(0, Number(couponForm.minOrder) || 0),
      active: couponForm.active,
      expires_at: couponForm.expiresAt ? new Date(`${couponForm.expiresAt}T23:59:59`).toISOString() : null
    };
    const result = editingCouponId ? await updateCoupon(editingCouponId, input) : await createCoupon(input);
    if (result.success) {
      setCouponMsg({ ok: true, text: editingCouponId ? 'Coupon updated.' : 'Coupon created. Customers can now use it in the cart.' });
      resetCouponForm();
      await loadCoupons();
    } else {
      if (result.tableMissing) setCouponsMissing(true);
      setCouponMsg({ ok: false, text: result.error ?? 'Could not save coupon.' });
    }
  };

  const handleEditCoupon = (coupon: Coupon) => {
    setEditingCouponId(coupon.id);
    setCouponForm({
      code: coupon.code, type: coupon.type, value: String(coupon.value),
      minOrder: coupon.min_order ? String(coupon.min_order) : '', active: coupon.active,
      expiresAt: coupon.expires_at ? coupon.expires_at.slice(0, 10) : ''
    });
  };

  const handleDeleteCoupon = async (coupon: Coupon) => {
    if (!window.confirm(`Delete coupon ${coupon.code}? Customers will no longer be able to use it.`)) return;
    const result = await deleteCoupon(coupon.id);
    if (result.success) { setCouponMsg({ ok: true, text: `Coupon ${coupon.code} deleted.` }); await loadCoupons(); }
    else setCouponMsg({ ok: false, text: result.error ?? 'Could not delete coupon.' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLink = link.trim();
    if (trimmedLink && !isSafeBannerLink(trimmedLink)) {
      setMsg({
        ok: false,
        text: 'The link must start with https:// (external) or / (a page on this site, e.g. /#shop).'
      });
      return;
    }
    setSaving(true);
    setMsg(null);
    const result = await saveOfferBanner({ text, link, enabled });
    setSaving(false);
    if (result.success) {
      setTableMissing(false);
      setMsg({
        ok: true,
        text:
          enabled && text.trim()
            ? 'Saved. The banner is now showing on the home page.'
            : 'Saved. The banner is hidden (turn on "Show banner" and add text to display it).'
      });
    } else {
      if (result.tableMissing) setTableMissing(true);
      setMsg({ ok: false, text: result.error ?? 'Could not save the banner.' });
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-serif-display text-2xl font-bold text-white flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#C99A3E]" /> Store Settings
        </h1>
        <p className="text-sm text-white/60 mt-1">
          Offers banner, coupons, delivery charges, loyalty points and Instagram link.
        </p>
      </div>

      {tableMissing && (
        <div className="bg-amber-500/10 border border-amber-500/40 text-amber-200 rounded-2xl p-4 text-sm leading-relaxed">
          The offers banner is not switched on yet. Run{' '}
          <code className="font-mono text-xs bg-black/30 px-1.5 py-0.5 rounded">
            supabase/migrations/20261204030000_top_bundle.sql
          </code>{' '}
          in the Supabase SQL Editor (see FIXES_SETUP.md), then save here.
        </div>
      )}

      <section className="bg-[#071A36] border border-white/10 rounded-3xl p-5 sm:p-6">
        <h2 className="font-serif-display text-lg font-bold text-white flex items-center gap-2 mb-1">
          <Megaphone className="w-5 h-5 text-[#C99A3E]" /> Offers banner
        </h2>
        <p className="text-xs text-white/50 mb-5">
          Example: a festival offer or free-delivery message. It stays hidden until you add text
          and turn it on.
        </p>

        {loading ? (
          <p className="text-sm text-white/60 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#C99A3E]" /> Loading current banner&hellip;
          </p>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            {msg && (
              <div
                role="status"
                className={`p-3 rounded-xl text-xs border flex items-start gap-2 ${
                  msg.ok
                    ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                }`}
              >
                {msg.ok && <Check className="w-4 h-4 shrink-0" />}
                <span>{msg.text}</span>
              </div>
            )}
            <div>
              <label htmlFor="banner-text" className={labelClass}>
                Banner text
              </label>
              <input
                id="banner-text"
                type="text"
                maxLength={160}
                placeholder="Your offer message"
                value={text}
                onChange={(e) => setText(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="banner-link" className={labelClass}>
                Link (optional)
              </label>
              <input
                id="banner-link"
                type="text"
                placeholder="/#shop or https://…"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                className={inputClass}
              />
              <p className="text-[11px] text-white/40 mt-1.5">
                Leave empty for a plain message. Use /#shop to send customers to the products.
              </p>
            </div>
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-5 h-5 rounded accent-[#C99A3E]"
              />
              <span className="text-sm font-semibold text-white">Show banner on the home page</span>
            </label>

            {/* Live preview */}
            <div>
              <span className={labelClass}>Preview</span>
              {enabled && text.trim() ? (
                <div className="flex items-center justify-center gap-2 text-center text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#C99A3E] via-[#E5BA55] to-[#C99A3E] text-[#071A36]">
                  <Megaphone className="w-4 h-4 shrink-0" />
                  <span>{text.trim()}</span>
                </div>
              ) : (
                <p className="text-xs text-white/40 bg-[#051329] border border-dashed border-white/15 rounded-xl px-4 py-3 text-center">
                  Banner hidden — add text and turn on “Show banner” to preview it.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 text-[#071A36] font-bold text-sm px-6 py-3 rounded-xl shadow-lg transition-all active:scale-[0.98]"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save banner
            </button>
          </form>
        )}
      </section>

      {/* Delivery charges + Instagram */}
      <section className="bg-[#071A36] border border-white/10 rounded-3xl p-5 sm:p-6">
        <h2 className="font-serif-display text-lg font-bold text-white flex items-center gap-2 mb-1">
          <Truck className="w-5 h-5 text-[#C99A3E]" /> Delivery charges
        </h2>
        <p className="text-xs text-white/50 mb-5">
          Leave empty/0 for no delivery charge. Free-delivery limit applies to the priced
          subtotal after coupon discount. Pickup is always free.
        </p>
        <form onSubmit={handleSaveDeliveryInstagram} className="space-y-4">
          {extraMsg && (
            <div role="status" className={`p-3 rounded-xl text-xs border flex items-start gap-2 ${extraMsg.ok ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200' : 'bg-rose-950/60 border-rose-500/40 text-rose-200'}`}>
              {extraMsg.ok && <Check className="w-4 h-4 shrink-0" />}<span>{extraMsg.text}</span>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="delivery-charge" className={labelClass}>Delivery charge (₹)</label>
              <input id="delivery-charge" type="number" min={0} step="1" placeholder="0 = free delivery"
                value={deliveryCharge} onChange={(e) => setDeliveryCharge(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label htmlFor="free-above" className={labelClass}>Free delivery above (₹)</label>
              <input id="free-above" type="number" min={0} step="1" placeholder="Empty = no free limit"
                value={freeAbove} onChange={(e) => setFreeAbove(e.target.value)} className={inputClass} />
            </div>
          </div>
          <div>
            <label htmlFor="instagram-url" className={labelClass}>
              <span className="inline-flex items-center gap-1.5"><Camera className="w-3.5 h-3.5" /> Instagram profile link</span>
            </label>
            <input id="instagram-url" type="url" placeholder="https://instagram.com/yourshop (empty = hidden)"
              value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} className={inputClass} />
          </div>
          <button type="submit" disabled={extraSaving}
            className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 text-[#071A36] font-bold text-sm px-6 py-3 rounded-xl shadow-lg transition-all active:scale-[0.98]">
            {extraSaving && <Loader2 className="w-4 h-4 animate-spin" />} Save delivery &amp; Instagram
          </button>
        </form>
      </section>

      {/* Loyalty points + referral */}
      <section className="bg-[#071A36] border border-white/10 rounded-3xl p-5 sm:p-6">
        <h2 className="font-serif-display text-lg font-bold text-white flex items-center gap-2 mb-1">
          <Sparkles className="w-5 h-5 text-[#C99A3E]" /> Loyalty points &amp; referral
        </h2>
        <p className="text-xs text-white/50 mb-5">
          Customers earn points when you confirm/deliver their order in Admin → Orders, and can
          spend points in the cart. A referred friend gets the discount below on their first
          order; on confirmation both sides get the bonus points. Balances are in
          Admin → Loyalty Points.
        </p>
        <form onSubmit={handleSaveLoyalty} className="space-y-4">
          {loyaltyMsg && (
            <div role="status" className={`p-3 rounded-xl text-xs border flex items-start gap-2 ${loyaltyMsg.ok ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200' : 'bg-rose-950/60 border-rose-500/40 text-rose-200'}`}>
              {loyaltyMsg.ok && <Check className="w-4 h-4 shrink-0" />}<span>{loyaltyMsg.text}</span>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="loyalty-earn" className={labelClass}>Points earned per ₹100</label>
              <input id="loyalty-earn" type="number" min={0} step="1"
                value={loyaltyForm.pointsPer100Rupees}
                onChange={(e) => setLoyaltyForm({ ...loyaltyForm, pointsPer100Rupees: e.target.value })}
                className={inputClass} />
            </div>
            <div>
              <label htmlFor="loyalty-value" className={labelClass}>Value of 1 point (₹)</label>
              <input id="loyalty-value" type="number" min={0} step="0.5"
                value={loyaltyForm.pointValueRupees}
                onChange={(e) => setLoyaltyForm({ ...loyaltyForm, pointValueRupees: e.target.value })}
                className={inputClass} />
            </div>
            <div>
              <label htmlFor="loyalty-bonus" className={labelClass}>Referral bonus points (both sides)</label>
              <input id="loyalty-bonus" type="number" min={0} step="1"
                value={loyaltyForm.referralBonusPoints}
                onChange={(e) => setLoyaltyForm({ ...loyaltyForm, referralBonusPoints: e.target.value })}
                className={inputClass} />
            </div>
            <div>
              <label htmlFor="loyalty-referee" className={labelClass}>Friend&apos;s first-order discount (%)</label>
              <input id="loyalty-referee" type="number" min={0} max={100} step="1"
                value={loyaltyForm.refereeDiscountPercent}
                onChange={(e) => setLoyaltyForm({ ...loyaltyForm, refereeDiscountPercent: e.target.value })}
                className={inputClass} />
            </div>
          </div>
          <button type="submit" disabled={loyaltySaving}
            className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 text-[#071A36] font-bold text-sm px-6 py-3 rounded-xl shadow-lg transition-all active:scale-[0.98]">
            {loyaltySaving && <Loader2 className="w-4 h-4 animate-spin" />} Save loyalty rates
          </button>
        </form>
      </section>

      {/* Coupons */}
      <section className="bg-[#071A36] border border-white/10 rounded-3xl p-5 sm:p-6">
        <h2 className="font-serif-display text-lg font-bold text-white flex items-center gap-2 mb-1">
          <TicketPercent className="w-5 h-5 text-[#C99A3E]" /> Coupons
        </h2>
        <p className="text-xs text-white/50 mb-5">
          Create discount codes customers can apply in the cart. No coupon exists until you create one.
        </p>
        {couponsMissing && (
          <div className="mb-4 bg-amber-500/10 border border-amber-500/40 text-amber-200 rounded-2xl p-4 text-sm">
            Coupons are not switched on yet — run the top-bundle migration (see FIXES_SETUP.md).
          </div>
        )}
        {couponMsg && (
          <div role="status" className={`mb-4 p-3 rounded-xl text-xs border flex items-start gap-2 ${couponMsg.ok ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200' : 'bg-rose-950/60 border-rose-500/40 text-rose-200'}`}>
            {couponMsg.ok && <Check className="w-4 h-4 shrink-0" />}<span>{couponMsg.text}</span>
          </div>
        )}
        <form onSubmit={handleSaveCoupon} className="space-y-4 mb-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="coupon-code" className={labelClass}>Code</label>
              <input id="coupon-code" type="text" placeholder="e.g. FEST10" value={couponForm.code}
                onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="coupon-type" className={labelClass}>Discount type</label>
              <select id="coupon-type" value={couponForm.type}
                onChange={(e) => setCouponForm({ ...couponForm, type: e.target.value as 'percent' | 'flat' })} className={inputClass}>
                <option value="percent">Percent (%)</option>
                <option value="flat">Flat amount (₹)</option>
              </select>
            </div>
            <div>
              <label htmlFor="coupon-value" className={labelClass}>{couponForm.type === 'percent' ? 'Percent off' : 'Amount off (₹)'}</label>
              <input id="coupon-value" type="number" min={0} step="1" value={couponForm.value}
                onChange={(e) => setCouponForm({ ...couponForm, value: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="coupon-min" className={labelClass}>Minimum order (₹, optional)</label>
              <input id="coupon-min" type="number" min={0} step="1" value={couponForm.minOrder}
                onChange={(e) => setCouponForm({ ...couponForm, minOrder: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="coupon-expires" className={labelClass}>Expires on (optional)</label>
              <input id="coupon-expires" type="date" value={couponForm.expiresAt}
                onChange={(e) => setCouponForm({ ...couponForm, expiresAt: e.target.value })}
                className={`${inputClass} [color-scheme:dark]`} />
            </div>
            <label className="flex items-center gap-3 cursor-pointer select-none pt-6">
              <input type="checkbox" checked={couponForm.active}
                onChange={(e) => setCouponForm({ ...couponForm, active: e.target.checked })}
                className="w-5 h-5 rounded accent-[#C99A3E]" />
              <span className="text-sm font-semibold text-white">Active</span>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] font-bold text-sm px-6 py-3 rounded-xl shadow-lg transition-all active:scale-[0.98]">
              {editingCouponId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingCouponId ? 'Update coupon' : 'Create coupon'}
            </button>
            {editingCouponId && (
              <button type="button" onClick={resetCouponForm} className="inline-flex items-center gap-2 bg-[#0A2540] border border-white/15 text-white font-bold text-sm px-5 py-3 rounded-xl">
                <X className="w-4 h-4" /> Cancel edit
              </button>
            )}
          </div>
        </form>
        {coupons.length === 0 ? (
          <p className="text-sm text-white/50">No coupons yet.</p>
        ) : (
          <ul className="space-y-3">
            {coupons.map((coupon) => (
              <li key={coupon.id} className="flex flex-wrap items-center gap-3 bg-[#051329] border border-white/10 rounded-2xl p-4">
                <div className="flex-1 min-w-[180px]">
                  <p className="font-bold text-white">{coupon.code}
                    <span className={`ml-2 text-[11px] font-bold uppercase px-2 py-0.5 rounded-full border ${coupon.active ? 'bg-[#277A45]/20 text-[#4ade80] border-[#277A45]/40' : 'bg-white/5 text-white/50 border-white/15'}`}>
                      {coupon.active ? 'Active' : 'Inactive'}
                    </span>
                  </p>
                  <p className="text-xs text-white/50 mt-0.5">
                    {coupon.type === 'percent' ? `${coupon.value}% off` : `₹${coupon.value} off`}
                    {coupon.min_order ? ` • min order ₹${coupon.min_order}` : ''}
                    {coupon.expires_at ? ` • expires ${coupon.expires_at.slice(0, 10)}` : ''}
                  </p>
                </div>
                <button onClick={() => handleEditCoupon(coupon)} className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#0A2540] border border-white/15 text-white px-4 py-2.5 rounded-full">
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </button>
                <button onClick={() => void handleDeleteCoupon(coupon)} className="inline-flex items-center gap-1.5 text-xs font-bold bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-2.5 rounded-full">
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default AdminSettings;
