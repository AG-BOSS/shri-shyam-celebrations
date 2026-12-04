export type MainCategoryType = 'Cake Items' | 'Birthday & Party Items' | 'Disposable Items';

export type AvailabilityStatus = 'In Stock' | 'Available on Order' | 'Out of Stock';

export interface Product {
  id: string;
  name: string;
  mainCategory: MainCategoryType;
  subCategory: string;
  price: string; // "Price on Request" or editable placeholder e.g. "Price on Request (Est. ₹149)"
  numericPrice: number; // for cart calculation
  unit: string; // e.g. "Pack of 12", "Set of 25", "1 Piece", "Pack of 50"
  availability: AvailabilityStatus;
  inStock: boolean;
  description: string;
  features: string[];
  image: string;
  isBestSeller?: boolean;
  isFeatured?: boolean;
  isNew?: boolean;
  /** Tracked stock count; null/undefined = untracked. 0 = out of stock. */
  stockQuantity?: number | null;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface CustomerProfile {
  id: string;
  name: string | null;
  phone: string | null;
  address: string | null;
  marketing_consent?: boolean;
  // Loyalty + referral (20261204040000; undefined before that migration).
  referral_code?: string | null;
  referred_by?: string | null;
  referred_code?: string | null;
  loyalty_points?: number;
  created_at: string;
  updated_at: string;
}

export interface CustomerOrderItem {
  order_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit: string | null;
  price: number | null;
  image_url: string | null;
}

export interface CustomerOrder {
  id: string;
  user_id: string;
  status: string;
  total_known_value: number | null;
  payment_method?: string | null;
  payment_reference?: string | null;
  payment_status?: string | null;
  // Checkout snapshot (added by 20261204020000_fix_all_gaps.sql; null on
  // orders placed before that migration or without checkout details).
  customer_name?: string | null;
  customer_phone?: string | null;
  fulfilment_type?: string | null; // 'pickup' | 'delivery'
  delivery_address?: string | null;
  needed_date?: string | null; // ISO date (YYYY-MM-DD)
  order_notes?: string | null;
  // Top-bundle snapshot (20261204030000): coupon/delivery/consent at checkout.
  coupon_code?: string | null;
  discount_amount?: number | null;
  delivery_charge?: number | null;
  marketing_consent?: boolean | null;
  // Loyalty + referral snapshot (20261204040000).
  points_redeemed?: number | null;
  points_discount?: number | null;
  referral_discount?: number | null;
  referral_code_used?: string | null;
  created_at: string;
  items: CustomerOrderItem[];
}

/** Discount coupon (coupons table; admin-managed, no default coupon). */
export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'flat';
  value: number;
  min_order: number;
  active: boolean;
  expires_at: string | null;
  created_at?: string;
  updated_at?: string;
}

/** Delivery pricing from site_settings; 0 = disabled/free until admin sets. */
export interface DeliverySettings {
  deliveryCharge: number;
  freeDeliveryAbove: number; // 0 = no free-delivery threshold
}

/** Admin-editable offers banner (site_settings key 'offers_banner'). */
export interface OfferBannerSettings {
  text: string;
  link: string;
  enabled: boolean;
}

/** A customer product review (product_reviews table). */
export interface ProductReview {
  id: string;
  product_id: string;
  product_name: string;
  user_id: string;
  customer_name: string;
  rating: number; // 1-5
  review: string;
  approved: boolean;
  created_at: string;
}

/** Aggregated approved-review rating for one product (for product cards). */
export interface ReviewSummary {
  average: number;
  count: number;
}

export type CelebrationType = 'Birthday' | 'Anniversary' | 'Baby Shower' | 'Engagement' | 'Wedding' | 'Other';
export type ThemeColor = 'Elegant Gold' | 'Vibrant Magenta' | 'Royal Blue' | 'Pastel Rainbow' | 'Classic White' | 'Custom Theme';
export type PackageTier = 'Essential Party Pack' | 'Deluxe Celebration Box' | 'Grand VIP Setup';

export interface PartyBuilderState {
  celebration: CelebrationType;
  theme: ThemeColor;
  packageTier: PackageTier;
  guestCount: number;
  customNotes: string;
}

/** Loyalty/referral settings from site_settings (owner-editable defaults). */
export interface LoyaltySettings {
  pointsPer100Rupees: number;
  pointValueRupees: number;
  referralBonusPoints: number;
  refereeDiscountPercent: number;
}

/** One row of the loyalty_transactions ledger. */
export interface LoyaltyTransaction {
  id: string;
  user_id: string;
  order_id: string | null;
  points: number;
  reason: string;
  note: string | null;
  created_at: string;
}
