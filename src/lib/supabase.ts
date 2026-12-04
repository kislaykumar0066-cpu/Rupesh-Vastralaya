import { createClient } from '@supabase/supabase-js';
import { Customer, Order, OrderStatus } from '../types';

const rawUrl =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_URL) ||
  'https://qgavcqimucpbftxqftpl.supabase.co/rest/v1/';

const rawAnonKey =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_ANON_KEY) ||
  'sb_publishable_puJ6iNznsaUxlAJsBbCaPA_-sPzgBxd';

// Ensure the URL is clean without trailing /rest/v1/ for standard supabase-js client
export const SUPABASE_URL = rawUrl.replace(/\/rest\/v1\/?$/, '');
export const SUPABASE_ANON_KEY = rawAnonKey;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

/**
 * Find customer in Supabase `customers` table by 10-digit mobile number.
 */
export const findCustomerByPhone = async (phone: string): Promise<Customer | null> => {
  try {
    const cleanPhone = phone.replace(/[^0-9]/g, '').slice(-10);
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .or(`phone.eq.${cleanPhone},phone.eq.+91 ${cleanPhone},phone.eq.+91${cleanPhone}`)
      .limit(1);

    if (error || !data || data.length === 0) {
      return null;
    }

    const d = data[0];
    return {
      id: String(d.id || `cust-${cleanPhone}`),
      name: d.name || d.full_name || d.customer_name || 'Valued Shopper',
      phone: d.phone || cleanPhone,
      email: d.email || '',
      street: d.street || d.address || '',
      landmark: d.landmark || '',
      city: d.city || 'Hajipur',
      pincode: d.pincode || '844102',
      state: d.state || 'Bihar',
      totalOrders: Number(d.total_orders || d.totalOrders || 0),
      totalSpent: Number(d.total_spent || d.totalSpent || 0),
      lastOrderDate: d.last_order_date || d.lastOrderDate || 'Recently',
      status: (d.status || 'Active') as any,
    };
  } catch (err) {
    console.warn('findCustomerByPhone warning:', err);
    return null;
  }
};

/**
 * Register a new customer into Supabase `customers` table.
 */
export const registerSupabaseCustomer = async (cust: {
  name: string;
  phone: string;
  email?: string;
  street: string;
  landmark?: string;
  city?: string;
  pincode?: string;
  state?: string;
}): Promise<Customer> => {
  const cleanPhone = cust.phone.replace(/[^0-9]/g, '').slice(-10);
  const payload = {
    name: cust.name,
    phone: cleanPhone,
    email: cust.email || '',
    street: cust.street,
    landmark: cust.landmark || '',
    city: cust.city || 'Hajipur',
    pincode: cust.pincode || '844102',
    state: cust.state || 'Bihar',
    total_orders: 0,
    total_spent: 0,
    status: 'Active',
    created_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('customers')
      .insert([payload])
      .select();

    if (error) {
      console.warn('registerSupabaseCustomer note:', error.message);
    }

    const inserted = data && data[0] ? data[0] : null;
    return {
      id: inserted?.id ? String(inserted.id) : `cust-${Date.now()}`,
      name: cust.name,
      phone: cleanPhone,
      email: cust.email || '',
      street: cust.street,
      landmark: cust.landmark || '',
      city: cust.city || 'Hajipur',
      pincode: cust.pincode || '844102',
      state: cust.state || 'Bihar',
      totalOrders: 0,
      totalSpent: 0,
      lastOrderDate: 'Just registered',
      status: 'Active',
    };
  } catch (err) {
    console.warn('registerSupabaseCustomer exception:', err);
    return {
      id: `cust-${Date.now()}`,
      name: cust.name,
      phone: cleanPhone,
      email: cust.email || '',
      street: cust.street,
      landmark: cust.landmark || '',
      city: cust.city || 'Hajipur',
      pincode: cust.pincode || '844102',
      state: cust.state || 'Bihar',
      totalOrders: 0,
      totalSpent: 0,
      lastOrderDate: 'Just registered',
      status: 'Active',
    };
  }
};

/**
 * Upsert (insert or update) customer profile in Supabase `customers` table.
 */
export const upsertSupabaseCustomer = async (cust: {
  name: string;
  phone: string;
  email?: string;
  street: string;
  landmark?: string;
  city?: string;
  pincode?: string;
  state?: string;
}): Promise<Customer> => {
  const cleanPhone = cust.phone.replace(/[^0-9]/g, '').slice(-10);
  try {
    const existing = await findCustomerByPhone(cleanPhone);
    if (existing) {
      const updatePayload = {
        name: cust.name,
        email: cust.email || existing.email,
        street: cust.street,
        landmark: cust.landmark || '',
        city: cust.city || 'Hajipur',
        pincode: cust.pincode || '844102',
        state: cust.state || 'Bihar',
      };
      await supabase
        .from('customers')
        .update(updatePayload)
        .or(`phone.eq.${cleanPhone},phone.eq.+91 ${cleanPhone}`);

      return {
        ...existing,
        name: cust.name,
        email: cust.email || existing.email,
        street: cust.street,
        landmark: cust.landmark || '',
        city: cust.city || 'Hajipur',
        pincode: cust.pincode || '844102',
        state: cust.state || 'Bihar',
      };
    } else {
      return await registerSupabaseCustomer(cust);
    }
  } catch (err) {
    console.warn('upsertSupabaseCustomer fallback:', err);
    return {
      id: `cust-${cleanPhone}`,
      name: cust.name,
      phone: cleanPhone,
      email: cust.email || '',
      street: cust.street,
      landmark: cust.landmark || '',
      city: cust.city || 'Hajipur',
      pincode: cust.pincode || '844102',
      state: cust.state || 'Bihar',
      totalOrders: 1,
      totalSpent: 0,
      lastOrderDate: 'Just now',
      status: 'Active',
    };
  }
};

/**
 * Fetch past orders for a specific customer phone number from Supabase `orders` table.
 */
export const fetchCustomerOrdersByPhone = async (phone: string): Promise<Order[]> => {
  try {
    const cleanPhone = phone.replace(/[^0-9]/g, '').slice(-10);
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .or(`customer_phone.eq.${cleanPhone},customer_phone.eq.+91 ${cleanPhone},customer_phone.eq.+91${cleanPhone}`)
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) {
      return [];
    }

    return data.map((d: any) => {
      let shippingAddress = {
        street: 'Shubhai Chowk, Mahua Road',
        landmark: '',
        city: 'Hajipur',
        state: 'Bihar',
        pincode: '844102',
      };
      if (typeof d.shipping_address === 'string') {
        try {
          shippingAddress = JSON.parse(d.shipping_address);
        } catch {}
      } else if (d.shipping_address) {
        shippingAddress = d.shipping_address;
      }

      let items = [];
      if (typeof d.items === 'string') {
        try {
          items = JSON.parse(d.items);
        } catch {}
      } else if (Array.isArray(d.items)) {
        items = d.items;
      }

      return {
        id: String(d.id || `ord-${d.order_number}`),
        orderNumber: d.order_number || d.orderNumber || `RV-2026-${d.id || '9041'}`,
        date: d.created_at
          ? new Date(d.created_at).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : d.date || 'Recently',
        customerName: d.customer_name || d.customerName || 'Customer',
        customerPhone: d.customer_phone || d.customerPhone || cleanPhone,
        customerEmail: d.customer_email || d.customerEmail || '',
        shippingAddress,
        items,
        totalAmount: Number(d.total_amount || d.totalAmount || 0),
        discountAmount: Number(d.discount_amount || d.discountAmount || 0),
        paymentMethod: d.payment_method || d.paymentMethod || 'Cash on Delivery',
        paymentStatus: d.payment_status || d.paymentStatus || 'Paid',
        orderStatus: (d.order_status || d.orderStatus || 'Order Placed') as OrderStatus,
        deliveryDateEstimated: d.delivery_date || d.delivery_date_estimated || d.deliveryDateEstimated || '2-3 Business Days',
      };
    });
  } catch (err) {
    console.warn('fetchCustomerOrdersByPhone exception:', err);
    return [];
  }
};

/**
 * Save new order to Supabase `orders` table.
 */
export const insertSupabaseOrder = async (order: Order): Promise<{ success: boolean; data?: any }> => {
  try {
    const payload = {
      order_number: order.orderNumber,
      customer_name: order.customerName,
      customer_phone: order.customerPhone,
      customer_email: order.customerEmail,
      shipping_address: order.shippingAddress,
      items: order.items,
      total_amount: order.totalAmount,
      discount_amount: order.discountAmount,
      payment_method: order.paymentMethod,
      payment_status: order.paymentStatus,
      order_status: order.orderStatus,
      delivery_date: order.deliveryDateEstimated,
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('orders').insert([payload]).select();

    if (error) {
      console.warn('insertSupabaseOrder note:', error.message);
      return { success: false };
    }
    return { success: true, data };
  } catch (err) {
    console.warn('insertSupabaseOrder exception:', err);
    return { success: false };
  }
};

/**
 * Fetch all orders from Supabase `orders` table.
 */
export const fetchSupabaseOrders = async (): Promise<Order[]> => {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) {
      return [];
    }

    return data.map((d: any) => {
      let shippingAddress = {
        street: 'Shubhai Chowk, Mahua Road',
        landmark: '',
        city: 'Hajipur',
        state: 'Bihar',
        pincode: '844102',
      };
      if (typeof d.shipping_address === 'string') {
        try {
          shippingAddress = JSON.parse(d.shipping_address);
        } catch {}
      } else if (d.shipping_address) {
        shippingAddress = d.shipping_address;
      }

      let items = [];
      if (typeof d.items === 'string') {
        try {
          items = JSON.parse(d.items);
        } catch {}
      } else if (Array.isArray(d.items)) {
        items = d.items;
      }

      return {
        id: String(d.id || `ord-${d.order_number}`),
        orderNumber: d.order_number || d.orderNumber || `RV-2026-${d.id || '9041'}`,
        date: d.created_at
          ? new Date(d.created_at).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : d.date || 'Recently',
        customerName: d.customer_name || d.customerName || 'Customer',
        customerPhone: d.customer_phone || d.customerPhone || '',
        customerEmail: d.customer_email || d.customerEmail || '',
        shippingAddress,
        items,
        totalAmount: Number(d.total_amount || d.totalAmount || 0),
        discountAmount: Number(d.discount_amount || d.discountAmount || 0),
        paymentMethod: d.payment_method || d.paymentMethod || 'Cash on Delivery',
        paymentStatus: d.payment_status || d.paymentStatus || 'Paid',
        orderStatus: (d.order_status || d.orderStatus || 'Order Placed') as OrderStatus,
        deliveryDateEstimated: d.delivery_date || d.delivery_date_estimated || d.deliveryDateEstimated || '2-3 Business Days',
      };
    });
  } catch (err) {
    console.warn('fetchSupabaseOrders exception:', err);
    return [];
  }
};

/**
 * Update an order's status in Supabase `orders` table.
 */
export const updateSupabaseOrderStatus = async (orderId: string, orderNumber: string, status: OrderStatus): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('orders')
      .update({ order_status: status })
      .or(`id.eq.${orderId},order_number.eq.${orderNumber}`);

    if (error) {
      console.warn('updateSupabaseOrderStatus note:', error.message);
    }
    return !error;
  } catch (err) {
    console.warn('updateSupabaseOrderStatus exception:', err);
    return false;
  }
};
