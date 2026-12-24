import 'dotenv/config';
import { parseArgs } from 'node:util';
import { createFirebaseAdmin } from '../server/firebaseAdmin.js';
import { createMerchantOnboarding } from '../server/merchantOnboarding.js';
import { createMerchantWorkspace, workspaceOfRecord } from '../server/merchantWorkspace.js';
import { canVoidUnfulfilledOrder, createOrderService, isVisibleOrder } from '../server/orderService.js';
import starterProducts from '../server/starterCatalog.json' with { type: 'json' };

const { values } = parseArgs({
  options: {
    project: { type: 'string' },
    keep: { type: 'string' },
    void: { type: 'string', multiple: true },
    reason: { type: 'string' },
    apply: { type: 'boolean' },
  },
});
const orderNumber = /^RV-\d{4}-[A-F0-9]{16}$/;
const targets = [...new Set(values.void ?? [])];
if (values.project !== process.env.FIREBASE_PROJECT_ID || !values.project ||
  !orderNumber.test(values.keep ?? '') || !targets.length || targets.includes(values.keep) ||
  targets.some((number) => !orderNumber.test(number)) ||
  (values.apply && (!values.reason || values.reason.trim().length < 5 || values.reason.length > 500))) {
  console.error('Usage: node scripts/void-unintended-orders.js --project PROJECT_ID --keep ORDER_NUMBER --void ORDER_NUMBER [--void ORDER_NUMBER] [--apply --reason REASON]');
  process.exit(1);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const { firestore, closeFirestore } = createFirebaseAdmin();
const orders = firestore.collection('orders');
const { requireActive } = createMerchantOnboarding({ firestore, HttpError });
const merchantWorkspace = createMerchantWorkspace({ firestore, HttpError, starterProducts, requireActive });
const service = createOrderService({ firestore, merchantWorkspace, HttpError, requireActive });

async function readOrder(number) {
  const found = await orders.where('order_number', '==', number).get();
  if (found.docs.length !== 1) throw new HttpError(409, `Expected one record for order ${number}.`);
  const [doc] = found.docs;
  return { ref: doc.ref, id: doc.id, row: doc.data() };
}

try {
  const kept = await readOrder(values.keep);
  if (!isVisibleOrder(kept.row) || !kept.row.firebase_uid) {
    throw new HttpError(409, 'The order to keep must be visible and linked to a customer.');
  }
  const unwanted = await Promise.all(targets.map(readOrder));
  for (const { row } of unwanted) {
    if (row.firebase_uid !== kept.row.firebase_uid || (isVisibleOrder(row) && !canVoidUnfulfilledOrder(row))) {
      throw new HttpError(409, `Order ${row.order_number} does not match the buyer or cannot be voided.`);
    }
  }
  const results = [];
  for (const { id, row } of unwanted) {
    const current = values.apply ? await service.voidUnfulfilledOrder(id, workspaceOfRecord(row), {
      uid: kept.row.firebase_uid,
      orderNumber: row.order_number,
      reason: values.reason,
    }) : row;
    results.push({
      orderNumber: current.order_number,
      status: current.order_status,
      stockState: current.stock_state,
      visible: isVisibleOrder(current),
    });
  }
  const confirmed = (await kept.ref.get()).data();
  if (!isVisibleOrder(confirmed) || confirmed.firebase_uid !== kept.row.firebase_uid) {
    throw new HttpError(409, 'The retained order was changed during review.');
  }
  const snapshot = await orders.where('firebase_uid', '==', confirmed.firebase_uid).get();
  console.log(JSON.stringify({
    mode: values.apply ? 'applied' : 'dry-run',
    kept: { orderNumber: confirmed.order_number, status: confirmed.order_status },
    reviewed: results,
    visibleOrderCount: snapshot.docs.filter((doc) => isVisibleOrder(doc.data())).length,
  }));
} catch (error) {
  console.error(error instanceof HttpError ? error.message : 'Could not complete the order review. Check the Firebase configuration and retry.');
  process.exitCode = 1;
} finally {
  await closeFirestore();
}
