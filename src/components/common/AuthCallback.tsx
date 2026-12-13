import React, { useEffect, useRef, useState } from 'react';
import { applyActionCode, confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { CheckCircle2, Loader2, LockKeyhole } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { auth } from '../../lib/firebase';
import { authApi } from '../../lib/auth';
import { MERCHANT_CALLBACK, MERCHANT_PATH } from '../../lib/merchantRoute';

export const AuthCallback: React.FC<{ merchantOnly?: boolean }> = ({ merchantOnly = false }) => {
  const { completeAuth, setIsLoginModalOpen } = useShop();
  const [actionCode, setActionCode] = useState('');
  const [actionMode, setActionMode] = useState<'verifyEmail' | 'resetPassword' | null>(null);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('Checking your Firebase security link…');
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url = new URL(window.location.href);
    const mode = url.searchParams.get('mode');
    const code = url.searchParams.get('oobCode') || '';
    const flow = url.searchParams.get('flow') || '';
    const resume = url.searchParams.get('resume');
    if (!merchantOnly && (resume === 'checkout' || resume === 'account')) {
      try { sessionStorage.setItem('rv_pending_auth_action', resume); } catch {}
    }
    window.history.replaceState({}, document.title, merchantOnly ? MERCHANT_CALLBACK : '/auth/callback');

    if (mode === 'verifyEmail' && code) {
      setActionMode('verifyEmail');
      setActionCode(code);
      setMessage('Confirm your email address to activate your account.');
      return;
    }
    if (mode === 'resetPassword' && code) {
      setActionMode('resetPassword');
      setActionCode(code);
      verifyPasswordResetCode(auth, code).then(setRecoveryEmail).then(() => {
        setMessage('Choose a new password for your account.');
      }).catch(() => {
        setError('This password recovery link is invalid or expired. Request a new link.');
        setMessage('We could not verify this link.');
      });
      return;
    }
    if (flow === 'verify-email') setMessage('After verifying your email, sign in to continue.');
    else if (flow === 'password-reset') setMessage('After resetting your password, sign in with your new password.');
    else setMessage('This Firebase action link is missing its verification details.');
  }, []);

  const handleVerify = async () => {
    if (!actionCode) return;
    setError('');
    setBusy(true);
    try {
      await applyActionCode(auth, actionCode);
      setActionCode('');
      setActionMode(null);
      setMessage('Email verified. Sign in to continue.');
    } catch {
      setError('This verification link is invalid or expired. Request a new email.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Choose a password with at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await confirmPasswordReset(auth, actionCode, password);
      const session = await authApi.login(recoveryEmail, password, merchantOnly);
      completeAuth(session);
      setMessage('Password updated. Returning to sign in…');
      window.setTimeout(() => window.location.replace(merchantOnly ? MERCHANT_PATH : '/'), 900);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Password could not be updated.');
    } finally {
      setBusy(false);
    }
  };

  const actionReady = !error && (actionMode === 'verifyEmail' || (actionMode === 'resetPassword' && Boolean(recoveryEmail)));

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-16">
      <section className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          {actionMode === 'resetPassword' ? <LockKeyhole className="h-7 w-7" /> : error ? <CheckCircle2 className="h-7 w-7" /> : <Loader2 className="h-7 w-7 animate-spin" />}
        </div>
        <h1 className="text-xl font-black text-slate-900">Account security</h1>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-left text-sm text-rose-800">{error}</p>}

        {actionMode === 'verifyEmail' && actionReady && (
          <button type="button" onClick={handleVerify} disabled={busy} className="mt-5 w-full rounded-xl bg-brand-600 px-4 py-3 font-bold text-white disabled:opacity-60">
            {busy ? 'Verifying…' : 'Verify email'}
          </button>
        )}

        {actionMode === 'resetPassword' && actionReady && (
          <form onSubmit={handlePasswordUpdate} className="mt-5 space-y-3 text-left">
            <label className="block text-sm font-semibold text-slate-700">
              New password
              <input type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Confirm new password
              <input type="password" required minLength={6} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
            </label>
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-brand-600 px-4 py-3 font-bold text-white disabled:opacity-60">{busy ? 'Updating…' : 'Update password and sign in'}</button>
          </form>
        )}

        {(!actionMode || !actionCode || (!actionReady && !busy)) && !error && (
          merchantOnly ? <a href={MERCHANT_PATH} className="mt-5 inline-block font-semibold text-brand-700">Continue to merchant sign in</a> :
            <button type="button" onClick={() => setIsLoginModalOpen(true, 'customer')} className="mt-5 w-full rounded-xl bg-brand-600 px-4 py-3 font-bold text-white">Continue to sign in</button>
        )}
        {error && <a href={merchantOnly ? MERCHANT_PATH : '/'} className="mt-5 inline-block text-sm font-semibold text-brand-700 hover:underline">{merchantOnly ? 'Return to merchant sign in' : 'Return to storefront'}</a>}
      </section>
    </main>
  );
};
