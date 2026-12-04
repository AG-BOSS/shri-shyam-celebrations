import React, { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import {
  adjustLoyaltyPoints,
  fetchAdminLoyaltyOverview,
  loyaltyReasonLabel,
  type AdminLoyaltyOverview
} from '../../services/loyaltyService';

const inputClass =
  'w-full bg-[#051329] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#C99A3E] focus:ring-1 focus:ring-[#C99A3E]';
const labelClass = 'block text-xs font-semibold tracking-wide text-white/70 mb-1.5';

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });

/**
 * Admin loyalty overview: customer balances, recent ledger entries, and
 * manual points adjustment (with reason). Earn/referral points are awarded
 * from Admin → Orders when an order is confirmed/delivered; rates are set
 * in Admin → Settings.
 */
export const AdminLoyalty: React.FC = () => {
  const [overview, setOverview] = useState<AdminLoyaltyOverview>({
    customers: [],
    transactions: []
  });
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [adjustUserId, setAdjustUserId] = useState('');
  const [adjustPoints, setAdjustPoints] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await fetchAdminLoyaltyOverview();
    setOverview(result);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const nameById = new Map(
    overview.customers.map((c) => [c.id, c.name || c.phone || c.id.slice(0, 8)])
  );
  const totalOutstanding = overview.customers.reduce(
    (sum, c) => sum + (c.loyalty_points || 0),
    0
  );

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const points = Math.floor(Number(adjustPoints));
    if (!adjustUserId) {
      setMsg({ ok: false, text: 'Choose a customer.' });
      return;
    }
    if (!Number.isFinite(points) || points === 0) {
      setMsg({ ok: false, text: 'Enter points to add (e.g. 50) or remove (e.g. -20).' });
      return;
    }
    if (!adjustReason.trim()) {
      setMsg({ ok: false, text: 'Enter a reason — the customer sees it in their history.' });
      return;
    }
    setAdjusting(true);
    setMsg(null);
    const result = await adjustLoyaltyPoints(adjustUserId, points, adjustReason.trim());
    setAdjusting(false);
    if (result.success) {
      setMsg({
        ok: true,
        text: `Adjusted ${points > 0 ? '+' : ''}${points} points. New balance: ${result.new_balance ?? '—'}.`
      });
      setAdjustPoints('');
      setAdjustReason('');
      await load();
    } else {
      setMsg({ ok: false, text: result.error ?? 'Could not adjust points.' });
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-2xl font-bold text-white flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-[#C99A3E]" /> Loyalty Points
          </h1>
          <p className="text-sm text-white/60 mt-1">
            Balances, recent points activity and manual adjustments. Rates are in
            Admin → Settings; points are awarded when orders are confirmed.
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-2 bg-[#0A2540] border border-[#C99A3E]/40 text-white font-bold text-xs px-4 py-2.5 rounded-xl"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {overview.unavailable && (
        <div className="bg-amber-500/10 border border-amber-500/40 text-amber-200 rounded-2xl p-4 text-sm leading-relaxed">
          Loyalty is not switched on yet. Run{' '}
          <code className="font-mono text-xs bg-black/30 px-1.5 py-0.5 rounded">
            supabase/migrations/20261204040000_loyalty_referral.sql
          </code>{' '}
          in the Supabase SQL Editor (see FIXES_SETUP.md).
        </div>
      )}
      {msg && (
        <div
          role="status"
          className={`p-3 rounded-xl text-xs border flex items-start gap-2 ${
            msg.ok
              ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-200'
          }`}
        >
          {msg.ok && <Check className="w-4 h-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-white/60 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#C99A3E]" /> Loading loyalty data&hellip;
        </p>
      ) : (
        <>
          <section className="bg-[#071A36] border border-white/10 rounded-3xl p-5 sm:p-6">
            <h2 className="font-serif-display text-lg font-bold text-white mb-1">
              Customer balances
            </h2>
            <p className="text-xs text-white/50 mb-4">
              {overview.customers.length} customers • {totalOutstanding} points outstanding
            </p>
            {overview.customers.length === 0 ? (
              <p className="text-sm text-white/50">No customer profiles yet.</p>
            ) : (
              <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {overview.customers.map((customer) => (
                  <li
                    key={customer.id}
                    className="flex flex-wrap items-center gap-3 bg-[#051329] border border-white/10 rounded-2xl px-4 py-3"
                  >
                    <div className="flex-1 min-w-[160px]">
                      <p className="font-bold text-white text-sm">
                        {customer.name || 'Customer'}
                      </p>
                      <p className="text-[11px] text-white/40">
                        {customer.phone || 'No phone'}
                        {customer.referral_code ? ` • Code ${customer.referral_code}` : ''}
                        {customer.referred_code ? ` • Referred by ${customer.referred_code}` : ''}
                      </p>
                    </div>
                    <span className="font-extrabold text-[#C99A3E]">
                      {customer.loyalty_points} pts
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-[#071A36] border border-white/10 rounded-3xl p-5 sm:p-6">
            <h2 className="font-serif-display text-lg font-bold text-white mb-1">
              Adjust points manually
            </h2>
            <p className="text-xs text-white/50 mb-5">
              Add points (e.g. 50) or remove points (e.g. -20). The reason is shown in the
              customer&apos;s points history.
            </p>
            <form onSubmit={handleAdjust} className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label htmlFor="adjust-customer" className={labelClass}>
                    Customer
                  </label>
                  <select
                    id="adjust-customer"
                    value={adjustUserId}
                    onChange={(e) => setAdjustUserId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Choose customer…</option>
                    {overview.customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name || 'Customer'}
                        {customer.phone ? ` (${customer.phone})` : ''} — {customer.loyalty_points} pts
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="adjust-points" className={labelClass}>
                    Points (+ add / − remove)
                  </label>
                  <input
                    id="adjust-points"
                    type="number"
                    step="1"
                    placeholder="e.g. 50 or -20"
                    value={adjustPoints}
                    onChange={(e) => setAdjustPoints(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="adjust-reason" className={labelClass}>
                    Reason
                  </label>
                  <input
                    id="adjust-reason"
                    type="text"
                    placeholder="e.g. Festival bonus"
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={adjusting}
                className="inline-flex items-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 text-[#071A36] font-bold text-sm px-6 py-3 rounded-xl shadow-lg transition-all active:scale-[0.98]"
              >
                {adjusting && <Loader2 className="w-4 h-4 animate-spin" />}
                Adjust points
              </button>
            </form>
          </section>

          <section className="bg-[#071A36] border border-white/10 rounded-3xl p-5 sm:p-6">
            <h2 className="font-serif-display text-lg font-bold text-white mb-4">
              Recent points activity
            </h2>
            {overview.transactions.length === 0 ? (
              <p className="text-sm text-white/50">No points activity yet.</p>
            ) : (
              <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {overview.transactions.map((txn) => (
                  <li
                    key={txn.id}
                    className="flex items-center justify-between gap-3 bg-[#051329] border border-white/10 rounded-xl px-3 py-2.5 text-xs"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold text-white truncate">
                        {nameById.get(txn.user_id) ?? txn.user_id.slice(0, 8)} —{' '}
                        {loyaltyReasonLabel(txn.reason)}
                      </span>
                      <span className="block text-white/40">
                        {formatDateTime(txn.created_at)}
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
          </section>
        </>
      )}
    </div>
  );
};

export default AdminLoyalty;
