/**
 * Recently-viewed product ids, persisted in localStorage.
 * Fail-soft: storage errors (private mode, quota, SSR) never throw.
 */

const STORAGE_KEY = 'shri_shyam_recently_viewed';
const MAX_ITEMS = 12;

export const getRecentlyViewedIds = (): string[] => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string' || !item || seen.has(item)) continue;
      seen.add(item);
      ids.push(item);
      if (ids.length >= MAX_ITEMS) break;
    }
    return ids;
  } catch {
    return [];
  }
};

/** Record a product view: most recent first, deduped, capped at 12. */
export const recordRecentlyViewed = (id: string): void => {
  if (!id) return;
  try {
    const next = [id, ...getRecentlyViewedIds().filter((existing) => existing !== id)].slice(
      0,
      MAX_ITEMS
    );
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: recently-viewed simply won't persist.
  }
};
