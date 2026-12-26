import { createHash } from 'node:crypto';
import { isPublished, isWorkspaceId, PRIMARY_WORKSPACE, workspaceOfRecord } from './merchantWorkspace.js';
import { releaseLine, reserveLine } from './stock.js';
import { checkDelivery, deliveryErrors, readDeliveryLocation } from './delivery.js';

export const COD = 'Cash on Delivery (Pay when delivered)';
const hash = (value) => createHash('sha256').update(value).digest('hex');
const keyPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const identifier = /^[A-Za-z0-9_-]{1,120}$/;
const shipStages = new Set(['Shipped', 'Out for Delivery', 'Delivered']);
const cutActions = new Set(['Start cutting', 'Confirm cut', 'Confirm uncut']);
const fulfillmentStages = new Set(['Processing', 'Packed', ...shipStages]);
const optionKey = (item) => JSON.stringify([item.productId, item.selectedSize, item.selectedColor]);
export const isVisibleOrder = (order) => Boolean(order && !order.voided_at);
const cancelledOrderVisibilityMs = 3 * 24 * 60 * 60 * 1000;
export function customerOrderExpiresAt(order) {
  if (order.order_status !== 'Cancelled') return undefined;
  // Older cancellations did not record their own timestamp.
  const timestamp = Date.parse(order.cancelled_at ?? order.created_at);
  return Number.isFinite(timestamp) ? timestamp + cancelledOrderVisibilityMs : 0;
}

export const orderRevision = (order) => order.order_revision ?? 0;
export const customerCanChangeOrder = (order) => isVisibleOrder(order) &&
  order.stock_state === 'reserved' && order.payment_status === 'Cash on Delivery' &&
  ['Order Placed', 'Pending'].includes(order.order_status) && !order.customer_changes_locked &&
  (!order.cut_state || order.cut_state === 'reserved') && Boolean(order.receipt) &&
  Array.isArray(order.items) && order.items.length > 0;
export const canVoidUnfulfilledOrder = (order) => isVisibleOrder(order) &&
  order.payment_status === 'Cash on Delivery' && order.stock_state === 'reserved' &&
  order.order_status !== 'Cancelled' && !shipStages.has(order.order_status) &&
  order.cut_state !== 'cutting' && order.cut_state !== 'cut';

export function createOrderService({ firestore, merchantWorkspace, HttpError, sheetsEnabled, marketplaceEnabled = false, requireActive = async () => {}, requireSuspended }) {
  const orders = firestore.collection('orders');
  const checkoutMatches = firestore.collection('checkout_matches');

  function text(value, limit, label) {
    if (typeof value !== 'string' || value.trim().length > limit) throw new HttpError(400, 'Invalid ' + label + '.');
    return value.trim();
  }

  function cancellationDetails(actor, remark) {
    if (remark !== undefined && (typeof remark !== 'string' || remark.length > 500)) {
      throw new HttpError(400, 'Enter a cancellation remark of up to 500 characters.');
    }
    const note = remark?.trim();
    return { cancelled_by: actor, ...(note ? { cancellation_remark: note } : {}) };
  }

  function checkoutDetails(input, user) {
    if (!input || !Array.isArray(input.items) || !input.items.length || input.items.length > 40 || !input.address) {
      throw new HttpError(400, 'Add items and a delivery address before placing the order.');
    }
    if (!['Cash on Delivery', COD].includes(input.paymentMethod)) {
      throw new HttpError(400, 'Cash on delivery is the available payment method.');
    }
    const street = text(input.address.street, 240, 'street address');
    const digits = text(input.address.pincode, 6, 'pincode');
    const phone = text(input.customerPhone, 24, 'phone number').replace(/[\s()-]/g, '');
    const name = text(input.customerName || user.displayName || 'Customer', 120, 'customer name');
    if (!street || !name || !/^\d{6}$/.test(digits) || !/^(?:\+91)?[6-9]\d{9}$/.test(phone)) {
      throw new HttpError(400, 'Enter a name, delivery address, six-digit pincode and valid Indian mobile number.');
    }
    if (!Number.isSafeInteger(input.expectedTotalPaise) || input.expectedTotalPaise < 0) {
      throw new HttpError(400, 'Refresh the cart and review the order total.');
    }

    const seller = input.sellerId ?? PRIMARY_WORKSPACE;
    if (!isWorkspaceId(seller)) throw new HttpError(400, 'Choose a valid seller.');
    const items = normalizeOrderItems(input.items);
    const address = {
      street, landmark: text(input.address.landmark ?? '', 160, 'landmark'),
      city: text(input.address.city, 100, 'city'), state: text(input.address.state, 100, 'state'), pincode: digits,
    };
    if (!address.city || !address.state) throw new HttpError(400, 'Enter a delivery city and state.');
    const deliveryLocation = readDeliveryLocation(input.deliveryLocation);
    if (input.deliveryLocation !== undefined && !deliveryLocation) throw new HttpError(400, 'Enter a valid delivery pin.');
    return { name, phone, address, items, couponCode: text(input.couponCode ?? '', 48, 'coupon').toUpperCase(),
      expectedTotalPaise: input.expectedTotalPaise, ...(seller === PRIMARY_WORKSPACE ? {} : { seller }),
      ...(deliveryLocation ? { deliveryLocation } : {}) };
  }

  function normalizeOrderItems(items) {
    if (!Array.isArray(items) || items.length > 40) throw new HttpError(400, 'Choose up to 40 order lines.');
    const lines = new Map();
    const measured = [];
    for (const item of items) {
      if (typeof item?.productId !== 'string' || !identifier.test(item.productId) ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        throw new HttpError(400, 'The cart contains an invalid product or quantity.');
      }
      const { productId } = item;
      const selectedSize = text(item.selectedSize ?? '', 60, 'size');
      const selectedColor = text(item.selectedColor ?? '', 60, 'colour');
      if (item.cutLengthCm !== undefined) {
        if (!Number.isSafeInteger(item.cutLengthCm) || item.cutLengthCm < 1 || item.cutLengthCm > 100000 || item.quantity !== 1) {
          throw new HttpError(400, 'Enter a valid length for each cut.');
        }
        measured.push({ productId, selectedSize, selectedColor, quantity: 1, cutLengthCm: item.cutLengthCm });
        continue;
      }
      const variant = optionKey({ productId, selectedSize, selectedColor });
      const quantity = item.quantity + (lines.get(variant)?.quantity ?? 0);
      if (quantity > 20) throw new HttpError(400, 'Order up to 20 units of each product variant.');
      lines.set(variant, { productId, selectedSize, selectedColor, quantity });
    }
    return [...lines.keys()].sort().map((variant) => lines.get(variant)).concat(measured);
  }

  function checkRevision(order, revision) {
    if (!Number.isSafeInteger(revision) || revision < 0) throw new HttpError(400, 'An order revision is required.');
    if (orderRevision(order) !== revision) throw new HttpError(409, 'This order changed. Refresh it before trying again.', 'ORDER_CHANGED');
  }

  const conflict = (message) => { throw new HttpError(409, message); };
  const matchRefFor = (uid, fingerprint) => checkoutMatches.doc(hash(JSON.stringify([uid, fingerprint])));

  function pricedItem(workspace, product, item) {
    const allocation = reserveLine(product, item, conflict);
    const image = merchantWorkspace.orderImage(workspace, product, allocation.stockRowId);
    return { ...item, ...allocation, productName: product.name,
      price: allocation.lineTotalPaise / (item.quantity * 100), image: image?.length <= 1000 ? image : '' };
  }

  function orderTotals(items, workspace, couponCode) {
    const subtotalPaise = items.reduce((sum, item) => sum + item.lineTotalPaise, 0);
    const discountPaise = workspace === PRIMARY_WORKSPACE && couponCode === 'HAJIPUR10' && subtotalPaise >= 200000 ? 20000 : 0;
    const totalPaise = subtotalPaise - discountPaise;
    if (!Number.isSafeInteger(totalPaise) || totalPaise < 0 || totalPaise > 1000000000) {
      throw new HttpError(400, 'The order total exceeds the checkout limit.');
    }
    return { subtotalPaise, discountPaise, totalPaise };
  }

  async function loadOrderStock(workspace, transaction, released, added = []) {
    const releasedProducts = new Set(released.map((item) => item.productId));
    const stock = new Map();
    const ids = [...new Set([...releasedProducts, ...added.map((item) => item.productId)])].sort();
    for (const id of ids) {
      try {
        const row = await merchantWorkspace.loadProduct(workspace, id, transaction, { includeArchived: releasedProducts.has(id) });
        stock.set(id, { ...row, product: structuredClone(row.product) });
      } catch (error) {
        if (error instanceof HttpError && error.status === 404) conflict('An item is no longer available from this shop.');
        throw error;
      }
    }
    for (const item of released) releaseLine(stock.get(item.productId).product, item, conflict);
    return stock;
  }

  function checkoutRef(uid, key) {
    if (typeof key !== 'string' || !keyPattern.test(key)) throw new HttpError(400, 'A valid order request ID is required.');
    return orders.doc('checkout-' + hash(JSON.stringify([uid, key.toLowerCase()])));
  }

  async function findCheckout(uid, key) {
    const ref = checkoutRef(uid, key);
    const row = (await ref.get()).data();
    if (!isVisibleOrder(row) || row.firebase_uid !== uid) throw new HttpError(404, 'Order not found.');
    return { ...row, id: ref.id };
  }

  async function findMatchingOpenOrder(transaction, matchRef, uid, fingerprint) {
    const matches = (row) => isVisibleOrder(row) && row.firebase_uid === uid &&
      (row.edited_checkout_fingerprint ?? row.checkout_fingerprint) === fingerprint &&
      !['Cancelled', 'Delivered'].includes(row.order_status);
    const recent = (await transaction.get(matchRef)).data();
    if (recent?.order_id) {
      const order = (await transaction.get(orders.doc(recent.order_id))).data();
      if (matches(order)) return order;
    }

    // Orders placed before the matching record was introduced still count.
    const existing = await orders.where('firebase_uid', '==', uid).get();
    const candidates = existing.docs.filter((doc) => matches(doc.data()))
      .sort((a, b) => String(b.data().created_at).localeCompare(String(a.data().created_at)));
    for (const doc of candidates) {
      const order = (await transaction.get(orders.doc(doc.id))).data();
      if (matches(order)) return order;
    }
    return null;
  }

  async function placeOrder({ user, key, input }) {
    const ref = checkoutRef(user.uid, key);
    const details = checkoutDetails(input, user);
    const requestHash = hash(JSON.stringify(details));
    const matchRef = matchRefFor(user.uid, requestHash);
    const workspace = details.seller ?? PRIMARY_WORKSPACE;
    const commit = () => firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists) {
        const record = existing.data();
        if (record.firebase_uid !== user.uid || record.checkout_fingerprint !== requestHash) {
          throw new HttpError(409, 'This checkout request has already been placed.', 'CHECKOUT_ALREADY_PLACED');
        }
        if (!isVisibleOrder(record)) throw new HttpError(409, 'This order was voided. Start a new checkout to place an order.', 'CHECKOUT_VOIDED');
        return { order: { ...record, id: ref.id }, created: false };
      }

      if (workspace !== PRIMARY_WORKSPACE && !marketplaceEnabled) conflict('This seller is unavailable for checkout.');
      const guard = await requireActive(workspace, transaction);
      const matchingOrder = await findMatchingOpenOrder(transaction, matchRef, user.uid, requestHash);
      if (matchingOrder && input.repeatOf !== matchingOrder.order_number) {
        const error = new HttpError(409, 'You already have an open order with these same details.', 'MATCHING_OPEN_ORDER');
        error.orderNumber = matchingOrder.order_number;
        throw error;
      }
      const reservations = new Map();
      for (const productId of [...new Set(details.items.map((item) => item.productId))]) {
        try {
          const row = await merchantWorkspace.loadProduct(workspace, productId, transaction);
          if (!isPublished(workspace, row.product)) conflict('An item is no longer published. Review your cart.');
          reservations.set(productId, { ...row, product: structuredClone(row.product) });
        } catch (error) {
          if (error instanceof HttpError && error.status === 404) {
            throw new HttpError(409, 'An item in your cart is no longer available. Review your cart.');
          }
          throw error;
        }
      }
      const settings = (await transaction.get(merchantWorkspace.settings.doc(workspace))).data();
      const delivery = checkDelivery(settings, workspace === PRIMARY_WORKSPACE, {
        location: details.deliveryLocation, pincode: details.address.pincode,
      });
      if (delivery.status !== 'eligible') throw new HttpError(409, ...(deliveryErrors[delivery.status] ?? deliveryErrors.unavailable));
      const items = details.items.map((item) => pricedItem(workspace, reservations.get(item.productId).product, item));
      const { subtotalPaise, discountPaise, totalPaise } = orderTotals(items, workspace, details.couponCode);
      if (totalPaise !== details.expectedTotalPaise) throw new HttpError(409, 'The order total has changed. Review your cart and try again.');

      const now = new Date();
      const storeYear = new Intl.DateTimeFormat('en-IN', { year: 'numeric', timeZone: 'Asia/Kolkata' }).format(now);
      const orderNumber = 'RV-' + storeYear + '-' + ref.id.slice(9, 25).toUpperCase();
      const createdAt = now.toISOString();
      const order = {
        workspace_id: workspace,
        ...(items.some((item) => item.cutLengthCm !== undefined) ? { cut_state: 'reserved' } : {}),
        firebase_uid: user.uid,
        checkout_fingerprint: requestHash,
        checkout_coupon_code: details.couponCode,
        stock_state: 'reserved',
        customer_name: details.name,
        customer_phone: details.phone,
        customer_email: user.email,
        email_normalized: user.email.trim().toLowerCase(),
        order_number: orderNumber,
        shipping_address: details.address,
        ...(delivery.mode === 'radius' ? { delivery_location: details.deliveryLocation } : {}),
        items,
        total_amount: totalPaise / 100,
        discount_amount: discountPaise / 100,
        payment_method: COD,
        payment_status: 'Cash on Delivery',
        order_status: 'Order Placed',
        delivery_date: workspace === PRIMARY_WORKSPACE ? 'In 2-3 business days across Hajipur / Vaishali' : 'Delivery arranged by the seller',
        created_at: createdAt,
        receipt: {
          number: orderNumber, issuedAt: createdAt,
          storeName: settings?.storeName || (workspace === PRIMARY_WORKSPACE ? 'Rupesh Vastralaya' : 'Merchant shop'),
          storeAddress: [settings?.address, settings?.city, settings?.state, settings?.pincode].filter(Boolean).join(', '),
          subtotalPaise, discountPaise, totalPaise, currency: 'INR',
        },
        sheets_status: sheetsEnabled && workspace === PRIMARY_WORKSPACE ? 'pending' : 'disabled',
      };
      await guard?.();
      for (const entry of reservations.values()) {
        await merchantWorkspace.writeStock(transaction, entry);
      }
      await transaction.set(ref, order);
      await transaction.set(matchRef, { order_id: ref.id });
      return { order: { ...order, id: ref.id }, created: true };
    });
    try {
      return await commit();
    } catch (error) {
      // A concurrent MongoDB upsert can lose the insert race before it can read the winning record.
      if (error?.code !== 11000) throw error;
      return commit();
    }
  }

  async function ownedOrder(ref, transaction, uid) {
    const order = (await transaction.get(ref)).data();
    if (!isVisibleOrder(order) || order.firebase_uid !== uid) throw new HttpError(404, 'Order not found.');
    return order;
  }

  function checkCustomerChange(order, revision) {
    if (!customerCanChangeOrder(order)) {
      throw new HttpError(409, 'This order can no longer be changed online. Contact the store for help.', 'ORDER_LOCKED');
    }
    checkRevision(order, revision);
  }

  function changedLines(order, input) {
    if (!Array.isArray(input.lines) || input.lines.length !== order.items.length ||
      !Array.isArray(input.additions) || input.additions.length > 40) {
      throw new HttpError(400, 'Review the quantities and items for this order.');
    }
    const kept = [];
    const released = [];
    const added = [...input.additions];
    order.items.forEach((item, index) => {
      const { quantity, cutLengthCm } = input.lines[index] ?? {};
      const measured = item.cutLengthCm !== undefined;
      if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > (measured ? 1 : 20) ||
        (!measured && cutLengthCm !== undefined)) {
        throw new HttpError(400, 'Enter a valid quantity for each item.');
      }
      if (quantity === 0) {
        released.push(item);
        return;
      }
      const selection = { productId: item.productId, selectedSize: item.selectedSize, selectedColor: item.selectedColor };
      if (measured && cutLengthCm !== undefined && cutLengthCm !== item.cutLengthCm) {
        released.push(item);
        added.push({ ...selection, quantity: 1, cutLengthCm });
        return;
      }
      if (quantity < item.quantity) {
        released.push({ ...item, quantity: item.quantity - quantity });
        kept.push({ ...item, quantity, lineTotalPaise: Math.round(item.price * 100) * quantity });
      } else {
        kept.push(item);
        if (quantity > item.quantity) added.push({ ...selection, quantity: quantity - item.quantity });
      }
    });
    if (!added.length && !released.length) throw new HttpError(400, 'Make a change before reviewing the order.');
    const additions = normalizeOrderItems(added);
    if (!kept.length && !additions.length) throw new HttpError(400, 'Use Cancel Order to remove all items.');
    // Validate the combined quantity cap even when current and original prices differ.
    normalizeOrderItems([...kept, ...additions]);
    return { kept, released, additions };
  }

  function combineOrderItems(items) {
    const byPrice = new Map();
    const combined = [];
    for (const line of items) {
      if (line.cutLengthCm !== undefined) {
        combined.push(line);
        continue;
      }
      const key = JSON.stringify([optionKey(line), line.stockRowId, line.price]);
      const existing = byPrice.get(key);
      if (existing) {
        existing.quantity += line.quantity;
        existing.lineTotalPaise += line.lineTotalPaise;
      } else {
        const copy = { ...line };
        byPrice.set(key, copy);
        combined.push(copy);
      }
    }
    return combined;
  }

  async function editCustomerOrder(id, uid, input, preview = false) {
    const ref = orders.doc(id);
    const commit = () => firestore.runTransaction(async (transaction) => {
      const order = await ownedOrder(ref, transaction, uid);
      if (!preview && typeof input?.quoteKey === 'string' && order.last_customer_edit_quote === input.quoteKey &&
        orderRevision(order) === input.revision + 1) return { order: { ...order, id } };
      checkCustomerChange(order, input?.revision);
      const workspace = workspaceOfRecord(order);
      const guard = await requireActive(workspace, transaction);
      const { kept, released, additions } = changedLines(order, input);
      const stock = await loadOrderStock(workspace, transaction, released, additions);
      const newItems = additions.map((item) => {
        const { product, archived } = stock.get(item.productId);
        if (archived || !isPublished(workspace, product)) conflict('An item is no longer available from this shop.');
        return pricedItem(workspace, product, item);
      });
      const items = combineOrderItems([...kept, ...newItems]);
      const coupon = order.checkout_coupon_code ?? (order.receipt.discountPaise === 20000 ? 'HAJIPUR10' : '');
      const totals = orderTotals(items, workspace, coupon);
      const quoteKey = hash(JSON.stringify([id, input.revision, items, totals]));
      const receipt = { ...order.receipt, ...totals };
      const next = { ...order, items, receipt, total_amount: totals.totalPaise / 100,
        discount_amount: totals.discountPaise / 100, cut_state: items.some((item) => item.cutLengthCm !== undefined) ? 'reserved' : null };
      if (preview) return { order: { ...next, id }, quoteKey };
      if (input.quoteKey !== quoteKey) throw new HttpError(409, 'Stock or prices changed. Review the latest total.', 'ORDER_QUOTE_CHANGED');

      const details = checkoutDetails({
        items, address: order.shipping_address, customerName: order.customer_name, customerPhone: order.customer_phone,
        sellerId: workspace, paymentMethod: order.payment_method, couponCode: coupon,
        expectedTotalPaise: totals.totalPaise, deliveryLocation: order.delivery_location,
      }, {});
      const fingerprint = hash(JSON.stringify(details));
      const match = matchRefFor(uid, fingerprint);
      await transaction.get(match);
      Object.assign(next, {
        edited_checkout_fingerprint: fingerprint,
        checkout_coupon_code: coupon,
        order_revision: orderRevision(order) + 1,
        last_customer_edit_quote: quoteKey,
        customer_change: 'edited',
      });
      await guard?.();
      for (const row of stock.values()) await merchantWorkspace.writeStock(transaction, row);
      await transaction.set(ref, next);
      await transaction.set(match, { order_id: id });
      return { order: { ...next, id } };
    });
    try {
      return await commit();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      return commit();
    }
  }

  async function cancelCustomerOrder(id, uid, revision, remark) {
    const ref = orders.doc(id);
    return firestore.runTransaction(async (transaction) => {
      const order = await ownedOrder(ref, transaction, uid);
      if (order.order_status === 'Cancelled') return { ...order, id };
      checkCustomerChange(order, revision);
      const cancellation = cancellationDetails('customer', remark);
      const stock = await loadOrderStock(workspaceOfRecord(order), transaction, order.items);
      const next = { ...order, order_status: 'Cancelled', cancelled_at: new Date().toISOString(),
        stock_state: 'released', cut_state: null,
        order_revision: orderRevision(order) + 1, customer_change: 'cancelled', ...cancellation };
      for (const row of stock.values()) await merchantWorkspace.writeStock(transaction, row);
      await transaction.set(ref, next);
      return { ...next, id };
    });
  }

  async function updateStatus(id, status, workspace, takeover, { correction, expectedRevision, remark, merchant } = {}) {
    const ref = orders.doc(id);
    return firestore.runTransaction(async (transaction) => {
      const suspended = takeover ? await requireSuspended(takeover.merchantId, transaction) : null;
      const snapshot = await transaction.get(ref);
      const order = snapshot.data();
      const allowed = suspended?.workspaces ?? merchant?.workspaces ?? [suspended?.workspace ?? workspace];
      const orderWorkspace = order && workspaceOfRecord(order);
      if (!order || !allowed.includes(orderWorkspace)) throw new HttpError(404, 'Order not found.');
      const guard = suspended ? suspended.commit : await requireActive(orderWorkspace, transaction, merchant);
      if (correction && (order.firebase_uid !== correction.uid || order.order_number !== correction.orderNumber)) {
        throw new HttpError(409, 'The order no longer matches the reviewed customer and order number.');
      }
      if (!isVisibleOrder(order)) {
        if (correction) return { ...order, id: ref.id };
        throw new HttpError(404, 'Order not found.');
      }
      if (correction && !canVoidUnfulfilledOrder(order)) {
        throw new HttpError(409, 'Only unpaid, undispatched orders with uncut stock can be voided here.');
      }
      const merchantCancellation = status === 'Cancelled' && !correction && !takeover;
      if (merchantCancellation && order.order_status === 'Cancelled') return { ...order, id: ref.id };
      if (expectedRevision !== undefined) checkRevision(order, expectedRevision);
      const previousStatus = order.order_status;
      if (takeover && ['Cancelled', 'Delivered'].includes(order.order_status)) {
        throw new HttpError(409, 'Only open orders are available for Admin takeover.');
      }
      const cutAction = cutActions.has(status);
      if (!cutAction && order.order_status === status) return { ...order, id: ref.id };
      if (merchantCancellation) Object.assign(order, cancellationDetails('merchant', remark));
      if (cutAction) {
        const transitions = {
          'Start cutting': ['reserved', 'cutting'],
          'Confirm cut': ['cutting', 'cut'],
          'Confirm uncut': ['cutting', 'reserved'],
        };
        const [from, to] = transitions[status];
        if (order.cut_state !== from || order.stock_state === 'released' || shipStages.has(order.order_status)) {
          throw new HttpError(409, 'That cutting action is unavailable for this order.');
        }
        order.cut_state = to;
      } else if (order.cut_state && order.cut_state !== 'cut' && (status === 'Packed' || shipStages.has(status))) {
        throw new HttpError(409, 'Confirm the fabric cuts before packing or dispatching.');
      }
      if (order.stock_state === 'released') throw new HttpError(409, 'A cancelled order cannot be reopened.');
      if (!cutAction && order.stock_state === 'reserved' && (order.order_status === 'Delivered' || (shipStages.has(order.order_status) && !shipStages.has(status)))) {
        throw new HttpError(409, 'A dispatched order cannot return to an earlier stage.');
      }
      let stock = new Map();
      if (status === 'Cancelled' && order.stock_state === 'reserved') {
        if (order.cut_state === 'cutting') throw new HttpError(409, 'Verify whether the fabric was cut before cancelling.');
        const restore = order.items.filter((item) => item.cutLengthCm === undefined || order.cut_state !== 'cut');
        stock = await loadOrderStock(orderWorkspace, transaction, restore);
        order.stock_state = 'released';
      }
      if (!cutAction) order.order_status = status;
      if (status === 'Cancelled') order.cancelled_at = new Date().toISOString();
      if (cutAction || fulfillmentStages.has(previousStatus) || fulfillmentStages.has(status)) {
        order.customer_changes_locked = true;
      }
      order.order_revision = orderRevision(order) + 1;
      if (correction) {
        order.voided_at = new Date().toISOString();
        order.voided_previous_status = previousStatus;
        order.void_reason = correction.reason;
      }
      await guard?.();
      for (const row of stock.values()) await merchantWorkspace.writeStock(transaction, row);
      if (takeover) {
        await transaction.set(firestore.collection('order_admin_actions').doc(takeover.actionId), {
          order_id: id, workspace_id: orderWorkspace, status, reason: takeover.reason,
          admin_uid: takeover.uid, created_at: new Date().toISOString(),
        });
      }
      await transaction.set(ref, order);
      return { ...order, id: ref.id };
    });
  }

  function voidUnfulfilledOrder(id, workspace, { uid, orderNumber, reason }) {
    if (typeof reason !== 'string' || reason.trim().length < 5 || reason.length > 500) {
      throw new HttpError(400, 'Enter a reason for voiding this order.');
    }
    return updateStatus(id, 'Cancelled', workspace, undefined, { correction: { uid, orderNumber, reason: reason.trim() } });
  }

  return { findCheckout, placeOrder, editCustomerOrder, cancelCustomerOrder, updateStatus, voidUnfulfilledOrder };
}
