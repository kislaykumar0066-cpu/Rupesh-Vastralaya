import { useState } from 'react';
import { LoaderCircle, LogOut, ShieldCheck } from 'lucide-react';
import googleMark from './assets/google-sign-in.png';
import { NotificationToast } from './components/common/NotificationToast';
import { RetailInvoiceModal } from './components/common/RetailInvoiceModal';
import { MerchantOnboarding } from './components/dashboard/MerchantOnboarding';
import { ShopkeeperDashboard } from './components/dashboard/ShopkeeperDashboard';
import { ShopkeeperProfileSettingsModal } from './components/dashboard/ShopkeeperProfileSettingsModal';
import { useShop } from './context/ShopContext';
import { ApiError, authApi } from './lib/auth';
import { isMerchantAdminPath } from './lib/merchantRoute';

export function MerchantApp() {
  const { authStatus, authRole, merchantDataState, completeAuth, logout } = useShop();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [canRequest, setCanRequest] = useState(false);
  const [notice, setNotice] = useState('');
  const adminEntry = isMerchantAdminPath(window.location.pathname);
  const signedIn = authRole === 'admin' || authRole === 'platform-admin';
  const loading = authStatus === 'loading' || (!adminEntry && authRole === 'admin' && merchantDataState === 'loading');

  async function signIn() {
    if (busy) return;
    setBusy(true);
    setError('');
    setCanRequest(false);
    setNotice('');
    try {
      const session = await authApi.loginToMerchantApp(adminEntry ? 'platform-admin' : 'merchant');
      completeAuth(session, false);
    } catch (cause) {
      if (!adminEntry && cause instanceof ApiError && cause.code === 'MERCHANT_APPROVAL_REQUIRED') setCanRequest(true);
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
        ) : authRole === 'admin' && !adminEntry ? (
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
            <div className="rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm sm:p-10">
              <h1 className="text-2xl font-black tracking-tight text-slate-900">{adminEntry ? 'Company Admin sign-in' : 'Sign in to Rupesh Merchant'}</h1>
              <p className="mt-3 text-sm leading-6 text-slate-600">{adminEntry ? 'Use the Google account configured for platform Admin.' : 'Use the Google account approved for your store.'}</p>
              <button type="button" onClick={signIn} disabled={busy} aria-busy={busy}
                className="mt-6 inline-flex min-h-11 min-w-48 max-w-full items-center justify-center gap-2.5 rounded-full border border-[#747775] bg-white px-3 py-2 text-sm font-medium leading-5 text-[#1f1f1f] [font-family:'Google_Sans',Arial,sans-serif] hover:border-[#1a73e8] hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-wait disabled:opacity-70">
                <img src={googleMark} alt="" width={200} height={204} className="h-auto w-[18px] shrink-0" />
                {busy ? 'Signing in…' : 'Continue with Google'}
              </button>
              {canRequest && <button type="button" disabled={busy} onClick={() => void requestAccess()} className="mt-3 w-full rounded-xl border border-brand-700 px-4 py-3 text-sm font-bold text-brand-700">Request merchant access</button>}
              {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
              {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
            </div>
          </section>
        )}
      </main>
      {authRole === 'admin' && !adminEntry && <><RetailInvoiceModal /><ShopkeeperProfileSettingsModal merchantOnly /></>}
      <NotificationToast />
    </div>
  );
}
