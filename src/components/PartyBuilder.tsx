import React, { useState } from 'react';
import type { CelebrationType, ThemeColor, PackageTier, Product } from '../types';
import { Sparkles, Check, Gift, MessageSquare, ShoppingBag, Palette, Calendar, Users } from 'lucide-react';
import confetti from 'canvas-confetti';


interface PartyBuilderProps {
  products?: Product[];
  isLoading?: boolean;
  onAddMultipleToCart: (products: Product[]) => void;
}

const hasRealPrice = (p: Product) =>
  p.numericPrice > 0 && !/price on request/i.test(p.price);

const productText = (p: Product) =>
  `${p.name} ${p.subCategory} ${p.description}`.toLowerCase();

// Occasion keywords that must never be recommended for other occasions.
const OCCASION_KEYWORDS: Record<string, string[]> = {
  birthday: ['birthday'],
  anniversary: ['anniversary'],
  'baby shower': ['baby shower', 'baby'],
  engagement: ['engagement', 'engaged'],
  wedding: ['wedding', 'bride', 'groom']
};

const isOccasionAppropriate = (p: Product, celebration: CelebrationType): boolean => {
  const text = productText(p);
  const own = celebration.toLowerCase();
  for (const [occasion, keywords] of Object.entries(OCCASION_KEYWORDS)) {
    if (occasion === own) continue;
    // e.g. Anniversary must not get Birthday topper/banner/sash.
    if (keywords.some((k) => text.includes(k))) return false;
  }
  return true;
};

const THEME_KEYWORDS: Record<ThemeColor, string[]> = {
  'Elegant Gold': ['gold', 'golden'],
  'Vibrant Magenta': ['magenta', 'pink', 'rose'],
  'Royal Blue': ['blue', 'navy'],
  'Pastel Rainbow': ['pastel', 'rainbow', 'macaron'],
  'Classic White': ['white', 'ivory'],
  'Custom Theme': []
};

// How many guests one pack/unit covers, parsed from e.g. "Set of 25".
const packSize = (p: Product): number | null => {
  const match = p.unit.match(/(?:pack|set) of\s*(\d+)/i);
  return match ? Number(match[1]) : null;
};

const SCALABLE = /plate|cup|napkin|tissue|cutlery|spoon|fork|knife|straw|tumbler|hat|favor|favour|gift bag/i;

export interface RecommendedItem {
  product: Product;
  quantity: number;
}

export const PartyBuilder: React.FC<PartyBuilderProps> = ({
  products = [],
  isLoading = false,
  onAddMultipleToCart
}) => {
  const [celebration, setCelebration] = useState<CelebrationType>('Birthday');
  const [theme, setTheme] = useState<ThemeColor>('Elegant Gold');
  const [packageTier, setPackageTier] = useState<PackageTier>('Deluxe Celebration Box');
  const [guestCount, setGuestCount] = useState<number>(25);

  const celebrations: CelebrationType[] = ['Birthday', 'Anniversary', 'Baby Shower', 'Engagement', 'Wedding', 'Other'];
  const themes: ThemeColor[] = ['Elegant Gold', 'Vibrant Magenta', 'Royal Blue', 'Pastel Rainbow', 'Classic White', 'Custom Theme'];
  const packages: PackageTier[] = ['Essential Party Pack', 'Deluxe Celebration Box', 'Grand VIP Setup'];

  // Recommended supplies, chosen from the live catalog by slot so the
  // occasion, theme and tier all change the result.
  const getRecommendedItems = (): RecommendedItem[] => {
    const tierCount =
      packageTier === 'Essential Party Pack' ? 6 : packageTier === 'Deluxe Celebration Box' ? 10 : 16;
    const themeKeywords = THEME_KEYWORDS[theme];
    const occasionKeyword = celebration.toLowerCase();

    const score = (p: Product): number => {
      const text = productText(p);
      let value = 0;
      if (occasionKeyword !== 'other' && text.includes(occasionKeyword)) value += 10;
      if (themeKeywords.some((k) => text.includes(k))) value += 5;
      if (p.isBestSeller || p.isFeatured) value += 1;
      return value;
    };

    const pool = products
      .filter((p) => isOccasionAppropriate(p, celebration))
      .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));

    // Slot order: decor first, then tableware scaled by guest count.
    const slots: RegExp[] = [
      /topper/i,
      /candle|sparkler/i,
      /balloon.*(arch|garland)|arch|garland/i,
      /balloon/i,
      /banner|bunting|backdrop|curtain/i,
      /popper|confetti/i,
      /plate/i,
      /cup|tumbler/i,
      /napkin|tissue/i,
      /cutlery|spoon|fork/i,
      /table cover|table runner/i,
      /sash|tiara/i,
      /hat/i,
      /photo.*prop|props/i,
      /favor|favour|gift bag/i,
      /straw/i
    ];

    const picked: Product[] = [];
    const used = new Set<string>();
    for (const slot of slots) {
      if (picked.length >= tierCount) break;
      const candidate = pool.find(
        (p) => !used.has(p.id) && slot.test(`${p.name} ${p.subCategory}`)
      );
      if (candidate) {
        picked.push(candidate);
        used.add(candidate.id);
      }
    }
    // Fill any remaining tier slots with the best-scored leftovers.
    for (const candidate of pool) {
      if (picked.length >= tierCount) break;
      if (!used.has(candidate.id)) {
        picked.push(candidate);
        used.add(candidate.id);
      }
    }

    return picked.map((product) => {
      const size = packSize(product);
      const quantity =
        size && SCALABLE.test(`${product.name} ${product.subCategory}`)
          ? Math.max(1, Math.ceil(guestCount / size))
          : 1;
      return { product, quantity };
    });
  };

  const recommendedItems = getRecommendedItems();
  const recommendedProducts = recommendedItems.map((item) => item.product);
  const totalUnits = recommendedItems.reduce((sum, item) => sum + item.quantity, 0);
  // Bundle total only from real prices; estimate / Price-on-Request items
  // must never leak a made-up total.
  const allPriced =
    recommendedItems.length > 0 && recommendedItems.every((item) => hasRealPrice(item.product));
  const bundleTotal = allPriced
    ? recommendedItems.reduce((sum, item) => sum + item.product.numericPrice * item.quantity, 0)
    : null;

  const handleCreatePartySet = () => {
    confetti({
      particleCount: 80,
      spread: 90,
      origin: { y: 0.6 },
      colors: ['#C99A3E', '#C2185B', '#25D366', '#E5BA55']
    });
  };

  const handleOrderWhatsApp = () => {
    const itemNames = recommendedItems
      .map((item) => `• ${item.product.name} × ${item.quantity}`)
      .join('\n');
    const message = `Hello Shri Shyam Celebrations! I created a customized party bundle on your website:

🎉 *Occasion:* ${celebration}
🎨 *Theme:* ${theme}
📦 *Package:* ${packageTier}
👥 *Estimated Guests:* ${guestCount}

*Included Items:*
${itemNames}

Please share the price and availability for these supplies!`;

    window.open(`https://wa.me/919800312493?text=${encodeURIComponent(message)}`, '_blank');
  };

  return (
    <section id="party-builder" className="py-20 bg-[#071A36] relative border-t border-[#C99A3E]/30">
      
      {/* Glow Effects */}
      <div className="absolute top-10 right-10 w-80 h-80 bg-[#C2185B]/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 left-10 w-80 h-80 bg-[#C99A3E]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
          <div className="inline-flex items-center gap-2 text-[#C99A3E] text-xs font-bold uppercase tracking-widest bg-[#0B2545] px-4 py-1.5 rounded-full border border-[#C99A3E]/40">
            <Gift className="w-3.5 h-3.5 text-[#C99A3E]" />
            <span>INTERACTIVE CUSTOMIZER</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-serif-display font-bold text-white">
            Build Your <span className="gold-gradient-text">Perfect Party</span> 🎈
          </h2>

          <p className="text-gray-300 text-base sm:text-lg">
            Design a custom celebration supplies pack in 3 quick steps! Choose your occasion, theme, and package tier to view instant recommended party supplies. (Supplies only — cake and venue are not included.)
          </p>
        </div>

        {/* Interactive Builder Container */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Controls Steps (7 Columns) */}
          <div className="lg:col-span-7 bg-[#0B2545] border border-[#C99A3E]/30 rounded-3xl p-6 sm:p-8 space-y-8 shadow-2xl">
            
            {/* Step 1: Choose Celebration */}
            <div>
              <div className="flex items-center gap-2 text-[#C99A3E] font-bold text-sm uppercase tracking-wider mb-4">
                <Calendar className="w-4 h-4 text-[#C99A3E]" />
                <span>Step 1: Choose Your Celebration</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {celebrations.map((c) => (
                  <button
                    key={c}
                    onClick={() => setCelebration(c)}
                    className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center justify-between border ${
                      celebration === c
                        ? 'bg-[#C99A3E] text-[#071A36] border-[#C99A3E] font-bold shadow-md scale-102'
                        : 'bg-[#071A36] text-gray-300 border-white/10 hover:border-[#C99A3E]/50'
                    }`}
                  >
                    <span>{c}</span>
                    {celebration === c && <Check className="w-4 h-4 text-[#071A36]" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2: Choose Theme */}
            <div>
              <div className="flex items-center gap-2 text-[#C99A3E] font-bold text-sm uppercase tracking-wider mb-4">
                <Palette className="w-4 h-4 text-[#C99A3E]" />
                <span>Step 2: Choose Your Theme</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {themes.map((t) => (
                  <button
                    key={t}
                    onClick={() => setTheme(t)}
                    className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center justify-between border ${
                      theme === t
                        ? 'bg-gradient-to-r from-[#C2185B] to-[#D81B60] text-white border-[#C2185B] font-bold shadow-md scale-102'
                        : 'bg-[#071A36] text-gray-300 border-white/10 hover:border-[#C2185B]/50'
                    }`}
                  >
                    <span>{t}</span>
                    {theme === t && <Check className="w-4 h-4 text-white" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 3: Choose Package & Guest Count */}
            <div className="space-y-6">
              <div className="flex items-center gap-2 text-[#C99A3E] font-bold text-sm uppercase tracking-wider">
                <Users className="w-4 h-4 text-[#C99A3E]" />
                <span>Step 3: Select Package Tier</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {packages.map((pkg) => (
                  <button
                    key={pkg}
                    onClick={() => setPackageTier(pkg)}
                    className={`p-4 rounded-xl text-left border transition-all ${
                      packageTier === pkg
                        ? 'bg-[#071A36] border-[#C99A3E] text-white ring-2 ring-[#C99A3E]'
                        : 'bg-[#071A36]/60 border-white/10 text-gray-400 hover:border-white/30'
                    }`}
                  >
                    <p className="font-bold text-sm text-[#C99A3E] mb-1">{pkg}</p>
                    <p className="text-[11px] text-gray-300">
                      {pkg === 'Essential Party Pack' ? 'Essential decor & tableware supplies' : pkg === 'Deluxe Celebration Box' ? 'Banner, decor & table supplies set' : 'Largest supplies kit — decor, tableware & extras'}
                    </p>
                  </button>
                ))}
              </div>

              {/* Guest Count Slider */}
              <div className="bg-[#071A36] p-4 rounded-2xl border border-white/10">
                <div className="flex justify-between items-center text-xs text-gray-300 mb-2">
                  <span>Estimated Guest Count:</span>
                  <span className="font-bold text-[#C99A3E] text-sm">{guestCount} Guests</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={guestCount}
                  onChange={(e) => setGuestCount(Number(e.target.value))}
                  className="w-full accent-[#C99A3E] cursor-pointer"
                />
              </div>

            </div>

            <button
              onClick={handleCreatePartySet}
              className="w-full bg-gradient-to-r from-[#C99A3E] via-[#E5BA55] to-[#C99A3E] text-[#071A36] font-extrabold py-4 px-6 rounded-2xl shadow-xl hover:shadow-[#C99A3E]/30 transition-all flex items-center justify-center gap-2 text-base"
            >
              <Sparkles className="w-5 h-5" />
              <span>Create My Party Set</span>
            </button>

          </div>

          {/* Right Live Preview Summary (5 Columns) */}
          <div className="lg:col-span-5 bg-[#071A36] border-2 border-[#C99A3E]/40 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
            
            <div className="absolute top-0 right-0 bg-[#C99A3E] text-[#071A36] text-[10px] font-extrabold px-4 py-1 rounded-bl-xl uppercase tracking-widest">
              Live Package Recommendation
            </div>

            <div>
              <h3 className="text-2xl font-serif-display font-bold text-white mb-2">
                Your Custom {celebration} Bundle
              </h3>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="bg-[#0B2545] text-[#C99A3E] px-3 py-1 rounded-full border border-[#C99A3E]/30">
                  Theme: {theme}
                </span>
                <span className="bg-[#0B2545] text-[#C2185B] px-3 py-1 rounded-full border border-[#C2185B]/30">
                  {packageTier}
                </span>
                <span className="bg-[#0B2545] text-[#25D366] px-3 py-1 rounded-full border border-[#25D366]/30">
                  {guestCount} Guests
                </span>
              </div>
            </div>

            {/* Included Recommended Products List */}
            <div className="space-y-3 pt-2">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Recommended Supplies ({recommendedProducts.length} Items):
              </p>
              {isLoading ? (
                <p className="text-xs text-gray-400 animate-pulse py-4">
                  Syncing live store catalog…
                </p>
              ) : recommendedItems.length === 0 ? (
                <p className="text-xs text-gray-400 py-4">
                  No matching supplies in the catalog yet — enquire on WhatsApp and we will help
                  you build your pack.
                </p>
              ) : null}
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {recommendedItems.map(({ product: prod, quantity }) => (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between bg-[#0B2545] p-3 rounded-xl border border-white/5"
                  >
                    <div className="flex items-center gap-3">
                      <img src={prod.image} alt={prod.name} className="w-10 h-10 rounded-lg object-cover" />
                      <div>
                        <p className="text-xs font-bold text-white line-clamp-1">{prod.name}</p>
                        <p className="text-[11px] text-[#C99A3E]">
                          {hasRealPrice(prod)
                            ? `₹${prod.numericPrice.toLocaleString('en-IN')}`
                            : 'Price on Request'}
                          {quantity > 1 ? ` • × ${quantity} packs for ${guestCount} guests` : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-sm pt-2">
              <span className="text-gray-300">Bundle price</span>
              <span className="font-extrabold text-[#C99A3E]">
                {bundleTotal != null
                  ? `₹${bundleTotal.toLocaleString('en-IN')}`
                  : 'Price on Request'}
              </span>
            </div>
            {bundleTotal == null && recommendedItems.length > 0 && (
              <p className="text-[11px] text-gray-400 -mt-3">
                Enquire on WhatsApp for the bundle price — some items are priced on request.
              </p>
            )}

            {/* Package Action Buttons */}
            <div className="space-y-3 pt-4 border-t border-white/10">
              <button
                onClick={handleOrderWhatsApp}
                className="w-full flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold py-3.5 px-6 rounded-xl transition-all shadow-lg text-sm"
              >
                <MessageSquare className="w-4 h-4 fill-white" />
                <span>Order Complete Theme Bundle on WhatsApp</span>
              </button>

              <button
                onClick={() => {
                  onAddMultipleToCart(
                    recommendedItems.flatMap((item) =>
                      Array.from({ length: item.quantity }, () => item.product)
                    )
                  );
                  confetti({ particleCount: 50, spread: 70, origin: { y: 0.8 } });
                }}
                className="w-full flex items-center justify-center gap-2 bg-[#0B2545] hover:bg-[#C99A3E] text-[#C99A3E] hover:text-[#071A36] border border-[#C99A3E]/40 font-bold py-3 px-6 rounded-xl transition-all text-xs"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Add All ({totalUnits}) Items to Cart</span>
              </button>
            </div>

          </div>

        </div>

      </div>
    </section>
  );
};
