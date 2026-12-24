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
export const isVisibleOrder = (order) => Boolean(order && !order.voided_at);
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
    const lines = new Map();
    const measured = [];
    for (const item of input.items) {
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
      const variant = JSON.stringify([productId, selectedSize, selectedColor]);
      const quantity = item.quantity + (lines.get(variant)?.quantity ?? 0);
      if (quantity > 20) throw new HttpError(400, 'Order up to 20 units of each product variant.');
      lines.set(variant, { productId, selectedSize, selectedColor, quantity });
    }
    const items = [...lines.keys()].sort().map((variant) => lines.get(variant)).concat(measured);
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
      row.checkout_fingerprint === fingerprint && !['Cancelled', 'Delivered'].includes(row.order_status);
    const recent = (await transaction.get(matchRef)).data();
    if (recent?.order_id) {
      const order = (await transaction.get(orders.doc(recent.order_id))).data();
      if (matches(order)) return order;
    }

    // Orders placed before the matching record was introduced still count.
    const existing = await orders.where('checkout_fingerprint', '==', fingerprint).get();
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
    const matchRef = checkoutMatches.doc(hash(JSON.stringify([user.uid, requestHash])));
    const workspace = details.seller ?? PRIMARY_WORKSPACE;
    const conflict = (message) => { throw new HttpError(409, message); };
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
      let subtotalPaise = 0;
      const items = details.items.map((item) => {
        const { product } = reservations.get(item.productId);
        const allocation = reserveLine(product, item, conflict);
        subtotalPaise += allocation.lineTotalPaise;
        const image = merchantWorkspace.orderImage(workspace, product, allocation.stockRowId);
        return { ...item, ...allocation, productName: product.name,
          price: allocation.lineTotalPaise / (item.quantity * 100), image: image?.length <= 1000 ? image : '' };
      });
      const discountPaise = workspace === PRIMARY_WORKSPACE && details.couponCode === 'HAJIPUR10' && subtotalPaise >= 200000 ? 20000 : 0;
      const totalPaise = subtotalPaise - discountPaise;
      if (totalPaise > 1000000000) throw new HttpError(400, 'The order total exceeds the checkout limit.');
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

  async function updateStatus(id, status, workspace, takeover, correction) {
    const ref = orders.doc(id);
    return firestore.runTransaction(async (transaction) => {
      const suspended = takeover ? await requireSuspended(takeover.merchantId, transaction) : null;
      if (suspended) workspace = suspended.workspace;
      const guard = suspended ? suspended.commit : await requireActive(workspace, transaction);
      const snapshot = await transaction.get(ref);
      const order = snapshot.data();
      if (!order || workspaceOfRecord(order) !== workspace) throw new HttpError(404, 'Order not found.');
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
      const previousStatus = order.order_status;
      if (takeover && ['Cancelled', 'Delivered'].includes(order.order_status)) {
        throw new HttpError(409, 'Only open orders are available for Admin takeover.');
      }
      const cutAction = cutActions.has(status);
      if (!cutAction && order.order_status === status) return { ...order, id: ref.id };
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
      const stock = new Map();
      if (status === 'Cancelled' && order.stock_state === 'reserved') {
        if (order.cut_state === 'cutting') throw new HttpError(409, 'Verify whether the fabric was cut before cancelling.');
        const restore = order.items.filter((item) => item.cutLengthCm === undefined || order.cut_state !== 'cut');
        for (const productId of [...new Set(restore.map((item) => item.productId))].sort()) {
          const row = await merchantWorkspace.loadProduct(workspace, productId, transaction, { includeArchived: true });
          stock.set(productId, { ...row, product: structuredClone(row.product) });
        }
        for (const item of restore) {
          releaseLine(stock.get(item.productId).product, item, (message) => { throw new HttpError(409, message); });
        }
        order.stock_state = 'released';
      }
      if (!cutAction) order.order_status = status;
      if (correction) {
        order.voided_at = new Date().toISOString();
        order.voided_previous_status = previousStatus;
        order.void_reason = correction.reason;
      }
      await guard?.();
      for (const row of stock.values()) await merchantWorkspace.writeStock(transaction, row);
      if (takeover) {
        await transaction.set(firestore.collection('order_admin_actions').doc(takeover.actionId), {
          order_id: id, workspace_id: workspace, status, reason: takeover.reason,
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
    return updateStatus(id, 'Cancelled', workspace, undefined, { uid, orderNumber, reason: reason.trim() });
  }

  return { findCheckout, placeOrder, updateStatus, voidUnfulfilledOrder };
}
