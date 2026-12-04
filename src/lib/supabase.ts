import { Customer, Order, OrderStatus } from '../types';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthSession {
  authenticated: true;
  user: AuthUser;
  role: 'customer' | 'admin';
  profile?: Customer | null;
  orders?: Order[];
  csrfToken: string;
}

let csrfToken: string | null = null;

const apiRequest = async <T>(path: string, options: RequestInit = {}): Promise<T> => {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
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
    throw new Error(payload.error || 'The request could not be completed.');
  }
  if (typeof payload.csrfToken === 'string') csrfToken = payload.csrfToken;
  return payload as T;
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

  register(name: string, email: string, password: string) {
    return apiRequest<{ message: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
  },

  async login(email: string, password: string) {
    const session = await apiRequest<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    csrfToken = session.csrfToken;
    return session;
  },

  recoverPassword(email: string) {
    return apiRequest<{ message: string }>('/api/auth/recovery', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async verifyLink(input: { access_token?: string; refresh_token?: string; token_hash?: string; type: string }) {
    const session = await apiRequest<AuthSession & { type: string }>('/api/auth/verify-link', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    csrfToken = session.csrfToken;
    return session;
  },

  async updatePassword(password: string) {
    await apiRequest<{ ok: true }>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  async logout() {
    try {
      await apiRequest<{ ok: true }>('/api/auth/logout', { method: 'POST', body: '{}' });
    } finally {
      csrfToken = null;
    }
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

  async orders() {
    return apiRequest<{ orders: Order[] }>('/api/orders');
  },

  async customers() {
    return apiRequest<{ customers: Customer[] }>('/api/admin/customers');
  },

  async testSheets() {
    return apiRequest<{ ok: boolean }>('/api/admin/sheets/test', { method: 'POST', body: '{}' });
  },

  async updateOrderStatus(id: string, status: OrderStatus) {
    return apiRequest<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async placeOrder(order: {
    customerName: string;
    customerPhone: string;
    address: { street: string; landmark: string; city: string; state: string; pincode: string };
    items: Array<{ productId: string; productName: string; price: number; quantity: number; selectedSize: string; selectedColor: string; image: string }>;
    paymentMethod: string;
    couponCode?: string;
  }) {
    return apiRequest<{ order: Order; sheetSynced: boolean }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        address: order.address,
        items: order.items,
        paymentMethod: order.paymentMethod,
        couponCode: order.couponCode,
      }),
    });
  },
};
