import React, { useState, useEffect } from 'react';
import {
  X,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  MessageSquare,
  Sparkles,
  ArrowRight,
  Package,
  Check,
  ShoppingBasket,
  CreditCard,
  Smartphone,
  Loader2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useCart } from '../context/CartContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import {
  saveCustomerOrderWithId,
  createUpiPaymentOrder,
  markOrderPaidUnverified
} from '../services/customerService';
import {
  fetchLoyaltyAccount,
  fetchLoyaltySettings,
  fetchReferralEligibility,
  redeemPointsForOrder,
  DEFAULT_LOYALTY_SETTINGS,
  type ReferralEligibility
} from '../services/loyaltyService';
import type { CheckoutDetails } from '../services/customerService';
import { Link } from 'react-router-dom';
import type { CartItem, Coupon, DeliverySettings, LoyaltySettings } from '../types';
import { validateCoupon, computeDiscount } from '../services/couponService';
import { fetchDeliverySettings, computeDeliveryCharge } from '../services/siteSettingsService';
import { fetchDefaultAddress } from '../services/addressService';
import { useLanguage } from '../context/LanguageContext';

type CheckoutFieldErrors = Partial<
  Record<'customerName' | 'customerPhone' | 'deliveryAddress' | 'neededDate', string>
>;

interface PaidOrderSnapshot {
  orderId: string;
  amount: number;
  utr: string;
  name: string;
  phone: string;
}

/** Accepts a 10-digit Indian mobile, with optional +91 / 91 / 0 prefix. */
const normalizeIndianPhone = (raw: string): string | null => {
  let value = raw.trim().replace(/[\s()-]/g, '');
  if (value.startsWith('+91')) value = value.slice(3);
  else if (/^91\d{10}$/.test(value)) value = value.slice(2);
  else if (/^0\d{10}$/.test(value)) value = value.slice(1);
  return /^\d{10}$/.test(value) ? `+91${value}` : null;
};

/** Today as YYYY-MM-DD in local time (for the date input's min). */
const todayLocalISO = (): string => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const formatNeededDate = (isoDate: string): string => {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

interface CartDrawerProps {
  isOpen?: boolean;
  onClose?: () => void;
  items?: CartItem[];
  onUpdateQuantity?: (productId: string, delta: number) => void;
  onRemoveItem?: (productId: string) => void;
  onClearCart?: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen: propIsOpen,
  onClose: propOnClose,
  items: propItems,
  onUpdateQuantity: propOnUpdateQuantity,
  onRemoveItem: propOnRemoveItem,
  onClearCart: propOnClearCart
}) => {
  const cart = useCart();
  const { user, profile, updateProfile } = useCustomerAuth();
  const { t } = useLanguage();

  // Support both context and props
  const isOpen = propIsOpen !== undefined ? propIsOpen : cart.isOpen;
  const onClose = propOnClose || cart.closeCart;
  const items = propItems !== undefined ? propItems : cart.items;
  const onUpdateQuantity = propOnUpdateQuantity || cart.updateQuantity;
  const onRemoveItem = propOnRemoveItem || cart.removeItem;
  const onClearCart = propOnClearCart || cart.clearCart;

  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [whatsappSentNotice, setWhatsappSentNotice] = useState(false);
  const [orderSavedNotice, setOrderSavedNotice] = useState(false);
  const [paymentSheetOpen, setPaymentSheetOpen] = useState(false);
  const [paymentOrderId, setPaymentOrderId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [utr, setUtr] = useState('');
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paidNotice, setPaidNotice] = useState(false);
  const [paidFailed, setPaidFailed] = useState(false);
  const [paidOrder, setPaidOrder] = useState<PaidOrderSnapshot | null>(null);

  // Checkout details (required for both UPI payment and WhatsApp enquiry,
  // so the shop can confirm availability/price and pickup or delivery).
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [fulfilmentType, setFulfilmentType] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [neededDate, setNeededDate] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [checkoutErrors, setCheckoutErrors] = useState<CheckoutFieldErrors>({});
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [deliverySettings, setDeliverySettings] = useState<DeliverySettings>({
    deliveryCharge: 0,
    freeDeliveryAbove: 0
  });
  // Loyalty points + first-order referral discount (fail soft pre-migration).
  const [loyaltySettings, setLoyaltySettings] = useState<LoyaltySettings>(
    DEFAULT_LOYALTY_SETTINGS
  );
  const [pointsBalance, setPointsBalance] = useState(0);
  const [referral, setReferral] = useState<ReferralEligibility>({
    eligible: false,
    referralCode: null
  });
  const [pointsInput, setPointsInput] = useState('');
  const [appliedPoints, setAppliedPoints] = useState(0);
  const [pointsMsg, setPointsMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Prefill from the saved customer profile (or sign-up details) without
  // overwriting anything the customer has already typed.
  useEffect(() => {
    const metadataName =
      typeof user?.user_metadata?.name === 'string' ? user.user_metadata.name : '';
    const metadataPhone =
      typeof user?.user_metadata?.phone === 'string' ? user.user_metadata.phone : '';
    const profileName = profile?.name || metadataName;
    const profilePhone = profile?.phone || metadataPhone;
    const profileAddress = profile?.address || '';
    if (profileName) setCustomerName((prev) => prev || profileName);
    if (profilePhone) setCustomerPhone((prev) => prev || profilePhone);
    if (profileAddress) setDeliveryAddress((prev) => prev || profileAddress);
  }, [profile, user]);

  useEffect(() => {
    if (profile?.marketing_consent) setMarketingConsent(true);
  }, [profile]);

  // Delivery pricing from admin settings (0 until owner sets it).
  useEffect(() => {
    let cancelled = false;
    fetchDeliverySettings().then(({ settings }) => {
      if (!cancelled) setDeliverySettings(settings);
    });
    return () => { cancelled = true; };
  }, []);

  // Loyalty settings, points balance and referral eligibility.
  useEffect(() => {
    let cancelled = false;
    fetchLoyaltySettings().then(({ settings }) => {
      if (!cancelled) setLoyaltySettings(settings);
    });
    if (user) {
      fetchLoyaltyAccount(user.id).then((account) => {
        if (!cancelled) setPointsBalance(account.balance);
      });
      fetchReferralEligibility(user.id).then((result) => {
        if (!cancelled) setReferral(result);
      });
    } else {
      setPointsBalance(0);
      setReferral({ eligible: false, referralCode: null });
      setAppliedPoints(0);
    }
    return () => { cancelled = true; };
  }, [user, isOpen]);

  // Prefill checkout from the customer's default saved address (empty fields only).
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchDefaultAddress(user.id).then((address) => {
      if (cancelled || !address) return;
      if (address.name) setCustomerName((prev) => prev || address.name!);
      if (address.phone) setCustomerPhone((prev) => prev || address.phone!);
      if (address.address) setDeliveryAddress((prev) => prev || address.address);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [user]);

  // Close drawer on Escape key
  useEffect(() => {
    if (!isOpen) {
      setShowClearConfirm(false);
      setWhatsappSentNotice(false);
      setOrderSavedNotice(false);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Total items represents sum of all product quantities (e.g. 5 balloons + 1 cake topper = 6)
  const totalItems = items.reduce((acc, item) => acc + (item.quantity || 1), 0);

  // Separate priced vs price-on-request items for transparent pricing
  const pricedItems = items.filter(
    (item) => item.product.numericPrice > 0 && item.product.price !== 'Price on Request'
  );
  const requestItems = items.filter(
    (item) => item.product.price === 'Price on Request' || item.product.numericPrice <= 0
  );

  const requestQuantity = requestItems.reduce((acc, item) => acc + (item.quantity || 1), 0);

  const knownSubtotal = pricedItems.reduce(
    (acc, item) => acc + item.product.numericPrice * item.quantity,
    0
  );

  const couponMeetsMinimum =
    appliedCoupon !== null && knownSubtotal >= (appliedCoupon.min_order || 0);
  const discountAmount =
    appliedCoupon && couponMeetsMinimum ? computeDiscount(appliedCoupon, knownSubtotal) : 0;
  // First-order referral discount (referred customers only, priced items).
  const referralDiscount =
    referral.eligible && loyaltySettings.refereeDiscountPercent > 0
      ? Math.min(
          Math.round((knownSubtotal * loyaltySettings.refereeDiscountPercent) / 100),
          Math.max(0, knownSubtotal - discountAmount)
        )
      : 0;
  const deliveryChargeAmount = computeDeliveryCharge(
    deliverySettings,
    fulfilmentType,
    Math.max(0, knownSubtotal - discountAmount - referralDiscount)
  );
  // Order rows are stored with this pre-points total; redeem_points_for_order
  // then deducts the points and reduces the stored total server-side.
  const prePointsTotal = Math.max(
    0,
    knownSubtotal - discountAmount - referralDiscount + deliveryChargeAmount
  );
  const maxRedeemablePoints =
    loyaltySettings.pointValueRupees > 0
      ? Math.min(pointsBalance, Math.floor(prePointsTotal / loyaltySettings.pointValueRupees))
      : 0;
  const pointsToRedeem = Math.min(appliedPoints, maxRedeemablePoints);
  const pointsDiscount =
    Math.round(pointsToRedeem * loyaltySettings.pointValueRupees * 100) / 100;
  const payableTotal = Math.max(0, prePointsTotal - pointsDiscount);

  const handleApplyCoupon = async () => {
    if (couponBusy) return;
    setCouponBusy(true);
    setCouponMsg(null);
    const result = await validateCoupon(couponInput, knownSubtotal);
    setCouponBusy(false);
    if (result.coupon) {
      setAppliedCoupon(result.coupon);
      setCouponMsg({
        ok: true,
        text: `Coupon ${result.coupon.code} applied — you save ₹${result.discount.toLocaleString('en-IN')}.`
      });
    } else {
      setAppliedCoupon(null);
      setCouponMsg({ ok: false, text: result.error ?? 'This coupon code is not valid.' });
    }
  };

  const handleApplyPoints = () => {
    const requested = Math.floor(Number(pointsInput));
    if (!Number.isFinite(requested) || requested <= 0) {
      setPointsMsg({ ok: false, text: 'Enter how many points to use.' });
      return;
    }
    const applied = Math.min(requested, maxRedeemablePoints);
    if (applied <= 0) {
      setPointsMsg({ ok: false, text: 'No points can be used on this order yet.' });
      return;
    }
    setAppliedPoints(applied);
    setPointsInput(String(applied));
    setPointsMsg({
      ok: true,
      text: `${applied} points applied — you save ₹${(
        Math.round(applied * loyaltySettings.pointValueRupees * 100) / 100
      ).toLocaleString('en-IN')}. Points are deducted when the order is placed.`
    });
  };

  const handleRemovePoints = () => {
    setAppliedPoints(0);
    setPointsInput('');
    setPointsMsg(null);
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponMsg(null);
  };

  const clearCheckoutError = (field: keyof CheckoutFieldErrors) => {
    setCheckoutErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  /**
   * Validates the checkout details form. Returns the details to pass to
   * saveCustomerOrder / createUpiPaymentOrder, or null (with inline errors
   * shown and focus moved to the first problem field).
   */
  const validateCheckoutDetails = (): CheckoutDetails | null => {
    const errors: CheckoutFieldErrors = {};
    const name = customerName.trim();
    const phone = normalizeIndianPhone(customerPhone);
    const address = deliveryAddress.trim();

    if (!name) errors.customerName = 'Please enter your name.';
    if (!phone) {
      errors.customerPhone =
        'Please enter a valid 10-digit mobile number (you may add +91 at the start).';
    }
    if (fulfilmentType === 'delivery' && !address) {
      errors.deliveryAddress = 'Please enter your delivery address.';
    }
    if (neededDate && neededDate < todayLocalISO()) {
      errors.neededDate = 'Please choose today or a future date.';
    }

    setCheckoutErrors(errors);
    const firstErrorField = (
      ['customerName', 'customerPhone', 'deliveryAddress', 'neededDate'] as const
    ).find((field) => errors[field]);
    if (firstErrorField || !phone) {
      if (firstErrorField) {
        document.getElementById(`checkout-${firstErrorField}`)?.focus();
      }
      return null;
    }

    return {
      customerName: name,
      customerPhone: phone,
      fulfilmentType,
      ...(fulfilmentType === 'delivery' ? { deliveryAddress: address } : {}),
      ...(neededDate ? { neededDate } : {}),
      ...(orderNotes.trim() ? { orderNotes: orderNotes.trim() } : {}),
      ...(appliedCoupon && discountAmount > 0
        ? { couponCode: appliedCoupon.code, discountAmount }
        : {}),
      ...(deliveryChargeAmount > 0 ? { deliveryCharge: deliveryChargeAmount } : {}),
      ...(referralDiscount > 0 && referral.referralCode
        ? { referralCodeUsed: referral.referralCode, referralDiscount }
        : {}),
      marketingConsent
    };
  };

  const checkoutInputClass = (hasError: boolean) =>
    `w-full bg-[#071A36] border rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[#C99A3E] ${
      hasError ? 'border-red-400' : 'border-white/15'
    }`;
  const checkoutLabelClass = 'block text-[11px] font-semibold text-gray-200 mb-1';
  const checkoutErrorClass = 'text-[11px] text-red-300 mt-1';

  // Generate clean, human-readable WhatsApp Enquiry Message
  const handleEnquireWhatsApp = () => {
    if (items.length === 0) return;
    const checkout = validateCheckoutDetails();
    if (!checkout) return;

    try {
      confetti({
        particleCount: 80,
        spread: 85,
        origin: { y: 0.5 },
        colors: ['#C99A3E', '#25D366', '#C2185B', '#F8F3E8']
      });
    } catch {}

    const itemListText = items
      .map((item, idx) => {
        const cat =
          item.product.mainCategory +
          (item.product.subCategory ? ` > ${item.product.subCategory}` : '');
        const hasPrice =
          item.product.numericPrice > 0 && item.product.price !== 'Price on Request';
        const priceStr = hasPrice
          ? `₹${item.product.numericPrice.toLocaleString('en-IN')} / ${item.product.unit || 'unit'}`
          : 'Price on Request';

        return `${idx + 1}. *${item.product.name}*\n   Quantity: ${item.quantity}\n   Category: ${cat}\n   Unit: ${item.product.unit || '1 Piece'}\n   Price: ${priceStr}`;
      })
      .join('\n\n');

    let summaryBlock = `\n\n*Total Quantity:* ${totalItems} ${totalItems === 1 ? 'item' : 'items'} (${items.length} ${items.length === 1 ? 'product' : 'products'})`;
    if (pricedItems.length > 0 && requestItems.length === 0) {
      summaryBlock += `\n*Known Item Value:* ₹${knownSubtotal.toLocaleString('en-IN')}`;
    } else if (pricedItems.length > 0 && requestItems.length > 0) {
      summaryBlock += `\n*Known Item Value:* ₹${knownSubtotal.toLocaleString('en-IN')}\n*Additional Items:* ${requestQuantity} ${requestQuantity === 1 ? 'item' : 'items'} (${requestItems.length} ${requestItems.length === 1 ? 'product' : 'products'}, Price on Request)`;
    } else {
      summaryBlock += `\n*Estimated Price:* Price on Request (To be confirmed by store)`;
    }

    if (appliedCoupon && discountAmount > 0) {
      summaryBlock += `\n*Coupon ${appliedCoupon.code}:* -₹${discountAmount.toLocaleString('en-IN')}`;
    }
    if (referralDiscount > 0) {
      summaryBlock += `\n*Referral discount (${loyaltySettings.refereeDiscountPercent}% first order${referral.referralCode ? `, code ${referral.referralCode}` : ''}):* -₹${referralDiscount.toLocaleString('en-IN')}`;
    }
    if (pointsToRedeem > 0 && pointsDiscount > 0) {
      summaryBlock += `\n*Loyalty points (${pointsToRedeem} points):* -₹${pointsDiscount.toLocaleString('en-IN')}`;
    }
    if (checkout.fulfilmentType === 'delivery') {
      summaryBlock += deliveryChargeAmount > 0
        ? `\n*Delivery Charge:* ₹${deliveryChargeAmount.toLocaleString('en-IN')}`
        : `\n*Delivery Charge:* Free`;
    }
    if (pricedItems.length > 0) {
      summaryBlock += `\n*Payable Total (known items):* ₹${payableTotal.toLocaleString('en-IN')}`;
    }

    const detailsLines = [
      '*My Details:*',
      `Name: ${checkout.customerName}`,
      `Phone: ${checkout.customerPhone}`,
      checkout.fulfilmentType === 'delivery'
        ? `Delivery Address: ${checkout.deliveryAddress}`
        : 'Pickup: From store (Opposite Agarwal & Sons Grocery)',
      ...(checkout.neededDate ? [`Needed By: ${formatNeededDate(checkout.neededDate)}`] : []),
      ...(checkout.orderNotes ? [`Notes: ${checkout.orderNotes}`] : [])
    ];

    const message = [
      'Hello Shri Shyam Celebrations,',
      '',
      'I would like to enquire about the following products from your website:',
      '',
      itemListText,
      summaryBlock,
      '',
      ...detailsLines,
      '',
      'Please share the current price and availability for these items.',
      '',
      'Thank you.'
    ].join('\n');

    // WhatsApp URL with existing primary phone number
    const whatsappUrl = `https://wa.me/919800312493?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');

    // Logged-in customers: save this enquiry to their order history.
    // Done after window.open so popup blockers never eat the WhatsApp tab.
    if (user) {
      if (marketingConsent && !profile?.marketing_consent) {
        void updateProfile({ marketing_consent: true });
      }
      void saveCustomerOrderWithId(
        user.id,
        items,
        pricedItems.length > 0 ? prePointsTotal : null,
        checkout
      ).then(async (orderId) => {
        setOrderSavedNotice(orderId !== null);
        if (orderId && pointsToRedeem > 0) {
          const redeemed = await redeemPointsForOrder(orderId, pointsToRedeem);
          if (redeemed.success) {
            setPointsBalance((prev) => Math.max(0, prev - pointsToRedeem));
            handleRemovePoints();
          } else {
            setPointsMsg({
              ok: false,
              text: `Your enquiry was sent, but points could not be deducted (${redeemed.error ?? 'please tell the shop on WhatsApp'}).`
            });
          }
        }
      });
    }

    // Show persistent post-enquiry feedback without wiping the cart
    setWhatsappSentNotice(true);
  };

  // UPI payments: Pay Now opens GPay / PhonePe / any UPI app via deep link.
  const upiId = (import.meta.env.VITE_UPI_ID as string | undefined)?.trim() ?? '';
  const upiConfigured = upiId.includes('@') && !upiId.startsWith('your-upi-id');
  const canPayOnline = items.length > 0 && requestItems.length === 0 && payableTotal > 0;

  const upiLink = (scheme: string) => {
    const ref = paymentOrderId ? paymentOrderId.slice(0, 8) : '';
    const query =
      `pa=${upiId}` +
      `&pn=${encodeURIComponent('Shri Shyam Celebrations')}` +
      `&am=${paymentAmount.toFixed(2)}` +
      `&cu=INR` +
      `&tn=${encodeURIComponent(`Shri Shyam order ${ref}`)}`;
    return `${scheme}?${query}`;
  };

  const handlePayNow = async () => {
    if (!user || !canPayOnline || paymentBusy) return;
    const checkout = validateCheckoutDetails();
    if (!checkout) return;
    setPaymentError(null);
    setPaidNotice(false);
    setPaidFailed(false);
    setPaidOrder(null);
    if (!upiConfigured) {
      setPaymentError(
        'Online payment is being set up. Please enquire on WhatsApp for now — we will confirm your order there.'
      );
      return;
    }
    setPaymentBusy(true);
    if (marketingConsent && !profile?.marketing_consent) {
      void updateProfile({ marketing_consent: true });
    }
    const orderId = await createUpiPaymentOrder(user.id, items, prePointsTotal, checkout);
    if (!orderId) {
      setPaymentBusy(false);
      setPaymentError(
        'Could not create your order just now. Please try again, or enquire on WhatsApp.'
      );
      return;
    }
    // Deduct points server-side before payment; the RPC reduces the stored
    // order total. If it fails, the customer pays the pre-points total.
    let amountToPay = prePointsTotal;
    if (pointsToRedeem > 0) {
      const redeemed = await redeemPointsForOrder(orderId, pointsToRedeem);
      if (redeemed.success) {
        amountToPay = redeemed.new_total ?? payableTotal;
        setPointsBalance((prev) => Math.max(0, prev - pointsToRedeem));
        handleRemovePoints();
      } else {
        setPaymentError(
          `Points could not be applied (${redeemed.error ?? 'unknown error'}), so the total below is without points discount.`
        );
      }
    }
    setPaymentBusy(false);
    setPaymentOrderId(orderId);
    setPaymentAmount(amountToPay);
    setPaymentMethod('upi');
    setUtr('');
    setPaymentSheetOpen(true);
  };

  const handleIHavePaid = async () => {
    if (!user || !paymentOrderId || paymentBusy) return;
    const snapshot: PaidOrderSnapshot = {
      orderId: paymentOrderId,
      amount: paymentAmount,
      utr: utr.trim(),
      name: customerName.trim(),
      phone: normalizeIndianPhone(customerPhone) ?? customerPhone.trim()
    };
    setPaidOrder(snapshot);
    setPaymentBusy(true);
    const ok = await markOrderPaidUnverified(user.id, paymentOrderId, utr, paymentMethod);
    setPaymentBusy(false);
    setPaymentSheetOpen(false);
    if (ok) {
      setPaymentError(null);
      setPaidFailed(false);
      setPaidNotice(true);
    } else {
      setPaidNotice(false);
      setPaidFailed(true);
      setPaymentError(
        'We could not update your order online, so your payment is not confirmed yet. Please share your payment screenshot on WhatsApp so we can verify and confirm your order.'
      );
    }
  };

  const paidWhatsAppUrl = (snapshot: PaidOrderSnapshot) => {
    const lines = [
      'Hello Shri Shyam Celebrations,',
      '',
      `I have paid ₹${snapshot.amount.toLocaleString('en-IN')} via UPI for my order.`,
      `Order Reference: ${snapshot.orderId}`,
      ...(snapshot.utr ? [`UTR / Transaction ID: ${snapshot.utr}`] : []),
      `Name: ${snapshot.name}`,
      `Phone: ${snapshot.phone}`,
      '',
      'Please confirm my order. Thank you.'
    ];
    return `https://wa.me/919800312493?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  const handleConfirmClear = () => {
    onClearCart();
    setShowClearConfirm(false);
  };

  const handleBrowseCatalog = () => {
    onClose();
    const shopEl = document.getElementById('shop');
    if (shopEl) {
      shopEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-heading"
      className="fixed inset-0 z-50 overflow-hidden animate-fadeIn"
    >
      {/* Backdrop overlay */}
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Container (Right side on Desktop, Full screen / near full screen on Mobile) */}
      <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-10">
        <div className="w-screen max-w-md md:max-w-lg bg-[#071A36] border-l border-[#C99A3E]/30 text-white shadow-2xl flex flex-col justify-between h-full">
          
          {/* 1. Header */}
          <div className="p-4 sm:p-5 bg-[#0B2545] border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#C99A3E]/20 border border-[#C99A3E]/30 flex items-center justify-center text-[#C99A3E]">
                <ShoppingBag className="w-5 h-5 text-[#C99A3E]" />
              </div>
              <div>
                <h2 id="cart-drawer-heading" className="font-serif-display font-bold text-base sm:text-lg text-white">
                  {t('cart.title')}
                </h2>
                <p className="text-xs text-gray-300">
                  {totalItems} {totalItems === 1 ? 'Item' : 'Items'} selected ({items.length} {items.length === 1 ? 'product' : 'products'})
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              aria-label="Close enquiry cart"
              className="p-2 text-gray-400 hover:text-white rounded-full hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-[#C99A3E]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 2. Post-WhatsApp Feedback Banner */}
          {whatsappSentNotice && (
            <div className="p-3 bg-emerald-950/90 border-b border-emerald-500/40 px-4 flex items-start gap-2.5 text-xs text-emerald-200">
              <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold text-emerald-300">Enquiry prepared in WhatsApp!</p>
                <p className="text-[11px] text-emerald-200/90">
                  Your items remain safely in this cart. You may continue browsing or clear when done.
                  {orderSavedNotice && ' This enquiry is saved in your account order history.'}
                </p>
              </div>
              <button
                onClick={() => setWhatsappSentNotice(false)}
                aria-label="Dismiss notice"
                className="text-emerald-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 3. Items List */}
          <div className="p-3 sm:p-5 flex-1 overflow-y-auto space-y-3 sm:space-y-4">
            {items.length === 0 ? (
              /* Professional Empty State */
              <div className="text-center py-16 px-4 space-y-4 my-auto">
                <div className="w-16 h-16 rounded-2xl bg-[#0B2545] border border-[#C99A3E]/30 flex items-center justify-center mx-auto text-gray-400">
                  <ShoppingBasket className="w-8 h-8 text-[#C99A3E]" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-serif-display font-semibold text-lg text-white">
                    {t('cart.empty')}
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-400 max-w-xs mx-auto leading-relaxed">
                    Browse our products and add items you're interested in to send a combined WhatsApp enquiry.
                  </p>
                </div>
                <button
                  onClick={handleBrowseCatalog}
                  aria-label="Browse products catalog"
                  className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] font-bold text-xs sm:text-sm px-6 py-3 rounded-xl shadow-lg transition-transform active:scale-95"
                >
                  <Package className="w-4 h-4" />
                  <span>{t('cart.browseProducts')}</span>
                </button>
              </div>
            ) : (
              items.map((item) => {
                const hasPrice =
                  item.product.numericPrice > 0 && item.product.price !== 'Price on Request';
                const subCategoryLabel = item.product.subCategory || item.product.mainCategory;

                return (
                  <div
                    key={item.product.id}
                    className="p-3 sm:p-3.5 bg-[#0B2545] border border-white/10 rounded-2xl flex items-center gap-3 justify-between shadow-md hover:border-[#C99A3E]/40 transition-colors"
                  >
                    {/* Thumbnail Image (Aspect-square, uncropped object-contain) */}
                    <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-xl bg-[#051329] border border-white/10 p-1 flex items-center justify-center shrink-0">
                      <img
                        src={item.product.image}
                        alt={item.product.name}
                        decoding="async"
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          if (target.src.includes('category_')) return;
                          target.src =
                            item.product.mainCategory === 'Disposable Items'
                              ? '/assets/category_disposables.jpg'
                              : item.product.mainCategory === 'Birthday & Party Items'
                              ? '/assets/category_balloons.jpg'
                              : '/assets/category_cakes.jpg';
                        }}
                      />
                    </div>

                    {/* Product Details & Controls */}
                    <div className="flex-1 min-w-0 pr-1">
                      <h4
                        className="text-xs sm:text-sm font-bold text-white truncate"
                        title={item.product.name}
                      >
                        {item.product.name}
                      </h4>

                      <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-[#C99A3E] font-medium my-0.5 truncate">
                        <span>{subCategoryLabel}</span>
                        {item.product.unit && (
                          <>
                            <span className="text-gray-500">•</span>
                            <span className="text-gray-300">{item.product.unit}</span>
                          </>
                        )}
                      </div>

                      {/* Truthful Price Display */}
                      <div className="text-[11px] text-gray-300">
                        {hasPrice ? (
                          <div className="flex items-baseline gap-1">
                            <span className="font-semibold text-white">
                              ₹{item.product.numericPrice.toLocaleString('en-IN')}
                            </span>
                            <span className="text-[10px] text-gray-400">× {item.quantity}</span>
                            <span className="text-[#C99A3E] font-bold ml-1 text-xs">
                              = ₹{(item.product.numericPrice * item.quantity).toLocaleString('en-IN')}
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#C99A3E] text-[11px] font-medium bg-[#071A36] px-2 py-0.5 rounded border border-[#C99A3E]/20">
                            <Sparkles className="w-2.5 h-2.5 text-[#C99A3E]" />
                            <span>Price on Request × {item.quantity}</span>
                          </span>
                        )}
                      </div>

                      {/* Quantity Controls */}
                      <div className="flex items-center gap-2.5 mt-2">
                        <div className="flex items-center bg-[#071A36] border border-white/10 rounded-lg p-0.5">
                          <button
                            onClick={() => onUpdateQuantity(item.product.id, -1)}
                            disabled={item.quantity <= 1}
                            aria-label={`Decrease quantity for ${item.product.name}`}
                            className="w-7 h-7 rounded-md text-white flex items-center justify-center hover:bg-[#C99A3E] hover:text-[#071A36] transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-white"
                          >
                            <Minus className="w-3 h-3" />
                          </button>

                          <span
                            className="text-xs font-bold text-white w-7 text-center select-none"
                            aria-label={`Quantity: ${item.quantity}`}
                          >
                            {item.quantity}
                          </span>

                          <button
                            onClick={() => onUpdateQuantity(item.product.id, 1)}
                            aria-label={`Increase quantity for ${item.product.name}`}
                            className="w-7 h-7 rounded-md text-white flex items-center justify-center hover:bg-[#C99A3E] hover:text-[#071A36] transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="text-[10px] text-gray-400">
                          {item.quantity > 1 ? `${item.quantity} items` : '1 item'}
                        </span>
                      </div>
                    </div>

                    {/* Remove Action Button */}
                    <button
                      onClick={() => onRemoveItem(item.product.id)}
                      aria-label={`Remove ${item.product.name} from cart`}
                      className="text-gray-400 hover:text-[#C2185B] p-2 rounded-lg hover:bg-white/5 transition-colors shrink-0"
                      title="Remove product"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* 4. Footer Pricing & WhatsApp Enquiry Section */}
          {items.length > 0 && (
            <div className="p-4 sm:p-5 bg-[#0B2545] border-t border-white/10 space-y-3.5 shrink-0 overflow-y-auto max-h-[74dvh]">
              
              {/* Pricing Breakdown */}
              <div className="space-y-1.5 bg-[#071A36] p-3.5 rounded-xl border border-white/10">
                <div className="flex items-center justify-between text-xs text-gray-300">
                  <span>Selected Products:</span>
                  <span className="font-bold text-white">
                    {items.length} {items.length === 1 ? 'product' : 'products'} ({totalItems} {totalItems === 1 ? 'item' : 'items'} total)
                  </span>
                </div>

                {pricedItems.length > 0 && (
                  <div className="flex items-center justify-between text-xs text-gray-300">
                    <span>Known item value:</span>
                    <span className="font-bold text-sm text-[#C99A3E]">
                      ₹{knownSubtotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                {requestItems.length > 0 && (
                  <div className="flex items-center justify-between text-xs text-amber-300/90">
                    <span>Additional items:</span>
                    <span className="font-semibold text-[11px]">
                      {requestItems.length} {requestItems.length === 1 ? 'product' : 'products'} ({requestQuantity} {requestQuantity === 1 ? 'item' : 'items'}, Price on Request)
                    </span>
                  </div>
                )}

                <div className="pt-1.5 border-t border-white/5 text-[11px] text-gray-400 flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[#C99A3E] shrink-0" />
                  <span>
                    {requestItems.length === items.length
                      ? 'Price will be confirmed by Shri Shyam Celebrations on WhatsApp.'
                      : 'Final shop pricing & availability confirmed on WhatsApp.'}
                  </span>
                </div>
              </div>


              {/* Coupon + payable breakdown */}
              <div className="space-y-2.5 bg-[#071A36] p-3.5 rounded-xl border border-white/10">
                {appliedCoupon ? (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-emerald-300">
                      Coupon {appliedCoupon.code} applied
                      {discountAmount > 0 ? ` — saving ₹${discountAmount.toLocaleString('en-IN')}` : ''}
                    </span>
                    <button type="button" onClick={handleRemoveCoupon}
                      className="text-gray-300 hover:text-white font-semibold underline shrink-0">
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Coupon code"
                      aria-label="Coupon code"
                      className="flex-1 min-w-0 bg-[#0B2545] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[#C99A3E] uppercase"
                    />
                    <button type="button" onClick={handleApplyCoupon} disabled={couponBusy || !couponInput.trim()}
                      className="shrink-0 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 text-[#071A36] font-bold text-xs px-4 py-2.5 rounded-xl transition-colors">
                      {couponBusy ? 'Checking…' : 'Apply'}
                    </button>
                  </div>
                )}
                {couponMsg && (
                  <p role="status" className={`text-[11px] ${couponMsg.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                    {couponMsg.text}
                  </p>
                )}
                {appliedCoupon && !couponMeetsMinimum && (
                  <p className="text-[11px] text-amber-300">
                    Coupon {appliedCoupon.code} needs a minimum order of ₹{Number(appliedCoupon.min_order).toLocaleString('en-IN')} — add more priced items to use it.
                  </p>
                )}
                {discountAmount > 0 && (
                  <div className="flex items-center justify-between text-xs text-emerald-300">
                    <span>Coupon discount:</span>
                    <span className="font-bold">−₹{discountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {referralDiscount > 0 && (
                  <div className="flex items-center justify-between text-xs text-emerald-300">
                    <span>
                      Referral discount ({loyaltySettings.refereeDiscountPercent}% first order):
                    </span>
                    <span className="font-bold">−₹{referralDiscount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {user && pointsBalance > 0 && pricedItems.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] text-gray-300">
                      You have <span className="font-bold text-[#C99A3E]">{pointsBalance} loyalty points</span>{' '}
                      (1 point = ₹{loyaltySettings.pointValueRupees}). Use up to{' '}
                      {maxRedeemablePoints} on this order.
                    </p>
                    {pointsToRedeem > 0 ? (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-emerald-300">
                          {pointsToRedeem} points applied — saving ₹{pointsDiscount.toLocaleString('en-IN')}
                        </span>
                        <button type="button" onClick={handleRemovePoints}
                          className="text-gray-300 hover:text-white font-semibold underline shrink-0">
                          Remove
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          value={pointsInput}
                          onChange={(e) => setPointsInput(e.target.value.replace(/[^0-9]/g, ''))}
                          placeholder="Points to use"
                          aria-label="Loyalty points to use"
                          inputMode="numeric"
                          className="flex-1 min-w-0 bg-[#0B2545] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[#C99A3E]"
                        />
                        <button type="button"
                          onClick={() => setPointsInput(String(maxRedeemablePoints))}
                          disabled={maxRedeemablePoints <= 0}
                          className="shrink-0 bg-[#0B2545] border border-[#C99A3E]/50 disabled:opacity-50 text-[#C99A3E] font-bold text-xs px-3 py-2.5 rounded-xl transition-colors">
                          Use max
                        </button>
                        <button type="button" onClick={handleApplyPoints}
                          disabled={!pointsInput.trim() || maxRedeemablePoints <= 0}
                          className="shrink-0 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 text-[#071A36] font-bold text-xs px-4 py-2.5 rounded-xl transition-colors">
                          Apply
                        </button>
                      </div>
                    )}
                    {pointsMsg && (
                      <p role="status" className={`text-[11px] ${pointsMsg.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                        {pointsMsg.text}
                      </p>
                    )}
                  </div>
                )}
                {fulfilmentType === 'delivery' && (
                  <div className="flex items-center justify-between text-xs text-gray-300">
                    <span>Delivery charge:</span>
                    <span className="font-bold text-white">
                      {deliveryChargeAmount > 0 ? `₹${deliveryChargeAmount.toLocaleString('en-IN')}` : 'Free'}
                    </span>
                  </div>
                )}
                {fulfilmentType === 'delivery' && deliverySettings.deliveryCharge > 0 && deliverySettings.freeDeliveryAbove > 0 && deliveryChargeAmount > 0 && (
                  <p className="text-[11px] text-gray-400">
                    Free delivery on orders above ₹{deliverySettings.freeDeliveryAbove.toLocaleString('en-IN')}.
                  </p>
                )}
                {pricedItems.length > 0 && (
                  <div className="flex items-center justify-between text-sm pt-1.5 border-t border-white/10">
                    <span className="font-semibold text-gray-200">Payable total{requestItems.length > 0 ? ' (known items)' : ''}:</span>
                    <span className="font-extrabold text-[#C99A3E]">₹{payableTotal.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>

              {/* Checkout Details Form (before Pay / WhatsApp) */}
              <div className="space-y-3 bg-[#071A36] p-3.5 rounded-xl border border-white/10">
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    {t('cart.yourDetails')}
                  </h3>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    We need your name and phone number so the shop can confirm price,
                    availability and pickup or delivery with you.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="checkout-customerName" className={checkoutLabelClass}>
                      Your Name *
                    </label>
                    <input
                      id="checkout-customerName"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        clearCheckoutError('customerName');
                      }}
                      placeholder="e.g. Rahul Sharma"
                      autoComplete="name"
                      aria-invalid={Boolean(checkoutErrors.customerName)}
                      aria-describedby={
                        checkoutErrors.customerName ? 'checkout-customerName-error' : undefined
                      }
                      className={checkoutInputClass(Boolean(checkoutErrors.customerName))}
                    />
                    {checkoutErrors.customerName && (
                      <p id="checkout-customerName-error" role="alert" className={checkoutErrorClass}>
                        {checkoutErrors.customerName}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="checkout-customerPhone" className={checkoutLabelClass}>
                      Mobile Number *
                    </label>
                    <input
                      id="checkout-customerPhone"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        clearCheckoutError('customerPhone');
                      }}
                      placeholder="10-digit mobile number"
                      inputMode="tel"
                      autoComplete="tel"
                      aria-invalid={Boolean(checkoutErrors.customerPhone)}
                      aria-describedby={
                        checkoutErrors.customerPhone ? 'checkout-customerPhone-error' : undefined
                      }
                      className={checkoutInputClass(Boolean(checkoutErrors.customerPhone))}
                    />
                    {checkoutErrors.customerPhone && (
                      <p id="checkout-customerPhone-error" role="alert" className={checkoutErrorClass}>
                        {checkoutErrors.customerPhone}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <span className={checkoutLabelClass}>Pickup or Delivery?</span>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pickup or delivery">
                    <button
                      type="button"
                      onClick={() => setFulfilmentType('pickup')}
                      aria-pressed={fulfilmentType === 'pickup'}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                        fulfilmentType === 'pickup'
                          ? 'bg-[#C99A3E] text-[#071A36] border-[#C99A3E]'
                          : 'bg-[#0B2545] text-gray-300 border-white/15 hover:border-[#C99A3E]/60'
                      }`}
                    >
                      {t('cart.pickup')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFulfilmentType('delivery')}
                      aria-pressed={fulfilmentType === 'delivery'}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                        fulfilmentType === 'delivery'
                          ? 'bg-[#C99A3E] text-[#071A36] border-[#C99A3E]'
                          : 'bg-[#0B2545] text-gray-300 border-white/15 hover:border-[#C99A3E]/60'
                      }`}
                    >
                      {t('cart.delivery')}
                    </button>
                  </div>
                </div>

                {fulfilmentType === 'delivery' && (
                  <div>
                    <label htmlFor="checkout-deliveryAddress" className={checkoutLabelClass}>
                      Delivery Address *
                    </label>
                    <textarea
                      id="checkout-deliveryAddress"
                      value={deliveryAddress}
                      onChange={(e) => {
                        setDeliveryAddress(e.target.value);
                        clearCheckoutError('deliveryAddress');
                      }}
                      placeholder="House / flat, street, area, landmark"
                      rows={2}
                      autoComplete="street-address"
                      aria-invalid={Boolean(checkoutErrors.deliveryAddress)}
                      aria-describedby={
                        checkoutErrors.deliveryAddress
                          ? 'checkout-deliveryAddress-error'
                          : undefined
                      }
                      className={checkoutInputClass(Boolean(checkoutErrors.deliveryAddress))}
                    />
                    {checkoutErrors.deliveryAddress && (
                      <p
                        id="checkout-deliveryAddress-error"
                        role="alert"
                        className={checkoutErrorClass}
                      >
                        {checkoutErrors.deliveryAddress}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="checkout-neededDate" className={checkoutLabelClass}>
                      Needed By (optional)
                    </label>
                    <input
                      id="checkout-neededDate"
                      type="date"
                      value={neededDate}
                      min={todayLocalISO()}
                      onChange={(e) => {
                        setNeededDate(e.target.value);
                        clearCheckoutError('neededDate');
                      }}
                      aria-invalid={Boolean(checkoutErrors.neededDate)}
                      aria-describedby={
                        checkoutErrors.neededDate ? 'checkout-neededDate-error' : undefined
                      }
                      className={`${checkoutInputClass(Boolean(checkoutErrors.neededDate))} [color-scheme:dark]`}
                    />
                    {checkoutErrors.neededDate && (
                      <p id="checkout-neededDate-error" role="alert" className={checkoutErrorClass}>
                        {checkoutErrors.neededDate}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="checkout-orderNotes" className={checkoutLabelClass}>
                      Notes (optional)
                    </label>
                    <input
                      id="checkout-orderNotes"
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Anything we should know?"
                      className={checkoutInputClass(false)}
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer select-none text-xs text-gray-300 leading-relaxed px-1">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#C99A3E] shrink-0"
                />
                <span>WhatsApp me offers and cart reminders (optional)</span>
              </label>

              {!user && (
                <p className="text-[11px] text-center text-gray-300">
                  <Link
                    to="/login?next=/account"
                    state={{ from: '/account' }}
                    onClick={onClose}
                    className="text-[#C99A3E] font-semibold hover:underline"
                  >
                    Log in
                  </Link>{' '}
                  to save your cart and orders for your next visit.
                </p>
              )}

              {paymentError && (
                <div
                  role="alert"
                  className="text-[11px] text-center text-amber-300 bg-amber-950/60 border border-amber-500/40 rounded-xl px-3 py-2 space-y-2"
                >
                  <p>{paymentError}</p>
                  {paidFailed && paidOrder && (
                    <a
                      href={paidWhatsAppUrl(paidOrder)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all active:scale-[0.98]"
                    >
                      <MessageSquare className="w-3.5 h-3.5 fill-white shrink-0" />
                      <span>Share Screenshot on WhatsApp</span>
                    </a>
                  )}
                </div>
              )}
              {paidNotice && (
                <div
                  role="status"
                  className="text-[11px] text-center text-emerald-200 bg-emerald-950/70 border border-emerald-500/40 rounded-xl px-3 py-2 space-y-2"
                >
                  <p>
                    Thank you! Your payment is submitted for verification. We will confirm your
                    order once we see it in our UPI app — you can track it in My Account.
                  </p>
                  {paidOrder && (
                    <a
                      href={paidWhatsAppUrl(paidOrder)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all active:scale-[0.98]"
                    >
                      <MessageSquare className="w-3.5 h-3.5 fill-white shrink-0" />
                      <span>Confirm on WhatsApp</span>
                    </a>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2">
                {/* Pay Now via UPI (GPay / PhonePe / any UPI app) */}
                {!user ? (
                  requestItems.length > 0 ? (
                    <button
                      type="button"
                      disabled
                      aria-label="Online payment unavailable for price-on-request items"
                      className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#C99A3E] to-[#E5BA55] text-[#071A36] font-extrabold py-3.5 px-5 rounded-xl shadow-xl transition-all text-sm min-h-[46px] opacity-50 cursor-not-allowed"
                    >
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span>Pay Online Unavailable</span>
                    </button>
                  ) : (
                    <Link
                      to="/login?next=/account"
                      state={{ from: '/account' }}
                      onClick={onClose}
                      aria-label="Log in to pay online"
                      className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#C99A3E] to-[#E5BA55] hover:from-[#E5BA55] hover:to-[#C99A3E] text-[#071A36] font-extrabold py-3.5 px-5 rounded-xl shadow-xl transition-all text-sm active:scale-[0.98] min-h-[46px]"
                    >
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span>Log in to Pay Online</span>
                    </Link>
                  )
                ) : (
                  <button
                    onClick={handlePayNow}
                    disabled={!canPayOnline || paymentBusy}
                    aria-label="Pay now with UPI"
                    className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#C99A3E] to-[#E5BA55] hover:from-[#E5BA55] hover:to-[#C99A3E] text-[#071A36] font-extrabold py-3.5 px-5 rounded-xl shadow-xl transition-all text-sm active:scale-[0.98] min-h-[46px] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {paymentBusy ? (
                      <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                    ) : (
                      <CreditCard className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      Pay Now{canPayOnline ? ` ₹${payableTotal.toLocaleString('en-IN')}` : ''} (UPI)
                    </span>
                  </button>
                )}
                {requestItems.length > 0 && items.length > 0 && (
                  <p className="text-[11px] text-center text-gray-400">
                    Online payment is unavailable because{' '}
                    {requestQuantity === 1
                      ? '1 item in your cart is'
                      : `${requestQuantity} items in your cart are`}{' '}
                    Price on Request — the shop must confirm that price first. Please enquire
                    on WhatsApp and we will confirm the total there.
                  </p>
                )}

                {/* WhatsApp Enquiry */}
                <button
                  onClick={handleEnquireWhatsApp}
                  aria-label={`Enquire on WhatsApp for ${totalItems} ${totalItems === 1 ? 'item' : 'items'}`}
                  className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#25D366] to-[#1ebe5d] hover:from-[#20ba5a] hover:to-[#17a850] text-white font-extrabold py-3.5 px-5 rounded-xl shadow-xl transition-all text-sm active:scale-[0.98] min-h-[46px]"
                >
                  <MessageSquare className="w-4 h-4 fill-white shrink-0" />
                  <span>
                    {t('cart.enquireWhatsApp')} ({totalItems} {totalItems === 1 ? 'Item' : 'Items'})
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                {/* Secondary Action Row: Continue Shopping & Clear Cart */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    onClick={onClose}
                    aria-label="Continue shopping and keep cart"
                    className="text-xs font-semibold text-gray-300 hover:text-white py-1.5 px-3 rounded-lg hover:bg-white/5 transition-colors"
                  >
                    {t('cart.continueShopping')}
                  </button>

                  {!showClearConfirm ? (
                    <button
                      onClick={() => setShowClearConfirm(true)}
                      aria-label="Clear all items in cart"
                      className="text-xs text-gray-400 hover:text-[#C2185B] py-1.5 px-3 rounded-lg hover:bg-white/5 transition-colors"
                    >
                      {t('cart.clearCart')}
                    </button>
                  ) : (
                    /* Clear Confirmation Inline Step */
                    <div className="flex items-center gap-2 bg-[#071A36] px-2.5 py-1 rounded-lg border border-[#C2185B]/40 animate-fadeIn">
                      <span className="text-[11px] text-gray-300">Clear all?</span>
                      <button
                        onClick={handleConfirmClear}
                        aria-label="Confirm clear cart"
                        className="text-[11px] bg-[#C2185B] text-white font-bold px-2 py-0.5 rounded hover:bg-[#a0134a]"
                      >
                        Clear
                      </button>
                      <button
                        onClick={() => setShowClearConfirm(false)}
                        aria-label="Cancel clear cart"
                        className="text-[11px] text-gray-400 hover:text-white px-1.5 py-0.5"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>

            </div>
          )}


      {/* UPI Payment Sheet */}
      {paymentSheetOpen && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="upi-payment-heading">
          <div className="absolute inset-0 bg-black/85 backdrop-blur-sm" onClick={() => setPaymentSheetOpen(false)} aria-hidden="true" />
          <div className="relative w-full max-w-md bg-[#0B2545] border border-[#C99A3E]/40 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="upi-payment-heading" className="font-serif-display font-bold text-lg text-white flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-[#C99A3E]" /> Pay with UPI
                </h3>
                <p className="text-xs text-gray-300 mt-1">
                  Amount{' '}
                  <span className="font-extrabold text-[#C99A3E] text-sm">
                    ₹{paymentAmount.toLocaleString('en-IN')}
                  </span>{' '}
                  to Shri Shyam Celebrations
                  {paymentOrderId ? ` • Order ${paymentOrderId.slice(0, 8)}` : ''}
                </p>
              </div>
              <button onClick={() => setPaymentSheetOpen(false)} aria-label="Close payment options" className="p-2 text-gray-400 hover:text-white rounded-full hover:bg-white/10">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <a href={upiLink('tez://upi/pay')} onClick={() => setPaymentMethod('gpay')} className="w-full flex items-center justify-center gap-2 bg-white text-[#071A36] font-extrabold py-3.5 px-5 rounded-xl shadow-lg text-sm active:scale-[0.98] min-h-[46px]">
                Pay with GPay
              </a>
              <a href={upiLink('phonepe://pay')} onClick={() => setPaymentMethod('phonepe')} className="w-full flex items-center justify-center gap-2 bg-[#5F259F] text-white font-extrabold py-3.5 px-5 rounded-xl shadow-lg text-sm active:scale-[0.98] min-h-[46px]">
                Pay with PhonePe
              </a>
              <a href={upiLink('upi://pay')} onClick={() => setPaymentMethod('upi')} className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#C99A3E] to-[#E5BA55] text-[#071A36] font-extrabold py-3.5 px-5 rounded-xl shadow-lg text-sm active:scale-[0.98] min-h-[46px]">
                Pay with any UPI app
              </a>
            </div>

            <p className="text-[11px] text-gray-400 text-center">
              UPI ID: <span className="text-gray-200 font-semibold select-all">{upiId}</span>
              <br />
              App buttons work best on your phone. After paying, come back here and tap below.
            </p>

            <div className="space-y-2 pt-1 border-t border-white/10">
              <label htmlFor="upi-utr" className="block text-xs font-semibold text-gray-200">
                UTR / Transaction ID (optional)
              </label>
              <input
                id="upi-utr"
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                placeholder="e.g. 123456789012"
                inputMode="numeric"
                className="w-full bg-[#071A36] border border-white/15 rounded-xl px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[#C99A3E]"
              />
              <button
                onClick={handleIHavePaid}
                disabled={paymentBusy}
                className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-[#25D366] to-[#1ebe5d] text-white font-extrabold py-3.5 px-5 rounded-xl shadow-xl text-sm active:scale-[0.98] min-h-[46px] disabled:opacity-50"
              >
                {paymentBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>I have paid</span>
              </button>
              <p className="text-[11px] text-gray-400 text-center">
                We verify every payment in our UPI app before confirming your order.
              </p>
            </div>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
};
