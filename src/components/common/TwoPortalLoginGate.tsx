import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Globe, Loader2, LockKeyhole, Mail, ShieldCheck, User, X } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { authApi } from '../../lib/auth';

type AuthMode = 'login' | 'register' | 'recovery' | 'verify';

const modeCopy = {
  login: { title: 'Sign in to your account', submit: 'Sign in', description: 'Sign in only when you check out or open your personal account.' },
  register: { title: 'Create your customer account', submit: 'Create account', description: 'Verify your email to activate your account and keep your orders private.' },
  recovery: { title: 'Reset your password', submit: 'Send recovery link', description: 'We will send a password recovery link if the account is eligible.' },
  verify: { title: 'Resend verification email', submit: 'Send verification email', description: 'Use the email and password you registered with to request a new link.' },
};

export const TwoPortalLoginGate: React.FC = () => {
  const {
    isLoginModalOpen,
    setIsLoginModalOpen,
    loginModalInitialTab,
    completeAuth,
    cancelPendingAuth,
    showToast,
  } = useShop();
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const adminMode = loginModalInitialTab === 'admin';

  useEffect(() => {
    setMode('login');
    setMessage('');
    setError('');
    setPassword('');
  }, [loginModalInitialTab, isLoginModalOpen]);

  if (!isLoginModalOpen) return null;

  const changeMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setMessage('');
    if (next !== 'verify') setPassword('');
  };

  const close = () => {
    cancelPendingAuth();
    setIsLoginModalOpen(false, loginModalInitialTab);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      if (mode === 'register') {
        const result = await authApi.register(name.trim(), email.trim(), password);
        setMessage(result.message);
        setError(result.verificationError || '');
        setMode(result.verificationError ? 'verify' : 'login');
        setPassword('');
      } else if (mode === 'recovery') {
        const result = await authApi.recoverPassword(email.trim());
        setMessage(result.message);
      } else if (mode === 'verify') {
        const result = await authApi.resendVerification(email, password);
        setMessage(result.message);
        setMode('login');
        setPassword('');
      } else {
        const session = await authApi.login(email.trim(), password, adminMode);
        if (adminMode && session.role !== 'admin') {
          await authApi.logout();
          throw new Error('This account is not provisioned for merchant administration.');
        }
        completeAuth(session);
        showToast(session.role === 'admin' ? 'Secure merchant session established.' : 'You are signed in.', 'success');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Authentication could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const session = await authApi.loginWithGoogle(adminMode);
      if (adminMode && session.role !== 'admin') {
        await authApi.logout();
        throw new Error('This Google account is not provisioned for merchant administration.');
      }
      completeAuth(session);
      showToast(session.role === 'admin' ? 'Secure merchant session established.' : 'You are signed in.', 'success');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Google sign-in could not be completed.');
    } finally {
      setBusy(false);
    }
  };
  const merchantLogin = adminMode && mode === 'login';
  const { title, description, submit } = modeCopy[mode];

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm" onMouseDown={close}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-dialog-title"
        className="relative max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-8"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button type="button" onClick={close} className="absolute right-4 top-4 rounded-full p-2 text-slate-500 hover:bg-slate-100" aria-label="Close sign in">
          <X className="h-5 w-5" />
        </button>

        <div className={`mb-5 flex h-12 w-12 items-center justify-center rounded-2xl ${adminMode ? 'bg-amber-100 text-amber-800' : 'bg-brand-100 text-brand-700'}`}>
          {adminMode ? <ShieldCheck className="h-6 w-6" /> : <User className="h-6 w-6" />}
        </div>
        <h2 id="auth-dialog-title" className="pr-8 text-xl font-black text-slate-900">{merchantLogin ? 'Merchant sign in' : title}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {merchantLogin
            ? 'Use a Firebase account provisioned for merchant access. The server verifies the role.'
            : description}
        </p>

        {(error || message) && (
          <div className={`mt-5 flex items-start gap-2 rounded-xl border p-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`} role={error ? 'alert' : 'status'}>
            {error && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{error || message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && !adminMode && (
            <label className="block text-sm font-semibold text-slate-700">
              Full name
              <span className="relative mt-1 block">
                <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} autoComplete="name" className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm" />
              </span>
            </label>
          )}
          <label className="block text-sm font-semibold text-slate-700">
            Email address
            <span className="relative mt-1 block">
              <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm" />
            </span>
          </label>
          {mode !== 'recovery' && (
            <label className="block text-sm font-semibold text-slate-700">
              Password
              <span className="relative mt-1 block">
                <LockKeyhole className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={mode === 'register' ? 6 : undefined} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm" />
              </span>
              {mode === 'register' && <span className="mt-1 block text-xs font-normal text-slate-500">Use at least 6 characters.</span>}
            </label>
          )}
          <button type="submit" disabled={busy} className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white disabled:opacity-60 ${adminMode ? 'bg-amber-600 hover:bg-amber-700' : 'bg-brand-600 hover:bg-brand-700'}`}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {busy ? 'Please wait…' : merchantLogin ? 'Sign in to merchant portal' : submit}
          </button>
        </form>

        {mode === 'login' && (
          <button type="button" onClick={handleGoogleSignIn} disabled={busy} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
            <Globe className="h-4 w-4" />
            Continue with Google
          </button>
        )}

        <div className="mt-5 flex flex-wrap justify-between gap-x-4 gap-y-2 text-sm">
          {mode === 'login' && (
            <button type="button" disabled={busy} onClick={() => changeMode('recovery')} className="font-semibold text-brand-700 hover:underline">Forgot password?</button>
          )}
          {(mode === 'recovery' || mode === 'verify') && (
            <button type="button" disabled={busy} onClick={() => changeMode('login')} className="font-semibold text-brand-700 hover:underline">Back to sign in</button>
          )}
          {!adminMode && mode === 'login' && (
            <button type="button" disabled={busy} onClick={() => changeMode('register')} className="font-semibold text-brand-700 hover:underline">Create customer account</button>
          )}
          {!adminMode && mode === 'register' && (
            <button type="button" disabled={busy} onClick={() => changeMode('login')} className="font-semibold text-brand-700 hover:underline">Already registered? Sign in</button>
          )}
          {mode === 'login' && (
            <button type="button" disabled={busy} onClick={() => changeMode('verify')} className="font-semibold text-brand-700 hover:underline">Resend verification email</button>
          )}
        </div>
        {adminMode && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Admin accounts are provisioned by a trusted operator. This portal has no self-registration flow.</p>}
      </section>
    </div>
  );
};
