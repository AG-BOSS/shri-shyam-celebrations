/* Shri Shyam Celebrations service worker.
 *
 * Strategy:
 * - Precache the app shell on install (individual failures are tolerated).
 * - Navigations: network-first, falling back to the cached index.html so
 *   the SPA still opens offline.
 * - Same-origin static assets (script/style/image/font):
 *   stale-while-revalidate.
 * - Never cache cross-origin requests (Supabase, WhatsApp, analytics, ...)
 *   or non-GET requests: product/order data must always be fresh.
 *
 * Bump CACHE_VERSION whenever this file's caching behaviour changes so old
 * caches are cleaned up on activate.
 */

const CACHE_VERSION = 'v1';
const CACHE_NAME = `shri-shyam-celebrations-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/assets/logo_banner.jpg',
];

const STATIC_DESTINATIONS = new Set(['script', 'style', 'image', 'font']);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Cache each URL independently so one missing asset cannot fail the
      // whole install.
      await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

async function handleNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) {
      // Keep the offline shell as fresh as the last successful visit.
      await cache.put('/index.html', response.clone());
    }
    return response;
  } catch {
    const cachedShell =
      (await cache.match('/index.html')) || (await cache.match('/'));
    if (cachedShell) return cachedShell;
    return new Response('You are offline.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function handleStaticAsset(event) {
  const { request } = event;
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  const network = fetch(request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => undefined);

  if (cached) {
    // Serve the cached copy now, refresh it in the background.
    event.waitUntil(network);
    return cached;
  }

  const response = await network;
  if (response) return response;
  return new Response('', { status: 504 });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only GET requests are ever cached or intercepted.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept cross-origin traffic: Supabase (*.supabase.co),
  // WhatsApp (wa.me), Google Analytics, fonts, etc. always hit the network.
  if (url.origin !== self.location.origin) return;

  // Let the browser's own service-worker update check fetch sw.js fresh.
  if (url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  if (STATIC_DESTINATIONS.has(request.destination)) {
    event.respondWith(handleStaticAsset(event));
  }
  // Everything else same-origin (e.g. manifest, JSON) goes to the network.
});
