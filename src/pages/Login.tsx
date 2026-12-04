import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Loader2, LogIn, MailCheck, UserPlus } from 'lucide-react';
import { useCustomerAuth } from '../context/CustomerAuthContext';

type Mode = 'login' | 'signup' | 'forgot';

const inputClass =
  'w-full bg-[#0B2545] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-[#C99A3E] focus:ring-1 focus:ring-[#C99A3E]';
const labelClass = 'block text-xs font-semibold tracking-wide text-[#F8F3E8]/80 mb-1.5';

export const Login: React.FC = () => {
  const { user, loading, configured, signIn, signUp, resetPassword, signInWithGoogle } =
    useCustomerAuth();
  const [searchParams] = useSearchParams();
  const [googleBusy, setGoogleBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const nextPath =
    (location.state as { from?: string } | null)?.from || '/account';

  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // A password-recovery link establishes a session; it must land on the
  // reset page, not auto-redirect into the account (which would loop/skip
  // setting a new password).
  const isRecoveryLink =
    window.location.hash.includes('type=recovery') ||
    searchParams.get('type') === 'recovery';

  useEffect(() => {
    if (isRecoveryLink) {
      navigate(`/reset-password${window.location.hash}`, { replace: true });
      return;
    }
    if (!loading && user) navigate(nextPath, { replace: true });
  }, [loading, user, navigate, nextPath, isRecoveryLink]);

  const loginMessage =
    searchParams.get('message') === 'login-required'
      ? 'Please log in to view your account, saved cart and past orders.'
      : null;

  const handleGoogleLogin = async () => {
    setError(null);
    setNotice(null);
    setGoogleBusy(true);
    try {
      const result = await signInWithGoogle();
      if (!result.success) {
        setError(
          result.error ??
            'Google login is not available yet. Please log in with your email and password instead.'
        );
      }
      // On success the browser redirects to Google, then back to /account.
    } finally {
      setGoogleBusy(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const validate = (): string | null => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Please enter a valid email address.';
    if (mode === 'forgot') return null;
    if (password.length < 6) return 'Password must be at least 6 characters.';
    if (mode === 'signup') {
      if (name.trim().length < 2) return 'Please enter your name.';
      if (phone.replace(/\D/g, '').length < 10) return 'Please enter a valid 10-digit phone number.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const result = await resetPassword(email);
        if (!result.success) setError(result.error ?? 'Could not send reset email.');
        else setNotice('Password reset link sent. Please check your email inbox.');
      } else if (mode === 'signup') {
        const result = await signUp({ name, phone, email, password, marketingConsent });
        if (!result.success) setError(result.error ?? 'Could not create your account.');
        else if (result.needsEmailConfirmation) {
          setNotice(
            'Account created! Please check your email and click the confirmation link, then log in.'
          );
          setMode('login');
        } else {
          navigate(nextPath, { replace: true });
        }
      } else {
        const result = await signIn(email, password);
        if (!result.success) setError(result.error ?? 'Could not log in.');
        else navigate(nextPath, { replace: true });
      }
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
            <h1 className="font-serif-display text-2xl font-bold text-white">
              {mode === 'signup'
                ? 'Create your account'
                : mode === 'forgot'
                  ? 'Reset your password'
                  : 'Welcome back'}
            </h1>
            <p className="text-xs text-gray-300 mt-1.5 leading-relaxed">
              {mode === 'signup'
                ? 'Create an account to save your cart and see your past orders whenever you visit.'
                : mode === 'forgot'
                  ? 'Enter your account email and we will send you a link to set a new password.'
                  : 'Log in to see your saved cart and past orders whenever you visit.'}
            </p>
          </div>

          {!configured && (
            <div className="mb-5 p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-xs text-amber-200 leading-relaxed">
              Customer accounts are not set up yet. You can still browse and enquire on
              WhatsApp without an account.
            </div>
          )}

          {mode !== 'forgot' && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#071A36] rounded-xl border border-white/10 mb-6">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-[#C99A3E] text-[#071A36]'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <LogIn className="w-4 h-4" /> Log in
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-[#C99A3E] text-[#071A36]'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <UserPlus className="w-4 h-4" /> Sign up
              </button>
            </div>
          )}

          {loginMessage && !error && !notice && (
            <div className="mb-4 p-3.5 rounded-xl bg-[#071A36] border border-[#C99A3E]/40 text-xs text-[#F8F3E8] leading-relaxed">
              {loginMessage}
            </div>
          )}
          {error && (
            <div className="mb-4 p-3.5 rounded-xl bg-red-950/60 border border-red-500/40 text-xs text-red-200 leading-relaxed">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200 leading-relaxed flex gap-2">
              <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={googleBusy || busy || !configured}
                className="w-full flex items-center justify-center gap-2 bg-white hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed text-gray-800 font-bold py-3 rounded-xl shadow transition-all active:scale-[0.98] text-sm mb-4"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span aria-hidden="true" className="font-extrabold text-base leading-none">
                    <span className="text-[#4285F4]">G</span>
                  </span>
                )}
                Continue with Google
              </button>
              <div className="flex items-center gap-3 mb-4" aria-hidden="true">
                <span className="flex-1 h-px bg-white/10" />
                <span className="text-[11px] uppercase tracking-widest text-gray-400">or</span>
                <span className="flex-1 h-px bg-white/10" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'signup' && (
              <>
                <div>
                  <label htmlFor="name" className={labelClass}>Your name</label>
                  <input
                    id="name"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Rahul Sharma"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="phone" className={labelClass}>Phone / WhatsApp number</label>
                  <input
                    id="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="e.g. 9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </>
            )}
            <div>
              <label htmlFor="email" className={labelClass}>Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
            {mode !== 'forgot' && (
              <div>
                <label htmlFor="password" className={labelClass}>Password</label>
                <input
                  id="password"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClass}
                />
              </div>
            )}

            {mode === 'signup' && (
              <label className="flex items-start gap-2.5 cursor-pointer select-none text-xs text-gray-300 leading-relaxed">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#C99A3E] shrink-0"
                />
                <span>WhatsApp me offers and cart reminders (optional)</span>
              </label>
            )}

            <button
              type="submit"
              disabled={busy || !configured}
              className="w-full flex items-center justify-center gap-2 bg-[#C99A3E] hover:bg-[#E5BA55] disabled:opacity-50 disabled:cursor-not-allowed text-[#071A36] font-bold py-3.5 rounded-xl shadow-lg transition-all active:scale-[0.98] text-sm"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'signup'
                ? 'Create account'
                : mode === 'forgot'
                  ? 'Send reset link'
                  : 'Log in'}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-gray-300 space-y-2">
            {mode === 'login' && (
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="text-[#C99A3E] hover:underline font-medium"
              >
                Forgot your password?
              </button>
            )}
            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-[#C99A3E] hover:underline font-medium"
              >
                Back to log in
              </button>
            )}
            {mode === 'login' && (
              <p>
                New here?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-[#C99A3E] hover:underline font-medium"
                >
                  Create an account
                </button>
              </p>
            )}
            <p className="pt-2 text-gray-400">
              By continuing you agree to our{' '}
              <Link to="/terms" className="text-[#C99A3E] hover:underline font-medium">
                Terms &amp; Conditions
              </Link>{' '}
              and{' '}
              <Link to="/privacy" className="text-[#C99A3E] hover:underline font-medium">
                Privacy Policy
              </Link>
              .
            </p>
            {mode === 'signup' && (
              <p>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-[#C99A3E] hover:underline font-medium"
                >
                  Log in
                </button>
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
