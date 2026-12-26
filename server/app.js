import { readFile } from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { MongoNetworkError, MongoServerError, MongoServerSelectionError } from 'mongodb';
import { createFirebaseAdmin } from './firebaseAdmin.js';
import { createMerchantWorkspace, isWorkspaceId, PRIMARY_WORKSPACE, workspacesFor, workspaceOfRecord } from './merchantWorkspace.js';
import { createMerchantOnboarding } from './merchantOnboarding.js';
import { createNativeMerchantAuth } from './nativeMerchantAuth.js';
import { createOrderService, customerCanChangeOrder, customerOrderExpiresAt, isVisibleOrder, orderRevision } from './orderService.js';
import { createOrderSheetExport } from './orderSheetExport.js';
import starterProducts from './starterCatalog.json' with { type: 'json' };

// The Functions Framework has already parsed the request when rawBody is present.
function jsonBody(limit) {
  const parse = express.json({ limit });
  return (req, res, next) => {
    if (!Buffer.isBuffer(req.rawBody)) return parse(req, res, next);
    if (req.rawBody.length > limit) {
      return next(Object.assign(new Error('Request body exceeds the limit.'), { type: 'entity.too.large' }));
    }
    if (!req.is('application/json')) req.body = undefined;
    next();
  };
}

export function createApp({
  distDir,
  managedProjectId,
  useMetadataIdentity = false,
  isProduction = process.env.NODE_ENV === 'production',
  sessionKeyValue = process.env.SESSION_ENCRYPTION_KEY,
  googleSheetWebhookUrl = process.env.GOOGLE_SHEET_WEBHOOK_URL,
}) {
  const missing = ['APP_ORIGIN', 'VITE_FIREBASE_API_KEY'].filter((key) => !process.env[key]?.trim());
  if (!sessionKeyValue?.trim()) missing.push('SESSION_ENCRYPTION_KEY');
  if (missing.length) throw new Error('Missing required server configuration: ' + missing.join(', '));

  const appOrigin = process.env.APP_ORIGIN.replace(/\/$/, '');
  const allowedOrigins = new Set((process.env.ALLOWED_ORIGINS || appOrigin).split(',').map((v) => v.trim()).filter(Boolean));
  allowedOrigins.add(appOrigin);
  if (isProduction && !appOrigin.startsWith('https://')) throw new Error('APP_ORIGIN must use HTTPS in production.');

  const encryptionKey = Buffer.from(sessionKeyValue, 'base64');
  if (encryptionKey.length !== 32) throw new Error('SESSION_ENCRYPTION_KEY must be a base64 encoded 32-byte key.');

  const cookieName = isProduction ? '__Host-rv_session' : 'rv_session';
  const merchantCookieName = isProduction ? '__Host-rv_merchant_session' : 'rv_merchant_session';
  const cookieMaxAgeMs = 12 * 60 * 60 * 1000;
  const idleLimitMs = cookieMaxAgeMs;
  const absoluteLimitMs = 7 * 24 * 60 * 60 * 1000;
  const { firebaseAuth, firestore, projectId } = createFirebaseAdmin({ managedProjectId, useMetadataIdentity });
  const sessions = firestore.collection('auth_sessions');
  const customersCollection = firestore.collection('customers');
  const ordersCollection = firestore.collection('orders');
  const adminsCollection = firestore.collection('admin_users');

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? (managedProjectId && isProduction ? 1 : 0)));
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'", 'https://apis.google.com'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://images.unsplash.com'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", 'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', 'https://www.googleapis.com', 'https://api.bigdatacloud.net', 'https://photon.komoot.io'],
        frameSrc: ["'self'", 'https://www.google.com', 'https://maps.google.com', 'https://accounts.google.com',
          'https://' + projectId + '.firebaseapp.com'],
        upgradeInsecureRequests: isProduction ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  const parseJson = jsonBody(128 * 1024);
  app.use((req, res, next) => {
    if (['POST', 'PATCH'].includes(req.method) && /^\/api\/merchant\/products(?:\/[^/]+)?\/?$/.test(req.path)) return next();
    parseJson(req, res, next);
  });

  const rateLimitOptions = {
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // The Functions emulator can forward through a local socket without a peer IP.
    keyGenerator: (req) => req.ip ? ipKeyGenerator(req.ip) : 'unknown-client',
  };
  const authLimiter = rateLimit({ ...rateLimitOptions, windowMs: 15 * 60 * 1000, limit: 12 });
  const orderLimiter = rateLimit({ ...rateLimitOptions, windowMs: 60 * 60 * 1000, limit: 30 });
  const deliveryLimiter = rateLimit({ ...rateLimitOptions, windowMs: 15 * 60 * 1000, limit: 60 });

  class HttpError extends Error {
    constructor(status, message, code) { super(message); this.status = status; this.code = code; }
  }
  const marketplaceEnabled = process.env.MARKETPLACE_ENABLED === 'true';
  const merchantOnboarding = createMerchantOnboarding({ firestore, HttpError, adminMail: process.env.ADMIN_MAIL,
    getPrimaryMembership: async (uid) => (await getWorkspace(uid)) === PRIMARY_WORKSPACE });
  const orderStatuses = new Set(['Order Placed', 'Packed', 'Out for Delivery', 'Shipped', 'Delivered', 'Cancelled',
    'Processing', 'Pending', 'Start cutting', 'Confirm cut', 'Confirm uncut']);
  const nativeMerchant = createNativeMerchantAuth({ firebaseAuth, merchantOnboarding, HttpError });
  const merchantWorkspace = createMerchantWorkspace({ firestore, HttpError, starterProducts, requireActive: merchantOnboarding.requireActive });
  const orderService = createOrderService({ firestore, merchantWorkspace, HttpError, sheetsEnabled: Boolean(googleSheetWebhookUrl),
    marketplaceEnabled, requireActive: merchantOnboarding.requireActive, requireSuspended: merchantOnboarding.requireSuspended });


  const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
  const secureEqual = (left, right) => {
    const a = Buffer.from(left || '');
    const b = Buffer.from(right || '');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  };
  const encrypt = (value) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey, iv);
    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.');
  };
  const decrypt = (value) => {
    const [ivPart, tagPart, bodyPart] = value.split('.');
    if (!ivPart || !tagPart || !bodyPart) throw new Error('Invalid encrypted Firebase session token.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey, Buffer.from(ivPart, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(bodyPart, 'base64url')), decipher.final()]).toString('utf8');
  };
  const isMerchantApp = (req) => req.get('X-Rupesh-Portal') === 'merchant';
  const sessionCookie = (req) => isMerchantApp(req) ? merchantCookieName : cookieName;
  const sessionKey = (req, id) => sha256(isMerchantApp(req) ? 'merchant:' + id : id);
  const readCookie = (req) => {
    const prefix = sessionCookie(req) + '=';
    const value = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
    const id = value?.slice(prefix.length);
    return id && /^[A-Za-z0-9_-]{43}$/.test(id) ? id : null;
  };
  const setSessionCookie = (req, res, sessionId) => res.cookie(sessionCookie(req), sessionId, {
    httpOnly: true, secure: isProduction, sameSite: 'strict', path: '/', maxAge: cookieMaxAgeMs,
  });
  const clearSessionCookie = (req, res) => res.clearCookie(sessionCookie(req), {
    httpOnly: true, secure: isProduction, sameSite: 'strict', path: '/',
  });
  const createCsrfToken = (sessionId) => crypto.createHmac('sha256', encryptionKey).update('csrf:').update(sessionId).digest('base64url');
  const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
  const publicUser = (user) => ({ id: user.uid, email: user.email || '', name: user.displayName || '' });
  const snapshotRows = (snapshot) => snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
  const sortNewest = (rows) => rows.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  const getWorkspace = async (uid) => {
    const doc = await adminsCollection.doc(uid).get();
    const membership = doc.data();
    if (membership?.role !== 'admin') return null;
    const workspace = membership.workspace_id ?? PRIMARY_WORKSPACE;
    if (!isWorkspaceId(workspace)) throw new HttpError(403, 'This account has an invalid merchant workspace.');
    return workspace;
  };
  const rowsForWorkspace = async (collection, workspace) => {
    const snapshot = await (workspace === PRIMARY_WORKSPACE ? collection : collection.where('workspace_id', '==', workspace)).get();
    return snapshotRows(snapshot).filter((record) => workspaceOfRecord(record) === workspace);
  };
  const ordersForWorkspace = async (workspace) => (await rowsForWorkspace(ordersCollection, workspace)).filter(isVisibleOrder);
  const ordersForMerchant = async (scope) => (await Promise.all(workspacesFor(scope).map(ordersForWorkspace))).flat();
  const originAllowed = (req) => {
    const origin = req.get('origin');
    return Boolean(origin && allowedOrigins.has(origin.replace(/\/$/, '')));
  };
  const enforceOrigin = (req, res, next) => {
    if (!originAllowed(req)) return res.status(403).json({ error: 'Request origin is not allowed.' });
    next();
  };
  const isMutating = (req) => !['GET', 'HEAD', 'OPTIONS'].includes(req.method);

  const saveSession = async (req, res, idToken, refreshToken, legacyMerchantOnly, portalRole) => {
    if (typeof idToken !== 'string' || idToken.length > 10000 || typeof refreshToken !== 'string' || refreshToken.length > 10000) {
      throw new HttpError(400, 'Firebase did not return a valid authentication session.');
    }
    let decoded;
    try { decoded = await firebaseAuth.verifyIdToken(idToken, true); }
    catch { throw new HttpError(401, 'Firebase sign-in expired. Please sign in again.'); }
    const user = await firebaseAuth.getUser(decoded.uid);
    if (user.disabled || !user.email || !user.emailVerified) throw new HttpError(403, 'Verify your email before signing in.');
    let access;
    if (isMerchantApp(req)) {
      access = await merchantOnboarding.authorize(portalRole, decoded, user, true);
    } else {
      if (portalRole !== undefined) throw new HttpError(400, 'Open the merchant app to choose this role.');
      if (legacyMerchantOnly) throw new HttpError(403, 'Use Merchant Sign In and continue with Google.');
      access = { workspace: null, role: 'customer' };
    }

    const priorId = readCookie(req);
    if (priorId) await sessions.doc(sessionKey(req, priorId)).delete().catch(() => {});
    const sessionId = crypto.randomBytes(32).toString('base64url');
    const csrf = createCsrfToken(sessionId);
    const now = Date.now();
    const sessionHash = sessionKey(req, sessionId);
    await sessions.doc(sessionHash).set({
      uid: user.uid,
      portal_role: isMerchantApp(req) ? portalRole : null,
      merchant_revision: access.merchantRevision ?? 0,
      email: normalizeEmail(user.email),
      access_token_encrypted: encrypt(idToken),
      refresh_token_encrypted: encrypt(refreshToken),
      csrf_token_hash: sha256(csrf),
      expires_at_ms: Number(decoded.exp) * 1000,
      created_at_ms: now,
      last_seen_at_ms: now,
      absolute_expires_at_ms: now + absoluteLimitMs,
      expires_at: new Date(now + absoluteLimitMs),
    });
    setSessionCookie(req, res, sessionId);
    return { authenticated: true, user: publicUser(user), role: access.role, workspace: access.workspace, csrfToken: csrf };
  };

  const invalidateSession = async (sessionRef, req, res) => {
    await sessionRef.delete().catch(() => {});
    clearSessionCookie(req, res);
  };

  const refreshFirebaseTokens = async (row) => {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: decrypt(row.refresh_token_encrypted),
    });
    let response;
    try {
      response = await fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(process.env.VITE_FIREBASE_API_KEY), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new HttpError(503, 'Firebase session refresh is temporarily unavailable.');
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.id_token || !result.refresh_token) {
      const code = String(result.error?.message || '');
      if (['INVALID_REFRESH_TOKEN', 'USER_DISABLED', 'TOKEN_EXPIRED', 'USER_NOT_FOUND'].some((part) => code.includes(part))) {
        return null;
      }
      throw new HttpError(503, 'Firebase could not refresh the server session.');
    }
    const decoded = await firebaseAuth.verifyIdToken(result.id_token, true);
    if (decoded.uid !== row.uid) return null;
    return {
      idToken: result.id_token,
      refreshToken: result.refresh_token,
      expiresAt: Date.now() + Number(result.expires_in || 3600) * 1000,
    };
  };

  const loadSession = async (req, res) => {
    const sessionId = readCookie(req);
    if (!sessionId || sessionId.length > 128) return null;
    const sessionRef = sessions.doc(sessionKey(req, sessionId));
    const snapshot = await sessionRef.get();
    if (!snapshot.exists) return null;
    let row = snapshot.data();
    const now = Date.now();
    if (now - Number(row.last_seen_at_ms) > idleLimitMs || now > Number(row.absolute_expires_at_ms)) {
      await invalidateSession(sessionRef, req, res);
      return null;
    }

    let idToken;
    let refreshToken;
    if (Number(row.expires_at_ms) < now + 120000) {
      const refreshed = await refreshFirebaseTokens(row);
      if (!refreshed) {
        await invalidateSession(sessionRef, req, res);
        return null;
      }
      idToken = refreshed.idToken;
      refreshToken = refreshed.refreshToken;
      row = {
        ...row,
        access_token_encrypted: encrypt(idToken),
        refresh_token_encrypted: encrypt(refreshToken),
        expires_at_ms: refreshed.expiresAt,
        last_seen_at_ms: now,
      };
      await sessionRef.update({
        access_token_encrypted: row.access_token_encrypted,
        refresh_token_encrypted: row.refresh_token_encrypted,
        expires_at_ms: row.expires_at_ms,
        last_seen_at_ms: now,
      });
    } else {
      idToken = decrypt(row.access_token_encrypted);
      refreshToken = decrypt(row.refresh_token_encrypted);
    }

    let decoded;
    let user;
    try {
      decoded = await firebaseAuth.verifyIdToken(idToken, true);
      if (decoded.uid !== row.uid) throw new Error('UID mismatch');
      user = await firebaseAuth.getUser(decoded.uid);
    } catch (error) {
      if (error?.code === 'auth/id-token-expired') {
        const refreshed = await refreshFirebaseTokens(row);
        if (refreshed) {
          idToken = refreshed.idToken;
          refreshToken = refreshed.refreshToken;
          row = { ...row, access_token_encrypted: encrypt(idToken), refresh_token_encrypted: encrypt(refreshToken), expires_at_ms: refreshed.expiresAt };
          await sessionRef.update({
            access_token_encrypted: row.access_token_encrypted,
            refresh_token_encrypted: row.refresh_token_encrypted,
            expires_at_ms: row.expires_at_ms,
          });
          decoded = await firebaseAuth.verifyIdToken(idToken, true);
          user = await firebaseAuth.getUser(decoded.uid);
        } else {
          await invalidateSession(sessionRef, req, res);
          return null;
        }
      } else {
        await invalidateSession(sessionRef, req, res);
        return null;
      }
    }
    if (user.disabled || !user.emailVerified || normalizeEmail(user.email) !== normalizeEmail(row.email)) {
      await invalidateSession(sessionRef, req, res);
      return null;
    }

    let access;
    if (isMerchantApp(req)) {
      try {
        access = await merchantOnboarding.authorize(row.portal_role, decoded, user);
        if ((access.merchantRevision ?? 0) !== (row.merchant_revision ?? 0)) {
          await invalidateSession(sessionRef, req, res);
          return null;
        }
      } catch (error) {
        if (!(error instanceof HttpError) || error.status >= 500) throw error;
        await invalidateSession(sessionRef, req, res);
        return null;
      }
    } else {
      if (row.portal_role) return null;
      access = { workspace: null, role: 'customer' };
    }
    const csrfHash = row.csrf_token_hash;
    const session = { row, sessionRef, sessionHash: sessionRef.id, uid: user.uid, idToken, refreshToken, user, ...access, csrfHash };
    req.auth = session;
    await sessionRef.update({ last_seen_at_ms: now });
    setSessionCookie(req, res, sessionId);
    return session;
  };

  const requireAuth = async (req, res, next) => {
    try {
      const session = await loadSession(req, res);
      if (!session) return res.status(401).json({ error: 'Please sign in to continue.' });
      if (isMutating(req)) {
        if (!originAllowed(req)) return res.status(403).json({ error: 'Request origin is not allowed.' });
        const header = req.get('x-csrf-token');
        if (!header || !secureEqual(sha256(header), session.csrfHash)) {
          return res.status(403).json({ error: 'Invalid CSRF token. Refresh the page and try again.' });
        }
      }
      next();
    } catch (error) { next(error); }
  };
  const requireAdmin = (req, res, next) => {
    if (req.auth?.role !== 'admin' || !req.auth.workspace) return res.status(403).json({ error: 'Merchant workspace access required.' });
    next();
  };
  const requirePlatformAdmin = (req, res, next) => {
    if (req.auth?.role !== 'platform-admin') return res.status(403).json({ error: 'Platform Admin access required.' });
    next();
  };

  const mapCustomer = (row) => row ? ({
    id: String(row.id),
    name: row.name || row.full_name || 'Customer',
    email: row.email || '',
    phone: row.phone || '',
    street: row.street || row.address || '',
    landmark: row.landmark || '',
    city: row.city || 'Hajipur',
    pincode: row.pincode || '844102',
    state: row.state || 'Bihar',
    totalOrders: Number(row.total_orders || 0),
    totalSpent: Number(row.total_spent || 0),
    lastOrderDate: row.last_order_date || 'Recently',
    status: row.status || 'Active',
  }) : null;
  const mapOrder = (row, includePickingDetails = false) => {
    let address = row.shipping_address || {};
    let items = row.items || [];
    if (typeof address === 'string') { try { address = JSON.parse(address); } catch { address = {}; } }
    if (typeof items === 'string') { try { items = JSON.parse(items); } catch { items = []; } }
    if (!address || typeof address !== 'object' || Array.isArray(address)) address = {};
    if (!Array.isArray(items)) items = [];
    return {
      id: String(row.id),
      orderNumber: row.order_number || '',
      date: row.created_at ? new Date(row.created_at).toLocaleString('en-IN') : 'Recently',
      customerName: row.customer_name || 'Customer',
      customerPhone: row.customer_phone || '',
      customerEmail: row.customer_email || '',
      shippingAddress: address,
      ...(includePickingDetails && row.delivery_location ? { deliveryLocation: row.delivery_location } : {}),
      items: includePickingDetails ? items : items.map(({ stockRowId, rollLabel, ...item }) => item),
      sellerId: workspaceOfRecord(row),
      cutState: row.cut_state || null,
      totalAmount: Number(row.total_amount || 0),
      discountAmount: Number(row.discount_amount || 0),
      paymentMethod: row.payment_method || 'Cash on Delivery',
      paymentStatus: row.payment_status || 'Pending',
      orderStatus: row.order_status || 'Order Placed',
      revision: orderRevision(row),
      canCustomerChange: customerCanChangeOrder(row),
      customerChange: row.customer_change || undefined,
      cancelledBy: row.cancelled_by || undefined,
      cancellationRemark: row.cancellation_remark || undefined,
      customerVisibleUntil: customerOrderExpiresAt(row),
      deliveryDateEstimated: row.delivery_date || '2-3 Business Days',
      receipt: row.receipt || undefined,
      sheetsStatus: row.sheets_status || undefined,
    };
  };
  const recordsForUser = async (collection, uid) => {
    const rows = snapshotRows(await collection.where('firebase_uid', '==', uid).get());
    return rows.filter((record) => workspaceOfRecord(record) === PRIMARY_WORKSPACE);
  };
  const linkVerifiedLegacyRecords = async (user) => {
    if (!user.emailVerified || !user.email) return;
    const email = normalizeEmail(user.email);
    const matches = (result) => result.docs.filter((doc) => workspaceOfRecord(doc.data()) === PRIMARY_WORKSPACE);
    const customers = matches(await customersCollection.where('email_normalized', '==', email).get());
    const hasOtherProfile = customers.some((doc) => doc.data().firebase_uid && doc.data().firebase_uid !== user.uid);
    if (customers.some((doc) => doc.data().ownership_review_required) || hasOtherProfile) return;

    const canLink = (record) => isVisibleOrder(record) && !record.firebase_uid && record.imported_from === 'supabase' &&
      !record.ownership_review_required && record.legacy_verified_owner_email === email;
    const claim = (doc) => firestore.runTransaction(async (transaction) => {
      const record = (await transaction.get(doc.ref)).data();
      if (canLink(record) && workspaceOfRecord(record) === PRIMARY_WORKSPACE) {
        await transaction.set(doc.ref, { ...record, firebase_uid: user.uid });
      }
    });
    const unclaimedCustomers = customers.filter((doc) => canLink(doc.data()));
    if (unclaimedCustomers.length > 1) return;
    if (customers.length === 1 && unclaimedCustomers.length === 1) await claim(unclaimedCustomers[0]);
    const orders = matches(await ordersCollection.where('email_normalized', '==', email).get());
    for (const doc of orders) if (canLink(doc.data())) await claim(doc);
  };
  const getCustomerProfile = async (user) => {
    await linkVerifiedLegacyRecords(user);
    const matches = await recordsForUser(customersCollection, user.uid);
    if (matches.length > 1) throw new HttpError(409, 'Multiple customer records need merchant review before this account can be linked.');
    return mapCustomer(matches[0] || null);
  };
  const getOrdersForUser = async (user) => {
    await linkVerifiedLegacyRecords(user);
    const rows = snapshotRows(await ordersCollection.where('firebase_uid', '==', user.uid).get());
    const now = Date.now();
    const orders = rows.filter((row) => isVisibleOrder(row) && (customerOrderExpiresAt(row) ?? Infinity) > now);
    return sortNewest(orders).map((row) => mapOrder(row));
  };
  const findOrCreateCustomerDoc = async (user) => {
    const matches = await recordsForUser(customersCollection, user.uid);
    if (matches.length > 1) throw new HttpError(409, 'Multiple customer records need merchant review before this account can be linked.');
    if (matches.length) return customersCollection.doc(matches[0].id);
    const existing = customersCollection.doc(user.uid);
    const snapshot = await existing.get();
    return snapshot.exists ? customersCollection.doc() : existing;
  };
  const syncOrderToSheet = async (order) => {
    const endpoint = googleSheetWebhookUrl;
    if (!endpoint) return false;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        timestamp: order.created_at,
        action: 'NEW_ORDER',
      eventId: order.id || order.order_number,
        orderNumber: order.order_number,
        orderDate: order.created_at,
        customerName: order.customer_name,
        customerPhone: order.customer_phone,
        customerEmail: order.customer_email,
        deliveryStreet: order.shipping_address?.street,
        deliveryCity: order.shipping_address?.city,
        deliveryPincode: order.shipping_address?.pincode,
        totalAmount: order.total_amount,
        paymentMethod: order.payment_method,
        paymentStatus: order.payment_status,
        orderStatus: order.order_status,
        itemsCount: order.items?.length || 0,
        itemsSummary: (order.items || []).map((item) => item.productName + ' (' + item.selectedSize + '/' + item.selectedColor + ' x' + item.quantity + ')').join('; '),
        storeLocation: 'Shubhai Chowk, Mahua Road, Hajipur, Bihar 844102',
      }),
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Google Sheets webhook returned HTTP ' + response.status + '.');
    return true;
  };

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  const sheetExport = createOrderSheetExport({ firestore, send: syncOrderToSheet });
  app.get('/api/catalog', async (_req, res) => {
    const primary = { id: PRIMARY_WORKSPACE, name: 'Rupesh Vastralaya' };
    const sellers = marketplaceEnabled ? [primary, ...await merchantOnboarding.listActive()] : [primary];
    const unique = new Map(sellers.map((seller) => [seller.id, seller]));
    const products = (await Promise.all([...unique.values()].map((seller) =>
      merchantWorkspace.publicProducts(seller.id, seller.name ?? 'Marketplace seller')))).flat();
    res.set('Cache-Control', 'no-store').json({ products });
  });
  app.post('/api/catalog/:seller/delivery', deliveryLimiter, async (req, res) => {
    const workspace = req.params.seller;
    if (workspace !== PRIMARY_WORKSPACE && !marketplaceEnabled) throw new HttpError(404, 'Seller not found.');
    res.json(await merchantWorkspace.previewDelivery(workspace, req.body));
  });
  app.get(['/api/catalog/:seller/:product/photos/:index', '/api/catalog/:seller/:product/variant-photos/:photoId'], async (req, res) => {
    const workspace = req.params.seller;
    if (!isWorkspaceId(workspace) || (workspace !== PRIMARY_WORKSPACE && !marketplaceEnabled)) {
      throw new HttpError(404, 'Photo not found.');
    }
    await merchantOnboarding.requireActive(workspace, { get: (ref) => ref.get() });
    const image = req.params.photoId
      ? await merchantWorkspace.getVariantPhoto(workspace, req.params.product, req.params.photoId)
      : await merchantWorkspace.publicPhoto(workspace, req.params.product, Number(req.params.index));
    res.type(image.type).send(image.bytes);
  });
  const requireMerchantAuth = nativeMerchant.forMerchantRoute(requireAuth);
  merchantWorkspace.mount(app, { productBody: jsonBody(6 * 1024 * 1024), requireAuth: requireMerchantAuth, requireAdmin });
  merchantOnboarding.mount(app, { requireAuth: requireMerchantAuth, requirePlatformAdmin });

  app.get('/api/native/session', async (req, res) => {
    const session = await nativeMerchant.authorize(req);
    res.json({ authenticated: true, user: publicUser(session.user), role: session.role, workspace: session.workspace });
  });
  app.post('/api/native/session', authLimiter, async (req, res) => {
    const session = await nativeMerchant.authorize(req, true);
    res.json({ authenticated: true, user: publicUser(session.user), role: session.role, workspace: session.workspace });
  });
  app.post('/api/native/merchant-request', authLimiter, async (req, res) => {
    res.json({ merchant: await nativeMerchant.requestAccess(req) });
  });

  app.post('/api/auth/merchant-request', authLimiter, enforceOrigin, async (req, res) => {
    if (!isMerchantApp(req)) throw new HttpError(403, 'Open the merchant portal to request access.');
    const token = req.body?.idToken;
    if (typeof token !== 'string' || token.length > 10000) throw new HttpError(400, 'Google sign-in is required.');
    let decoded;
    try { decoded = await firebaseAuth.verifyIdToken(token, true); }
    catch { throw new HttpError(401, 'Google sign-in expired. Continue with Google again.'); }
    const user = await firebaseAuth.getUser(decoded.uid);
    res.json({ merchant: await merchantOnboarding.requestAccess(decoded, user) });
  });

  app.post('/api/auth/firebase-session', authLimiter, enforceOrigin, async (req, res, next) => {
    try {
      const session = await saveSession(req, res, req.body?.idToken, req.body?.refreshToken, req.body?.portal === 'merchant', req.body?.portalRole);
      res.json(session);
    } catch (error) {
      if ([4, 7, 9, 14].includes(error?.code) || error instanceof MongoNetworkError ||
          error instanceof MongoServerSelectionError || error instanceof MongoServerError) {
        console.error('Unable to create Firebase shop session:', error.name, error.code ?? '');
        return next(new HttpError(503, 'Firebase accepted your sign-in, but the store could not start your session. Please try again later.'));
      }
      next(error);
    }
  });

  app.get('/api/auth/session', async (req, res, next) => {
    try {
      const session = await loadSession(req, res);
      if (!session) return res.status(401).json({ error: 'No active session.' });
      const csrf = createCsrfToken(readCookie(req));
      const hash = sha256(csrf);
      if (hash !== session.csrfHash) await session.sessionRef.update({ csrf_token_hash: hash });
      const profile = session.role === 'customer' ? await getCustomerProfile(session.user) : null;
      res.json({ authenticated: true, user: publicUser(session.user), role: session.role, workspace: session.workspace, profile, csrfToken: csrf });
    } catch (error) { next(error); }
  });

  app.post('/api/auth/logout', requireAuth, async (req, res, next) => {
    try {
      await req.auth.sessionRef.delete();
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (error) { next(error); }
  });

  app.post('/api/auth/password', requireAuth, async (req, res, next) => {
    try {
      if (isMerchantApp(req)) throw new HttpError(403, 'The merchant app uses Google sign-in.');
      const password = String(req.body.password || '');
      if (password.length < 6) throw new HttpError(400, 'Choose a password with at least 6 characters.');
      await firebaseAuth.updateUser(req.auth.uid, { password });
      await req.auth.sessionRef.delete();
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (error) { next(error); }
  });

  app.get('/api/account', requireAuth, async (req, res, next) => {
    try {
      if (req.auth.role !== 'customer') throw new HttpError(403, 'Customer account access required.');
      const [profile, orders] = await Promise.all([getCustomerProfile(req.auth.user), getOrdersForUser(req.auth.user)]);
      res.json({ profile, orders });
    } catch (error) { next(error); }
  });

  app.patch('/api/account/profile', requireAuth, async (req, res, next) => {
    try {
      if (req.auth.role !== 'customer') throw new HttpError(403, 'Customer account access required.');
      const user = req.auth.user;
      const doc = await findOrCreateCustomerDoc(user);
      const prior = await doc.get();
      const current = prior.exists ? prior.data() : {};
      const profile = {
        ...current,
        workspace_id: PRIMARY_WORKSPACE,
        firebase_uid: user.uid,
        email: user.email,
        email_normalized: normalizeEmail(user.email),
        name: String(req.body.name || user.displayName || 'Customer').trim().slice(0, 120),
        phone: String(req.body.phone || '').replace(/[^0-9+]/g, '').slice(0, 20),
        street: String(req.body.street || '').trim().slice(0, 240),
        landmark: String(req.body.landmark || '').trim().slice(0, 160),
        city: String(req.body.city || 'Hajipur').trim().slice(0, 100),
        pincode: String(req.body.pincode || '844102').replace(/[^0-9]/g, '').slice(0, 6),
        state: String(req.body.state || 'Bihar').trim().slice(0, 100),
        updated_at: new Date().toISOString(),
      };
      await doc.set(profile, { merge: true });
      res.json({ profile: mapCustomer({ id: doc.id, ...profile }) });
    } catch (error) { next(error); }
  });

  app.get('/api/orders', requireMerchantAuth, async (req, res, next) => {
    try {
      if (req.auth.role === 'admin') {
        return res.json({ orders: sortNewest(await ordersForMerchant(req.auth)).map((row) => mapOrder(row, true)) });
      }
      if (req.auth.role !== 'customer') throw new HttpError(403, 'Order access requires a customer or merchant account.');
      res.json({ orders: await getOrdersForUser(req.auth.user) });
    } catch (error) { next(error); }
  });

  const requireCustomer = (req, res, next) => {
    if (req.auth.role !== 'customer') return res.status(403).json({ error: 'Customer account access required.' });
    next();
  };
  const orderChangeLimiter = rateLimit({ ...rateLimitOptions, windowMs: 15 * 60 * 1000, limit: 60 });
  app.post('/api/account/orders/:id/edit-preview', orderChangeLimiter, requireAuth, requireCustomer, async (req, res) => {
    const { order, quoteKey } = await orderService.editCustomerOrder(req.params.id, req.auth.uid, req.body, true);
    res.json({ order: mapOrder(order), quoteKey });
  });
  app.patch('/api/account/orders/:id', orderChangeLimiter, requireAuth, requireCustomer, async (req, res) => {
    const { order } = await orderService.editCustomerOrder(req.params.id, req.auth.uid, req.body);
    res.json({ order: mapOrder(order) });
  });
  app.post('/api/account/orders/:id/cancel', orderChangeLimiter, requireAuth, requireCustomer, async (req, res) => {
    const order = await orderService.cancelCustomerOrder(req.params.id, req.auth.uid, req.body?.revision, req.body?.remark);
    res.json({ order: mapOrder(order) });
  });

  app.get('/api/admin/customers', requireMerchantAuth, requireAdmin, async (req, res, next) => {
    try {
      if (req.auth.workspace === PRIMARY_WORKSPACE && !req.auth.workspaces) {
        const customers = sortNewest(await rowsForWorkspace(customersCollection, PRIMARY_WORKSPACE)).map(mapCustomer);
        return res.json({ customers });
      }
      const rows = sortNewest(await ordersForMerchant(req.auth));
      const customers = new Map();
      for (const row of rows) {
        if (!row.firebase_uid) continue;
        const previous = customers.get(row.firebase_uid);
        if (previous) {
          previous.totalOrders += 1;
          previous.totalSpent += row.order_status === 'Cancelled' ? 0 : Number(row.total_amount || 0);
        } else {
          customers.set(row.firebase_uid, mapCustomer({
            id: row.firebase_uid, name: row.customer_name, email: row.customer_email, phone: row.customer_phone,
            ...row.shipping_address, total_orders: 1, total_spent: row.order_status === 'Cancelled' ? 0 : row.total_amount,
            last_order_date: row.created_at,
          }));
        }
      }
      res.json({ customers: [...customers.values()] });
    } catch (error) { next(error); }
  });

  app.post('/api/admin/sheets/test', requireAuth, requireAdmin, async (req, res, next) => {
    try {
      if (req.auth.workspace !== PRIMARY_WORKSPACE) throw new HttpError(403, 'Google Sheets is configured for the main store only.');
      if (!googleSheetWebhookUrl) throw new HttpError(503, 'Google Sheets webhook is not configured on the server.');
      const ok = await syncOrderToSheet({
        order_number: 'TEST-' + crypto.randomInt(100000, 1000000),
        created_at: new Date().toISOString(),
        customer_name: 'Rupesh Vastralaya integration test',
        customer_phone: '',
        customer_email: req.auth.user.email,
        shipping_address: { street: 'Integration test', city: 'Hajipur', pincode: '844102' },
        items: [],
        total_amount: 0,
        payment_method: 'Test only',
        payment_status: 'Pending',
        order_status: 'Integration Test',
      });
      res.json({ ok });
    } catch (error) { next(error); }
  });

  app.patch('/api/admin/orders/:id/status', requireMerchantAuth, requireAdmin, async (req, res) => {
    const status = req.body?.status;
    if (!orderStatuses.has(status)) throw new HttpError(400, 'Invalid order action.');
    res.json({ order: mapOrder(await orderService.updateStatus(req.params.id, status, req.auth.workspace,
      undefined, { expectedRevision: req.body?.revision, remark: req.body?.remark, merchant: req.auth }), true) });
  });

  app.get('/api/platform/merchants/:merchantId/orders', requireMerchantAuth, requirePlatformAdmin, async (req, res) => {
    const scope = await merchantOnboarding.requireSuspended(req.params.merchantId);
    const open = sortNewest(await ordersForMerchant(scope))
      .filter((order) => !['Cancelled', 'Delivered'].includes(order.order_status));
    res.json({ orders: open.map((row) => mapOrder(row, true)) });
  });

  app.patch('/api/platform/merchants/:merchantId/orders/:id', requireMerchantAuth, requirePlatformAdmin, async (req, res) => {
    const status = req.body?.status;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!orderStatuses.has(status) || reason.length < 5 || reason.length > 500) {
      throw new HttpError(400, 'Choose an order action and enter a reason.');
    }
    const result = await orderService.updateStatus(req.params.id, status, null, {
      merchantId: req.params.merchantId, uid: req.auth.uid, actionId: crypto.randomUUID(), reason,
    });
    res.json({ order: mapOrder(result, true) });
  });

  app.post('/api/admin/orders/:id/sheets/retry', requireAuth, requireAdmin, async (req, res) => {
    if (req.auth.workspace !== PRIMARY_WORKSPACE) throw new HttpError(403, 'Google Sheets is configured for the main store only.');
    if (!googleSheetWebhookUrl) throw new HttpError(503, 'Google Sheets is not configured.');
    const snapshot = await ordersCollection.doc(req.params.id).get();
    if (!isVisibleOrder(snapshot.data()) || workspaceOfRecord(snapshot.data()) !== req.auth.workspace) throw new HttpError(404, 'Order not found.');
    if (!snapshot.data().sheets_status) throw new HttpError(409, 'This order has no tracked Sheets export.');
    const order = await sheetExport.attempt(req.params.id);
    res.json({ order: mapOrder(order) });
  });

  app.get('/api/orders/checkout/:key', requireAuth, async (req, res) => {
    if (req.auth.role !== 'customer') throw new HttpError(403, 'Customer sign-in is required.');
    const order = await orderService.findCheckout(req.auth.uid, req.params.key);
    res.json({ order: mapOrder(order), sheetSynced: order.sheets_status === 'synced' });
  });

  app.post('/api/orders', orderLimiter, requireAuth, async (req, res) => {
    if (req.auth.role !== 'customer') throw new HttpError(403, 'Customer sign-in is required to place an order.');
    const result = await orderService.placeOrder({ user: req.auth.user, key: req.get('Idempotency-Key'), input: req.body });
    let order = result.order;
    if (result.created && order.sheets_status === 'pending') {
      try { order = await sheetExport.attempt(order.id); }
      catch (error) { console.error('Could not update the Sheets export state:', error.name); }
    }
    res.status(result.created ? 201 : 200).json({ order: mapOrder(order), sheetSynced: order.sheets_status === 'synced' });
  });

  app.all(['/api', '/api/{*path}'], (_req, _res, next) => next(new HttpError(404, 'API route not found.')));
  app.use(express.static(distDir, { index: false, maxAge: isProduction ? '1h' : 0 }));
  app.get('/assets/{*asset}', (_req, res) => res.sendStatus(404));
  app.get('/{*path}', async (_req, res) => {
    // Hash the content so same-size HTML builds with normalized timestamps get different ETags.
    const html = await readFile(path.join(distDir, 'index.html'));
    res.set('Cache-Control', 'no-cache').type('html').send(html);
  });

  app.use((error, _req, res, _next) => {
    const status = error instanceof HttpError ? error.status : error.type === 'entity.too.large' ? 413 : error.type === 'entity.parse.failed' ? 400 : 500;
    if (status >= 500) console.error('Request failed:', error.message);
    res.status(status).json({ error: status === 500 ? 'The request could not be completed.' :
      status === 413 ? 'The uploaded request is too large.' : status === 400 && error.type ? 'Invalid request content.' : error.message,
      code: error instanceof HttpError ? error.code : undefined,
      ...(error instanceof HttpError && error.code === 'MATCHING_OPEN_ORDER' ? { orderNumber: error.orderNumber } : {}),
    });
  });

  return app;
}
