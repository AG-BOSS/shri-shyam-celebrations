import React, { useMemo } from 'react';
import type { Product } from '../types';

interface SearchSuggestionsProps {
  query: string;
  products: Product[];
  onSelect: (product: Product) => void;
  onClose?: () => void;
}

/**
 * Search suggestion dropdown. Render inside a `relative` parent; this
 * positions itself absolutely below it. Selection uses onMouseDown so it
 * fires before the input loses focus. Hidden for queries under 2 characters
 * or when nothing matches.
 */
export const SearchSuggestions: React.FC<SearchSuggestionsProps> = ({
  query,
  products,
  onSelect,
  onClose
}) => {
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2 || !products) return [];
    const startsWith: Product[] = [];
    const includes: Product[] = [];
    for (const product of products) {
      const name = product.name.toLowerCase();
      if (name.startsWith(q)) startsWith.push(product);
      else if (name.includes(q)) includes.push(product);
    }
    return [...startsWith, ...includes].slice(0, 8);
  }, [query, products]);

  if (matches.length === 0) return null;

  return (
    <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl bg-[#071A36] border border-[#C99A3E]/30 shadow-2xl overflow-hidden">
      <ul role="listbox" aria-label="Product suggestions" className="max-h-80 overflow-y-auto py-1.5">
        {matches.map((product) => (
          <li key={product.id} role="option" aria-selected={false}>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(product);
                onClose?.();
              }}
              className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-white/5 focus:outline-none focus:bg-white/5 transition-colors"
            >
              <img
                src={product.image}
                alt=""
                loading="lazy"
                decoding="async"
                className="w-10 h-10 rounded-lg object-contain bg-[#051329] border border-white/5 shrink-0"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.visibility = 'hidden';
                }}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-white">
                  {product.name}
                </span>
                <span className="block truncate text-xs text-gray-400">
                  {product.subCategory || product.mainCategory}
                </span>
              </span>
              <span className="shrink-0 text-xs sm:text-sm font-bold text-[#C99A3E]">
                {product.price?.trim() ? product.price : 'Price on Request'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default SearchSuggestions;
