import { randomUUID } from 'node:crypto';

export function createOrderSheetExport({ firestore, send }) {
  const orders = firestore.collection('orders');

  async function attempt(id) {
    const ref = orders.doc(id);
    const lease = randomUUID();
    const claimed = await firestore.runTransaction(async (transaction) => {
      const order = (await transaction.get(ref)).data();
      if (!order || order.voided_at || order.sheets_status === 'synced' || !order.sheets_status ||
        (order.sheets_status === 'sending' && order.sheets_lease_until > Date.now())) {
        return { order, send: false };
      }

      const next = {
        ...order, sheets_status: 'sending', sheets_lease: lease,
        sheets_lease_until: Date.now() + 30000, sheets_attempts: (order.sheets_attempts ?? 0) + 1,
      };
      await transaction.set(ref, next);
      return { order: next, send: true };
    });
    if (!claimed.send) return { ...claimed.order, id };

    let synced = false;
    try {
      synced = await send({ ...claimed.order, id });
    } catch (error) {
      console.error('Google Sheets order export failed:', error.name);
    }
    return firestore.runTransaction(async (transaction) => {
      const order = (await transaction.get(ref)).data();
      if (!order || order.sheets_lease !== lease) return { ...order, id };
      const { sheets_lease: _lease, sheets_lease_until: _leaseUntil, ...record } = order;
      const next = {
        ...record,
        sheets_status: synced ? 'synced' : 'failed',
        sheets_updated_at: new Date().toISOString(),
      };
      await transaction.set(ref, next);
      return { ...next, id };
    });
  }

  return { attempt };
}
