import { useEffect, useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import { actionsFor, cutMetres } from '../../lib/marketplace';
import type { Order, OrderAction } from '../../types';
import { authApi, type MerchantCompany, type OnboardedMerchant } from '../../lib/auth';
import { deliveryMapUrl } from '../common/DeliveryPointPicker';

export function MerchantOnboarding() {
  const [companies, setCompanies] = useState<MerchantCompany[]>([]);
  const [merchants, setMerchants] = useState<OnboardedMerchant[]>([]);
  const [companyId, setCompanyId] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [reviewing, setReviewing] = useState<OnboardedMerchant | null>(null);
  const company = companies.find((entry) => entry.id === companyId);
  const members = merchants.filter((merchant) => merchant.companyId === companyId);
  const unassigned = merchants.filter((merchant) => !merchant.companyId);
  const activeCount = members.filter((merchant) => merchant.status !== 'suspended' && merchant.status !== 'pending').length;
  const full = Boolean(company && activeCount >= company.limit);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([authApi.merchantCompanies(), authApi.listOnboardedMerchants()]).then(([companyResult, roster]) => {
      if (!active) return;
      setCompanies(companyResult.companies);
      setMerchants(roster.merchants);
      setCompanyId((previous) => companyResult.companies.some((item) => item.id === previous) ? previous : companyResult.companies[0]?.id ?? '');
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Company access could not be loaded.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [attempt]);

  async function save(action: () => Promise<void>) {
    if (busy || loading) return;
    setBusy(true);
    setError('');
    setMessage('');
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Company access could not be saved.'); }
    finally { setBusy(false); }
  }

  function keepMember(merchant: OnboardedMerchant) {
    setMerchants((previous) => [...previous.filter((row) => row.id !== merchant.id), merchant].sort((a, b) => a.email.localeCompare(b.email)));
  }

  function createCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(async () => {
      const { company: created } = await authApi.createMerchantCompany(companyName);
      setCompanies((previous) => [...previous, created].sort((a, b) => a.name.localeCompare(b.name)));
      setCompanyId(created.id);
      setCompanyName('');
      setMessage(created.name + ' was created.');
    });
  }

  function addEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!company || full) return;
    void save(async () => {
      const result = await authApi.onboardMerchant({ companyId: company.id, email });
      keepMember(result.merchant);
      setCompanies((previous) => previous.map((item) => item.id === company.id ? { ...item, awaitingSetup: false } : item));
      setEmail('');
      setMessage(result.merchant.email + ' can sign in to ' + company.name + '.');
    });
  }

  function changeAccess(merchant: OnboardedMerchant) {
    const suspend = merchant.status !== 'suspended';
    void save(async () => {
      const result = await authApi.setMerchantSuspended(merchant.id, suspend);
      keepMember(result.merchant);
      setMessage(merchant.email + (suspend ? ' was suspended.' : ' can sign in again.'));
    });
  }

  if (reviewing) return <SuspendedOrders merchant={reviewing} back={() => setReviewing(null)} />;

  return (
    <section className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Company merchant access</h1>
          <p className="mt-1 text-sm text-slate-600">Up to three approved Gmail accounts can manage the same company workspace.</p>
        </div>
        <button type="button" disabled={loading || busy} onClick={() => setAttempt((value) => value + 1)}
          className="min-h-9 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-brand-700">Refresh</button>
      </div>

      <form onSubmit={createCompany} className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <label className="min-w-48 flex-1 text-sm font-medium text-slate-700">
          Company name
          <input required maxLength={120} value={companyName} onChange={(event) => setCompanyName(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
        </label>
        <button type="submit" disabled={loading || busy} className="min-h-11 rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-60">
          Add company
        </button>
      </form>

      {loading && <p role="status" className="text-sm text-slate-600">Loading companies…</p>}
      {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}

      {company && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="text-sm font-medium text-slate-700">
              Company
              <select value={company.id} disabled={busy} onChange={(event) => { setCompanyId(event.target.value); setEmail(''); setMessage(''); setError(''); }}
                className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
                {companies.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <p className="text-sm font-semibold text-slate-700">{activeCount} of {company.limit} Gmail slots used</p>
          </div>
          {company.awaitingSetup && (
            <p className="text-sm text-slate-600">{company.linkedLegacyShops
              ? 'Adding the first Gmail switches the linked shops to this shared company. Add each Gmail that should keep merchant access.'
              : 'Add a Gmail to open the company workspace for merchant sign-in.'}</p>
          )}
          <form onSubmit={addEmail} className="flex flex-wrap items-end gap-3">
            <label className="min-w-48 flex-1 text-sm font-medium text-slate-700">
              Merchant Gmail
              <input required type="email" autoComplete="off" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
            </label>
            <button type="submit" disabled={loading || busy || full}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white disabled:opacity-60">
              <UserPlus className="h-4 w-4" aria-hidden="true" /> Add Gmail
            </button>
          </form>

          {members.length === 0 ? <p className="text-sm text-slate-600">No Gmail accounts added yet.</p> : (
            <ul className="divide-y divide-slate-100">
              {members.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="break-all text-sm font-semibold text-slate-900">{member.email}</p>
                    <p className="text-xs text-slate-600">{member.status === 'suspended' ? 'Suspended' : 'Approved'}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {member.status === 'suspended' && activeCount === 0 && (
                      <button type="button" onClick={() => setReviewing(member)}
                        className="min-h-9 rounded-lg border border-brand-700 px-3 text-xs font-bold text-brand-700">Open orders</button>
                    )}
                    <button type="button" disabled={busy || (member.status === 'suspended' && full)} onClick={() => changeAccess(member)}
                      className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-bold disabled:opacity-60">
                      {member.status === 'suspended' ? 'Restore access' : 'Suspend access'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {unassigned.length > 0 && (
        <details className="rounded-2xl border border-slate-200 bg-white p-5">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">Gmail accounts outside the company list</summary>
          <ul className="mt-2 divide-y divide-slate-100">
            {unassigned.map((account) => (
              <li key={account.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="break-all text-slate-700">{account.email}</span>
                {company && <button type="button" disabled={busy || full} onClick={() => setEmail(account.email)}
                  className="font-semibold text-brand-700 disabled:opacity-60">Use this Gmail</button>}
                {account.status === 'suspended' && account.hasWorkspace && <button type="button" onClick={() => setReviewing(account)}
                  className="font-semibold text-brand-700">Open orders</button>}
              </li>
            ))}
          </ul>
        </details>
      )}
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
      {order.deliveryLocation && <a href={deliveryMapUrl(order.deliveryLocation)} target="_blank" rel="noreferrer"
        className="text-sm font-semibold text-brand-700 underline">View delivery pin</a>}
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
