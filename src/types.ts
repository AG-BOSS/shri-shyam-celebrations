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
  created_at: string;
  items: CustomerOrderItem[];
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
