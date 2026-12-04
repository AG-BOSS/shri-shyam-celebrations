import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

const inputClass =
  'w-full bg-[#0B2545] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[#C99A3E] focus:ring-1 focus:ring-[#C99A3E]';
const labelClass = 'block text-xs font-semibold tracking-wide text-[#F8F3E8]/80 mb-1.5';

type SessionState = 'checking' | 'ready' | 'missing';

export const ResetPassword: React.FC = () => {
  const navigate = useNavigate();
  const configured = isSupabaseConfigured();
  const [sessionState, setSessionState] = useState<SessionState>('checking');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!configured) {
      setSessionState('missing');
      return;
    }
    let mounted = true;
    // Supabase parses the recovery link in the URL and establishes a
    // short-lived recovery session; PASSWORD_RECOVERY fires for it.
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY' || session) setSessionState('ready');
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      setSessionState((prev) => (prev === 'ready' || session ? 'ready' : 'missing'));
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [configured]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please type the same password twice.');
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(
          /session|auth/i.test(updateError.message)
            ? 'This reset link has expired or was already used. Please request a new reset link from the login page.'
            : updateError.message
        );
        return;
      }
      setDone(true);
      window.setTimeout(() => navigate('/account', { replace: true }), 1500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#071A36] text-[#F8F3E8] flex flex-col">
      <header className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-[#F8F3E8]/80 hover:text-[#C99A3E] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to shop
        </Link>
      </header>

      <main className="flex-1 flex items-start sm:items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md bg-[#0B2545]/60 border border-[#C99A3E]/30 rounded-3xl p-6 sm:p-8 shadow-2xl">
          <div className="text-center mb-6">
            <img
              src="/assets/logo_banner.jpg"
              alt="Shri Shyam Celebrations"
              className="w-16 h-16 rounded-full object-cover mx-auto mb-3 border-2 border-[#C99A3E]/60"
            />
            <h1 className="font-serif-display text-2xl font-bold text-white">Set a new password</h1>
            <p className="text-xs text-gray-300 mt-1.5 leading-relaxed">
              Choose a new password for your Shri Shyam Celebrations account.
            </p>
          </div>

          {done ? (
            <div className="p-4 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-sm text-emerald-200 flex gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                Your password has been updated. Taking you to your account&hellip;{' '}
                <Link to="/account" className="underline font-semibold">Go now</Link>
              </span>
            </div>
          ) : sessionState === 'checking' ? (
            <p className="text-sm text-gray-300 flex items-center justify-center gap-2 py-6">
              <Loader2 className="w-4 h-4 animate-spin text-[#C99A3E]" /> Checking your reset link&hellip;
            </p>
          ) : sessionState === 'missing' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-950/60 border border-amber-500/40 text-xs text-amber-200 leading-relaxed">
                {configured
                  ? 'This password reset link is missing, expired, or was already used. Please request a new reset link and open it from your email.'
                  : 'Customer accounts are not set up yet, so passwords cannot be reset here. You can still browse and enquire on WhatsApp without an account.'}
              </div>
              <Link
                to="/login"
                className="block text-center w-full bg-[#C99A3E] hover:bg-[#E5BA55] text-[#071A36] font-bold py-3.5 rounded-xl shadow-lg transition-all text-sm"
              >
                Go to log in / request a new link
              </Link>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-4 p-3.5 rounded-xl bg-red-950/60 border border-red-500/40 text-xs text-red-200 leading-relaxed">
                  {error}
                </div>
              )}
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="new-password" className={labelClass}>New password</label>
                  <input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="confirm-password" className={labelClass}>Confirm new password</label>
                  <input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Type the same password again"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 disabled:cursor-not-allowed text-[#071A36] font-bold py-3.5 rounded-xl shadow-lg transition-all active:scale-[0.98] text-sm"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  Update password
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default ResetPassword;
