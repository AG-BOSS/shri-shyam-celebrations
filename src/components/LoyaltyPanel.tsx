import React, { useEffect, useState } from 'react';
import { Check, Copy, Gift, Loader2, MessageSquare, Sparkles } from 'lucide-react';
import {
  ensureReferralCode,
  fetchLoyaltyAccount,
  fetchLoyaltySettings,
  loyaltyReasonLabel,
  DEFAULT_LOYALTY_SETTINGS
} from '../services/loyaltyService';
import { referralShareLink } from '../lib/referral';
import type { LoyaltySettings, LoyaltyTransaction } from '../types';

const cardClass = 'bg-[#0B2545]/60 border border-[#C99A3E]/25 rounded-3xl p-5 sm:p-6 shadow-xl';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

/**
 * Account-page loyalty card: points balance + history, and the customer's
 * referral code/link to share with friends. Fails soft with an explanation
 * before the loyalty migration has been run.
 */
export const LoyaltyPanel: React.FC<{ userId: string }> = ({ userId }) => {
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [balance, setBalance] = useState(0);
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<LoyaltyTransaction[]>([]);
  const [settings, setSettings] = useState<LoyaltySettings>(DEFAULT_LOYALTY_SETTINGS);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchLoyaltyAccount(userId),
      fetchLoyaltySettings(),
      ensureReferralCode()
    ]).then(([account, loyaltySettings, ensuredCode]) => {
      if (cancelled) return;
      setBalance(account.balance);
      setTransactions(account.transactions);
      setReferralCode(account.referralCode ?? ensuredCode);
      setUnavailable(Boolean(account.unavailable) && !ensuredCode);
      setSettings(loyaltySettings.settings);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const shareLink = referralCode ? referralShareLink(referralCode) : null;
  const whatsappShareUrl = shareLink
    ? `https://wa.me/?text=${encodeURIComponent(
        `I shop at Shri Shyam Celebrations for party items. Use my link and get ${settings.refereeDiscountPercent}% off your first order: ${shareLink}`
      )}`
    : null;

  const handleCopy = async () => {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable; the link is visible to copy manually.
    }
  };

  return (
    <section className={cardClass}>
      <h2 className="flex items-center gap-2 font-serif-display text-lg font-bold text-white mb-4">
        <Sparkles className="w-5 h-5 text-[#C99A3E]" /> Loyalty points &amp; referral
      </h2>

      {loading ? (
        <p className="text-sm text-gray-400 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#C99A3E]" /> Loading your points...
        </p>
      ) : unavailable ? (
        <p className="text-sm text-gray-400">
          Loyalty points are being set up. Once switched on, you will earn{' '}
          {settings.pointsPer100Rupees} point{settings.pointsPer100Rupees === 1 ? '' : 's'} for
          every ₹100 on confirmed orders and can use points for money off in the cart.
        </p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-4 bg-[#071A36] border border-[#C99A3E]/30 rounded-2xl p-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400">
                Your points
              </p>
              <p className="text-3xl font-extrabold text-[#C99A3E]">{balance}</p>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed flex-1 min-w-[200px]">
              Earn {settings.pointsPer100Rupees} point
              {settings.pointsPer100Rupees === 1 ? '' : 's'} per ₹100 when your order is
              confirmed. Each point is worth ₹{settings.pointValueRupees} off in the cart.
            </p>
          </div>

          {referralCode && shareLink && (
            <div className="bg-[#071A36] border border-white/10 rounded-2xl p-4 space-y-3">
              <p className="flex items-center gap-2 text-sm font-bold text-white">
                <Gift className="w-4 h-4 text-[#C99A3E]" /> Invite friends, both of you earn
              </p>
              <p className="text-xs text-gray-300 leading-relaxed">
                Your code is{' '}
                <span className="font-mono font-bold text-[#C99A3E]">{referralCode}</span>.
                Friends who join with your link get {settings.refereeDiscountPercent}% off their
                first order, and when that order is confirmed you both get{' '}
                {settings.referralBonusPoints} bonus points.
              </p>
              <p className="text-[11px] text-gray-400 break-all bg-[#0B2545] border border-white/10 rounded-xl px-3 py-2">
                {shareLink}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] px-4 py-2.5 rounded-full transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Link copied' : 'Copy invite link'}
                </button>
                {whatsappShareUrl && (
                  <a
                    href={whatsappShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold bg-[#25D366] hover:bg-[#20ba5a] text-white px-4 py-2.5 rounded-full transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Share on WhatsApp
                  </a>
                )}
              </div>
            </div>
          )}

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
              Points history
            </h3>
            {transactions.length === 0 ? (
              <p className="text-sm text-gray-400">
                No points yet — they appear here after your first confirmed order.
              </p>
            ) : (
              <ul className="space-y-2">
                {transactions.map((txn) => (
                  <li
                    key={txn.id}
                    className="flex items-center justify-between gap-3 bg-[#071A36] border border-white/10 rounded-xl px-3 py-2.5 text-xs"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold text-white truncate">
                        {loyaltyReasonLabel(txn.reason)}
                      </span>
                      <span className="block text-gray-500">
                        {formatDate(txn.created_at)}
                        {txn.note ? ` • ${txn.note}` : ''}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-extrabold ${
                        txn.points >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {txn.points >= 0 ? '+' : ''}
                      {txn.points}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
