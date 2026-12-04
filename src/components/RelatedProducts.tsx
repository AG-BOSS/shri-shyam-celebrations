import React, { useEffect, useMemo, useState } from 'react';
import type { Product } from '../types';
import { ProductCard } from './ProductCard';
import { fetchProducts } from '../services/productService';

interface RelatedProductsProps {
  product: Product;
  /** Full catalogue if the parent already has it; fetched internally otherwise. */
  allProducts?: Product[];
  onOpenQuickView: (product: Product) => void;
  onAddToCart: (product: Product, quantity?: number) => void;
}

const normalize = (value: string | undefined): string => (value ?? '').trim().toLowerCase();

/**
 * "You may also like" — same subcategory first, then same main category,
 * excluding the product itself. Hidden when there is nothing related.
 */
export const RelatedProducts: React.FC<RelatedProductsProps> = ({
  product,
  allProducts,
  onOpenQuickView,
  onAddToCart
}) => {
  const [fetched, setFetched] = useState<Product[] | null>(null);

  useEffect(() => {
    if (allProducts) return;
    let cancelled = false;
    fetchProducts()
      .then(({ products }) => {
        if (!cancelled) setFetched(products);
      })
      .catch(() => {
        if (!cancelled) setFetched([]);
      });
    return () => {
      cancelled = true;
    };
  }, [allProducts]);

  const related = useMemo(() => {
    const pool = allProducts ?? fetched ?? [];
    const sub = normalize(product.subCategory);
    const seen = new Set<string>([product.id]);
    const sameSub: Product[] = [];
    const sameMain: Product[] = [];

    for (const candidate of pool) {
      if (!candidate || seen.has(candidate.id)) continue;
      if (sub && normalize(candidate.subCategory) === sub) {
        seen.add(candidate.id);
        sameSub.push(candidate);
      } else if (candidate.mainCategory === product.mainCategory) {
        seen.add(candidate.id);
        sameMain.push(candidate);
      }
    }

    const flagRank = (p: Product): number => (p.isBestSeller ? 0 : p.isFeatured ? 1 : 2);
    const byFlag = (a: Product, b: Product): number => flagRank(a) - flagRank(b);
    return [...sameSub.sort(byFlag), ...sameMain.sort(byFlag)].slice(0, 8);
  }, [product, allProducts, fetched]);

  if (related.length === 0) return null;

  return (
    <section aria-label="Related products" className="py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl sm:text-3xl font-serif-display font-bold text-white tracking-tight mb-6 sm:mb-8">
          You may also <span className="gold-gradient-text">like</span>
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
          {related.map((item) => (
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

export default RelatedProducts;
