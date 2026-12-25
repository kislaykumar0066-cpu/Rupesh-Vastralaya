import { useState } from 'react';
import type { Order } from '../../types';

interface CancellationFormProps {
  order: Order;
  canCancel: boolean;
  onClose: () => void;
  onConfirm: (revision: number, remark: string) => Promise<boolean | void>;
}

export function OrderCancellationForm({ order, canCancel, onClose, onConfirm }: CancellationFormProps) {
  const [revision] = useState(order.revision ?? 0);
  const [remark, setRemark] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const stale = (order.revision ?? 0) !== revision || !canCancel;

  async function cancel() {
    if (busy || stale) return;
    setBusy(true);
    setError('');
    try {
      if (await onConfirm(revision, remark) !== false) onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The order could not be cancelled. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Cancel Order" className="space-y-2 border-t border-rose-200 bg-rose-50 p-4 text-xs">
      <h4 className="font-bold text-slate-900">Cancel order {order.orderNumber}?</h4>
      {stale ? <p className="text-slate-700">This order changed. Review its current status before trying again.</p> : (
        <>
          <p className="text-slate-700">All items in this order will be cancelled. The customer can see the cancelled order in My Orders for three days.</p>
          <label className="block max-w-lg font-semibold text-slate-800">
            Cancellation remarks (optional)
            <textarea rows={2} maxLength={500} value={remark} disabled={busy}
              onChange={(event) => setRemark(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm font-normal" />
          </label>
          <p className="text-slate-600">Saved remarks are visible to the customer and merchant.</p>
        </>
      )}
      {error && <p role="alert" className="font-semibold text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-50"
          disabled={busy} onClick={onClose}>{stale ? 'Close' : 'Keep order'}</button>
        <button type="button" className="min-h-9 rounded-lg bg-rose-700 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
          disabled={busy || stale} onClick={() => void cancel()}>{busy ? 'Cancelling…' : 'Confirm cancellation'}</button>
      </div>
    </section>
  );
}

export function OrderCancellationDetails({ order }: { order: Order }) {
  if (order.orderStatus !== 'Cancelled') return null;
  const actor = order.cancelledBy ?? (order.customerChange === 'cancelled' ? 'customer' : undefined);
  if (!actor && !order.cancellationRemark) return null;
  return (
    <div className="mt-1 space-y-1 text-xs text-slate-700">
      {actor && <p className="font-semibold">{actor === 'customer' ? 'Cancelled by customer' : 'Cancelled by merchant'}</p>}
      {order.cancellationRemark && (
        <p className="whitespace-pre-wrap break-words"><strong className="font-semibold">Cancellation remarks</strong>{' '}{order.cancellationRemark}</p>
      )}
    </div>
  );
}
