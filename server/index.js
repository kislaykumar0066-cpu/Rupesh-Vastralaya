import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { createClient } from '@supabase/supabase-js';

const required = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'APP_ORIGIN'];
const missing = required.filter((key) => !process.env[key]?.trim());
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!serviceKey) missing.push('SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)');
if (!process.env.SESSION_ENCRYPTION_KEY?.trim()) missing.push('SESSION_ENCRYPTION_KEY');
if (missing.length) {
  throw new Error(`Missing required server configuration: ${missing.join(', ')}`);
}

const appOrigin = process.env.APP_ORIGIN.replace(/\/$/, '');
const allowedOrigins = new Set((process.env.ALLOWED_ORIGINS || appOrigin).split(',').map((v) => v.trim()).filter(Boolean));
allowedOrigins.add(appOrigin);
const isProduction = process.env.NODE_ENV === 'production';
if (isProduction && !appOrigin.startsWith('https://')) {
  throw new Error('APP_ORIGIN must use HTTPS in production.');
}

const encryptionKey = Buffer.from(process.env.SESSION_ENCRYPTION_KEY, 'base64');
if (encryptionKey.length !== 32) {
  throw new Error('SESSION_ENCRYPTION_KEY must be a base64 encoded 32-byte key.');
}

const cookieName = isProduction ? '__Host-rv_session' : 'rv_session';
const sessionRefreshes = new Map();
const cookieMaxAgeMs = 12 * 60 * 60 * 1000;
const idleLimitMs = cookieMaxAgeMs;
const absoluteLimitMs = 7 * 24 * 60 * 60 * 1000;
const port = Number(process.env.PORT || 3001);
const supabaseUrl = process.env.SUPABASE_URL.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');

const authClient = () => createClient(supabaseUrl, process.env.SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const adminClient = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 0));
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://images.unsplash.com'],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      frameSrc: ["'self'", 'https://www.google.com', 'https://maps.google.com'],
      upgradeInsecureRequests: isProduction ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(express.json({ limit: '128kb' }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false });
const orderLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false });

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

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
  if (!ivPart || !tagPart || !bodyPart) throw new Error('Invalid encrypted session token.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey, Buffer.from(ivPart, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(bodyPart, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
};
const readCookie = (req, name) => {
  const value = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return value ? decodeURIComponent(value.slice(name.length + 1)) : null;
};
const setSessionCookie = (res, sessionId) => res.cookie(cookieName, sessionId, {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'strict',
  path: '/',
  maxAge: cookieMaxAgeMs,
});
const clearSessionCookie = (res) => res.clearCookie(cookieName, {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'strict',
  path: '/',
});
const csrfToken = () => crypto.randomBytes(32).toString('base64url');
const confirmed = (user) => Boolean(user?.email_confirmed_at || user?.confirmed_at);
const publicUser = (user) => ({ id: user.id, email: user.email, name: user.user_metadata?.full_name || user.user_metadata?.name || '' });
const getRole = async (userId) => {
  const { data, error } = await adminClient.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle();
  if (error) throw new HttpError(503, 'Admin access could not be verified.');
  return data ? 'admin' : 'customer';
};
const saveSession = async (req, res, session, role) => {
  if (!session?.access_token || !session?.refresh_token || !session.user?.id) {
    throw new HttpError(401, 'Authentication did not return a valid session.');
  }
  if (!confirmed(session.user)) throw new HttpError(403, 'Verify your email before signing in.');

  // Rotate and invalidate any old opaque cookie before issuing a new session.
  const priorId = readCookie(req, cookieName);
  if (priorId) await adminClient.from('auth_sessions').delete().eq('session_hash', sha256(priorId));

  const sessionId = crypto.randomBytes(32).toString('base64url');
  const csrf = csrfToken();
  const now = Date.now();
  const expiresAt = Number(session.expires_at || Math.floor(now / 1000) + 3600) * 1000;
  const { error } = await adminClient.from('auth_sessions').insert({
    session_hash: sha256(sessionId),
    user_id: session.user.id,
    access_token_encrypted: encrypt(session.access_token),
    refresh_token_encrypted: encrypt(session.refresh_token),
    csrf_token_hash: sha256(csrf),
    expires_at: new Date(expiresAt).toISOString(),
    absolute_expires_at: new Date(now + absoluteLimitMs).toISOString(),
    last_seen_at: new Date(now).toISOString(),
  });
  if (error) throw new HttpError(503, 'Could not establish a secure session. Apply the auth database migration and try again.');

  setSessionCookie(res, sessionId);
  return { authenticated: true, user: publicUser(session.user), role, csrfToken: csrf };
};

const enforceOrigin = (req, res, next) => {
  const origin = req.get('origin');
  if (!origin || !allowedOrigins.has(origin.replace(/\/$/, ''))) {
    return res.status(403).json({ error: 'Request origin is not allowed.' });
  }
  next();
};
const isMutating = (req) => !['GET', 'HEAD', 'OPTIONS'].includes(req.method);

const loadSession = async (req, res) => {
  const sessionId = readCookie(req, cookieName);
  if (!sessionId || sessionId.length > 128) return null;
  const lookup = await adminClient.from('auth_sessions').select('*').eq('session_hash', sha256(sessionId)).maybeSingle();
  if (lookup.error) throw new HttpError(503, 'Session storage is unavailable. Apply the auth database migration.');
  const row = lookup.data;
  if (!row) return null;

  const now = Date.now();
  const lastSeen = new Date(row.last_seen_at).getTime();
  if (now - lastSeen > idleLimitMs || now > new Date(row.absolute_expires_at).getTime()) {
    await adminClient.from('auth_sessions').delete().eq('session_hash', row.session_hash);
    clearSessionCookie(res);
    return null;
  }

  let refresh = sessionRefreshes.get(row.session_hash);
  if (!refresh) {
    refresh = (async () => {
      const client = authClient();
      const result = await client.auth.setSession({
        access_token: decrypt(row.access_token_encrypted),
        refresh_token: decrypt(row.refresh_token_encrypted),
      });
      if (!result.error && result.data.session) {
        const updatedSession = result.data.session;
        const update = await adminClient.from('auth_sessions').update({
          access_token_encrypted: encrypt(updatedSession.access_token),
          refresh_token_encrypted: encrypt(updatedSession.refresh_token),
          expires_at: new Date(Number(updatedSession.expires_at) * 1000).toISOString(),
          last_seen_at: new Date().toISOString(),
        }).eq('session_hash', row.session_hash);
        if (update.error) throw new HttpError(503, 'Could not refresh the secure session.');
      }
      return result;
    })();
    sessionRefreshes.set(row.session_hash, refresh);
  }
  let result;
  try {
    result = await refresh;
  } finally {
    if (sessionRefreshes.get(row.session_hash) === refresh) sessionRefreshes.delete(row.session_hash);
  }
  const { data, error } = result;
  if (error || !data.session || !data.user || !confirmed(data.user) || data.user.id !== row.user_id) {
    await adminClient.from('auth_sessions').delete().eq('session_hash', row.session_hash);
    clearSessionCookie(res);
    return null;
  }

  const updatedSession = data.session;
  const role = await getRole(data.user.id);
  setSessionCookie(res, sessionId);
  const userClient = createClient(supabaseUrl, process.env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${updatedSession.access_token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  req.auth = {
    row,
    user: data.user,
    role,
    userClient,
    csrfHash: row.csrf_token_hash,
  };
  res.locals.sessionId = sessionId;
  res.locals.csrfToken = null;
  return req.auth;
};
const requireAuth = async (req, res, next) => {
  try {
    const session = await loadSession(req, res);
    if (!session) return res.status(401).json({ error: 'Please sign in to continue.' });
    if (isMutating(req)) {
      const header = req.get('x-csrf-token');
      if (!header || !secureEqual(sha256(header), session.csrfHash)) {
        return res.status(403).json({ error: 'Invalid CSRF token. Refresh the page and try again.' });
      }
    }
    next();
  } catch (error) { next(error); }
};
const requireAdmin = (req, res, next) => {
  if (req.auth?.role !== 'admin') return res.status(403).json({ error: 'Admin access required.' });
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
const mapOrder = (row) => {
  let address = row.shipping_address || {};
  let items = row.items || [];
  if (typeof address === 'string') { try { address = JSON.parse(address); } catch { address = {}; } }
  if (typeof items === 'string') { try { items = JSON.parse(items); } catch { items = []; } }
  return {
    id: String(row.id),
    orderNumber: row.order_number || '',
    date: row.created_at ? new Date(row.created_at).toLocaleString('en-IN') : 'Recently',
    customerName: row.customer_name || 'Customer',
    customerPhone: row.customer_phone || '',
    customerEmail: row.customer_email || '',
    shippingAddress: address,
    items,
    totalAmount: Number(row.total_amount || 0),
    discountAmount: Number(row.discount_amount || 0),
    paymentMethod: row.payment_method || 'Cash on Delivery',
    paymentStatus: row.payment_status || 'Pending',
    orderStatus: row.order_status || 'Order Placed',
    deliveryDateEstimated: row.delivery_date || '2-3 Business Days',
  };
};

const linkVerifiedLegacyRecords = async (user) => {
  if (!confirmed(user) || !user.email) return;
  const existing = await adminClient.from('customers').select('id,auth_user_id').eq('auth_user_id', user.id).limit(1);
  if (existing.error) throw new HttpError(503, 'Customer records are unavailable. Apply the auth database migration.');
  if (!existing.data?.length) {
    const matches = await adminClient.from('customers').select('id,auth_user_id').ilike('email', user.email).is('auth_user_id', null).limit(2);
    if (matches.error) throw new HttpError(503, 'Customer records are unavailable.');
    if (matches.data?.length === 1) {
      const linked = await adminClient.from('customers').update({ auth_user_id: user.id }).eq('id', matches.data[0].id).is('auth_user_id', null);
      if (linked.error) throw new HttpError(503, 'Could not link the verified customer record.');
    }
  }
  const orders = await adminClient.from('orders').update({ auth_user_id: user.id }).ilike('customer_email', user.email).is('auth_user_id', null);
  if (orders.error) throw new HttpError(503, 'Order records are unavailable. Apply the auth database migration.');
};

const getCustomerProfile = async (req) => {
  await linkVerifiedLegacyRecords(req.auth.user);
  const { data, error } = await req.auth.userClient.from('customers').select('*').eq('auth_user_id', req.auth.user.id).maybeSingle();
  if (error) throw new HttpError(503, 'Customer profile is unavailable.');
  return mapCustomer(data);
};

const syncOrderToSheet = async (order) => {
  const endpoint = process.env.GOOGLE_SHEET_WEBHOOK_URL;
  if (!endpoint) return false;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      timestamp: order.created_at,
      action: 'NEW_ORDER',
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
      itemsSummary: (order.items || []).map((item) => `${item.productName} (${item.selectedSize}/${item.selectedColor} x${item.quantity})`).join('; '),
      storeLocation: 'Shubhai Chowk, Mahua Road, Hajipur, Bihar 844102',
    }),
    redirect: 'follow',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Google Sheets webhook returned HTTP ${response.status}.`);
  return true;
};

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.post('/api/auth/register', authLimiter, enforceOrigin, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const name = String(req.body.name || '').trim();
    if (!email || password.length < 12 || !name) throw new HttpError(400, 'Enter your name, a valid email, and a password with at least 12 characters.');
    const client = authClient();
    const { error } = await client.auth.signUp({
      email,
      password,
      options: { data: { full_name: name }, emailRedirectTo: `${appOrigin}/auth/callback` },
    });
    if (error) throw new HttpError(400, error.message);
    res.json({ message: 'If registration is eligible, Supabase will send an email verification link.' });
  } catch (error) { next(error); }
});

app.post('/api/auth/login', authLimiter, enforceOrigin, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) throw new HttpError(400, 'Enter your email and password.');
    const { data, error } = await authClient().auth.signInWithPassword({ email, password });
    if (error || !data.session || !confirmed(data.user)) throw new HttpError(401, 'Email or password is incorrect, or the email is not verified.');
    const role = await getRole(data.user.id);
    const result = await saveSession(req, res, data.session, role);
    res.json(result);
  } catch (error) { next(error); }
});

app.post('/api/auth/recovery', authLimiter, enforceOrigin, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email) throw new HttpError(400, 'Enter your email address.');
    const { error } = await authClient().auth.resetPasswordForEmail(email, { redirectTo: `${appOrigin}/auth/callback` });
    if (error) throw new HttpError(400, error.message);
    res.json({ message: 'If the account exists, password recovery instructions have been sent.' });
  } catch (error) { next(error); }
});

app.post('/api/auth/verify-link', authLimiter, enforceOrigin, async (req, res, next) => {
  try {
    const client = authClient();
    let session;
    let type = String(req.body.type || 'signup');
    if (req.body.token_hash) {
      const { data, error } = await client.auth.verifyOtp({ token_hash: String(req.body.token_hash), type });
      if (error) throw new HttpError(400, 'This verification link is invalid or expired. Request a new email.');
      session = data.session;
    } else if (req.body.access_token && req.body.refresh_token) {
      const { data, error } = await client.auth.setSession({ access_token: String(req.body.access_token), refresh_token: String(req.body.refresh_token) });
      if (error) throw new HttpError(400, 'This verification link is invalid or expired. Request a new email.');
      session = data.session;
    } else {
      throw new HttpError(400, 'Verification link is missing its Supabase credentials.');
    }
    if (!session?.user || !confirmed(session.user)) throw new HttpError(403, 'Verify your email before continuing.');
    const role = await getRole(session.user.id);
    const result = await saveSession(req, res, session, role);
    res.json({ ...result, type });
  } catch (error) { next(error); }
});

app.get('/api/auth/session', async (req, res, next) => {
  try {
    const session = await loadSession(req, res);
    if (!session) return res.status(401).json({ error: 'No active session.' });
    const csrf = csrfToken();
    const { error } = await adminClient.from('auth_sessions').update({ csrf_token_hash: sha256(csrf) }).eq('session_hash', session.row.session_hash);
    if (error) throw new HttpError(503, 'Could not restore your secure session.');
    const profile = session.role === 'customer' ? await getCustomerProfile(req) : null;
    res.json({ authenticated: true, user: publicUser(session.user), role: session.role, profile, csrfToken: csrf });
  } catch (error) { next(error); }
});

app.post('/api/auth/logout', requireAuth, async (req, res, next) => {
  try {
    await req.auth.userClient.auth.signOut({ scope: 'global' }).catch(() => {});
    const { error } = await adminClient.from('auth_sessions').delete().eq('user_id', req.auth.user.id);
    clearSessionCookie(res);
    if (error) throw new HttpError(503, 'Could not invalidate all server sessions.');
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.post('/api/auth/password', requireAuth, async (req, res, next) => {
  try {
    const password = String(req.body.password || '');
    if (password.length < 12) throw new HttpError(400, 'Choose a password with at least 12 characters.');
    const { error } = await req.auth.userClient.auth.updateUser({ password });
    if (error) throw new HttpError(400, error.message);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get('/api/account', requireAuth, async (req, res, next) => {
  try {
    if (req.auth.role !== 'customer') throw new HttpError(403, 'Customer account access required.');
    const profile = await getCustomerProfile(req);
    const { data, error } = await req.auth.userClient.from('orders').select('*').eq('auth_user_id', req.auth.user.id).order('created_at', { ascending: false });
    if (error) throw new HttpError(503, 'Your orders are unavailable.');
    res.json({ profile, orders: (data || []).map(mapOrder) });
  } catch (error) { next(error); }
});

app.patch('/api/account/profile', requireAuth, async (req, res, next) => {
  try {
    if (req.auth.role !== 'customer') throw new HttpError(403, 'Customer account access required.');
    const profile = {
      auth_user_id: req.auth.user.id,
      name: String(req.body.name || req.auth.user.user_metadata?.full_name || 'Customer').trim().slice(0, 120),
      email: req.auth.user.email,
      phone: String(req.body.phone || '').replace(/[^0-9+]/g, '').slice(0, 20),
      street: String(req.body.street || '').trim().slice(0, 240),
      landmark: String(req.body.landmark || '').trim().slice(0, 160),
      city: String(req.body.city || 'Hajipur').trim().slice(0, 100),
      pincode: String(req.body.pincode || '844102').replace(/[^0-9]/g, '').slice(0, 6),
      state: String(req.body.state || 'Bihar').trim().slice(0, 100),
    };
    const { data, error } = await req.auth.userClient.from('customers').upsert(profile, { onConflict: 'auth_user_id' }).select('*').single();
    if (error) throw new HttpError(503, 'Could not save your customer profile.');
    res.json({ profile: mapCustomer(data) });
  } catch (error) { next(error); }
});

app.get('/api/orders', requireAuth, async (req, res, next) => {
  try {
    if (req.auth.role === 'admin') {
      const { data, error } = await adminClient.from('orders').select('*').order('created_at', { ascending: false });
      if (error) throw new HttpError(503, 'Merchant orders are unavailable.');
      return res.json({ orders: (data || []).map(mapOrder) });
    }
    const { data, error } = await req.auth.userClient.from('orders').select('*').eq('auth_user_id', req.auth.user.id).order('created_at', { ascending: false });
    if (error) throw new HttpError(503, 'Your orders are unavailable.');
    res.json({ orders: (data || []).map(mapOrder) });
  } catch (error) { next(error); }
});

app.get('/api/admin/customers', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const { data, error } = await adminClient.from('customers').select('*').order('created_at', { ascending: false });
    if (error) throw new HttpError(503, 'Merchant customer records are unavailable.');
    res.json({ customers: (data || []).map(mapCustomer) });
  } catch (error) { next(error); }
});

app.post('/api/admin/sheets/test', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    if (!process.env.GOOGLE_SHEET_WEBHOOK_URL) throw new HttpError(503, 'Google Sheets webhook is not configured on the server.');
    const ok = await syncOrderToSheet({
      order_number: `TEST-${crypto.randomInt(100000, 1000000)}`,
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

app.patch('/api/admin/orders/:id/status', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const allowed = new Set(['Order Placed', 'Packed', 'Out for Delivery', 'Shipped', 'Delivered', 'Cancelled', 'Processing', 'Pending']);
    const status = String(req.body.status || '');
    if (!allowed.has(status)) throw new HttpError(400, 'Invalid order status.');
    const { data, error } = await adminClient.from('orders').update({ order_status: status }).eq('id', req.params.id).select('*').maybeSingle();
    if (error) throw new HttpError(503, 'Could not update order status.');
    if (!data) throw new HttpError(404, 'Order not found.');
    res.json({ order: mapOrder(data) });
  } catch (error) { next(error); }
});

app.post('/api/orders', orderLimiter, requireAuth, async (req, res, next) => {
  try {
    if (req.auth.role !== 'customer') throw new HttpError(403, 'Customer sign-in is required to place an order.');
    const { address, items } = req.body;
    if (!address || !String(address.street || '').trim() || !Array.isArray(items) || items.length < 1 || items.length > 40) {
      throw new HttpError(400, 'Add items and a delivery address before placing the order.');
    }
    const safeItems = items.map((item) => {
      const quantity = Number(item.quantity);
      const price = Number(item.price);
      if (!item.productId || !item.productName || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 20 || !Number.isFinite(price) || price < 0 || price > 1000000) {
        throw new HttpError(400, 'The cart contains an invalid item. Refresh the catalog and try again.');
      }
      return {
        productId: String(item.productId).slice(0, 120),
        productName: String(item.productName).slice(0, 200),
        price,
        quantity,
        selectedSize: String(item.selectedSize || '').slice(0, 80),
        selectedColor: String(item.selectedColor || '').slice(0, 80),
        image: String(item.image || '').slice(0, 1000),
      };
    });
    const total = safeItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    if (!Number.isFinite(total) || total > 10000000) throw new HttpError(400, 'Order total is invalid.');
    const discount = String(req.body.couponCode || '').trim().toUpperCase() === 'HAJIPUR10' && total >= 2000 ? 200 : 0;
    const paymentMethod = String(req.body.paymentMethod || 'Cash on Delivery (Pay when delivered)');
    const isCod = paymentMethod.toLowerCase().includes('cash');
    const createdAt = new Date().toISOString();
    const order = {
      order_number: `RV-${new Date().getFullYear()}-${crypto.randomInt(100000, 1000000)}`,
      auth_user_id: req.auth.user.id,
      customer_name: String(req.body.customerName || req.auth.user.user_metadata?.full_name || 'Customer').trim().slice(0, 120),
      customer_phone: String(req.body.customerPhone || '').replace(/[^0-9+ ]/g, '').slice(0, 24),
      customer_email: req.auth.user.email,
      shipping_address: {
        street: String(address.street || '').trim().slice(0, 240),
        landmark: String(address.landmark || '').trim().slice(0, 160),
        city: String(address.city || 'Hajipur').trim().slice(0, 100),
        state: String(address.state || 'Bihar').trim().slice(0, 100),
        pincode: String(address.pincode || '').replace(/[^0-9]/g, '').slice(0, 6),
      },
      items: safeItems,
      total_amount: total - discount,
      discount_amount: discount,
      payment_method: paymentMethod.slice(0, 120),
      payment_status: isCod ? 'Cash on Delivery' : 'Pending',
      order_status: 'Order Placed',
      delivery_date: 'In 2-3 business days across Hajipur / Vaishali',
      created_at: createdAt,
    };

    const { data, error } = await req.auth.userClient.from('orders').insert(order).select('*').single();
    if (error) throw new HttpError(503, 'Order could not be saved. Please retry; no order confirmation was created.');

    let sheetSynced = false;
    try { sheetSynced = await syncOrderToSheet(data); }
    catch (error) { console.error('Google Sheets sync failed after order save:', error.message); }
    res.status(201).json({ order: mapOrder(data), sheetSynced });
  } catch (error) { next(error); }
});

const root = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(root, '../dist');
app.use(express.static(distDir, { index: false, maxAge: isProduction ? '1h' : 0 }));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next(new HttpError(404, 'API route not found.'));
  res.sendFile(path.join(distDir, 'index.html'), (error) => { if (error) next(error); });
});

app.use((error, _req, res, _next) => {
  const status = error instanceof HttpError ? error.status : 500;
  if (status >= 500) console.error('Request failed:', error.message);
  res.status(status).json({ error: status === 500 ? 'The request could not be completed.' : error.message });
});

app.listen(port, () => console.log(`Rupesh Vastralaya API listening on port ${port}`));
