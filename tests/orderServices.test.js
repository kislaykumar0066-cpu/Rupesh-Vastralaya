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


async function marketplaceFixture() {
  const firestore = firestoreFixture();
  let suspended = false;
  const merchantWorkspace = createMerchantWorkspace({ firestore, HttpError, starterProducts: [] });
  const service = createOrderService({
    firestore, merchantWorkspace, HttpError, marketplaceEnabled: true, sheetsEnabled: true,
    async requireActive(workspace) {
      if (workspace === 'seller-a' && suspended) throw new HttpError(403, 'Suspended');
    },
    async requireSuspended(id) {
      if (suspended && id === 'roster-a') return { workspace: 'seller-a' };
      throw new HttpError(404, 'Suspended workspace not found.');
    },
  });
  const fixtures = new Map();
  const express = {
    get() {}, patch() {}, delete() {},
    post(path, ...handlers) { fixtures.set(path, handlers.at(-1)); },
  };
  const noop = () => {};
  merchantWorkspace.mount(express, { productBody: noop, requireAuth: noop, requireAdmin: noop });
  const add = (workspace, body) => new Promise((resolve, reject) => fixtures.get('/api/merchant/products')({
    auth: { workspace }, body: JSON.parse(JSON.stringify({ name: 'Blue cotton', category: 'Ladies Wear', stockCount: 0, price: 320, publication: 'published', ...body })),
  }, { status() { return this; }, json: resolve }, reject));
  await merchantWorkspace.settings.doc('seller-a').set({ storeName: 'Shop A', deliveryPincodes: ['844102'] });
  await merchantWorkspace.settings.doc('seller-b').set({ storeName: 'Shop B', deliveryPincodes: ['844102'] });
  const fabric = await add('seller-a', {
    inventory: { kind: 'fabric', minCutCm: 100, stepCm: 25, rolls: [
      { id: 'roll-one', label: 'Roll 1', color: 'Blue', availableCm: 200 },
      { id: 'roll-two', label: 'Roll 2', color: 'Blue', availableCm: 150 },
    ] },
  });
  const shirt = await add('seller-b', {
    name: 'Shirt', inventory: { kind: 'variants', variants: [
      { id: 'm-blue', size: 'M', color: 'Blue', available: 1 },
      { id: 'l-blue', size: 'L', color: 'Blue', available: 2 },
    ] },
  });
  const placeCut = (lengthCm, overrides = {}, buyer = user, key = randomUUID()) =>
    service.placeOrder({ user: buyer, key, input: checkout({
      sellerId: 'seller-a', expectedTotalPaise: 320 * lengthCm,
      items: [{ productId: fabric.product.id, quantity: 1, selectedColor: 'Blue', cutLengthCm: lengthCm }],
      ...overrides,
    }) });
  return { service, firestore, add, merchantWorkspace, placeCut, fabric, shirt, suspend: () => { suspended = true; } };
}

test('public catalog omits drafts and exposes the longest cut instead of internal rolls', async () => {
  const { merchantWorkspace, add } = await marketplaceFixture();
  await add('seller-a', { name: 'Private draft', publication: 'draft' });
  const [product, ...rest] = await merchantWorkspace.publicProducts('seller-a', 'Fallback');
  assert.equal(rest.length, 0);
  assert.equal(product.sellerName, 'Shop A');
  assert.equal(product.inventory.rolls, undefined);
  assert.deepEqual(product.inventory.limits, [{ color: 'Blue', maxCm: 200 }]);
  assert.equal(product.stockCount, 200);
});

test('new merchant listings without an explicit draft choice publish automatically', async () => {
  const { merchantWorkspace, add } = await marketplaceFixture();
  const { product } = await add('seller-a', { name: 'New from merchant', publication: undefined });
  assert.equal(product.publication, 'published');
  assert.ok(product.publishedAt);
  const publicRows = await merchantWorkspace.publicProducts('seller-a', 'Marketplace seller');
  assert.ok(publicRows.some((row) => row.sourceId === product.id && row.sellerName === 'Shop A'));
});

test('fabric checkout respects PIN codes, cut increments, one roll, and last-length concurrency', async () => {
  const { service, placeCut, merchantWorkspace } = await marketplaceFixture();
  await assert.rejects(placeCut(250), { status: 409 });
  await assert.rejects(placeCut(171), { status: 409 });
  await assert.rejects(placeCut(175, { address: { ...checkout().address, pincode: '110001' } }), { status: 409 });
  const key = randomUUID();
  const attempts = await Promise.allSettled([placeCut(175, {}, user, key), placeCut(175, {}, { ...user, uid: 'buyer-b' })]);
  assert.equal(attempts[0].status, 'fulfilled');
  assert.equal(attempts[1].status, 'rejected');
  const { order } = attempts[0].value;
  assert.equal(order.items[0].lineTotalPaise, 56000);
  assert.equal(order.items[0].stockRowId, 'roll-one');
  assert.equal(order.sheets_status, 'disabled');
  assert.equal(order.receipt.storeName, 'Shop A');
  assert.equal((await placeCut(175, {}, user, key)).created, false);
  assert.equal((await merchantWorkspace.readProducts('seller-a'))[0].inventory.rolls[0].availableCm, 25);
  await assert.rejects(service.findCheckout('buyer-b', key), { status: 404 });
  await assert.rejects(service.updateStatus(order.id, 'Packed', 'seller-a'), { status: 409 });
  const started = await service.updateStatus(order.id, 'Start cutting', 'seller-a');
  assert.equal(started.cut_state, 'cutting');
  await assert.rejects(service.updateStatus(order.id, 'Cancelled', 'seller-a'), { status: 409 });
});

test('Admin can resolve only the suspended seller order and a cut stays out of the original roll', async () => {
  const { service, firestore, suspend, placeCut, merchantWorkspace, shirt } = await marketplaceFixture();
  const { order } = await placeCut(175);
  const other = await service.placeOrder({ user, key: randomUUID(), input: checkout({
    sellerId: 'seller-b', expectedTotalPaise: 32000,
    items: [{ productId: shirt.product.id, quantity: 1, selectedSize: 'M', selectedColor: 'Blue' }],
  }) });
  const admin = { merchantId: 'roster-a', uid: 'admin-one', actionId: 'audit-one', reason: 'Confirmed by phone' };
  await assert.rejects(service.updateStatus(order.id, 'Cancelled', null, admin), { status: 404 });
  await service.updateStatus(order.id, 'Start cutting', 'seller-a');
  suspend();
  await assert.rejects(placeCut(100), { status: 403 });
  await assert.rejects(service.updateStatus(order.id, 'Confirm cut', 'seller-a'), { status: 403 });
  await assert.rejects(service.updateStatus(other.order.id, 'Cancelled', null, admin), { status: 404 });
  await service.updateStatus(order.id, 'Confirm cut', null, admin);
  await service.updateStatus(order.id, 'Cancelled', null, { ...admin, actionId: 'audit-two' });
  assert.equal((await merchantWorkspace.readProducts('seller-a'))[0].inventory.rolls[0].availableCm, 25);
  assert.deepEqual((await merchantWorkspace.readProducts('seller-b'))[0].inventory.variants.map((row) => row.available), [0, 2]);
  assert.equal((await firestore.collection('order_admin_actions').doc('audit-two').get()).data().admin_uid, 'admin-one');
});

test('cancellation releases the reserved continuous length once before cutting', async () => {
  const { service, merchantWorkspace, placeCut } = await marketplaceFixture();
  const { order } = await placeCut(175);
  await Promise.all([service.updateStatus(order.id, 'Cancelled', 'seller-a'), service.updateStatus(order.id, 'Cancelled', 'seller-a')]);
  const [product] = await merchantWorkspace.readProducts('seller-a');
  assert.deepEqual(product.inventory.rolls.map((roll) => roll.availableCm), [200, 150]);
});
