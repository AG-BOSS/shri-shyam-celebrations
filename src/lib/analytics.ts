/**
 * Optional Google Analytics 4.
 *
 * Loads gtag.js only when VITE_GA_MEASUREMENT_ID is set to a valid
 * measurement ID (e.g. G-ABC123XYZ). Leave the variable unset — or at the
 * G-XXXXXXXXXX placeholder from .env.example — and this is a no-op:
 * no script is loaded and nothing is tracked.
 */

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]+$/i;
const PLACEHOLDER_PATTERN = /^G-X+$/i;

let initialized = false;

export function initAnalytics(): void {
  if (initialized) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const measurementId = (import.meta.env.VITE_GA_MEASUREMENT_ID ?? '').trim();
  if (
    !MEASUREMENT_ID_PATTERN.test(measurementId) ||
    PLACEHOLDER_PATTERN.test(measurementId)
  ) {
    return;
  }

  initialized = true;

  window.dataLayer = window.dataLayer ?? [];
  if (!window.gtag) {
    window.gtag = function gtag() {
      // gtag.js expects the raw `arguments` object on the data layer.
      window.dataLayer?.push(arguments);
    };
  }

  window.gtag('js', new Date());
  // This config call sends the initial page_view.
  window.gtag('config', measurementId);

  const scriptSrc = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  if (!document.querySelector(`script[src="${scriptSrc}"]`)) {
    const script = document.createElement('script');
    script.async = true;
    script.src = scriptSrc;
    document.head.appendChild(script);
  }
}

/**
 * Record a page view for client-side (SPA) route changes. The initial page
 * view is already sent by initAnalytics(), so only call this on subsequent
 * navigations. No-op when analytics is not configured.
 */
export function trackPageView(path?: string): void {
  if (!initialized || typeof window === 'undefined' || !window.gtag) return;

  window.gtag('event', 'page_view', {
    page_path: path ?? `${window.location.pathname}${window.location.search}`,
    page_location: window.location.href,
    page_title: document.title,
  });
}
