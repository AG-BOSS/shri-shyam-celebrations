import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Flame,
  HeartHandshake,
  Loader2,
  MessageSquare,
  Package,
  PartyPopper,
  ShoppingBag,
  TreePine,
  type LucideIcon
} from 'lucide-react';
import { fetchProducts } from '../services/productService';
import { useCart } from '../context/CartContext';
import { CartDrawer } from '../components/CartDrawer';
import { ProductCard } from '../components/ProductCard';
import { ProductModal } from '../components/ProductModal';
import {
  FESTIVALS,
  getFestival,
  matchFestivalProducts,
  type Festival,
  type FestivalIconName
} from '../data/festivals';
import { SITE_ORIGIN, productPageUrl } from '../lib/shareProduct';
import type { Product } from '../types';

const FESTIVAL_ICONS: Record<FestivalIconName, LucideIcon> = {
  Flame,
  HeartHandshake,
  TreePine,
  PartyPopper
};

const festivalWhatsAppUrl = (festival: Festival): string =>
  `https://wa.me/919800312493?text=${encodeURIComponent(
    `Hello Shri Shyam Celebrations! I am looking for ${festival.name} items. Please share what is available, with prices.`
  )}`;

/**
 * Festival collection landing page (/festival/<slug>).
 * Renders from the config in src/data/festivals.ts and shows the live
 * catalogue products matching that festival's keywords. Page chrome mirrors
 * ProductDetail (simple header + enquiry cart drawer, no Navbar/Footer).
 */
export const FestivalPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const festival = getFestival(slug);
  const { addToCart, openCart, totalItems } = useCart();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [quickView, setQuickView] = useState<Product | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  useEffect(() => {
    if (!festival) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchProducts()
      .then(({ products: loaded }) => {
        if (!cancelled) setProducts(loaded);
      })
      .catch(() => {
        if (!cancelled) setProducts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [festival]);

  const matchedProducts = useMemo(
    () => (festival ? matchFestivalProducts(festival, products) : []),
    [festival, products]
  );

  // Per-festival SEO (title, meta description, OG tags, canonical and
  // CollectionPage JSON-LD), restored/removed on unmount — mirrors the
  // ProductDetail pattern.
  useEffect(() => {
    const prevTitle = document.title;
    if (!festival) {
      document.title = 'Festival not found | Shri Shyam Celebrations';
      return () => {
        document.title = prevTitle;
      };
    }

    const canonicalUrl = `${SITE_ORIGIN}/festival/${festival.slug}`;
    document.title = festival.metaTitle;

    const restores: Array<() => void> = [];
    const setMeta = (
      selector: string,
      attrName: 'name' | 'property',
      attrValue: string,
      value: string
    ) => {
      let el = document.head.querySelector<HTMLMetaElement>(selector);
      const created = !el;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrValue);
        document.head.appendChild(el);
      }
      const element: HTMLMetaElement = el;
      const prev = element.getAttribute('content');
      element.setAttribute('content', value);
      restores.push(() => {
        if (created) element.remove();
        else if (prev === null) element.removeAttribute('content');
        else element.setAttribute('content', prev);
      });
    };

    setMeta('meta[name="description"]', 'name', 'description', festival.metaDescription);
    setMeta('meta[property="og:title"]', 'property', 'og:title', festival.metaTitle);
    setMeta('meta[property="og:description"]', 'property', 'og:description', festival.metaDescription);
    setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMeta('meta[property="og:type"]', 'property', 'og:type', 'website');

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const canonicalCreated = !canonical;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    const canonicalElement: HTMLLinkElement = canonical;
    const prevCanonicalHref = canonicalElement.getAttribute('href');
    canonicalElement.setAttribute('href', canonicalUrl);
    restores.push(() => {
      if (canonicalCreated) canonicalElement.remove();
      else if (prevCanonicalHref === null) canonicalElement.removeAttribute('href');
      else canonicalElement.setAttribute('href', prevCanonicalHref);
    });

    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.dataset.festivalJsonLd = festival.slug;
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: festival.heroHeading,
      description: festival.metaDescription,
      url: canonicalUrl,
      isPartOf: {
        '@type': 'WebSite',
        name: 'Shri Shyam Celebrations',
        url: SITE_ORIGIN
      },
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: matchedProducts.length,
        itemListElement: matchedProducts.map((product, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: product.name,
          url: productPageUrl(product)
        }))
      }
    });
    document.head.appendChild(script);

    return () => {
      document.title = prevTitle;
      restores.forEach((restore) => restore());
      script.remove();
    };
  }, [festival, matchedProducts]);

  const header = (
    <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between gap-3">
      <Link
        to="/#shop"
        className="inline-flex items-center gap-2 text-sm text-[#F8F3E8]/80 hover:text-[#C99A3E] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to shop
      </Link>
      <button
        onClick={openCart}
        className="inline-flex items-center gap-2 text-sm font-semibold bg-[#0B2545] border border-[#C99A3E]/40 hover:border-[#C99A3E] px-4 py-2 rounded-full transition-colors"
      >
        <ShoppingBag className="w-4 h-4 text-[#C99A3E]" /> Enquiry cart
        {totalItems > 0 && (
          <span className="bg-[#C99A3E] text-[#071A36] text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">
            {totalItems}
          </span>
        )}
      </button>
    </header>
  );

  const festivalLinks = (excludeSlug?: string) => (
    <div
      className={`grid grid-cols-1 gap-3 sm:gap-5 ${
        excludeSlug ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-4'
      }`}
    >
      {FESTIVALS.filter((item) => item.slug !== excludeSlug).map((item) => {
        const Icon = FESTIVAL_ICONS[item.iconName];
        return (
          <Link
            key={item.slug}
            to={`/festival/${item.slug}`}
            className={`group rounded-3xl ${item.gradientClass} border ${item.accentBorderClass} p-5 flex flex-col items-start gap-2.5 shadow-lg transition-all hover:border-[#C99A3E]/70 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C99A3E]`}
          >
            <span
              className={`w-10 h-10 rounded-full bg-[#071A36]/70 border ${item.accentBorderClass} flex items-center justify-center shrink-0`}
            >
              <Icon className={`w-5 h-5 ${item.accentClass}`} aria-hidden="true" />
            </span>
            <span className="text-base sm:text-lg font-serif-display font-bold text-white leading-snug">
              {item.name}
            </span>
            <span className="text-xs sm:text-sm text-gray-300 leading-relaxed flex-1">
              {item.tagline}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#C99A3E] group-hover:text-[#E5BA55] transition-colors">
              Shop the collection
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </Link>
        );
      })}
    </div>
  );

  if (!festival) {
    return (
      <div className="min-h-screen bg-[#071A36] text-[#F8F3E8]">
        {header}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
          <div className="max-w-xl mx-auto text-center pt-10 pb-12">
            <div className="w-16 h-16 rounded-2xl bg-[#0B2545] border border-[#C99A3E]/30 flex items-center justify-center mx-auto mb-4 text-[#C99A3E]">
              <Package className="w-8 h-8" />
            </div>
            <h1 className="font-serif-display text-2xl font-bold text-white mb-2">
              Festival collection not found
            </h1>
            <p className="text-sm text-gray-300 mb-6 leading-relaxed">
              This festival page may have been moved or the link may be incorrect.
              Browse one of our festival collections below, explore the full shop,
              or enquire on WhatsApp and we will help.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to="/#shop"
                className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] font-bold text-sm px-6 py-3 rounded-xl transition-colors"
              >
                Browse all products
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
          </div>
          <h2 className="text-xl sm:text-2xl font-serif-display font-bold text-white mb-5">
            Festival <span className="gold-gradient-text">Collections</span>
          </h2>
          {festivalLinks()}
        </main>
        <CartDrawer />
      </div>
    );
  }

  const HeroIcon = FESTIVAL_ICONS[festival.iconName];

  return (
    <div className="min-h-screen bg-[#071A36] text-[#F8F3E8]">
      {header}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <nav aria-label="Breadcrumb" className="mb-5">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-gray-300">
            <li>
              <Link to="/" className="hover:text-[#C99A3E] transition-colors">
                Home
              </Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
            </li>
            <li>
              <Link to="/#festivals" className="hover:text-[#C99A3E] transition-colors">
                Festivals
              </Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
            </li>
            <li aria-current="page" className="font-semibold text-[#C99A3E]">
              {festival.name}
            </li>
          </ol>
        </nav>

        <section
          aria-label={`${festival.name} collection`}
          className={`rounded-3xl ${festival.gradientClass} border ${festival.accentBorderClass} p-6 sm:p-10 shadow-2xl mb-10 sm:mb-12`}
        >
          <span
            className={`w-12 h-12 rounded-full bg-[#071A36]/70 border ${festival.accentBorderClass} flex items-center justify-center mb-4`}
          >
            <HeroIcon className={`w-6 h-6 ${festival.accentClass}`} aria-hidden="true" />
          </span>
          <p className={`text-xs font-bold uppercase tracking-widest ${festival.accentClass}`}>
            {festival.tagline}
          </p>
          <h1 className="font-serif-display text-3xl sm:text-5xl font-bold text-white mt-2 leading-tight">
            {festival.heroHeading}
          </h1>
          <p className="text-sm sm:text-base text-gray-300 leading-relaxed max-w-2xl mt-3">
            {festival.heroCopy}
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-6">
            <a
              href={festivalWhatsAppUrl(festival)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold text-sm px-6 py-3 rounded-xl shadow-lg transition-all"
            >
              <MessageSquare className="w-4 h-4" /> Enquire on WhatsApp
            </a>
            {!loading && matchedProducts.length > 0 && (
              <span className="text-xs sm:text-sm text-gray-300">
                {matchedProducts.length} matching {matchedProducts.length === 1 ? 'item' : 'items'} from
                the shop catalogue
              </span>
            )}
          </div>
        </section>

        {loading ? (
          <section aria-busy="true" aria-label={`Loading ${festival.name} products`}>
            <p className="text-sm text-gray-300 flex items-center gap-2 mb-6">
              <Loader2 className="w-4 h-4 animate-spin text-[#C99A3E]" />
              Loading {festival.name} collection&hellip;
            </p>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-2xl bg-[#0B2545] border border-white/5 p-3.5 space-y-3 animate-pulse"
                >
                  <div className="aspect-square bg-[#071A36] rounded-xl" />
                  <div className="h-4 w-full bg-[#071A36] rounded" />
                  <div className="h-4 w-2/3 bg-[#071A36] rounded" />
                  <div className="h-8 w-full bg-[#071A36] rounded-xl" />
                </div>
              ))}
            </div>
          </section>
        ) : matchedProducts.length > 0 ? (
          <section aria-label={`${festival.name} products`}>
            <h2 className="text-xl sm:text-2xl font-serif-display font-bold text-white mb-5">
              Shop <span className="gold-gradient-text">{festival.name}</span>
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
              {matchedProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onOpenQuickView={setQuickView}
                  onAddToCart={(prod) => addToCart(prod, 1)}
                />
              ))}
            </div>
          </section>
        ) : (
          <section
            aria-label={`No ${festival.name} products listed yet`}
            className="rounded-3xl bg-[#0B2545] border border-[#C99A3E]/25 p-6 sm:p-10 text-center shadow-lg"
          >
            <div className="w-16 h-16 rounded-2xl bg-[#071A36] border border-[#C99A3E]/30 flex items-center justify-center mx-auto mb-4 text-[#C99A3E]">
              <Package className="w-8 h-8" />
            </div>
            <h2 className="font-serif-display text-2xl font-bold text-white mb-2">
              No {festival.name} items listed yet
            </h2>
            <p className="text-sm text-gray-300 mb-6 leading-relaxed max-w-xl mx-auto">
              We do not have {festival.name} items in the online catalogue right now,
              but the shop may still be able to help. Enquire on WhatsApp and tell us
              what you are looking for, or browse the full shop in the meantime.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <a
                href={festivalWhatsAppUrl(festival)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold text-sm px-6 py-3 rounded-xl transition-colors"
              >
                <MessageSquare className="w-4 h-4" /> Enquire on WhatsApp
              </a>
              <Link
                to="/#shop"
                className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] font-bold text-sm px-6 py-3 rounded-xl transition-colors"
              >
                Browse all products
              </Link>
            </div>
          </section>
        )}

        <section aria-label="Other festival collections" className="mt-14 sm:mt-20">
          <h2 className="text-xl sm:text-2xl font-serif-display font-bold text-white mb-5">
            Explore other <span className="gold-gradient-text">festivals</span>
          </h2>
          {festivalLinks(festival.slug)}
        </section>
      </main>

      <ProductModal product={quickView} onClose={() => setQuickView(null)} onAddToCart={addToCart} />
      <CartDrawer />
    </div>
  );
};

export default FestivalPage;
