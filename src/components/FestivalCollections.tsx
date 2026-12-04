import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Flame,
  HeartHandshake,
  PartyPopper,
  Sparkles,
  TreePine,
  type LucideIcon
} from 'lucide-react';
import { FESTIVALS, type FestivalIconName } from '../data/festivals';

const FESTIVAL_ICONS: Record<FestivalIconName, LucideIcon> = {
  Flame,
  HeartHandshake,
  TreePine,
  PartyPopper
};

/**
 * Home-page festival collections section: one card per festival in
 * src/data/festivals.ts, linking to its /festival/<slug> landing page.
 */
export const FestivalCollections: React.FC = () => (
  <section
    id="festivals"
    aria-label="Festival collections"
    className="py-14 sm:py-20 bg-gradient-to-b from-[#071A36] via-[#0B2545]/60 to-[#071A36] border-t border-white/5"
  >
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="space-y-3 mb-10 sm:mb-12">
        <div className="inline-flex items-center gap-2 text-[#C99A3E] text-xs font-bold uppercase tracking-widest bg-[#071A36] px-3.5 py-1.5 rounded-full border border-[#C99A3E]/30 shadow-sm">
          <Sparkles className="w-3.5 h-3.5 text-[#C99A3E]" />
          <span>Seasonal collections</span>
        </div>
        <h2 className="text-3xl sm:text-4xl font-serif-display font-bold text-white tracking-tight">
          Festival <span className="gold-gradient-text">Collections</span>
        </h2>
        <p className="text-gray-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
          Decor and celebration essentials for every festival, gathered in one place.
          Pick a festival to browse its collection.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
        {FESTIVALS.map((festival) => {
          const Icon = FESTIVAL_ICONS[festival.iconName];
          return (
            <Link
              key={festival.slug}
              to={`/festival/${festival.slug}`}
              className={`group rounded-3xl ${festival.gradientClass} border ${festival.accentBorderClass} p-5 sm:p-6 flex flex-col items-start gap-3 shadow-lg transition-all hover:border-[#C99A3E]/70 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C99A3E]`}
            >
              <span
                className={`w-11 h-11 rounded-full bg-[#071A36]/70 border ${festival.accentBorderClass} flex items-center justify-center shrink-0`}
              >
                <Icon className={`w-5 h-5 ${festival.accentClass}`} aria-hidden="true" />
              </span>
              <h3 className="text-lg sm:text-xl font-serif-display font-bold text-white leading-snug">
                {festival.name}
              </h3>
              <p className="text-xs sm:text-sm text-gray-300 leading-relaxed flex-1">
                {festival.tagline}
              </p>
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#C99A3E] group-hover:text-[#E5BA55] transition-colors">
                Shop the collection
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  </section>
);

export default FestivalCollections;
