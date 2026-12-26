import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import type { Customer, DeliveryCheck, DeliveryLocation, MerchantProductDraft, MerchantProductEdit, Order, OrderAction,
  Product, StoreSettings } from '../types';
import { auth, googleProvider } from './firebase';
import { isMerchantPath, MERCHANT_CALLBACK } from './merchantRoute';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthSession {
  authenticated: true;
  user: AuthUser;
  role: 'customer' | 'admin' | 'platform-admin';
  workspace: string | null;
  profile?: Customer | null;
  orders?: Order[];
  csrfToken: string;
}

export interface OnboardedMerchant {
  id: string;
  name: string;
  email: string;
  hasWorkspace?: boolean;
  companyId?: string;
  status: 'pending' | 'active' | 'approved' | 'suspended';
}

export interface MerchantCompany {
  id: string;
  name: string;
  activeAccounts: number;
  limit: number;
  awaitingSetup: boolean;
  linkedLegacyShops: boolean;
}

let csrfToken: string | null = null;
const checkoutKeys = new Map<string, string>();

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string, public orderNumber?: string) { super(message); }
}

async function checkoutSlot(body: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  return 'rv_checkout_' + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function activeCheckoutKey(slot: string) {
  let key = checkoutKeys.get(slot);
  try { key ||= sessionStorage.getItem(slot) || undefined; } catch {}
  if (!key || !/^[a-f0-9-]{36}$/i.test(key)) key = crypto.randomUUID();
  checkoutKeys.set(slot, key);
  try { sessionStorage.setItem(slot, key); } catch {}
  return key;
}

const apiRequest = async <T>(path: string, options: RequestInit = {}): Promise<T> => {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  if (isMerchantPath(window.location.pathname)) headers.set('X-Rupesh-Portal', 'merchant');
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken && !headers.has('X-CSRF-Token')) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) csrfToken = null;
    throw new ApiError(payload.error || 'The request could not be completed.', response.status, payload.code, payload.orderNumber);
  }
  if (typeof payload.csrfToken === 'string') csrfToken = payload.csrfToken;
  return payload as T;
};

const actionSettings = (flow: string) => {
  const merchant = isMerchantPath(window.location.pathname);
  const url = new URL(merchant ? MERCHANT_CALLBACK : '/auth/callback', window.location.origin);
  url.searchParams.set('flow', flow);
  try {
    const resume = merchant ? null : sessionStorage.getItem('rv_pending_auth_action');
    if (resume === 'checkout' || resume === 'account') url.searchParams.set('resume', resume);
  } catch {}
  return { url: url.toString(), handleCodeInApp: false };
};

const verificationMessage = 'Check your inbox or spam folder for the verification email, then sign in.';

async function sendVerificationEmail(user: User) {
  try {
    await sendEmailVerification(user, actionSettings('verify-email'));
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'auth/unauthorized-continue-uri') {
      throw new Error('Firebase does not allow verification links from this address. Open the store at its authorized address and resend the email.');
    }
    throw error;
  }
}

type PortalRole = 'merchant' | 'platform-admin';

const exchangeCurrentUser = async (merchantOnly: boolean, portalRole?: PortalRole): Promise<AuthSession> => {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Firebase did not return a signed-in user.');
  if (!user.emailVerified) throw new Error(portalRole ? 'Sign in with a verified Google account.' :
    'Verify your email before signing in. If the email did not arrive, select Resend verification email.');
  const idToken = await user.getIdToken(true);
  const session = await apiRequest<AuthSession>('/api/auth/firebase-session', {
    method: 'POST',
    body: JSON.stringify({ idToken, refreshToken: user.refreshToken, portal: merchantOnly ? 'merchant' : undefined, portalRole }),
  });
  return session;
};

const finishFirebaseSignIn = async (signIn: () => Promise<unknown>, merchantOnly: boolean, portalRole?: PortalRole) => {
  try {
    await signIn();
    return await exchangeCurrentUser(merchantOnly, portalRole);
  } finally {
    await signOut(auth).catch(() => {});
  }
};

export const authApi = {
  async getSession(): Promise<AuthSession | null> {
    try {
      return await apiRequest<AuthSession>('/api/auth/session');
    } catch (error) {
      csrfToken = null;
      if (error instanceof Error && error.message === 'No active session.') return null;
      throw error;
    }
  },

  async register(name: string, email: string, password: string) {
    try {
      const credential = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      await updateProfile(credential.user, { displayName: name.trim() });
      try {
        await sendVerificationEmail(credential.user);
        return { message: verificationMessage, verificationError: null };
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'The email could not be sent.';
        return { message: '', verificationError: 'Your account was created. ' + detail };
      }
    } finally {
      await signOut(auth).catch(() => {});
    }
  },

  async resendVerification(email: string, password: string) {
    try {
      const { user } = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      if (user.emailVerified) return { message: 'Your email is already verified. You can sign in.' };
      await sendVerificationEmail(user);
      return { message: verificationMessage };
    } finally {
      await signOut(auth).catch(() => {});
    }
  },

  async login(email: string, password: string, merchantOnly = false) {
    return finishFirebaseSignIn(async () => {
      await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    }, merchantOnly);
  },

  async loginWithGoogle(merchantOnly = false) {
    return finishFirebaseSignIn(async () => {
      await signInWithPopup(auth, googleProvider);
    }, merchantOnly);
  },

  loginToMerchantApp(role: PortalRole = 'merchant') {
    return finishFirebaseSignIn(() => signInWithPopup(auth, googleProvider), false, role);
  },

  async requestMerchantAccess() {
    try {
      const { user } = await signInWithPopup(auth, googleProvider);
      return await apiRequest<{ merchant: OnboardedMerchant }>('/api/auth/merchant-request', {
        method: 'POST', body: JSON.stringify({ idToken: await user.getIdToken(true) }),
      });
    } finally {
      await signOut(auth).catch(() => {});
    }
  },

  suspendedOrders(merchantId: string) {
    return apiRequest<{ orders: Order[] }>('/api/platform/merchants/' + encodeURIComponent(merchantId) + '/orders');
  },

  resolveSuspendedOrder(merchantId: string, orderId: string, status: OrderAction, reason: string) {
    return apiRequest<{ order: Order }>('/api/platform/merchants/' + encodeURIComponent(merchantId) + '/orders/' + encodeURIComponent(orderId), {
      method: 'PATCH', body: JSON.stringify({ status, reason }),
    });
  },

  async recoverPassword(email: string) {
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase(), actionSettings('password-reset'));
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'auth/user-not-found') throw error;
    }
    return { message: 'If the account exists, Firebase will send password recovery instructions.' };
  },

  async logout() {
    await apiRequest<{ ok: true }>('/api/auth/logout', { method: 'POST', body: '{}' });
    csrfToken = null;
    await signOut(auth).catch(() => {});
  },

  async updatePassword(password: string) {
    await apiRequest<{ ok: true }>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  async account() {
    return apiRequest<{ profile: Customer | null; orders: Order[] }>('/api/account');
  },

  async saveProfile(profile: Partial<Customer>) {
    return apiRequest<{ profile: Customer }>('/api/account/profile', {
      method: 'PATCH',
      body: JSON.stringify(profile),
    });
  },

  async orders(signal?: AbortSignal) {
    return apiRequest<{ orders: Order[] }>('/api/orders', { signal });
  },

  async customers() {
    return apiRequest<{ customers: Customer[] }>('/api/admin/customers');
  },

  merchantWorkspace(signal?: AbortSignal) {
    return apiRequest<{ workspace: string; products: Product[]; settings: Partial<StoreSettings> }>('/api/merchant/workspace', { signal });
  },

  listOnboardedMerchants() {
    return apiRequest<{ merchants: OnboardedMerchant[] }>('/api/platform/merchants');
  },

  merchantCompanies() {
    return apiRequest<{ companies: MerchantCompany[] }>('/api/platform/companies');
  },

  createMerchantCompany(name: string) {
    return apiRequest<{ company: MerchantCompany }>('/api/platform/companies', {
      method: 'POST', body: JSON.stringify({ name }),
    });
  },

  onboardMerchant(merchant: { name?: string; email: string; companyId?: string }) {
    return apiRequest<{ merchant: OnboardedMerchant }>('/api/platform/merchants', {
      method: 'POST', body: JSON.stringify(merchant),
    });
  },

  activateMerchant(id: string) {
    return apiRequest<{ merchant: OnboardedMerchant }>('/api/platform/merchants/' + encodeURIComponent(id) + '/activate', {
      method: 'POST',
    });
  },

  setMerchantSuspended(id: string, suspended: boolean) {
    return apiRequest<{ merchant: OnboardedMerchant }>('/api/platform/merchants/' + encodeURIComponent(id) + '/access', {
      method: 'PATCH', body: JSON.stringify({ suspended }),
    });
  },

  addMerchantProduct(product: MerchantProductDraft) {
    return apiRequest<{ product: Product }>('/api/merchant/products', {
      method: 'POST', body: JSON.stringify(product),
    });
  },

  updateMerchantProduct(id: string, updates: MerchantProductEdit | { stockDelta: -1 | 1 }) {
    return apiRequest<{ product: Product }>('/api/merchant/products/' + encodeURIComponent(id), {
      method: 'PATCH', body: JSON.stringify(updates),
    });
  },

  archiveMerchantProduct(id: string) {
    return apiRequest<{ ok: true }>('/api/merchant/products/' + encodeURIComponent(id), { method: 'DELETE' });
  },

  saveMerchantSettings(updates: Partial<StoreSettings>) {
    return apiRequest<{ settings: Partial<StoreSettings> }>('/api/merchant/settings', {
      method: 'PATCH', body: JSON.stringify(updates),
    });
  },

  async testSheets() {
    return apiRequest<{ ok: boolean }>('/api/admin/sheets/test', { method: 'POST', body: '{}' });
  },

  cancelCustomerOrder(id: string, revision: number, remark?: string) {
    return apiRequest<{ order: Order }>('/api/account/orders/' + encodeURIComponent(id) + '/cancel', {
      method: 'POST', body: JSON.stringify({ revision, remark }),
    });
  },

  async updateOrderStatus(id: string, status: OrderAction, revision?: number, remark?: string) {
    return apiRequest<{ order: Order }>('/api/admin/orders/' + encodeURIComponent(id) + '/status', {
      method: 'PATCH',
      body: JSON.stringify({ status, revision, remark }),
    });
  },

  catalog() {
    return apiRequest<{ products: Product[] }>('/api/catalog');
  },

  checkSellerDelivery(seller: string, location: DeliveryLocation, signal: AbortSignal) {
    return apiRequest<DeliveryCheck>('/api/catalog/' + encodeURIComponent(seller) + '/delivery', {
      method: 'POST', body: JSON.stringify({ location }), signal,
    });
  },

  retryOrderSheets(id: string) {
    return apiRequest<{ order: Order }>('/api/admin/orders/' + encodeURIComponent(id) + '/sheets/retry', { method: 'POST' });
  },

  async placeOrder(order: {
    customerName: string;
    customerPhone: string;
    address: { street: string; landmark: string; city: string; state: string; pincode: string };
    deliveryLocation?: DeliveryLocation;
    sellerId: string;
    items: Array<{ productId: string; quantity: number; selectedSize: string; selectedColor: string; cutLengthCm?: number }>;
    paymentMethod: string;
    couponCode?: string;
    expectedTotalPaise: number;
    repeatOf?: string;
  }) {
    const body = JSON.stringify(order);
    const slot = await checkoutSlot(body);
    const result = await apiRequest<{ order: Order; sheetSynced: boolean }>('/api/orders', {
      method: 'POST', headers: { 'Idempotency-Key': activeCheckoutKey(slot) }, body,
    }).catch((error) => {
      if (error instanceof ApiError && error.code === 'CHECKOUT_VOIDED') {
        checkoutKeys.delete(slot);
        try { sessionStorage.removeItem(slot); } catch {}
      }
      throw error;
    });
    return { ...result, complete() {
      checkoutKeys.delete(slot);
      try { sessionStorage.removeItem(slot); } catch {}
    } };
  },
};
