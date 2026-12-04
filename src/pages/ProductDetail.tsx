import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Heart,
  Loader2,
  MessageSquare,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Share2,
  Link2
} from 'lucide-react';
import { fetchProducts } from '../services/productService';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { CartDrawer } from '../components/CartDrawer';
import { ProductModal } from '../components/ProductModal';
import { ProductReviews } from '../components/ProductReviews';
import { RelatedProducts } from '../components/RelatedProducts';
import { RecentlyViewed } from '../components/RecentlyViewed';
import { shareProductOnWhatsApp, copyProductLink, productPageUrl, SITE_ORIGIN } from '../lib/shareProduct';
import { recordRecentlyViewed } from '../lib/recentlyViewed';
import { fetchReviewSummaries } from '../services/reviewService';
import type { Product } from '../types';

const hasRealPrice = (p: Product) =>
  p.numericPrice > 0 && !/price on request/i.test(p.price);

export const ProductDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { addToCart, openCart } = useCart();
  const { toggle, has } = useWishlist();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [quickView, setQuickView] = useState<Product | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setProduct(null);
    setQuantity(1);
    setAdded(false);
    fetchProducts()
      .then(({ products }) => {
        if (cancelled) return;
        const wanted = id ? decodeURIComponent(id) : '';
        setAllProducts(products);
        setProduct(products.find((p) => p.id === wanted) ?? null);
      })
      .catch(() => {
        if (!cancelled) setProduct(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Recently viewed + per-product SEO (title, OG meta, Product JSON-LD).
  useEffect(() => {
    if (!product) return;
    recordRecentlyViewed(product.id);
    const prevTitle = document.title;
    document.title = `${product.name} | Shri Shyam Celebrations`;
    const setMeta = (selector: string, attr: string, value: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(selector);
      if (!el) {
        el = document.createElement('meta');
        const [name, val] = selector.includes('property')
          ? ['property', selector.match(/"([^"]+)"/)?.[1] ?? '']
          : ['name', selector.match(/"([^"]+)"/)?.[1] ?? ''];
        el.setAttribute(name, val);
        document.head.appendChild(el);
      }
      const prev = el.getAttribute(attr);
      el.setAttribute(attr, value);
      return () => { if (prev) el!.setAttribute(attr, prev); };
    };
    const imageUrl = product.image.startsWith('http') || product.image.startsWith('data:')
      ? product.image
      : `${SITE_ORIGIN}${product.image.startsWith('/') ? '' : '/'}${product.image}`;
    const description = product.description || `${product.name} at Shri Shyam Celebrations. Enquire on WhatsApp for price and availability.`;
    const restores = [
      setMeta('meta[property="og:title"]', 'content', `${product.name} | Shri Shyam Celebrations`),
      setMeta('meta[property="og:description"]', 'content', description),
      setMeta('meta[property="og:url"]', 'content', productPageUrl(product)),
      setMeta('meta[property="og:type"]', 'content', 'product'),
      ...(imageUrl.startsWith('http') ? [setMeta('meta[property="og:image"]', 'content', imageUrl)] : []),
      setMeta('meta[name="description"]', 'content', description)
    ];
    let cancelled = false;
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.dataset.productJsonLd = product.id;
    const renderJsonLd = (rating?: { average: number; count: number }) => {
      const schema: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description,
        category: product.subCategory || product.mainCategory,
        url: productPageUrl(product),
        ...(imageUrl.startsWith('http') ? { image: imageUrl } : {}),
        brand: { '@type': 'Brand', name: 'Shri Shyam Celebrations' }
      };
      if (hasRealPrice(product)) {
        schema.offers = {
          '@type': 'Offer',
          priceCurrency: 'INR',
          price: product.numericPrice,
          availability:
            product.availability === 'Out of Stock' || product.stockQuantity === 0
              ? 'https://schema.org/OutOfStock'
              : 'https://schema.org/InStock',
          url: productPageUrl(product)
        };
      }
      if (rating && rating.count > 0) {
        schema.aggregateRating = {
          '@type': 'AggregateRating',
          ratingValue: Number(rating.average.toFixed(1)),
          reviewCount: rating.count
        };
      }
      script.textContent = JSON.stringify(schema);
    };
    renderJsonLd();
    document.head.appendChild(script);
    fetchReviewSummaries().then((summaries) => {
      if (!cancelled) renderJsonLd(summaries.get(product.id));
    });
    return () => {
      cancelled = true;
      document.title = prevTitle;
      restores.forEach((restore) => restore());
      script.remove();
    };
  }, [product]);

  const backLink = (
    <Link
      to="/#shop"
      className="inline-flex items-center gap-2 text-sm text-[#F8F3E8]/80 hover:text-[#C99A3E] transition-colors"
    >
      <ArrowLeft className="w-4 h-4" /> Back to shop
    </Link>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#071A36] text-[#F8F3E8]">
        <header className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5">{backLink}</header>
        <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-16" aria-busy="true">
          <p className="text-sm text-gray-300 flex items-center gap-2 mb-6">
            <Loader2 className="w-4 h-4 animate-spin text-[#C99A3E]" /> Loading product&hellip;
          </p>
          <div className="grid md:grid-cols-2 gap-8 animate-pulse">
            <div className="aspect-square bg-[#0B2545] rounded-3xl border border-white/5" />
            <div className="space-y-4">
              <div className="h-4 w-32 bg-[#0B2545] rounded" />
              <div className="h-9 w-full bg-[#0B2545] rounded" />
              <div className="h-9 w-2/3 bg-[#0B2545] rounded" />
              <div className="h-5 w-40 bg-[#0B2545] rounded" />
              <div className="h-24 w-full bg-[#0B2545] rounded-2xl" />
              <div className="h-12 w-full bg-[#0B2545] rounded-xl" />
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-[#071A36] text-[#F8F3E8]">
        <header className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5">{backLink}</header>
        <main className="max-w-xl mx-auto px-4 pb-16 text-center pt-10">
          <div className="w-16 h-16 rounded-2xl bg-[#0B2545] border border-[#C99A3E]/30 flex items-center justify-center mx-auto mb-4 text-[#C99A3E]">
            <Package className="w-8 h-8" />
          </div>
          <h1 className="font-serif-display text-2xl font-bold text-white mb-2">Product not found</h1>
          <p className="text-sm text-gray-300 mb-6 leading-relaxed">
            This product may have been removed or the link may be incorrect. Browse the shop to
            find what you need, or enquire on WhatsApp and we will help.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/#shop"
              className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] font-bold text-sm px-6 py-3 rounded-xl transition-colors"
            >
              Browse products
            </Link>
            <a
              href="https://wa.me/919800312493"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold text-sm px-6 py-3 rounded-xl transition-colors"
            >
              <MessageSquare className="w-4 h-4" /> WhatsApp us
            </a>
          </div>
        </main>
      </div>
    );
  }

  const realPrice = hasRealPrice(product);
  const wishlisted = has(product.id);
  const whatsappText = encodeURIComponent(
    `Hello Shri Shyam Celebrations! I would like to enquire about:\n\n• ${product.name} (${product.unit}) × ${quantity}\n\nPlease share the price and availability.`
  );

  const handleAddToCart = () => {
    addToCart(product, quantity);
    setAdded(true);
  };

  return (
    <div className="min-h-screen bg-[#071A36] text-[#F8F3E8]">
      <header className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between">
        {backLink}
        <button
          onClick={openCart}
          className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0B2545] border border-[#C99A3E]/40 hover:border-[#C99A3E] px-4 py-2 rounded-full transition-colors"
        >
          <ShoppingBag className="w-4 h-4 text-[#C99A3E]" /> Enquiry cart
        </button>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="grid md:grid-cols-2 gap-8 lg:gap-12 items-start">
          <div className="rounded-3xl overflow-hidden bg-[#0B2545] border border-[#C99A3E]/25 shadow-2xl">
            <img
              src={product.image}
              alt={product.name}
              className="w-full aspect-square object-contain bg-[#051329] p-4"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/assets/category_cakes.jpg';
              }}
            />
          </div>

          <div className="space-y-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#C99A3E]">
                {product.mainCategory}
                {product.subCategory ? ` • ${product.subCategory}` : ''}
              </p>
              <h1 className="font-serif-display text-3xl font-bold text-white mt-2 leading-tight">
                {product.name}
              </h1>
              <p className="text-sm text-gray-400 mt-1">{product.unit}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-2xl font-extrabold text-[#C99A3E]">
                {realPrice
                  ? `₹${product.numericPrice.toLocaleString('en-IN')}`
                  : 'Price on Request'}
              </span>
              <span
                className={`text-[11px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full border ${
                  product.availability === 'Out of Stock'
                    ? 'bg-red-950/60 text-red-300 border-red-500/40'
                    : 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                }`}
              >
                {product.availability}
              </span>
            </div>
            {!realPrice && (
              <p className="text-xs text-gray-400">
                Enquire on WhatsApp for the current price of this item.
              </p>
            )}
            {product.stockQuantity != null && product.stockQuantity > 0 && product.stockQuantity <= 5 && (
              <p className="text-xs font-bold text-amber-300">Only {product.stockQuantity} left — order soon.</p>
            )}

            {product.description && (
              <p className="text-sm text-gray-300 leading-relaxed">{product.description}</p>
            )}

            {product.features && product.features.length > 0 && (
              <ul className="space-y-2">
                {product.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm text-gray-300">
                    <Check className="w-4 h-4 text-[#25D366] shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-gray-300">Quantity</span>
              <div className="flex items-center bg-[#0B2545] border border-white/10 rounded-xl p-1">
                <button
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                  className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[#C99A3E] hover:text-[#071A36] transition-colors disabled:opacity-30"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold w-10 text-center">{quantity}</span>
                <button
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Increase quantity"
                  className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[#C99A3E] hover:text-[#071A36] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <button
                onClick={() => toggle(product)}
                aria-pressed={wishlisted}
                aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                className={`inline-flex items-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-xl border transition-colors ${
                  wishlisted
                    ? 'bg-[#C2185B]/20 border-[#C2185B]/60 text-white'
                    : 'bg-[#0B2545] border-white/10 text-gray-200 hover:border-[#C2185B]/60'
                }`}
              >
                <Heart className={`w-4 h-4 ${wishlisted ? 'fill-[#C2185B] text-[#C2185B]' : ''}`} />
                {wishlisted ? 'Wishlisted' : 'Wishlist'}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={handleAddToCart}
                disabled={product.availability === 'Out of Stock' || product.stockQuantity === 0}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 disabled:cursor-not-allowed text-[#071A36] font-bold text-sm px-6 py-3.5 rounded-xl shadow-lg transition-all active:scale-[0.98]"
              >
                <ShoppingBag className="w-4 h-4" />
                {product.availability === 'Out of Stock' || product.stockQuantity === 0
                  ? 'Out of Stock'
                  : added ? 'Added — add more' : 'Add to enquiry cart'}
              </button>
              <a
                href={`https://wa.me/919800312493?text=${whatsappText}`}
                target="_blank"
                rel="noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold text-sm px-6 py-3.5 rounded-xl shadow-lg transition-all"
              >
                <MessageSquare className="w-4 h-4" /> Enquire on WhatsApp
              </a>
            </div>
            {added && (
              <p role="status" className="text-xs text-emerald-300 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> Added to your enquiry cart.{' '}
                <button onClick={openCart} className="underline font-semibold">
                  View cart
                </button>
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => shareProductOnWhatsApp(product)}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#0B2545] hover:border-[#25D366]/60 border border-white/10 text-white font-semibold text-sm px-6 py-3 rounded-xl transition-colors"
              >
                <Share2 className="w-4 h-4 text-[#25D366]" /> Share on WhatsApp
              </button>
              <button
                onClick={async () => setLinkCopied(await copyProductLink(product))}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#0B2545] hover:border-[#C99A3E]/60 border border-white/10 text-white font-semibold text-sm px-6 py-3 rounded-xl transition-colors"
              >
                {linkCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Link2 className="w-4 h-4 text-[#C99A3E]" />}
                {linkCopied ? 'Link copied' : 'Copy link'}
              </button>
            </div>
          </div>
        </div>

        <ProductReviews product={product} />
        <RelatedProducts
          product={product}
          allProducts={allProducts}
          onOpenQuickView={setQuickView}
          onAddToCart={(prod) => addToCart(prod, 1)}
        />
        <RecentlyViewed
          products={allProducts}
          excludeId={product.id}
          onOpenQuickView={setQuickView}
          onAddToCart={(prod) => addToCart(prod, 1)}
        />
      </main>
      <ProductModal product={quickView} onClose={() => setQuickView(null)} onAddToCart={addToCart} />
      <CartDrawer />
    </div>
  );
};

export default ProductDetail;
