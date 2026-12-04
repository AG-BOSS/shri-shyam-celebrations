import type { Product } from '../types';

/**
 * Festival collection landing pages (/festival/<slug>).
 *
 * Data-driven config: each festival page and the home-page festival section
 * render from this array, and the products shown on a festival page are the
 * live catalogue items whose name / categories / description / features
 * mention one of the festival's keywords (see matchFestivalProducts).
 *
 * Copy is intentionally generic seasonal copy — no prices, offers or dates
 * are promised here; current price and availability are confirmed with the
 * shop on WhatsApp, as elsewhere on the site.
 */

/** Lucide icon component names used by the festival UI (mapped in components). */
export type FestivalIconName = 'Flame' | 'HeartHandshake' | 'TreePine' | 'PartyPopper';

export interface Festival {
  /** URL slug: the page lives at /festival/<slug>. */
  slug: string;
  /** Display name, e.g. "Diwali". */
  name: string;
  /** Short line used on cards and under the hero heading. */
  tagline: string;
  /** Hero heading on the festival page. */
  heroHeading: string;
  /** Hero paragraph on the festival page. */
  heroCopy: string;
  /** Document title for the festival page. */
  metaTitle: string;
  /** Meta description / og:description for the festival page. */
  metaDescription: string;
  /**
   * Lowercase keywords matched case-insensitively against product name,
   * mainCategory, subCategory, description and features.
   */
  keywords: string[];
  /** Tailwind gradient classes for the hero / card background. */
  gradientClass: string;
  /** Tailwind text-colour class for the festival accent. */
  accentClass: string;
  /** Tailwind border-colour class paired with the accent. */
  accentBorderClass: string;
  /** Lucide icon name (see FestivalIconName). */
  iconName: FestivalIconName;
}

export const FESTIVALS: Festival[] = [
  {
    slug: 'diwali',
    name: 'Diwali',
    tagline: 'Diyas, lights and festive decor for the festival of lights.',
    heroHeading: 'Diwali Collection',
    heroCopy:
      'Light up your home and celebrations this Diwali. Browse diyas, lanterns, candles, lights and rangoli essentials from the shop catalogue, add what you need to your enquiry cart, and confirm price and availability with us on WhatsApp.',
    metaTitle: 'Diwali Decor, Diyas & Lights | Shri Shyam Celebrations',
    metaDescription:
      'Shop the Diwali collection at Shri Shyam Celebrations: diyas, lanterns, candles, festive lights and rangoli essentials. Browse the catalogue and enquire on WhatsApp for price and availability.',
    keywords: ['diwali', 'diya', 'lantern', 'light', 'candle', 'rangoli'],
    gradientClass: 'bg-gradient-to-br from-[#0B2545] via-[#071A36] to-[#3A2A0E]',
    accentClass: 'text-[#E5BA55]',
    accentBorderClass: 'border-[#C99A3E]/40',
    iconName: 'Flame'
  },
  {
    slug: 'rakhi',
    name: 'Rakhi',
    tagline: 'Rakhis and celebration essentials for brothers and sisters.',
    heroHeading: 'Rakhi Collection',
    heroCopy:
      'Celebrate the bond between brothers and sisters this Rakhi. Browse rakhis and festive essentials from the shop catalogue, add what you need to your enquiry cart, and confirm price and availability with us on WhatsApp.',
    metaTitle: 'Rakhi Collection | Shri Shyam Celebrations',
    metaDescription:
      'Shop the Rakhi collection at Shri Shyam Celebrations: rakhis and celebration essentials for brothers and sisters. Browse the catalogue and enquire on WhatsApp for price and availability.',
    keywords: ['rakhi', 'brother', 'sister'],
    gradientClass: 'bg-gradient-to-br from-[#0B2545] via-[#071A36] to-[#3D1030]',
    accentClass: 'text-[#F0A6C0]',
    accentBorderClass: 'border-[#C2185B]/40',
    iconName: 'HeartHandshake'
  },
  {
    slug: 'christmas',
    name: 'Christmas',
    tagline: 'Trees, Santa decor and snowy festive touches.',
    heroHeading: 'Christmas Collection',
    heroCopy:
      'Get your home and party ready for Christmas. Browse trees, Santa decor and festive essentials from the shop catalogue, add what you need to your enquiry cart, and confirm price and availability with us on WhatsApp.',
    metaTitle: 'Christmas Decor & Party Items | Shri Shyam Celebrations',
    metaDescription:
      'Shop the Christmas collection at Shri Shyam Celebrations: Christmas trees, Santa decor and festive party essentials. Browse the catalogue and enquire on WhatsApp for price and availability.',
    keywords: ['christmas', 'santa', 'tree', 'snow'],
    gradientClass: 'bg-gradient-to-br from-[#0B2545] via-[#071A36] to-[#0E2E22]',
    accentClass: 'text-[#8FD6B4]',
    accentBorderClass: 'border-emerald-500/40',
    iconName: 'TreePine'
  },
  {
    slug: 'new-year',
    name: 'New Year',
    tagline: 'Party poppers, confetti and balloons to welcome the year.',
    heroHeading: 'New Year Collection',
    heroCopy:
      'Welcome the New Year in style. Browse party poppers, confetti, balloons and celebration essentials from the shop catalogue, add what you need to your enquiry cart, and confirm price and availability with us on WhatsApp.',
    metaTitle: 'New Year Party Supplies | Shri Shyam Celebrations',
    metaDescription:
      'Shop the New Year collection at Shri Shyam Celebrations: party poppers, confetti, balloons and celebration essentials. Browse the catalogue and enquire on WhatsApp for price and availability.',
    keywords: ['new year', '2026', 'party popper', 'popper', 'confetti', 'balloon'],
    gradientClass: 'bg-gradient-to-br from-[#0B2545] via-[#071A36] to-[#1E1445]',
    accentClass: 'text-[#B9A7F2]',
    accentBorderClass: 'border-violet-400/40',
    iconName: 'PartyPopper'
  }
];

/** Look up a festival by slug (case-insensitive); undefined if unknown. */
export const getFestival = (slug: string | undefined): Festival | undefined => {
  if (!slug) return undefined;
  const wanted = slug.trim().toLowerCase();
  return FESTIVALS.find((festival) => festival.slug === wanted);
};

/**
 * Products belonging to a festival collection: those mentioning at least one
 * of the festival's keywords (case-insensitive substring match) in their
 * name, mainCategory, subCategory, description or features.
 * Catalogue order is preserved.
 */
export const matchFestivalProducts = (festival: Festival, products: Product[]): Product[] => {
  const keywords = festival.keywords
    .map((keyword) => keyword.trim().toLowerCase())
    .filter(Boolean);
  if (keywords.length === 0) return [];

  return products.filter((product) => {
    const haystack = [
      product.name,
      product.mainCategory,
      product.subCategory,
      product.description,
      ...(product.features ?? [])
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return keywords.some((keyword) => haystack.includes(keyword));
  });
};
