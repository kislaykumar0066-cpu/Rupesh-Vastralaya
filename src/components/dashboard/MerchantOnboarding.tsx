import { useEffect, useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import { actionsFor, cutMetres } from '../../lib/marketplace';
import type { Order, OrderAction } from '../../types';
import { authApi, type OnboardedMerchant } from '../../lib/auth';

export function MerchantOnboarding() {
  const [merchants, setMerchants] = useState<OnboardedMerchant[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingMerchant, setUpdatingMerchant] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [signInLinkStatus, setSignInLinkStatus] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [reviewing, setReviewing] = useState<OnboardedMerchant | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    authApi.listOnboardedMerchants().then(({ merchants }) => {
      if (active) setMerchants(merchants);
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Merchant list could not be loaded.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [attempt]);

  async function addMerchant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || loading) return;
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const { merchant } = await authApi.onboardMerchant({ name, email });
      setMerchants((previous) => [...previous.filter((row) => row.id !== merchant.id), merchant].sort((a, b) => a.name.localeCompare(b.name)));
      setName('');
      setEmail('');
      setMessage(merchant.name + ' is approved. Their status changes to Active after their first Google sign-in.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Merchant could not be approved.');
    } finally {
      setSaving(false);
    }
  }

  async function copyMerchantSignInLink() {
    const url = new URL('/merchant/', window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setSignInLinkStatus('Sign-in link copied. Share it with the merchant and ask them to choose Merchant and continue with Google.');
    } catch {
      setSignInLinkStatus('Copy this sign-in link to share with the merchant. ' + url);
    }
  }

  async function toggleMerchantAccess(merchant: OnboardedMerchant) {
    if (updatingMerchant) return;
    const suspended = merchant.status !== 'suspended';
    setUpdatingMerchant(merchant.id);
    setError('');
    setMessage('');
    try {
      const { merchant: updated } = await authApi.setMerchantSuspended(merchant.id, suspended);
      setMerchants((previous) => previous.map((row) => row.id === updated.id ? updated : row));
      setMessage(suspended ? updated.name + ' was suspended and signed out of the merchant portal.' : updated.name + ' can sign in again.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Merchant access could not be updated.');
    } finally {
      setUpdatingMerchant(null);
    }
  }

  if (reviewing) return <SuspendedOrders merchant={reviewing} back={() => setReviewing(null)} />;

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-black tracking-tight text-slate-900">Merchant onboarding</h1>
      <p className="mt-2 text-sm text-slate-600">Approve a merchant by entering the email they use to sign in with Google.</p>
      <div className="mt-6 grid items-start gap-5 md:grid-cols-[minmax(260px,1fr)_minmax(0,1.5fr)]">
        <form onSubmit={addMerchant} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 font-bold text-slate-900"><UserPlus className="h-5 w-5 text-brand-700" aria-hidden="true" /> Add merchant</h2>
          <label className="block text-sm font-medium text-slate-700">
            Merchant name
            <input required maxLength={120} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-3 text-base" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Google account email
            <input type="email" required maxLength={254} autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-3 text-base" />
          </label>
          <button type="submit" disabled={saving || loading} className="w-full rounded-xl bg-brand-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
            {saving ? 'Approving…' : 'Approve merchant'}
          </button>
          {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
          {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
        </form>
        <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="merchant-list-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="merchant-list-title" className="font-bold text-slate-900">Merchant directory</h2>
            <button type="button" disabled={loading || saving} onClick={() => setAttempt((value) => value + 1)}
              className="text-sm font-semibold text-brand-700 disabled:text-slate-500">Refresh</button>
          </div>
          {loading ? <p role="status" className="mt-4 text-sm text-slate-600">Loading merchants…</p> :
            merchants.length === 0 ? <p className="mt-4 text-sm text-slate-600">No merchants to show.</p> : (
              <ul className="mt-3 divide-y divide-slate-100">
                {merchants.map((merchant) => (
                  <li key={merchant.email} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-slate-900">{merchant.name}</p>
                      <p className="break-all text-sm text-slate-600">{merchant.email}</p>
                      {merchant.status === 'approved' && (
                        <p className="mt-1 text-xs text-slate-600">Awaiting first sign-in with Google.</p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
                        {merchant.status === 'pending' ? 'Pending' : merchant.status === 'active' ? 'Active' : merchant.status === 'suspended' ? 'Suspended' : 'Approved'}
                      </span>
                      {merchant.status === 'approved' && (
                        <button type="button" onClick={() => void copyMerchantSignInLink()}
                          className="rounded-lg border border-brand-700 px-2 py-1 text-xs font-bold text-brand-700">
                          Copy sign-in link
                        </button>
                      )}
                      {merchant.status === 'suspended' && <button type="button" className="rounded-lg border border-brand-700 px-2 py-1 text-xs font-bold text-brand-700"
                        onClick={() => setReviewing(merchant)}>Open orders</button>}
                      {merchant.status === 'pending' ? (
                        <button type="button" disabled={saving} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold" onClick={() => { setName(merchant.name); setEmail(merchant.email); }}>
                          Review request
                        </button>
                      ) : <button type="button" disabled={Boolean(updatingMerchant)} onClick={() => void toggleMerchantAccess(merchant)}
                        className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold disabled:opacity-60">
                        {merchant.status === 'suspended' ? 'Restore access' : 'Suspend access'}
                      </button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          <p role="status" className="mt-3 break-words text-sm text-slate-700 empty:hidden">{signInLinkStatus}</p>
        </section>
      </div>
    </section>
  );
}

function SuspendedOrders({ merchant, back }: { merchant: OnboardedMerchant; back: () => void }) {
  const [rows, setRows] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState('');
  const [action, setAction] = useState<OrderAction | ''>('');
  const [reason, setReason] = useState('');
  useEffect(() => {
    let active = true;
    authApi.suspendedOrders(merchant.id).then(({ orders }) => { if (active) setRows(orders); })
      .catch((cause) => { if (active) setError(cause.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [merchant.id]);

  const order = rows.find((row) => row.id === selected);
  async function resolve(event: FormEvent) {
    event.preventDefault();
    if (!order || !action || busy) return;
    setBusy(true);
    setError('');
    try {
      const { order: updated } = await authApi.resolveSuspendedOrder(merchant.id, order.id, action, reason);
      setRows((previous) => previous.map((row) => row.id === updated.id ? updated : row)
        .filter((row) => !['Delivered', 'Cancelled'].includes(row.orderStatus)));
      setAction('');
      setReason('');
      if (['Delivered', 'Cancelled'].includes(updated.orderStatus)) setSelected('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the order.');
    } finally { setBusy(false); }
  }
  return <section className="mx-auto max-w-4xl space-y-4 px-4 py-8 sm:px-6">
    <button type="button" className="font-semibold text-brand-700" onClick={back}>Back to merchant directory</button>
    <h1 className="text-xl font-bold">Open orders for {merchant.name}</h1>
    {loading && <p role="status">Loading open orders…</p>}
    {!loading && !error && rows.length === 0 && <p>There are no open orders for this shop.</p>}
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {rows.map((row) => <button type="button" key={row.id} onClick={() => { setSelected(row.id); setAction(''); setReason(''); }} aria-pressed={row.id === selected}
      className="block w-full rounded-xl border bg-white p-3 text-left aria-pressed:border-brand-700">{row.orderNumber} · {row.orderStatus}{row.cutState ? ' · Fabric ' + row.cutState : ''}</button>)}
    {order && <form onSubmit={resolve} className="space-y-3 rounded-xl border bg-white p-4">
      <p className="font-semibold">{order.customerName} · {order.customerPhone}</p>
      <p className="text-sm">{[order.shippingAddress.street, order.shippingAddress.city, order.shippingAddress.pincode].filter(Boolean).join(', ')}</p>
      <ul className="space-y-1 text-sm">{order.items.map((item, index) => <li key={index}>
        {item.productName} · {item.cutLengthCm === undefined ? item.quantity + ' pcs' : cutMetres(item.cutLengthCm)}{item.rollLabel ? ' · ' + item.rollLabel : ''}
      </li>)}</ul>
      <label className="block text-sm font-semibold">Order action
        <select required value={action} onChange={(event) => setAction(event.target.value as OrderAction)} className="mt-1 w-full rounded-lg border p-2">
          <option value="">Select an action</option>{actionsFor(order).map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold">Reason for action
        <textarea value={reason} onChange={(event) => setReason(event.target.value)} required minLength={5} maxLength={500} className="mt-1 w-full rounded-lg border p-2" />
      </label>
      <button type="submit" disabled={busy || !action} className="rounded-lg bg-brand-700 px-4 py-2 font-bold text-white disabled:opacity-50">Apply action</button>
    </form>}
  </section>;
}
