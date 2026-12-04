import { useState, useEffect } from 'react';
import { Navbar } from '../components/Navbar';
import { OffersBanner } from '../components/OffersBanner';
import { Hero } from '../components/Hero';
import { CategorySection } from '../components/CategorySection';
import { FeaturedProducts } from '../components/FeaturedProducts';
import { CelebrationThemes } from '../components/CelebrationThemes';
import { QuickPaths } from '../components/QuickPaths';
import { ShopSection } from '../components/ShopSection';
import { PartyBuilder } from '../components/PartyBuilder';
import { WhyUs } from '../components/WhyUs';
import { WhatsAppCtaSection } from '../components/WhatsAppCtaSection';
import { StoreLocationSection } from '../components/StoreLocationSection';
import { Footer } from '../components/Footer';
import { WhatsAppButton } from '../components/WhatsAppButton';
import { CartDrawer } from '../components/CartDrawer';
import { ProductModal } from '../components/ProductModal';
import { TrustStrip } from '../components/TrustStrip';
import { BestsellersSection } from '../components/BestsellersSection';
import { RecentlyViewed } from '../components/RecentlyViewed';
import { MobileBottomBar } from '../components/MobileBottomBar';
import { FestivalCollections } from '../components/FestivalCollections';
import { fetchProducts, type BackendStatus } from '../services/productService';
import { useCart } from '../context/CartContext';
import type { Product } from '../types';
import { Check, ShoppingBag } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';

export function CustomerHome() {
  // Start empty (not the stale local PRODUCTS list) so counts, prices and
  // featured items never flash wrong values before the live fetch resolves.
  const [products, setProducts] = useState<Product[]>([]);
  const [backendStatus, setBackendStatus] = useState<BackendStatus>({
    isLive: false,
    source: 'local',
    itemCount: 0
  });
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All');
  const [selectedSubCategoryFilter, setSelectedSubCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [featuredQuickViewProduct, setFeaturedQuickViewProduct] = useState<Product | null>(null);

  // Global Cart Context
  const {
    items: cartItems,
    isOpen: isCartOpen,
    totalItems: cartCount,
    openCart,
    closeCart,
    addToCart,
    addMultipleToCart,
    updateQuantity,
    removeItem,
    clearCart,
    feedbackProduct
  } = useCart();

  // Fetch products from Supabase on mount, falling back to local PRODUCTS
  useEffect(() => {
    let isMounted = true;
    fetchProducts().then(({ products: loadedProducts, status }) => {
      if (isMounted) {
        setProducts(loadedProducts);
        setBackendStatus(status);
        setIsLoading(false);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleClearSearch = () => setSearchQuery('');

  const handleSelectCategory = (cat: string) => {
    setSelectedCategoryFilter(cat);
    setSelectedSubCategoryFilter('All');
    setSearchQuery('');
  };

  const handleSelectThemeFilter = (mainCategory: string, subCategory: string) => {
    setSelectedCategoryFilter(mainCategory);
    setSelectedSubCategoryFilter(subCategory);
    setSearchQuery('');
  };

  const handleViewAllProducts = () => {
    setSelectedCategoryFilter('All');
    setSelectedSubCategoryFilter('All');
    setSearchQuery('');
    const shopElem = document.getElementById('shop');
    if (shopElem) {
      shopElem.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#071A36] text-[#F8F3E8] font-sans selection:bg-[#C99A3E] selection:text-[#071A36]">
      <SeoHead />
      {/* 1. Navigation Bar with Live Cart Indicator */}
      <Navbar
        cartCount={cartCount}
        onOpenCart={openCart}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        products={products}
        onSelectProduct={setFeaturedQuickViewProduct}
      />

      {/* Admin-editable offers banner (hidden unless set in Admin → Settings) */}
      <OffersBanner />

      {/* Main Content Sections */}
      <main>
        {/* 2. Hero Section */}
        <Hero onExploreClick={handleViewAllProducts} />
        <TrustStrip />

        {/* 3. Shop by Category (Dynamic Counts) */}
        {isLoading ? (
          <section aria-busy="true" className="py-16 sm:py-20 bg-[#071A36]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <p className="text-center text-xs font-semibold uppercase tracking-widest text-[#C99A3E] animate-pulse mb-8">
                Syncing live store catalog&hellip;
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="rounded-3xl bg-[#0B2545] border border-white/5 p-5 space-y-4 animate-pulse">
                    <div className="h-48 bg-[#071A36] rounded-2xl" />
                    <div className="h-5 w-1/2 bg-[#071A36] rounded" />
                    <div className="h-4 w-full bg-[#071A36] rounded" />
                    <div className="h-10 w-full bg-[#071A36] rounded-xl" />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5 mt-10">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="rounded-2xl bg-[#0B2545] border border-white/5 p-3.5 space-y-3 animate-pulse">
                    <div className="aspect-square bg-[#071A36] rounded-xl" />
                    <div className="h-4 w-full bg-[#071A36] rounded" />
                    <div className="h-4 w-2/3 bg-[#071A36] rounded" />
                    <div className="h-8 w-full bg-[#071A36] rounded-xl" />
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <>
            <CategorySection
              products={products}
              onSelectCategoryFilter={handleSelectCategory}
              onSelectSubCategoryFilter={setSelectedSubCategoryFilter}
              onClearSearch={handleClearSearch}
            />

            {/* 4. Featured Products (Deterministic 6–8 items Preview) */}
            <FeaturedProducts
              products={products}
              onOpenQuickView={setFeaturedQuickViewProduct}
              onAddToCart={addToCart}
              onViewAllProducts={handleViewAllProducts}
            />

            <BestsellersSection
              products={products}
              onOpenQuickView={setFeaturedQuickViewProduct}
              onAddToCart={addToCart}
            />
            <RecentlyViewed
              products={products}
              onOpenQuickView={setFeaturedQuickViewProduct}
              onAddToCart={addToCart}
            />

            {/* 5. Birthday / Celebration Themes (Subcategory Discovery) */}
            <CelebrationThemes
              products={products}
              onSelectFilter={handleSelectThemeFilter}
              onClearSearch={handleClearSearch}
            />

            {/* Festival collections (Diwali / Rakhi / Christmas / New Year) */}
            <FestivalCollections />
          </>
        )}

        {/* 6. Quick Shopping Paths ("What are you celebrating?") */}
        <QuickPaths
          onSelectCategoryFilter={handleSelectCategory}
          onSelectSubCategoryFilter={setSelectedSubCategoryFilter}
          onClearSearch={handleClearSearch}
        />

        {/* 7. Full Store Catalog Section */}
        <ShopSection
          products={products}
          backendStatus={backendStatus}
          onAddToCart={addToCart}
          selectedCategoryFilter={selectedCategoryFilter}
          onSelectCategoryFilter={handleSelectCategory}
          selectedSubCategoryFilter={selectedSubCategoryFilter}
          onSelectSubCategoryFilter={setSelectedSubCategoryFilter}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          isLoading={isLoading}
        />

        {/* 8. Celebration Party Pack Builder */}
        <PartyBuilder products={products} isLoading={isLoading} onAddMultipleToCart={addMultipleToCart} />

        {/* 9. Why Shop With Shri Shyam (Truthful Trust Points) */}
        <WhyUs />

        {/* 10. Dedicated WhatsApp Conversion CTA */}
        <WhatsAppCtaSection />

        {/* 11. Local Store Location Section */}
        <StoreLocationSection />
      </main>

      {/* 12. Footer with Interactive Cart & Department Links */}
      <Footer onSelectCategoryFilter={handleSelectCategory} />

      <div className="h-16 md:hidden" aria-hidden="true" />
      <MobileBottomBar cartCount={cartCount} onOpenCart={openCart} />

      {/* Floating Action WhatsApp Button */}
      <WhatsAppButton />

      {/* Enquiry Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={closeCart}
        items={cartItems}
        onUpdateQuantity={updateQuantity}
        onRemoveItem={removeItem}
        onClearCart={clearCart}
      />

      {/* Quick View Modal for Featured Products */}
      <ProductModal
        product={featuredQuickViewProduct}
        onClose={() => setFeaturedQuickViewProduct(null)}
        onAddToCart={addToCart}
      />

      {/* Subtle Floating Toast Confirmation when adding to Cart */}
      {feedbackProduct && (
        <aside
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 bg-[#0B2545]/95 border border-[#C99A3E]/60 text-white p-3 sm:px-4 sm:py-3 rounded-2xl shadow-2xl flex items-center justify-between gap-3 animate-slideUp backdrop-blur-md max-w-sm sm:max-w-md"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm text-white">
                <span>✓ Added to enquiry cart</span>
                {feedbackProduct.quantity > 1 && (
                  <span className="bg-[#C99A3E] text-[#071A36] text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">
                    +{feedbackProduct.quantity}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-gray-300 truncate">
                {feedbackProduct.name}
              </p>
            </div>
          </div>

          <button
            onClick={openCart}
            aria-label="Open enquiry cart"
            className="shrink-0 flex items-center gap-1.5 bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] font-bold text-xs px-3 py-1.5 rounded-xl transition-all shadow-md active:scale-95"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>View</span>
          </button>
        </aside>
      )}
    </div>
  );
}

export default CustomerHome;
