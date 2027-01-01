import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createMerchantWorkspace, PRIMARY_WORKSPACE } from '../server/merchantWorkspace.js';
import { COD, createOrderService, customerOrderExpiresAt, isVisibleOrder } from '../server/orderService.js';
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
            async delete() { docs.delete(id); },
          };
        },
        where(field, _operator, value) {
          return { get: async () => ({
            docs: [...docs.entries()].filter(([, row]) => row[field] === value)
              .map(([id, row]) => ({ id, data: () => structuredClone(row) })),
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
          delete(ref) { writes.push(() => ref.delete()); },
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
  return { orders, stock, firestore, merchantWorkspace };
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

test('identical open checkouts from separate sessions require a deliberate repeat', async () => {
  const { orders, stock, firestore } = setup({ stockCount: 4 });
  const input = checkout();
  const original = await orders.placeOrder({ user, key: randomUUID(), input });
  // An older order can predate the record used to serialize matching checkouts.
  const matchRecords = await firestore.collection('checkout_matches').where('order_id', '==', original.order.id).get();
  await firestore.collection('checkout_matches').doc(matchRecords.docs[0].id).delete();
  await assert.rejects(orders.placeOrder({ user, key: randomUUID(), input }), {
    status: 409, code: 'MATCHING_OPEN_ORDER', orderNumber: original.order.order_number,
  });
  assert.equal(await stock(), 3);
  const repeat = { ...input, repeatOf: original.order.order_number };
  const competing = await Promise.allSettled([
    orders.placeOrder({ user, key: randomUUID(), input: repeat }),
    orders.placeOrder({ user, key: randomUUID(), input: repeat }),
  ]);
  assert.equal(competing.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(competing.find((result) => result.status === 'rejected').reason.code, 'MATCHING_OPEN_ORDER');
  assert.equal(await stock(), 2);
  await orders.placeOrder({ user: { ...user, uid: 'different-buyer' }, key: randomUUID(), input });
  assert.equal(await stock(), 1);
});

test('voiding an unwanted order preserves an audit record and restores stock once', async () => {
  const { orders, stock, firestore } = setup();
  const key = randomUUID();
  const input = checkout();
  const { order: unwanted } = await orders.placeOrder({ user, key, input });
  const retainedInput = checkout({ items: [{ ...input.items[0], selectedColor: 'Green' }] });
  const { order: retained } = await orders.placeOrder({ user, key: randomUUID(), input: retainedInput });
  await orders.updateStatus(retained.id, 'Packed', PRIMARY_WORKSPACE);
  assert.equal(await stock(), 1);

  const correction = { uid: user.uid, orderNumber: unwanted.order_number, reason: 'Customer confirmed this was unintended.' };
  await assert.rejects(orders.voidUnfulfilledOrder(unwanted.id, PRIMARY_WORKSPACE, { ...correction, uid: 'other' }), { status: 409 });
  await Promise.all([
    orders.voidUnfulfilledOrder(unwanted.id, PRIMARY_WORKSPACE, correction),
    orders.voidUnfulfilledOrder(unwanted.id, PRIMARY_WORKSPACE, correction),
  ]);
  assert.equal(await stock(), 2);
  const stored = (await firestore.collection('orders').doc(unwanted.id).get()).data();
  assert.equal(stored.order_status, 'Cancelled');
  assert.equal(stored.voided_previous_status, 'Order Placed');
  assert.equal(stored.void_reason, correction.reason);
  assert.equal(stored.stock_state, 'released');
  assert.equal(stored.receipt.number, unwanted.order_number);
  await assert.rejects(orders.findCheckout(user.uid, key), { status: 404 });
  await assert.rejects(orders.placeOrder({ user, key, input }), { status: 409, code: 'CHECKOUT_VOIDED' });
  await assert.rejects(orders.updateStatus(unwanted.id, 'Packed', PRIMARY_WORKSPACE), { status: 404 });
  const sameBuyer = await firestore.collection('orders').where('firebase_uid', '==', user.uid).get();
  assert.deepEqual(sameBuyer.docs.map((doc) => doc.data()).filter(isVisibleOrder).map((order) => [order.order_number, order.order_status]),
    [[retained.order_number, 'Packed']]);
  const replacement = await orders.placeOrder({ user, key: randomUUID(), input });
  assert.equal(replacement.created, true);
});

test('a customer reviews and saves quantity changes without repricing existing units or changing the order number', async () => {
  const { orders, stock, firestore, merchantWorkspace } = setup({ stockCount: 6 });
  const key = randomUUID();
  const input = checkout({ items: [{ ...checkout().items[0], quantity: 2 }], couponCode: 'HAJIPUR10', expectedTotalPaise: 220050 });
  const { order } = await orders.placeOrder({ user, key, input });
  const updatePrice = (price) => firestore.runTransaction(async (transaction) => {
    const row = await merchantWorkspace.loadProduct(PRIMARY_WORKSPACE, 'sample-shirt', transaction);
    await merchantWorkspace.writeStock(transaction, { ...row, product: { ...row.product, price } });
  });
  await updatePrice(1300);
  const draft = { revision: 0, lines: [{ quantity: 3 }], additions: [] };
  await assert.rejects(orders.editCustomerOrder(order.id, 'other-buyer', draft, true), { status: 404 });
  const quote = await orders.editCustomerOrder(order.id, user.uid, draft, true);
  assert.deepEqual(quote.order.items.map(({ quantity, price }) => [quantity, price]), [[2, 1200.25], [1, 1300]]);
  assert.equal(quote.order.total_amount, 3500.50);
  assert.equal(await stock(), 4);
  assert.equal((await orders.findCheckout(user.uid, key)).items.length, 1);
  await updatePrice(1400);
  await assert.rejects(orders.editCustomerOrder(order.id, user.uid, { ...draft, quoteKey: quote.quoteKey }),
    { status: 409, code: 'ORDER_QUOTE_CHANGED' });
  assert.equal(await stock(), 4);
  const updatedQuote = await orders.editCustomerOrder(order.id, user.uid, draft, true);
  const saved = await orders.editCustomerOrder(order.id, user.uid, { ...draft, quoteKey: updatedQuote.quoteKey });
  const retry = await orders.editCustomerOrder(order.id, user.uid, { ...draft, quoteKey: updatedQuote.quoteKey });
  assert.equal(saved.order.order_number, order.order_number);
  assert.equal(saved.order.receipt.issuedAt, order.receipt.issuedAt);
  assert.equal(saved.order.receipt.totalPaise, 360050);
  assert.equal(saved.order.order_revision, 1);
  assert.deepEqual(retry, saved);
  assert.equal(await stock(), 3);
  assert.equal((await orders.placeOrder({ user, key, input })).order.order_revision, 1);
  await assert.rejects(orders.updateStatus(order.id, 'Packed', PRIMARY_WORKSPACE, undefined, { expectedRevision: 0 }),
    { code: 'ORDER_CHANGED' });

  const reduce = { revision: 1, lines: [{ quantity: 1 }, { quantity: 0 }], additions: [] };
  const reductionQuote = await orders.editCustomerOrder(order.id, user.uid, reduce, true);
  assert.equal(reductionQuote.order.discount_amount, 0);
  const reduced = await orders.editCustomerOrder(order.id, user.uid, { ...reduce, quoteKey: reductionQuote.quoteKey });
  assert.deepEqual(reduced.order.items.map(({ quantity, price }) => [quantity, price]), [[1, 1200.25]]);
  assert.equal(await stock(), 5);
  await assert.rejects(orders.placeOrder({ user, key: randomUUID(), input: checkout({ couponCode: 'HAJIPUR10' }) }),
    { code: 'MATCHING_OPEN_ORDER', orderNumber: order.order_number });
  await assert.rejects(orders.cancelCustomerOrder(order.id, user.uid, 1), { code: 'ORDER_CHANGED' });
  const cancelled = await Promise.all([
    orders.cancelCustomerOrder(order.id, user.uid, 2),
    orders.cancelCustomerOrder(order.id, user.uid, 2),
  ]);
  assert.equal(cancelled[0].order_status, 'Cancelled');
  assert.equal(cancelled[0].order_number, order.order_number);
  assert.equal(cancelled[0].customer_change, 'cancelled');
  assert.equal(await stock(), 6);
  assert.equal(isVisibleOrder(cancelled[0]), true);
});

test('customer and merchant cancellation accept optional remarks and keep the first cancellation on retries', async () => {
  const { orders, stock } = setup();
  for (const actor of ['customer', 'merchant']) {
    for (const remark of [undefined, '   ', '  Item no longer needed.  ']) {
      const { order } = await orders.placeOrder({ user, key: randomUUID(), input: checkout() });
      const cancel = (note) => actor === 'customer' ?
        orders.cancelCustomerOrder(order.id, user.uid, 0, note) :
        orders.updateStatus(order.id, 'Cancelled', PRIMARY_WORKSPACE, undefined, { expectedRevision: 0, remark: note });
      await assert.rejects(cancel('a'.repeat(501)), { status: 400 });
      assert.equal(await stock(), 2);
      const beforeCancellation = Date.now();
      const cancelled = await cancel(remark);
      assert.equal(cancelled.cancelled_by, actor);
      assert.equal(cancelled.cancellation_remark, remark?.trim() || undefined);
      assert.equal(cancelled.order_status, 'Cancelled');
      const timestamp = Date.parse(cancelled.cancelled_at);
      assert.ok(timestamp >= beforeCancellation && timestamp <= Date.now());
      assert.deepEqual(await cancel('Changed remark on retry'), cancelled);
      assert.equal(await stock(), 3);
    }
  }
});

test('cancelled order visibility runs for three days from cancellation and supports older records', () => {
  const created_at = '2026-12-20T12:00:00.000Z';
  const cancelled_at = '2026-12-25T12:00:00.000Z';
  assert.equal(customerOrderExpiresAt({ order_status: 'Cancelled', created_at, cancelled_at }), Date.parse('2026-12-28T12:00:00.000Z'));
  assert.equal(customerOrderExpiresAt({ order_status: 'Cancelled', created_at }), Date.parse('2026-12-23T12:00:00.000Z'));
  assert.equal(customerOrderExpiresAt({ order_status: 'Cancelled' }), 0);
  for (const order_status of ['Order Placed', 'Packed', 'Delivered']) {
    assert.equal(customerOrderExpiresAt({ order_status, created_at }), undefined);
  }
});

test('guarded order editing keeps stock and shipment consistent when a merchant starts fulfillment', async () => {
  const { orders, stock } = setup();
  const input = checkout();
  const { order } = await orders.placeOrder({ user, key: randomUUID(), input });
  const draft = { revision: 0, lines: [{ quantity: 2 }], additions: [] };
  const quote = await orders.editCustomerOrder(order.id, user.uid, draft, true);
  const attempts = await Promise.allSettled([
    orders.updateStatus(order.id, 'Processing', PRIMARY_WORKSPACE, undefined, { expectedRevision: 0 }),
    orders.editCustomerOrder(order.id, user.uid, { ...draft, quoteKey: quote.quoteKey }),
  ]);
  assert.equal(attempts[0].status, 'fulfilled');
  assert.equal(attempts[1].reason.code, 'ORDER_LOCKED');
  await assert.rejects(orders.cancelCustomerOrder(order.id, user.uid, 0), { code: 'ORDER_LOCKED' });
  await orders.updateStatus(order.id, 'Order Placed', PRIMARY_WORKSPACE);
  await assert.rejects(orders.cancelCustomerOrder(order.id, user.uid, 2), { code: 'ORDER_LOCKED' });
  assert.equal(await stock(), 2);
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


const fixturePhoto = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/io0AAAAASUVORK5CYII=';

async function marketplaceFixture() {
  const firestore = firestoreFixture();
  let suspended = false;
  const requireActive = async (workspace) => {
    if (workspace === 'seller-a' && suspended) throw new HttpError(403, 'Suspended');
  };
  const merchantWorkspace = createMerchantWorkspace({ firestore, HttpError, starterProducts: [], requireActive });
  const service = createOrderService({
    firestore, merchantWorkspace, HttpError, marketplaceEnabled: true, sheetsEnabled: true,
    requireActive,
    async requireSuspended(id) {
      if (suspended && id === 'roster-a') return { workspace: 'seller-a' };
      throw new HttpError(404, 'Suspended workspace not found.');
    },
  });
  const fixtures = new Map();
  const express = {
    get() {}, delete() {},
    post(path, ...handlers) { fixtures.set(path, handlers.at(-1)); },
    patch(path, ...handlers) { fixtures.set(path, handlers.at(-1)); },
  };
  const noop = () => {};
  merchantWorkspace.mount(express, { productBody: noop, requireAuth: noop, requireAdmin: noop });
  const add = (workspace, body) => new Promise((resolve, reject) => fixtures.get('/api/merchant/products')({
    auth: { workspace }, body: JSON.parse(JSON.stringify({ name: 'Blue cotton', category: 'Ladies Wear', stockCount: 0, price: 320, publication: 'published', ...body })),
  }, { status() { return this; }, json: resolve }, reject));
  const edit = (workspace, id, body) => new Promise((resolve, reject) => fixtures.get('/api/merchant/products/:id')({
    auth: { workspace }, params: { id }, body: JSON.parse(JSON.stringify(body)),
  }, { json: resolve }, reject));
  const saveSettings = (workspace, body) => new Promise((resolve, reject) => fixtures.get('/api/merchant/settings')({
    auth: { workspace }, body,
  }, { json: resolve }, reject));
  await merchantWorkspace.settings.doc('seller-a').set({ storeName: 'Shop A', deliveryPincodes: ['844102'] });
  await merchantWorkspace.settings.doc('seller-b').set({ storeName: 'Shop B', deliveryPincodes: ['844102'] });
  const fabric = await add('seller-a', {
    inventory: { kind: 'fabric', minCutCm: 100, stepCm: 25, rolls: [
      { id: 'roll-one', label: 'Roll 1', color: 'Blue', availableCm: 200 },
      { id: 'roll-two', label: 'Roll 2', color: 'Blue', availableCm: 150 },
    ] },
  });
  const sharedPhoto = randomUUID();
  const shirt = await add('seller-b', {
    name: 'Shirt', inventory: { kind: 'variants', variants: [
      { id: 'm-blue', size: 'M', color: 'Blue', available: 1, photoIds: [sharedPhoto] },
      { id: 'l-blue', size: 'L', color: 'Blue', available: 2, photoIds: [sharedPhoto] },
    ] }, variantPhotoUploads: [{ id: sharedPhoto, dataUrl: fixturePhoto }],
  });
  const placeCut = (lengthCm, overrides = {}, buyer = user, key = randomUUID()) =>
    service.placeOrder({ user: buyer, key, input: checkout({
      sellerId: 'seller-a', expectedTotalPaise: 320 * lengthCm,
      items: [{ productId: fabric.product.id, quantity: 1, selectedColor: 'Blue', cutLengthCm: lengthCm }],
      ...overrides,
    }) });
  return { service, firestore, add, edit, saveSettings, merchantWorkspace, placeCut, fabric, shirt, suspend: () => { suspended = true; } };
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

test('checkout prices the exact variant and stores the amount independently of later catalogue edits', async () => {
  const { service, firestore, edit, merchantWorkspace, shirt } = await marketplaceFixture();
  const workspace = 'seller-b';
  const { id } = shirt.product;
  const findProduct = async () => (await merchantWorkspace.readProducts(workspace)).find((product) => product.id === id);
  const saveRows = (current, variants) => edit(workspace, id, {
    expectedRevision: current.stockRevision, inventory: { kind: 'variants', variants },
  });
  const [medium, large] = shirt.product.inventory.variants;
  const pricing = { originalPrice: 600, price: 450, discountPercent: 25 };
  await assert.rejects(saveRows(shirt.product, [medium, { ...large, pricing: { originalPrice: 300, price: 450 } }]),
    { status: 400 });
  await assert.rejects(saveRows(shirt.product, [medium, { ...large, pricing: { originalPrice: 600, price: 450.50 } }]),
    { status: 400 });
  const { product } = await saveRows(shirt.product, [medium, { ...large, pricing }]);
  const androidRows = product.inventory.variants.map(({ id, size, color, available }) => ({ id, size, color, available }));
  await saveRows(product, androidRows);
  const [listing] = await merchantWorkspace.publicProducts(workspace, 'Shop B');
  assert.deepEqual(listing.inventory.variants.map((item) => item.pricing), [undefined, pricing]);

  const items = [
    { productId: id, quantity: 1, selectedSize: 'M', selectedColor: 'Blue' },
    { productId: id, quantity: 2, selectedSize: 'L', selectedColor: 'Blue' },
  ];
  const place = (expectedTotalPaise) => service.placeOrder({
    user, key: randomUUID(), input: checkout({ sellerId: workspace, items, expectedTotalPaise }),
  });
  await assert.rejects(place(96000), { status: 409, message: 'The order total has changed. Review your cart and try again.' });
  assert.deepEqual((await findProduct()).inventory.variants.map(({ available }) => available), [1, 2]);

  const { order } = await place(122000);
  const sold = await findProduct();
  assert.deepEqual(sold.inventory.variants.map(({ available }) => available), [0, 0]);
  const { product: manuallyPriced } = await saveRows(sold,
    [sold.inventory.variants[0], { ...sold.inventory.variants[1], pricing: { ...pricing, price: 470 } }]);
  assert.deepEqual(manuallyPriced.inventory.variants[1].pricing, { originalPrice: 600, price: 470 });
  const reverted = await saveRows(manuallyPriced,
    [manuallyPriced.inventory.variants[0], { ...manuallyPriced.inventory.variants[1], pricing: null }]);
  assert.equal(reverted.product.inventory.variants[1].pricing, undefined);
  const saved = (await firestore.collection('orders').doc(order.id).get()).data();
  assert.deepEqual(Object.fromEntries(saved.items.map(({ selectedSize, price, unitPricePaise, lineTotalPaise }) =>
    [selectedSize, [price, unitPricePaise, lineTotalPaise]])), { M: [320, 32000, 32000], L: [450, 45000, 90000] });
});

test('fabric without a fixed increment accepts an exact cut and requires a real roll or remnant', async () => {
  const { add, merchantWorkspace, service } = await marketplaceFixture();
  const inventory = { kind: 'fabric', minCutCm: 100, rolls: [] };
  await assert.rejects(add('seller-a', { inventory }), {
    status: 400, message: 'Add at least one roll or remnant and enter its available length.',
  });
  const roll = { id: 'flexible', label: 'Suit fabric', color: '', availableCm: 0 };
  await assert.rejects(add('seller-a', { inventory: { ...inventory, rolls: [roll] } }), {
    status: 400, message: 'Enter the available length for roll 1.',
  });
  const { product } = await add('seller-a', { name: 'Cut to order', inventory: { ...inventory, rolls: [{ ...roll, availableCm: 300 }] } });
  assert.equal(product.inventory.stepCm, 1);
  const place = (cutLengthCm) => service.placeOrder({ user, key: randomUUID(), input: checkout({
    sellerId: 'seller-a', expectedTotalPaise: 320 * cutLengthCm,
    items: [{ productId: product.id, quantity: 1, cutLengthCm }],
  }) });
  await assert.rejects(place(99), { status: 409 });
  const { order } = await place(235);
  assert.equal(order.items[0].cutLengthCm, 235);
  assert.equal(order.total_amount, 752);
  const updated = (await merchantWorkspace.readProducts('seller-a')).find((saved) => saved.id === product.id);
  assert.equal(updated.inventory.rolls[0].availableCm, 65);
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

test('fabric can be adjusted before cutting and releases the exact uncut reservations', async () => {
  const { merchantWorkspace, placeCut, service, shirt, add } = await marketplaceFixture();
  const extra = await add('seller-a', { name: 'Cotton scarf', stockCount: 1 });
  const { order } = await placeCut(175);
  const draft = { revision: 0, lines: [{ quantity: 1, cutLengthCm: 125 }], additions: [] };
  const addShirt = { productId: shirt.product.id, quantity: 1, selectedSize: 'M', selectedColor: 'Blue' };
  await assert.rejects(service.editCustomerOrder(order.id, user.uid, { ...draft, additions: [addShirt] }, true), { status: 409 });
  const rows = async () => (await merchantWorkspace.readProducts('seller-a')).find((item) => item.inventory?.kind === 'fabric').inventory.rolls;
  assert.deepEqual((await rows()).map((roll) => roll.availableCm), [25, 150]);
  draft.additions.push({ productId: extra.product.id, quantity: 1, selectedSize: '', selectedColor: '' });
  const quote = await service.editCustomerOrder(order.id, user.uid, draft, true);
  const { order: adjusted } = await service.editCustomerOrder(order.id, user.uid, { ...draft, quoteKey: quote.quoteKey });
  assert.equal(adjusted.items.find((item) => item.cutLengthCm)?.rollLabel, 'Roll 2');
  assert.deepEqual((await rows()).map((roll) => roll.availableCm), [200, 25]);
  await service.cancelCustomerOrder(order.id, user.uid, 1);
  assert.deepEqual((await rows()).map((roll) => roll.availableCm), [200, 150]);
  assert.equal((await merchantWorkspace.readProducts('seller-a')).find((item) => item.id === extra.product.id).stockCount, 1);

  const { order: cutting } = await placeCut(175);
  await service.updateStatus(cutting.id, 'Start cutting', 'seller-a');
  await assert.rejects(service.cancelCustomerOrder(cutting.id, user.uid, 1), { code: 'ORDER_LOCKED' });
  await service.updateStatus(cutting.id, 'Confirm uncut', 'seller-a');
  await assert.rejects(service.editCustomerOrder(cutting.id, user.uid, { ...draft, revision: 2 }, true), { code: 'ORDER_LOCKED' });
});

test('a saved shop pin applies the inclusive 10 km radius before stock is reserved', async () => {
  const { merchantWorkspace, placeCut, saveSettings, suspend } = await marketplaceFixture();
  const shop = { latitude: 25.7, longitude: 85.25 };
  const pincode = '844102';
  const destination = (distanceKm) => ({
    latitude: shop.latitude + (distanceKm / 6371.0088) * (180 / Math.PI), longitude: shop.longitude,
  });
  const preview = (location, pin = pincode) => merchantWorkspace.previewDelivery('seller-a', { location, pincode: pin });
  assert.deepEqual(await preview(undefined), { mode: 'pincode', status: 'eligible' });
  assert.deepEqual(await preview(destination(2), '110001'), { mode: 'pincode', status: 'outside-pincode' });
  await assert.rejects(saveSettings('seller-a', { deliveryLocation: { ...shop, latitude: 91 } }), { status: 400 });
  assert.deepEqual((await saveSettings('seller-a', { deliveryLocation: shop })).settings,
    { storeName: 'Shop A', deliveryPincodes: [pincode], deliveryLocation: shop });
  assert.deepEqual(await merchantWorkspace.previewDelivery('seller-b', { pincode }), { mode: 'pincode', status: 'eligible' });

  const [listing] = await merchantWorkspace.publicProducts('seller-a', 'Fallback');
  assert.equal(listing.deliveryMode, 'radius');
  assert.equal(listing.deliveryLocation, undefined);
  assert.deepEqual(await preview(destination(9.99), '110001'), { mode: 'radius', status: 'eligible' });
  assert.deepEqual(await preview(destination(10)), { mode: 'radius', status: 'eligible' });
  assert.deepEqual(await preview(destination(10.01)), { mode: 'radius', status: 'outside-radius' });
  await assert.rejects(preview({ ...shop, longitude: '85.25' }), { status: 400 });
  await assert.rejects(placeCut(100), { code: 'DELIVERY_LOCATION_REQUIRED', status: 409 });
  await assert.rejects(placeCut(100, { deliveryLocation: destination(10.01) }), { code: 'OUTSIDE_DELIVERY_RADIUS', status: 409 });
  const stock = async () => (await merchantWorkspace.readProducts('seller-a'))[0].stockCount;
  assert.equal(await stock(), 350);
  const key = randomUUID();
  const input = { deliveryLocation: destination(10), address: { ...checkout().address, pincode: '110001' } };
  const { order } = await placeCut(100, input, user, key);
  assert.deepEqual(order.delivery_location, input.deliveryLocation);
  assert.equal(order.shipping_address.pincode, '110001');
  assert.equal(order.shipping_address.latitude, undefined);
  assert.equal((await placeCut(100, input, user, key)).created, false);
  assert.equal(await stock(), 250);
  suspend();
  await assert.rejects(preview(shop), { status: 403 });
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
  assert.deepEqual(product.colors, [{ name: 'Blue', hex: '#2563eb' }]);
});


test('published variants each require an assigned photo. Draft photos stay private', async () => {
  const { merchantWorkspace, add, edit } = await marketplaceFixture();
  const blue = randomUUID();
  const red = randomUUID();
  const inventory = { kind: 'variants', variants: [
    { id: 's-blue', size: 'S', color: 'Blue', available: 3, photoIds: [blue] },
    { id: 'l-blue', size: 'L', color: 'Blue', available: 2, photoIds: [blue] },
    { id: 'l-red', size: 'L', color: 'Red', available: 0, photoIds: [] },
  ] };
  const body = { name: 'Dress', inventory, variantPhotoUploads: [{ id: blue, dataUrl: fixturePhoto }] };
  await assert.rejects(add('seller-a', body), { status: 400, code: 'VARIANT_PHOTO_REQUIRED' });
  const { product } = await add('seller-a', { ...body, publication: 'draft', stockCount: 99, sizes: ['XXL'] });
  assert.equal(product.stockCount, 5);
  assert.deepEqual(product.sizes, ['S', 'L']);
  assert.match(product.variantPhotoUrls[blue], /^\/api\/merchant\//);
  await assert.rejects(merchantWorkspace.getVariantPhoto('seller-a', product.id, blue), { status: 404 });
  assert.equal((await merchantWorkspace.getVariantPhoto('seller-a', product.id, blue, false)).type, 'image/png');
  await assert.rejects(merchantWorkspace.getVariantPhoto('seller-b', product.id, blue, false), { status: 404 });

  inventory.variants[2].photoIds = [red];
  const { product: live } = await edit('seller-a', product.id, {
    inventory, expectedRevision: product.stockRevision, publication: 'published', variantPhotoUploads: [{ id: red, dataUrl: fixturePhoto }],
  });
  const listing = (await merchantWorkspace.publicProducts('seller-a', 'Fallback')).find((row) => row.sourceId === live.id);
  assert.deepEqual(listing.colors, [{ name: 'Blue', hex: '#2563eb' }, { name: 'Red', hex: '#c91b26' }]);
  assert.equal(listing.images[0], listing.variantPhotoUrls[blue]);
  assert.deepEqual(listing.inventory.variants.slice(0, 2).map((row) => row.photoIds[0]), [blue, blue]);
  assert.notEqual(listing.variantPhotoUrls[blue], listing.variantPhotoUrls[red]);
  assert.equal((await merchantWorkspace.getVariantPhoto('seller-a', product.id, red)).type, 'image/png');
});

test('custom colour samples persist on variant and whole-piece listings and survive older edits', async () => {
  const { merchantWorkspace, add, edit } = await marketplaceFixture();
  const swatchImage = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAgX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCQASe//9k=";
  const color = { name: 'Juniper Haze', hex: '#22685b', swatchImage };
  const photo = randomUUID();
  const { product: variant } = await add('seller-a', {
    name: 'Juniper Garment', colors: [color],
    inventory: { kind: 'variants', variants: [
      { id: 'm-juniper', size: 'M', color: color.name, available: 3, photoIds: [photo] },
      { id: 'l-juniper', size: 'L', color: color.name, available: 2, photoIds: [photo] },
    ] },
    variantPhotoUploads: [{ id: photo, dataUrl: fixturePhoto }],
  });
  const { product: piece } = await add('seller-a', { name: 'Juniper Shawl', stockCount: 2, colors: [color] });
  const olderColor = { name: color.name, hex: color.hex };
  await edit('seller-a', variant.id, {
    expectedRevision: variant.stockRevision, inventory: variant.inventory, colors: [olderColor],
  });
  await edit('seller-a', piece.id, { expectedRevision: piece.stockRevision, colors: [olderColor] });

  const listings = await merchantWorkspace.publicProducts('seller-a', 'Fallback');
  const garment = listings.find((listing) => listing.sourceId === variant.id);
  const shawl = listings.find((listing) => listing.sourceId === piece.id);
  assert.deepEqual(garment.colors, [color]);
  assert.deepEqual(garment.inventory.variants.map((row) => row.color), [color.name, color.name]);
  assert.deepEqual(shawl.colors, [color]);

  await assert.rejects(add('seller-a', {
    name: 'Invalid sample', colors: [{ ...color, swatchImage: 'https://example.test/sample.jpg' }],
  }), { status: 400, message: 'Upload a valid colour sample image with a colour name.' });
});

test('variant photos can be reused across colours of the same product and follow the ordered variant', async () => {
  const { service, add, edit, merchantWorkspace, shirt } = await marketplaceFixture();
  const original = shirt.product.inventory.variants[0].photoIds[0];
  const rows = shirt.product.inventory.variants.map(({ photoIds, ...row }) => row);
  rows.push({ id: 's-black', size: 'S', color: 'Black', available: 5, photoIds: [randomUUID()] });
  const changes = { inventory: { kind: 'variants', variants: rows }, expectedRevision: shirt.product.stockRevision };
  await assert.rejects(edit('seller-b', shirt.product.id, changes), { status: 400, code: 'INVALID_VARIANT_PHOTOS' });
  rows[2].photoIds = [original];
  const { product } = await edit('seller-b', shirt.product.id, changes);
  assert.deepEqual(product.inventory.variants[0].photoIds, [original]);
  assert.deepEqual(product.inventory.variants[2], { ...rows[2], photoIds: [original] });
  assert.equal(Object.keys(product.variantPhotoUrls).length, 1);

  const different = await add('seller-b', { name: 'Second listing' });
  await assert.rejects(merchantWorkspace.getVariantPhoto('seller-b', different.product.id, original, false), { status: 404 });
  await assert.rejects(edit('seller-b', different.product.id, {
    expectedRevision: different.product.stockRevision, inventory: { kind: 'variants', variants: [rows[2]] },
  }), { status: 400, code: 'INVALID_VARIANT_PHOTOS' });
  const order = await service.placeOrder({ user, key: randomUUID(), input: checkout({
    sellerId: 'seller-b', expectedTotalPaise: 32000,
    items: [{ productId: product.id, quantity: 1, selectedSize: 'S', selectedColor: 'Black' }],
  }) });
  assert.match(order.order.items[0].image, new RegExp('/variant-photos/' + original + '$'));
  const replacement = randomUUID();
  const current = (await merchantWorkspace.readProducts('seller-b')).find((row) => row.id === product.id);
  const { product: updated } = await edit('seller-b', product.id, { expectedRevision: current.stockRevision,
    inventory: { kind: 'variants', variants: current.inventory.variants.map((row) =>
      row.id === 's-black' ? { ...row, photoIds: [replacement] } : row) },
    variantPhotoUploads: [{ id: replacement, dataUrl: fixturePhoto }],
  });
  assert.equal((await merchantWorkspace.getVariantPhoto('seller-b', product.id, original)).type, 'image/png');
  assert.equal((await merchantWorkspace.getVariantPhoto('seller-b', product.id, replacement)).type, 'image/png');
  await edit('seller-b', product.id, { expectedRevision: updated.stockRevision,
    inventory: { kind: 'variants', variants: updated.inventory.variants.map((row) => ({ ...row, photoIds: [replacement] })) },
  });
  await assert.rejects(merchantWorkspace.getVariantPhoto('seller-b', product.id, original, false), { status: 404 });
});
