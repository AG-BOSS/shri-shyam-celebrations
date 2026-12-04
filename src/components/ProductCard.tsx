import React, { useEffect, useState } from 'react';
import type { Product, ReviewSummary } from '../types';
import { MessageSquare, Eye, ShoppingBag, Sparkles, Check, Clock, AlertCircle, Heart, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useWishlist } from '../context/WishlistContext';
import { useLanguage } from '../context/LanguageContext';
import { shareProductOnWhatsApp } from '../lib/shareProduct';
import { fetchReviewSummaries } from '../services/reviewService';
import { StarRating } from './StarRating';

interface ProductCardProps {
  product: Product;
  onOpenQuickView: (product: Product) => void;
  onAddToCart?: (product: Product, e: React.MouseEvent) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onOpenQuickView,
  onAddToCart
}) => {
  const [justAdded, setJustAdded] = useState(false);
  const wishlist = useWishlist();
  const { t } = useLanguage();
  const inWishlist = wishlist.has(product.id);
  const [ratingSummary, setRatingSummary] = useState<ReviewSummary | null>(null);

  // Shared cached fetch of all approved ratings (no per-card query).
  useEffect(() => {
    let cancelled = false;
    fetchReviewSummaries().then((summaries) => {
      if (!cancelled) setRatingSummary(summaries.get(product.id) ?? null);
    });
    return () => { cancelled = true; };
  }, [product.id]);

  // Availability is the source of truth: 'Available on Order' products are
  // orderable even though inStock is false for them (not on the shelf yet).
  // Only 'Out of Stock' disables adding to cart.
  const isOutOfStock = product.availability === 'Out of Stock' || product.stockQuantity === 0;
  const isLowStock = product.stockQuantity != null && product.stockQuantity > 0 && product.stockQuantity <= 5;
  const isAvailableOnOrder = product.availability === 'Available on Order';
  const isInStock = product.availability === 'In Stock';
  const isPriceOnRequest = product.price === 'Price on Request' || product.numericPrice <= 0;

  const handleWhatsAppEnquiry = (e: React.MouseEvent) => {
    e.stopPropagation();

    // Standardized, customer-friendly enquiry message
    const message = [
      'Hello Shri Shyam Celebrations,',
      '',
      'I am interested in this product:',
      '',
      `Product: ${product.name}`,
      `Category: ${product.mainCategory}${product.subCategory ? ` > ${product.subCategory}` : ''}`,
      `Unit / Pack: ${product.unit}`,
      `Availability: ${product.availability}`,
      '',
      'Please share the current price and availability.',
      '',
      'Thank you.'
    ].join('\n');

    const url = `https://wa.me/919800312493?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleAddToCartClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;

    if (onAddToCart) {
      onAddToCart(product, e);
    }

    setJustAdded(true);
    setTimeout(() => {
      setJustAdded(false);
    }, 1500);
  };

  return (
    <div
      onClick={() => onOpenQuickView(product)}
      className="group cursor-pointer rounded-2xl bg-[#071A36] border border-[#C99A3E]/20 hover:border-[#C99A3E]/70 overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between relative focus:outline-none focus:ring-2 focus:ring-[#C99A3E]"
    >
      {/* 1. PRODUCT IMAGE CONTAINER (Consistent Aspect Ratio & No Distortion/Chopping) */}
      <div className="relative aspect-square w-full overflow-hidden bg-[#051329] flex items-center justify-center p-3 border-b border-white/5">
        <Link
          to={`/product/${product.id}`}
          onClick={(e) => e.stopPropagation()}
          aria-label={`View product page for ${product.name}`}
          className="block w-full h-full focus:outline-none focus:ring-2 focus:ring-[#C99A3E] rounded-lg"
        >
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-contain transition-transform duration-500 group-hover:scale-105"
          onError={(e) => {
            // Safe fallback if localized file fails to load
            const target = e.target as HTMLImageElement;
            if (target.src.includes('category_')) return;
            target.src =
              product.mainCategory === 'Disposable Items'
                ? '/assets/category_disposables.jpg'
                : product.mainCategory === 'Birthday & Party Items'
                ? '/assets/category_balloons.jpg'
                : '/assets/category_cakes.jpg';
          }}
        />
        </Link>

        {/* Share on WhatsApp */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            shareProductOnWhatsApp(product);
          }}
          aria-label={`Share ${product.name} on WhatsApp`}
          title="Share on WhatsApp"
          className="absolute bottom-2.5 right-[3.25rem] z-10 w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-md shadow-md transition-all active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#C99A3E] bg-[#071A36]/90 border-[#C99A3E]/40 text-gray-200 hover:text-[#25D366] hover:border-[#25D366]/60"
        >
          <Share2 className="w-4 h-4" />
        </button>

        {/* Wishlist heart toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            wishlist.toggle(product);
          }}
          aria-pressed={inWishlist}
          aria-label={
            inWishlist
              ? `Remove ${product.name} from wishlist`
              : `Add ${product.name} to wishlist`
          }
          title={inWishlist ? 'Remove from wishlist' : 'Add to wishlist'}
          className={`absolute bottom-2.5 right-2.5 z-10 w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-md shadow-md transition-all active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#C99A3E] ${
            inWishlist
              ? 'bg-[#C2185B] border-[#C2185B] text-white'
              : 'bg-[#071A36]/90 border-[#C99A3E]/40 text-gray-200 hover:text-[#C2185B] hover:border-[#C2185B]/60'
          }`}
        >
          <Heart className={`w-4 h-4 ${inWishlist ? 'fill-white' : ''}`} />
        </button>

        {/* Subcategory Pill Tag */}
        <span className="absolute top-2.5 left-2.5 bg-[#071A36]/90 backdrop-blur-md border border-[#C99A3E]/30 text-[#C99A3E] text-[10px] font-bold px-2 py-0.5 rounded-md shadow-sm uppercase tracking-wider">
          {product.subCategory || product.mainCategory}
        </span>

        {/* Truthful Availability Badge */}
        <span
          className={`absolute top-2.5 right-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1 border backdrop-blur-md ${
            isOutOfStock
              ? 'bg-red-950/80 border-red-500/40 text-red-300'
              : isInStock
              ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
              : 'bg-amber-950/80 border-amber-500/40 text-amber-300'
          }`}
        >
          {isOutOfStock ? (
            <AlertCircle className="w-2.5 h-2.5 text-red-400" />
          ) : isInStock ? (
            <Check className="w-2.5 h-2.5 text-emerald-400" />
          ) : (
            <Clock className="w-2.5 h-2.5 text-amber-400" />
          )}
          <span>{product.availability}</span>
        </span>

        {isLowStock && (
          <span className="absolute bottom-2.5 left-2.5 z-10 bg-amber-950/90 border border-amber-500/50 text-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
            Only {product.stockQuantity} left
          </span>
        )}

        {/* Quick View Hover Indicator */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40 backdrop-blur-[1px] pointer-events-none">
          <span className="inline-flex items-center gap-1.5 bg-[#071A36]/90 text-white text-xs font-semibold px-3.5 py-1.5 rounded-full border border-[#C99A3E]/60 shadow-xl">
            <Eye className="w-3.5 h-3.5 text-[#C99A3E]" /> {t('product.quickView')}
          </span>
        </div>
      </div>

      {/* 2. CARD CONTENT & HIERARCHY */}
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between space-y-3">
        <div>
          {/* Unit / Pack Specification */}
          <div className="text-[11px] font-medium text-gray-400 mb-1 flex items-center gap-1">
            <span className="text-[#C99A3E]">Unit:</span>
            <span>{product.unit || '1 Piece'}</span>
          </div>

          {/* Product Name */}
          <h3
            title={product.name}
            className="text-xs sm:text-sm font-bold text-white group-hover:text-[#C99A3E] transition-colors line-clamp-2 leading-snug min-h-[2.4rem]"
          >
            <Link
              to={`/product/${product.id}`}
              onClick={(e) => e.stopPropagation()}
              className="hover:underline focus:outline-none focus:ring-2 focus:ring-[#C99A3E] rounded"
            >
              {product.name}
            </Link>
          </h3>

          {/* Price Presentation (₹XXX or Price on Request) */}
          <div className="mt-2.5">
            {isPriceOnRequest ? (
              <div className="inline-flex items-center gap-1.5 bg-[#0B2545] border border-[#C99A3E]/30 text-[#C99A3E] font-bold text-xs px-2.5 py-1 rounded-md">
                <Sparkles className="w-3 h-3 text-[#C99A3E]" />
                <span>{t('product.priceOnRequest')}</span>
              </div>
            ) : (
              <div className="flex items-baseline gap-1.5">
                <span className="text-[#C99A3E] font-extrabold text-base sm:text-lg tracking-tight">
                  ₹{product.numericPrice.toLocaleString('en-IN')}
                </span>
                <span className="text-[10px] text-gray-400">/ {product.unit || 'piece'}</span>
              </div>
            )}
          </div>
        </div>

        {ratingSummary && ratingSummary.count > 0 && (
          <div className="flex items-center gap-1.5 -mt-1">
            <StarRating value={ratingSummary.average} starClassName="w-3.5 h-3.5" />
            <span className="text-[11px] text-gray-400">
              {ratingSummary.average.toFixed(1)} ({ratingSummary.count})
            </span>
          </div>
        )}

        {/* 3. ACTIONS (Prominent WhatsApp Enquiry + Add to Cart / Quick View) */}
        <div className="pt-2 border-t border-white/10 space-y-1.5">
          {/* Primary WhatsApp Enquiry Button */}
          <button
            onClick={handleWhatsAppEnquiry}
            aria-label={`Enquire about ${product.name} on WhatsApp`}
            className="w-full flex items-center justify-center gap-1.5 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold text-xs py-2.5 px-3 rounded-xl transition-all shadow-md active:scale-[0.98] min-h-[40px]"
          >
            <MessageSquare className="w-3.5 h-3.5 fill-white shrink-0" />
            <span>{t('product.enquireWhatsApp')}</span>
          </button>

          {/* Secondary Action: Add to Cart with temporary '✓ Added' feedback */}
          {onAddToCart && (
            <button
              onClick={handleAddToCartClick}
              disabled={isOutOfStock}
              aria-label={
                isOutOfStock
                  ? `${product.name} is out of stock`
                  : justAdded
                  ? `Added ${product.name} to cart`
                  : isAvailableOnOrder
                  ? `Order ${product.name} now (available on order)`
                  : `Add ${product.name} to cart`
              }
              className={`w-full flex items-center justify-center gap-1.5 font-semibold text-xs py-1.5 px-3 rounded-xl transition-all min-h-[32px] ${
                isOutOfStock
                  ? 'bg-gray-800 text-gray-500 border border-gray-700 cursor-not-allowed'
                  : justAdded
                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/50 shadow-inner'
                  : 'bg-[#0B2545] hover:bg-[#C99A3E] text-[#C99A3E] hover:text-[#071A36] border border-[#C99A3E]/30 active:scale-98'
              }`}
            >
              {isOutOfStock ? (
                <span>{t('product.outOfStock')}</span>
              ) : justAdded ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>✓ Added</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>{isAvailableOnOrder ? t('product.orderNow') : t('product.addToCart')}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
