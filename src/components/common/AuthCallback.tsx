import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, LockKeyhole } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { AuthSession, authApi } from '../../lib/supabase';

export const AuthCallback: React.FC = () => {
  const { completeAuth, cancelPendingAuth } = useShop();
  const [recoverySession, setRecoverySession] = useState<AuthSession | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('Checking your secure link…');
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url = new URL(window.location.href);
    const query = url.searchParams;
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
    const input = {
      token_hash: query.get('token_hash') || undefined,
      access_token: fragment.get('access_token') || undefined,
      refresh_token: fragment.get('refresh_token') || undefined,
      type: query.get('type') || fragment.get('type') || 'signup',
    };
    // Remove temporary Supabase link material from the address bar before making the API call.
    window.history.replaceState({}, document.title, '/auth/callback');
    if (input.type === 'recovery') cancelPendingAuth();
    authApi.verifyLink(input).then((session) => {
      if (session.type === 'recovery') {
        setRecoverySession(session);
        completeAuth(session, false);
        setMessage('Choose a new password for your account.');
      } else {
        completeAuth(session);
        setMessage('Email verified. Your secure session is ready.');
        window.setTimeout(() => window.location.replace('/'), 900);
      }
    }).catch((cause) => {
      setError(cause instanceof Error ? cause.message : 'This link is invalid or expired.');
      setMessage('We could not verify this link.');
    });
  }, []);

  const handlePasswordUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 12) {
      setError('Choose a password with at least 12 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await authApi.updatePassword(password);
      if (recoverySession) completeAuth(recoverySession);
      setMessage('Password updated. Returning to the storefront…');
      window.setTimeout(() => window.location.replace('/'), 900);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Password could not be updated.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-16">
      <section className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          {recoverySession ? <LockKeyhole className="h-7 w-7" /> : error ? <CheckCircle2 className="h-7 w-7" /> : <Loader2 className="h-7 w-7 animate-spin" />}
        </div>
        <h1 className="text-xl font-black text-slate-900">Account security</h1>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-left text-sm text-rose-800">{error}</p>}
        {recoverySession && (
          <form onSubmit={handlePasswordUpdate} className="mt-5 space-y-3 text-left">
            <label className="block text-sm font-semibold text-slate-700">
              New password
              <input type="password" required minLength={12} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Confirm new password
              <input type="password" required minLength={12} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5" />
            </label>
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-brand-600 px-4 py-3 font-bold text-white disabled:opacity-60">{busy ? 'Updating…' : 'Update password'}</button>
          </form>
        )}
        {error && <a href="/" className="mt-5 inline-block text-sm font-semibold text-brand-700 hover:underline">Return to storefront</a>}
      </section>
    </main>
  );
};
