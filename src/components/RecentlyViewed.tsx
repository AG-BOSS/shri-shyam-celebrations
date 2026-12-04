import React, { useEffect, useMemo, useState } from 'react';
import type { Product } from '../types';
import { ProductCard } from './ProductCard';
import { getRecentlyViewedIds } from '../lib/recentlyViewed';

interface RecentlyViewedProps {
  products: Product[];
  /** Product to omit (e.g. the one currently being viewed). */
  excludeId?: string;
  onOpenQuickView: (product: Product) => void;
  onAddToCart: (product: Product, quantity?: number) => void;
}

/**
 * Products the customer viewed earlier (localStorage), most recent first.
 * Hidden when there is nothing to show.
 */
export const RecentlyViewed: React.FC<RecentlyViewedProps> = ({
  products,
  excludeId,
  onOpenQuickView,
  onAddToCart
}) => {
  const [ids, setIds] = useState<string[]>(() => getRecentlyViewedIds());

  // Re-read on mount / when the excluded product changes, so a view recorded
  // on the current page is reflected without a reload.
  useEffect(() => {
    setIds(getRecentlyViewedIds());
  }, [excludeId]);

  const viewed = useMemo(() => {
    if (!products || products.length === 0) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    const result: Product[] = [];
    for (const id of ids) {
      if (id === excludeId) continue;
      const match = byId.get(id);
      if (match) result.push(match);
    }
    return result;
  }, [ids, products, excludeId]);

  if (viewed.length === 0) return null;

  return (
    <section aria-label="Recently viewed products" className="py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl sm:text-3xl font-serif-display font-bold text-white tracking-tight mb-6 sm:mb-8">
          Recently <span className="gold-gradient-text">viewed</span>
        </h2>
        <div className="flex gap-3 sm:gap-5 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x">
          {viewed.map((item) => (
            <div key={item.id} className="w-40 sm:w-56 shrink-0 snap-start">
              <ProductCard
                product={item}
                onOpenQuickView={onOpenQuickView}
                onAddToCart={(prod) => onAddToCart(prod, 1)}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default RecentlyViewed;
