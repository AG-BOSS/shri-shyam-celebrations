import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Language = 'en' | 'hi';

const STORAGE_KEY = 'shri_shyam_language';

const en = {
  'nav.home': 'Home',
  'nav.categories': 'Categories',
  'nav.featured': 'Featured',
  'nav.themes': 'Themes',
  'nav.shop': 'Shop',
  'nav.location': 'Location',
  'nav.login': 'Login',
  'nav.account': 'Account',
  'nav.whatsappUs': 'WhatsApp Us',
  'nav.searchPlaceholder': 'Search party items...',
  'nav.tagline': 'EVERY CELEBRATION MADE SPECIAL',

  'hero.badge': 'SHRI SHYAM CELEBRATIONS • THE PARTY STORE',
  'hero.title1': 'Make Every',
  'hero.title2': 'Celebration Special',
  'hero.subtitle':
    'Your local celebration store for birthday decoration items, cake decorating accessories, metallic balloons, party supplies, and disposable partyware. Browse online and enquire directly on WhatsApp.',
  'hero.shopProducts': 'Shop Products',
  'hero.enquireWhatsApp': 'Enquire on WhatsApp',
  'hero.storeLocation': 'Store Location:',
  'hero.cakeDecor': 'Cake Decor & Toppers',
  'hero.foilBalloons': 'Foil Balloons & Arches',
  'hero.disposable': 'Disposable Tableware',

  'shop.heading': 'Shop Our Celebration Collection',
  'shop.subheading':
    'Explore balloons, cake accessories, birthday banners, lighting, and disposable party tableware. Tap any item to view details or enquire directly on WhatsApp.',
  'shop.searchPlaceholder': 'Search balloons, banners, candles, plates, stands...',

  'product.addToCart': 'Add to Cart',
  'product.orderNow': 'Order Now',
  'product.outOfStock': 'Out of Stock',
  'product.enquireWhatsApp': 'Enquire on WhatsApp',
  'product.priceOnRequest': 'Price on Request',
  'product.quickView': 'Quick View',

  'cart.title': 'YOUR ENQUIRY CART',
  'cart.empty': 'Your enquiry cart is empty.',
  'cart.browseProducts': 'Browse Products',
  'cart.continueShopping': 'Continue Shopping',
  'cart.clearCart': 'Clear Cart',
  'cart.enquireWhatsApp': 'Enquire on WhatsApp',
  'cart.payNow': 'Pay Now',
  'cart.yourDetails': 'Your Details',
  'cart.pickup': 'Pickup from Store',
  'cart.delivery': 'Home Delivery',

  'common.wishlist': 'Wishlist',
  'common.cart': 'Cart',
  'common.shop': 'Shop',
  'common.account': 'Account',
} as const;

export type TranslationKey = keyof typeof en;

const hi: Record<TranslationKey, string> = {
  'nav.home': 'होम',
  'nav.categories': 'श्रेणियाँ',
  'nav.featured': 'खास',
  'nav.themes': 'थीम',
  'nav.shop': 'खरीदारी',
  'nav.location': 'स्थान',
  'nav.login': 'लॉगिन',
  'nav.account': 'अकाउंट',
  'nav.whatsappUs': 'WhatsApp पर बात करें',
  'nav.searchPlaceholder': 'पार्टी आइटम खोजें...',
  'nav.tagline': 'हर सेलिब्रेशन को खास बनाएं',

  'hero.badge': 'श्री श्याम सेलिब्रेशन्स • द पार्टी स्टोर',
  // Word order differs in Hindi: title1 + title2 reads
  // "हर सेलिब्रेशन को खास बनाएं" (Make every celebration special).
  'hero.title1': 'हर सेलिब्रेशन को',
  'hero.title2': 'खास बनाएं',
  'hero.subtitle':
    'जन्मदिन की सजावट, केक सजाने के सामान, मेटैलिक गुब्बारे, पार्टी सप्लाई और डिस्पोज़ेबल पार्टीवेयर के लिए आपकी स्थानीय सेलिब्रेशन दुकान। ऑनलाइन देखें और सीधे WhatsApp पर पूछताछ करें।',
  'hero.shopProducts': 'उत्पाद खरीदें',
  'hero.enquireWhatsApp': 'WhatsApp पर पूछताछ करें',
  'hero.storeLocation': 'दुकान का पता:',
  'hero.cakeDecor': 'केक डेकोर और टॉपर',
  'hero.foilBalloons': 'फ़ॉइल गुब्बारे और आर्च',
  'hero.disposable': 'डिस्पोज़ेबल टेबलवेयर',

  'shop.heading': 'हमारे सेलिब्रेशन कलेक्शन की खरीदारी करें',
  'shop.subheading':
    'गुब्बारे, केक एक्सेसरीज़, जन्मदिन के बैनर, लाइटिंग और डिस्पोज़ेबल पार्टी टेबलवेयर देखें। किसी भी आइटम पर टैप करके विवरण देखें या सीधे WhatsApp पर पूछताछ करें।',
  'shop.searchPlaceholder': 'गुब्बारे, बैनर, मोमबत्तियाँ, प्लेट, स्टैंड खोजें...',

  'product.addToCart': 'कार्ट में डालें',
  'product.orderNow': 'अभी ऑर्डर करें',
  'product.outOfStock': 'स्टॉक में नहीं है',
  'product.enquireWhatsApp': 'WhatsApp पर पूछताछ करें',
  'product.priceOnRequest': 'कीमत के लिए पूछें',
  'product.quickView': 'क्विक व्यू',

  'cart.title': 'आपकी पूछताछ कार्ट',
  'cart.empty': 'आपकी पूछताछ कार्ट खाली है।',
  'cart.browseProducts': 'प्रोडक्ट देखें',
  'cart.continueShopping': 'खरीदारी जारी रखें',
  'cart.clearCart': 'कार्ट खाली करें',
  'cart.enquireWhatsApp': 'WhatsApp पर पूछताछ करें',
  'cart.payNow': 'अभी भुगतान करें',
  'cart.yourDetails': 'आपकी जानकारी',
  'cart.pickup': 'दुकान से पिकअप',
  'cart.delivery': 'होम डिलीवरी',

  'common.wishlist': 'विशलिस्ट',
  'common.cart': 'कार्ट',
  'common.shop': 'खरीदारी',
  'common.account': 'अकाउंट',
};

const translations: Record<Language, Record<TranslationKey, string>> = { en, hi };

interface LanguageContextType {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const getInitialLanguage = (): Language => {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'hi' || saved === 'en' ? saved : 'en';
  } catch {
    return 'en';
  }
};

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(getInitialLanguage);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Storage unavailable (e.g. private mode); language still applies for the session.
    }
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    setLangState(next === 'hi' ? 'hi' : 'en');
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'en' ? 'hi' : 'en'));
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => {
      const value: string | undefined = translations[lang][key];
      return value ?? en[key] ?? key;
    },
    [lang]
  );

  const value = useMemo<LanguageContextType>(
    () => ({ lang, setLang, toggleLang, t }),
    [lang, setLang, toggleLang, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
