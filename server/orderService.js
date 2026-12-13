import { createHash } from 'node:crypto';
import { PRIMARY_WORKSPACE, workspaceOfRecord } from './merchantWorkspace.js';

export const COD = 'Cash on Delivery (Pay when delivered)';
const hash = (value) => createHash('sha256').update(value).digest('hex');
const keyPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const identifier = /^[A-Za-z0-9_-]{1,120}$/;
const shipStages = new Set(['Shipped', 'Out for Delivery', 'Delivered']);

export function createOrderService({ firestore, merchantWorkspace, HttpError, sheetsEnabled }) {
  const orders = firestore.collection('orders');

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

    const lines = new Map();
    for (const item of input.items) {
      if (typeof item?.productId !== 'string' || !identifier.test(item.productId) ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        throw new HttpError(400, 'The cart contains an invalid product or quantity.');
      }
      const { productId } = item;
      const selectedSize = text(item.selectedSize ?? '', 60, 'size');
      const selectedColor = text(item.selectedColor ?? '', 60, 'colour');
      const variant = JSON.stringify([productId, selectedSize, selectedColor]);
      const quantity = item.quantity + (lines.get(variant)?.quantity ?? 0);
      if (quantity > 20) throw new HttpError(400, 'Order up to 20 units of each product variant.');
      lines.set(variant, { productId, selectedSize, selectedColor, quantity });
    }
    const items = [...lines.keys()].sort().map((variant) => lines.get(variant));
    const address = {
      street, landmark: text(input.address.landmark ?? '', 160, 'landmark'),
      city: text(input.address.city, 100, 'city'), state: text(input.address.state, 100, 'state'), pincode: digits,
    };
    if (!address.city || !address.state) throw new HttpError(400, 'Enter a delivery city and state.');
    return { name, phone, address, items, couponCode: text(input.couponCode ?? '', 48, 'coupon').toUpperCase(),
      expectedTotalPaise: input.expectedTotalPaise };
  }

  function checkoutRef(uid, key) {
    if (typeof key !== 'string' || !keyPattern.test(key)) throw new HttpError(400, 'A valid order request ID is required.');
    return orders.doc('checkout-' + hash(JSON.stringify([uid, key.toLowerCase()])));
  }

  async function findCheckout(uid, key) {
    const ref = checkoutRef(uid, key);
    const row = (await ref.get()).data();
    if (!row || row.firebase_uid !== uid) throw new HttpError(404, 'Order not found.');
    return { ...row, id: ref.id };
  }

  async function placeOrder({ user, key, input }) {
    const ref = checkoutRef(user.uid, key);
    const details = checkoutDetails(input, user);
    const requestHash = hash(JSON.stringify(details));
    const commit = () => firestore.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (existing.exists) {
        const record = existing.data();
        if (record.firebase_uid !== user.uid || record.checkout_fingerprint !== requestHash) {
          throw new HttpError(409, 'This checkout request has already been placed.', 'CHECKOUT_ALREADY_PLACED');
        }
        return { order: { ...record, id: ref.id }, created: false };
      }

      const reservations = new Map();
      for (const productId of [...new Set(details.items.map((item) => item.productId))]) {
        try {
          const product = await merchantWorkspace.loadProduct(PRIMARY_WORKSPACE, productId, transaction);
          reservations.set(productId, { ...product, count: 0 });
        } catch (error) {
          if (error instanceof HttpError && error.status === 404) {
            throw new HttpError(409, 'An item in your cart is no longer available. Review your cart.');
          }
          throw error;
        }
      }
      const settings = (await transaction.get(merchantWorkspace.settings.doc(PRIMARY_WORKSPACE))).data();
      let subtotalPaise = 0;
      const items = details.items.map((item) => {
        const reservation = reservations.get(item.productId);
        const { product } = reservation;
        const sizes = product.sizes ?? [];
        const colors = (product.colors ?? []).map((color) => color.name);
        if ((sizes.length ? !sizes.includes(item.selectedSize) : Boolean(item.selectedSize)) ||
          (colors.length ? !colors.includes(item.selectedColor) : Boolean(item.selectedColor))) {
          throw new HttpError(409, 'A selected size or colour has changed. Review your cart.');
        }
        reservation.count += item.quantity;
        if (!Number.isSafeInteger(product.stockCount) || reservation.count > product.stockCount) {
          throw new HttpError(409, 'There is not enough stock for ' + product.name + '.');
        }
        const pricePaise = Math.round(product.price * 100);
        if (!Number.isSafeInteger(pricePaise) || pricePaise < 0 || pricePaise > 100000000) {
          throw new HttpError(409, 'A product price is unavailable. Review your cart.');
        }
        subtotalPaise += pricePaise * item.quantity;
        const image = product.images?.[0];
        return { ...item, productName: product.name, price: pricePaise / 100, image: image?.length <= 1000 ? image : '' };
      });
      const discountPaise = details.couponCode === 'HAJIPUR10' && subtotalPaise >= 200000 ? 20000 : 0;
      const totalPaise = subtotalPaise - discountPaise;
      if (totalPaise > 1000000000) throw new HttpError(400, 'The order total exceeds the checkout limit.');
      if (totalPaise !== details.expectedTotalPaise) throw new HttpError(409, 'The order total has changed. Review your cart and try again.');

      const now = new Date();
      const storeYear = new Intl.DateTimeFormat('en-IN', { year: 'numeric', timeZone: 'Asia/Kolkata' }).format(now);
      const orderNumber = 'RV-' + storeYear + '-' + ref.id.slice(9, 25).toUpperCase();
      const createdAt = now.toISOString();
      const order = {
        workspace_id: PRIMARY_WORKSPACE,
        firebase_uid: user.uid,
        checkout_fingerprint: requestHash,
        stock_state: 'reserved',
        customer_name: details.name,
        customer_phone: details.phone,
        customer_email: user.email,
        email_normalized: user.email.trim().toLowerCase(),
        order_number: orderNumber,
        shipping_address: details.address,
        items,
        total_amount: totalPaise / 100,
        discount_amount: discountPaise / 100,
        payment_method: COD,
        payment_status: 'Cash on Delivery',
        order_status: 'Order Placed',
        delivery_date: 'In 2-3 business days across Hajipur / Vaishali',
        created_at: createdAt,
        receipt: {
          number: orderNumber, issuedAt: createdAt,
          storeName: settings?.storeName || 'Rupesh Vastralaya',
          storeAddress: [settings?.address, settings?.city, settings?.state, settings?.pincode].filter(Boolean).join(', '),
          subtotalPaise, discountPaise, totalPaise, currency: 'INR',
        },
        sheets_status: sheetsEnabled ? 'pending' : 'disabled',
      };
      for (const entry of reservations.values()) {
        await merchantWorkspace.setStock(transaction, entry, entry.product.stockCount - entry.count);
      }
      await transaction.set(ref, order);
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

  async function updateStatus(id, status, workspace) {
    const ref = orders.doc(id);
    return firestore.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      const order = snapshot.data();
      if (!order || workspaceOfRecord(order) !== workspace) throw new HttpError(404, 'Order not found.');
      if (order.order_status === status) return { ...order, id: ref.id };
      if (order.stock_state === 'released') throw new HttpError(409, 'A cancelled order cannot be reopened.');
      if (order.stock_state === 'reserved' && (order.order_status === 'Delivered' || (shipStages.has(order.order_status) && !shipStages.has(status)))) {
        throw new HttpError(409, 'A dispatched order cannot return to an earlier stage.');
      }
      if (status === 'Cancelled' && order.stock_state === 'reserved') {
        const counts = new Map();
        for (const item of order.items) counts.set(item.productId, (counts.get(item.productId) ?? 0) + item.quantity);
        const restock = [];
        for (const productId of [...counts.keys()].sort()) {
          const entry = await merchantWorkspace.loadProduct(workspace, productId, transaction, { includeArchived: true });
          restock.push({ entry, count: counts.get(productId) });
        }
        for (const { entry, count } of restock) {
          await merchantWorkspace.setStock(transaction, entry, entry.product.stockCount + count);
        }
        order.stock_state = 'released';
      }
      order.order_status = status;
      await transaction.set(ref, order);
      return { ...order, id: ref.id };
    });
  }

  return { findCheckout, placeOrder, updateStatus };
}
