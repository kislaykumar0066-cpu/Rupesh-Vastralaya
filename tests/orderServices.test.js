import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createMerchantWorkspace, PRIMARY_WORKSPACE } from '../server/merchantWorkspace.js';
import { COD, createOrderService } from '../server/orderService.js';
import { createOrderSheetExport } from '../server/orderSheetExport.js';

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function firestoreFixture() {
  const collections = new Map();
  let queue = Promise.resolve();
  return {
    collection(name) {
      if (!collections.has(name)) collections.set(name, new Map());
      const docs = collections.get(name);
      return {
        doc(id) {
          return {
            id,
            async get() {
              const row = docs.get(id);
              return { exists: Boolean(row), data: () => structuredClone(row) };
            },
            async set(row) {
              docs.set(id, structuredClone(row));
            },
          };
        },
        where(_field, _operator, value) {
          return { get: async () => ({
            docs: [...docs.values()].filter((row) => row.workspace_id === value).map((row) => ({ data: () => structuredClone(row) })),
          }) };
        },
      };
    },
    runTransaction(operation) {
      const result = queue.then(async () => {
        const writes = [];
        const value = await operation({
          get(ref) {
            assert.equal(writes.length, 0, 'Read operations must precede writes.');
            return ref.get();
          },
          set(ref, row) {
            writes.push(() => ref.set(row));
          },
        });
        for (const write of writes) await write();
        return value;
      });
      queue = result.catch(() => {});
      return result;
    },
  };
}

const user = { uid: 'customer-a', email: 'customer-a@example.test', displayName: 'Customer A' };
const setup = ({ stockCount = 3, sheetsEnabled = false } = {}) => {
  const firestore = firestoreFixture();
  const merchantWorkspace = createMerchantWorkspace({
    firestore, HttpError,
    starterProducts: [{
      id: 'sample-shirt', name: 'Sample Shirt', price: 1200.25, stockCount, inStock: stockCount > 0,
      sizes: ['M'], colors: [{ name: 'Blue' }, { name: 'Green' }], images: ['/sample.jpg'],
    }],
  });
  const orders = createOrderService({ firestore, merchantWorkspace, HttpError, sheetsEnabled });
  const stock = async () => (await merchantWorkspace.readProducts(PRIMARY_WORKSPACE))[0].stockCount;
  return { orders, stock, firestore };
};

function checkout(overrides = {}) {
  return {
    customerName: 'Customer A', customerPhone: '9876543210',
    address: { street: 'Fixture address', city: 'Hajipur', state: 'Bihar', pincode: '844102' },
    items: [{ productId: 'sample-shirt', quantity: 1, selectedSize: 'M', selectedColor: 'Blue' }],
    paymentMethod: COD, expectedTotalPaise: 120025, ...overrides,
  };
}

test('checkout owns price, rejects stale quotes and online payment, and persists a receipt', async () => {
  const { orders, stock } = setup();
  await assert.rejects(orders.placeOrder({ user, key: randomUUID(), input: checkout({ expectedTotalPaise: 1 }) }), { status: 409 });
  await assert.rejects(orders.placeOrder({ user, key: randomUUID(), input: checkout({ paymentMethod: 'Online UPI' }) }), { status: 400 });
  assert.equal(await stock(), 3);

  const input = checkout();
  Object.assign(input.items[0], { price: 1, productName: 'Browser value' });
  const result = await orders.placeOrder({ user, key: randomUUID(), input });
  assert.equal(result.order.items[0].productName, 'Sample Shirt');
  assert.equal(result.order.items[0].price, 1200.25);
  assert.equal(result.order.receipt.totalPaise, 120025);
  assert.equal(result.order.receipt.currency, 'INR');
  assert.equal(await stock(), 2);
});

test('retries are scoped to the buyer and do not reserve more stock', async () => {
  const { orders, stock } = setup();
  const key = randomUUID();
  const input = checkout();
  const request = { user, key, input };
  const repeated = await Promise.all([orders.placeOrder(request), orders.placeOrder(request)]);
  assert.equal(repeated.filter((result) => result.created).length, 1);
  assert.equal(repeated[0].order.id, repeated[1].order.id);
  assert.equal(await stock(), 2);
  await assert.rejects(orders.findCheckout('different-customer', key), { status: 404 });
  await assert.rejects(orders.placeOrder({ ...request, input: checkout({ customerName: 'Changed' }) }),
    { status: 409, code: 'CHECKOUT_ALREADY_PLACED' });
  assert.equal((await orders.findCheckout(user.uid, key)).id, repeated[0].order.id);
});

test('stock is shared between variants, and a cancellation releases it only once', async () => {
  const { orders, stock } = setup({ stockCount: 1 });
  const twoVariants = checkout({
    expectedTotalPaise: 240050,
    items: [...checkout().items, { ...checkout().items[0], selectedColor: 'Green' }],
  });
  await assert.rejects(orders.placeOrder({ user, key: randomUUID(), input: twoVariants }), { status: 409 });
  assert.equal(await stock(), 1);

  const results = await Promise.allSettled([
    orders.placeOrder({ user, key: randomUUID(), input: checkout() }),
    orders.placeOrder({ user, key: randomUUID(), input: checkout() }),
  ]);
  const [success] = results.filter((result) => result.status === 'fulfilled');
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.find((result) => result.status === 'rejected').reason.status, 409);
  assert.equal(await stock(), 0);

  const { id } = success.value.order;
  await Promise.all([
    orders.updateStatus(id, 'Cancelled', PRIMARY_WORKSPACE),
    orders.updateStatus(id, 'Cancelled', PRIMARY_WORKSPACE),
  ]);
  assert.equal(await stock(), 1);
  await assert.rejects(orders.updateStatus(id, 'Packed', PRIMARY_WORKSPACE), { status: 409 });
});

test('Sheets retries retain the same event ID and cannot send simultaneously', async () => {
  const { orders, firestore } = setup({ sheetsEnabled: true });
  const { order } = await orders.placeOrder({ user, key: randomUUID(), input: checkout() });
  const sent = [];
  const sheets = createOrderSheetExport({ firestore, send: async (row) => {
    sent.push(row.id);
    return sent.length === 2;
  } });
  assert.equal((await sheets.attempt(order.id)).sheets_status, 'failed');
  const retry = await Promise.all([sheets.attempt(order.id), sheets.attempt(order.id)]);
  assert(retry.some((row) => row.sheets_status === 'synced'));
  assert.equal((await sheets.attempt(order.id)).sheets_status, 'synced');
  assert.deepEqual(sent, [order.id, order.id]);
});
