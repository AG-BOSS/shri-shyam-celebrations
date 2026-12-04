export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      categories: {
        Row: {
          id: string
          name: string
          slug: string
          description: string | null
          image_url: string | null
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          slug: string
          description?: string | null
          image_url?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
          description?: string | null
          image_url?: string | null
          created_at?: string
        }
        Relationships: []
      }
      subcategories: {
        Row: {
          id: string
          category_id: string
          name: string
          slug: string
          created_at: string
        }
        Insert: {
          id?: string
          category_id: string
          name: string
          slug: string
          created_at?: string
        }
        Update: {
          id?: string
          category_id?: string
          name?: string
          slug?: string
          created_at?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          id: string
          name: string
          category_id: string
          subcategory_id: string | null
          description: string | null
          price: number | null
          price_on_request: boolean
          unit: string | null
          availability: string
          in_stock: boolean
          stock_quantity: number | null
          image_url: string | null
          is_best_seller: boolean
          is_new: boolean
          features: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          category_id: string
          subcategory_id?: string | null
          description?: string | null
          price?: number | null
          price_on_request?: boolean
          unit?: string | null
          availability?: string
          in_stock?: boolean
          stock_quantity?: number | null
          image_url?: string | null
          is_best_seller?: boolean
          is_new?: boolean
          features?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          category_id?: string
          subcategory_id?: string | null
          description?: string | null
          price?: number | null
          price_on_request?: boolean
          unit?: string | null
          availability?: string
          in_stock?: boolean
          stock_quantity?: number | null
          image_url?: string | null
          is_best_seller?: boolean
          is_new?: boolean
          features?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          id: string
          user_id: string | null
          email: string
          role: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          email: string
          role?: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          email?: string
          role?: string
          created_at?: string
        }
        Relationships: []
      }
      customer_profiles: {
        Row: {
          id: string
          name: string | null
          phone: string | null
          address: string | null
          marketing_consent: boolean
          referral_code: string | null
          referred_by: string | null
          referred_code: string | null
          loyalty_points: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          name?: string | null
          phone?: string | null
          address?: string | null
          marketing_consent?: boolean
          referral_code?: string | null
          referred_by?: string | null
          referred_code?: string | null
          loyalty_points?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string | null
          phone?: string | null
          address?: string | null
          marketing_consent?: boolean
          referral_code?: string | null
          referred_by?: string | null
          referred_code?: string | null
          loyalty_points?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_cart_items: {
        Row: {
          user_id: string
          product_id: string
          product_snapshot: Json
          quantity: number
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          product_id: string
          product_snapshot: Json
          quantity?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          product_id?: string
          product_snapshot?: Json
          quantity?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_orders: {
        Row: {
          id: string
          user_id: string
          status: string
          total_known_value: number | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string | null
          customer_name: string | null
          customer_phone: string | null
          fulfilment_type: string | null
          delivery_address: string | null
          needed_date: string | null
          order_notes: string | null
          coupon_code: string | null
          discount_amount: number | null
          delivery_charge: number | null
          marketing_consent: boolean | null
          points_redeemed: number
          points_discount: number
          referral_discount: number | null
          referral_code_used: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          status?: string
          total_known_value?: number | null
          payment_method?: string | null
          payment_reference?: string | null
          payment_status?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          fulfilment_type?: string | null
          delivery_address?: string | null
          needed_date?: string | null
          order_notes?: string | null
          coupon_code?: string | null
          discount_amount?: number | null
          delivery_charge?: number | null
          marketing_consent?: boolean | null
          points_redeemed?: number
          points_discount?: number
          referral_discount?: number | null
          referral_code_used?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          status?: string
          total_known_value?: number | null
          payment_method?: string | null
          payment_reference?: string | null
          payment_status?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          fulfilment_type?: string | null
          delivery_address?: string | null
          needed_date?: string | null
          order_notes?: string | null
          coupon_code?: string | null
          discount_amount?: number | null
          delivery_charge?: number | null
          marketing_consent?: boolean | null
          points_redeemed?: number
          points_discount?: number
          referral_discount?: number | null
          referral_code_used?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_order_items: {
        Row: {
          order_id: string
          product_id: string
          product_name: string
          quantity: number
          unit: string | null
          price: number | null
          image_url: string | null
        }
        Insert: {
          order_id: string
          product_id: string
          product_name: string
          quantity: number
          unit?: string | null
          price?: number | null
          image_url?: string | null
        }
        Update: {
          order_id?: string
          product_id?: string
          product_name?: string
          quantity?: number
          unit?: string | null
          price?: number | null
          image_url?: string | null
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          key: string
          value: Json
          updated_at: string
        }
        Insert: {
          key: string
          value: Json
          updated_at?: string
        }
        Update: {
          key?: string
          value?: Json
          updated_at?: string
        }
        Relationships: []
      }
      product_reviews: {
        Row: {
          id: string
          product_id: string
          product_name: string
          user_id: string
          customer_name: string
          rating: number
          review: string
          approved: boolean
          created_at: string
        }
        Insert: {
          id?: string
          product_id: string
          product_name: string
          user_id: string
          customer_name: string
          rating: number
          review: string
          approved?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          product_id?: string
          product_name?: string
          user_id?: string
          customer_name?: string
          rating?: number
          review?: string
          approved?: boolean
          created_at?: string
        }
        Relationships: []
      }
      coupons: {
        Row: {
          id: string
          code: string
          type: string
          value: number
          min_order: number
          active: boolean
          expires_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          code: string
          type: string
          value: number
          min_order?: number
          active?: boolean
          expires_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          code?: string
          type?: string
          value?: number
          min_order?: number
          active?: boolean
          expires_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_addresses: {
        Row: {
          id: string
          user_id: string
          label: string | null
          name: string | null
          phone: string | null
          address: string
          is_default: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          label?: string | null
          name?: string | null
          phone?: string | null
          address: string
          is_default?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          label?: string | null
          name?: string | null
          phone?: string | null
          address?: string
          is_default?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      loyalty_transactions: {
        Row: {
          id: string
          user_id: string
          order_id: string | null
          points: number
          reason: string
          note: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          order_id?: string | null
          points: number
          reason: string
          note?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          order_id?: string | null
          points?: number
          reason?: string
          note?: string | null
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      mark_order_paid_unverified: {
        Args: { p_order_id: string; p_utr: string; p_method: string }
        Returns: boolean
      }
      ensure_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string | null
      }
      claim_referral: {
        Args: { p_code: string }
        Returns: string
      }
      redeem_points_for_order: {
        Args: { p_order_id: string; p_points: number }
        Returns: Json
      }
      award_loyalty_for_order: {
        Args: { p_order_id: string }
        Returns: Json
      }
      refund_points_for_order: {
        Args: { p_order_id: string }
        Returns: Json
      }
      adjust_loyalty_points: {
        Args: { p_user_id: string; p_points: number; p_reason: string }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
