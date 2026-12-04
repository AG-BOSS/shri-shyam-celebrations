/**
 * Referral link capture: visiting the site with ?ref=CODE stores the code
 * so it can be claimed when the visitor signs up / logs in (see
 * CustomerAuthContext). The code is cleared once the server gives a
 * definitive answer; it is kept if claiming fails (e.g. migration not run
 * yet) — claim_referral itself refuses once the customer has orders, so a
 * stale code can never be applied late.
 */

const REF_STORAGE_KEY = 'ssc_ref_code';

export const captureReferralFromUrl = (): void => {
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref')?.trim();
    if (ref) {
      window.localStorage.setItem(REF_STORAGE_KEY, ref.toUpperCase());
    }
  } catch {
    // localStorage unavailable (private mode etc.) — referral simply won't apply.
  }
};

export const getStoredReferralCode = (): string | null => {
  try {
    return window.localStorage.getItem(REF_STORAGE_KEY);
  } catch {
    return null;
  }
};

export const clearStoredReferralCode = (): void => {
  try {
    window.localStorage.removeItem(REF_STORAGE_KEY);
  } catch {
    // ignore
  }
};

export const referralShareLink = (code: string): string =>
  `${window.location.origin}/?ref=${encodeURIComponent(code)}`;
