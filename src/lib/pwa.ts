/**
 * PWA helpers: service-worker registration and the deferred
 * `beforeinstallprompt` event used by InstallAppButton.
 */

/** Chromium's install-prompt event (not yet in the standard DOM lib). */
export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt(): Promise<void>;
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const installPromptListeners = new Set<() => void>();

function notifyInstallPromptListeners(): void {
  for (const listener of installPromptListeners) {
    listener();
  }
}

// Capture the prompt as early as this module is imported: the browser fires
// `beforeinstallprompt` once, and it cannot be re-requested afterwards.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event as BeforeInstallPromptEvent;
    notifyInstallPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyInstallPromptListeners();
  });
}

/** The captured install prompt, or null when installing is not available. */
export function getInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredInstallPrompt;
}

/** Whether an install prompt is currently available to show. */
export function canInstall(): boolean {
  return deferredInstallPrompt !== null;
}

/**
 * Subscribe to install-prompt availability changes.
 * Returns an unsubscribe function. Suitable for useSyncExternalStore.
 */
export function subscribeInstallPrompt(listener: () => void): () => void {
  installPromptListeners.add(listener);
  return () => {
    installPromptListeners.delete(listener);
  };
}

/**
 * Show the browser install prompt. The captured prompt can only be used
 * once, so it is cleared whatever the user chooses.
 */
export async function promptInstall(): Promise<
  'accepted' | 'dismissed' | 'unavailable'
> {
  const promptEvent = deferredInstallPrompt;
  if (!promptEvent) return 'unavailable';

  deferredInstallPrompt = null;
  notifyInstallPromptListeners();

  try {
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    return outcome;
  } catch {
    return 'dismissed';
  }
}

let registrationStarted = false;

/**
 * Register /sw.js. Production builds on secure contexts only, so local dev
 * and plain-HTTP previews are never served stale cached assets.
 */
export function registerServiceWorker(): void {
  if (registrationStarted) return;
  if (!import.meta.env.PROD) return;
  if (typeof window === 'undefined') return;
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return;

  registrationStarted = true;

  const register = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error) => {
      // The site works fine without offline support; never break the page.
      console.warn('Service worker registration failed:', error);
    });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
