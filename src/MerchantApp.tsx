import { useState } from 'react';
import { Globe, LoaderCircle, LogOut, ShieldCheck, Store } from 'lucide-react';
import { NotificationToast } from './components/common/NotificationToast';
import { RetailInvoiceModal } from './components/common/RetailInvoiceModal';
import { MerchantOnboarding } from './components/dashboard/MerchantOnboarding';
import { ShopkeeperDashboard } from './components/dashboard/ShopkeeperDashboard';
import { ShopkeeperProfileSettingsModal } from './components/dashboard/ShopkeeperProfileSettingsModal';
import { useShop } from './context/ShopContext';
import { ApiError, authApi, type MerchantLoginRole } from './lib/auth';

export function MerchantApp() {
  const { authStatus, authRole, merchantDataState, completeAuth, logout } = useShop();
  const [loginRole, setLoginRole] = useState<MerchantLoginRole>('merchant');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [canRequest, setCanRequest] = useState(false);
  const [notice, setNotice] = useState('');
  const signedIn = authRole === 'admin' || authRole === 'platform-admin';
  const loading = authStatus === 'loading' || (authRole === 'admin' && merchantDataState === 'loading');
  const adminSelected = loginRole === 'platform-admin';

  async function signIn() {
    if (busy) return;
    setBusy(true);
    setError('');
    setCanRequest(false);
    setNotice('');
    try {
      const session = await authApi.loginToMerchantApp(loginRole);
      completeAuth(session, false);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'MERCHANT_APPROVAL_REQUIRED') setCanRequest(true);
      const code = cause instanceof Error && 'code' in cause ? cause.code : '';
      if (code === 'auth/popup-blocked') setError('Allow popups for this site, then try Google sign-in again.');
      else if (code === 'auth/popup-closed-by-user') setError('Google sign-in was closed. Try again when you’re ready.');
      else setError(cause instanceof Error ? cause.message : 'Google sign-in could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  async function requestAccess() {
    setBusy(true);
    setError('');
    try {
      const { merchant } = await authApi.requestMerchantAccess();
      setNotice(merchant.status === 'pending' ? 'Request sent. An Admin will review it.' : 'This account already has a merchant record. Try signing in.');
      setCanRequest(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Access request could not be sent.');
    } finally { setBusy(false); }
  }

  function chooseRole(role: MerchantLoginRole) {
    setCanRequest(false);
    setNotice('');
    setLoginRole(role);
    setError('');
  }
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2 font-black text-slate-900">
            <ShieldCheck className="h-5 w-5 text-brand-700" aria-hidden="true" />
            Rupesh Merchant
          </div>
          {signedIn && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <a href="/" className="rounded-lg border border-brand-200 px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50">
                View Storefront
              </a>
              <button type="button" onClick={logout} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
              </button>
            </div>
          )}
        </div>
      </header>
      <main>
        {loading ? (
          <p role="status" className="mx-auto flex max-w-lg items-center gap-3 px-4 py-12 text-slate-600">
            <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" /> Loading merchant workspace…
          </p>
        ) : authRole === 'platform-admin' ? (
          <MerchantOnboarding />
        ) : authRole === 'admin' ? (
          merchantDataState === 'ready' ? (
            <ShopkeeperDashboard merchantOnly />
          ) : (
            <section className="mx-auto max-w-lg px-4 py-12">
              <h1 className="text-xl font-bold text-slate-900">Workspace could not be loaded</h1>
              <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-brand-700 px-4 py-2 font-semibold text-white">Retry</button>
            </section>
          )
        ) : (
          <section className="mx-auto max-w-lg px-4 py-12 sm:py-20">
            <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
              <h1 className="text-2xl font-black tracking-tight text-slate-900">Sign in to Rupesh Merchant</h1>
              <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1.5" role="group" aria-label="Choose your role">
                <button type="button" aria-pressed={adminSelected} disabled={busy} onClick={() => chooseRole('platform-admin')}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold ${adminSelected ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`}>
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Admin
                </button>
                <button type="button" aria-pressed={!adminSelected} disabled={busy} onClick={() => chooseRole('merchant')}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold ${!adminSelected ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`}>
                  <Store className="h-4 w-4" aria-hidden="true" /> Merchant
                </button>
              </div>
              <p className="mt-4 min-h-12 text-sm leading-6 text-slate-600">
                {adminSelected ? 'Use the configured admin Google account to approve merchants.'
                  : 'Use the Google account your admin approved to manage your store.'}
              </p>
              <button type="button" onClick={signIn} disabled={busy}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60">
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Globe className="h-4 w-4" aria-hidden="true" />}
                {busy ? 'Signing in…' : 'Continue with Google'}
              </button>
              {canRequest && <button type="button" disabled={busy} onClick={() => void requestAccess()} className="mt-3 w-full rounded-xl border border-brand-700 px-4 py-3 text-sm font-bold text-brand-700">Request merchant access</button>}
              {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
              {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
            </div>
          </section>
        )}
      </main>
      {authRole === 'admin' && <><RetailInvoiceModal /><ShopkeeperProfileSettingsModal merchantOnly /></>}
      <NotificationToast />
    </div>
  );
}
