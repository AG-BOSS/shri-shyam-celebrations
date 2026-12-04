import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, ArrowRight } from 'lucide-react';
import { fetchOfferBanner, isSafeBannerLink } from '../services/siteSettingsService';
import type { OfferBannerSettings } from '../types';

/**
 * Admin-editable offers banner shown under the navbar on the home page
 * (Admin → Settings). Hidden unless the owner has saved banner text and
 * enabled it — there is no default offer, and before the top-bundle
 * migration runs it simply never appears.
 */
export const OffersBanner: React.FC = () => {
  const [settings, setSettings] = useState<OfferBannerSettings | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchOfferBanner().then(({ settings: loaded }) => {
      if (!cancelled) setSettings(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!settings || !settings.enabled || !settings.text.trim()) return null;

  const link = settings.link.trim();
  const content = (
    <>
      <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{settings.text.trim()}</span>
      {link && isSafeBannerLink(link) && (
        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
      )}
    </>
  );
  const className =
    'flex items-center justify-center gap-2 text-center text-xs sm:text-sm font-bold px-4 py-2.5 bg-gradient-to-r from-[#C99A3E] via-[#E5BA55] to-[#C99A3E] text-[#071A36]';

  if (link && isSafeBannerLink(link)) {
    if (link.startsWith('/')) {
      return (
        <Link to={link} className={`${className} hover:brightness-105 transition`}>
          {content}
        </Link>
      );
    }
    return (
      <a
        href={link}
        target="_blank"
        rel="noreferrer"
        className={`${className} hover:brightness-105 transition`}
      >
        {content}
      </a>
    );
  }

  return (
    <div role="note" className={className}>
      {content}
    </div>
  );
};
