import React, { useEffect, useMemo, useState } from 'react';
import type { Product } from '../types';
import { ProductCard } from './ProductCard';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { TrendingUp } from 'lucide-react';

interface BestsellersSectionProps {
  products: Product[];
  onOpenQuickView: (product: Product) => void;
  onAddToCart: (product: Product, quantity?: number) => void;
}

/**
 * Bestsellers ranked by total ordered quantity from customer_order_items
 * when that data is readable (RLS may return nothing for guests — that is
 * fine). Otherwise falls back to products flagged bestseller/featured.
 * The subtext states honestly which source is being shown.
 */
export const BestsellersSection: React.FC<BestsellersSectionProps> = ({
  products,
  onOpenQuickView,
  onAddToCart
}) => {
  const [orderCounts, setOrderCounts] = useState<Map<string, number> | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('customer_order_items')
          .select('product_id, quantity')
          .limit(1000);
        if (cancelled || error || !data || data.length === 0) return;
        const counts = new Map<string, number>();
        for (const row of data) {
          if (!row.product_id) continue;
          const qty = typeof row.quantity === 'number' && row.quantity > 0 ? row.quantity : 1;
          counts.set(row.product_id, (counts.get(row.product_id) ?? 0) + qty);
        }
        if (counts.size > 0) setOrderCounts(counts);
      } catch {
        // Fail soft: featured fallback below stays on screen.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const { items, orderDriven } = useMemo(() => {
    if (!products || products.length === 0) return { items: [] as Product[], orderDriven: false };

    if (orderCounts && orderCounts.size > 0) {
      const ranked = products
        .filter((p) => (orderCounts.get(p.id) ?? 0) > 0)
        .sort((a, b) => (orderCounts.get(b.id) ?? 0) - (orderCounts.get(a.id) ?? 0))
        .slice(0, 8);
      if (ranked.length > 0) return { items: ranked, orderDriven: true };
    }

    const flagged = products.filter((p) => p.isBestSeller || p.isFeatured);
    const fallback = [...flagged]
      .sort((a, b) => Number(Boolean(b.isBestSeller)) - Number(Boolean(a.isBestSeller)))
      .slice(0, 8);
    return { items: fallback, orderDriven: false };
  }, [products, orderCounts]);

  if (items.length === 0) return null;

  return (
    <section
      id="bestsellers"
      aria-label="Bestsellers"
      className="py-14 sm:py-20 bg-gradient-to-b from-[#071A36] via-[#0B2545]/60 to-[#071A36] border-t border-white/5"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="space-y-3 mb-10 sm:mb-12">
          <div className="inline-flex items-center gap-2 text-[#C99A3E] text-xs font-bold uppercase tracking-widest bg-[#071A36] px-3.5 py-1.5 rounded-full border border-[#C99A3E]/30 shadow-sm">
            <TrendingUp className="w-3.5 h-3.5 text-[#C99A3E]" />
            <span>Customer favourites</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-serif-display font-bold text-white tracking-tight">
            Best<span className="gold-gradient-text">sellers</span>
          </h2>
          <p className="text-gray-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
            {orderDriven
              ? 'Most ordered by our customers.'
              : 'Handpicked favourites from the shop.'}
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
          {items.map((item) => (
            <ProductCard
              key={item.id}
              product={item}
              onOpenQuickView={onOpenQuickView}
              onAddToCart={(prod) => onAddToCart(prod, 1)}
            />
          ))}
        </div>
      </div>
    </section>
  );
};

export default BestsellersSection;
