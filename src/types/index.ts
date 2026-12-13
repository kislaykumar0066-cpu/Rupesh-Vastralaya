export type ProductCategory = 'Ladies Wear' | 'Gents Wear' | 'Kids Wear';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  subcategory: string;
  price: number;
  originalPrice: number;
  discountPercent: number;
  rating: number;
  ratingCount: number;
  images: string[];
  inStock: boolean;
  stockCount: number;
  sizes: string[];
  colors: { name: string; hex: string }[];
  description: string;
  features: string[];
  fabric: string;
  occasion: string;
  careInstructions: string;
  isTrending?: boolean;
  isNewArrival?: boolean;
  isDealOfTheDay?: boolean;
  isStudioEnhanced?: boolean;
  tags?: string[];
}

export type MerchantProductEdit = Partial<Product> & { expectedStockCount?: number };

export interface CartItem {
  id: string;
  product: Product;
  selectedSize: string;
  selectedColor: string;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  productName: string;
  price: number;
  quantity: number;
  selectedSize: string;
  selectedColor: string;
  image: string;
}

export type OrderStatus = 
  | 'Order Placed' 
  | 'Packed' 
  | 'Out for Delivery' 
  | 'Shipped'
  | 'Delivered' 
  | 'Cancelled' 
  | 'Processing' 
  | 'Pending';

export interface Order {
  id: string;
  orderNumber: string;
  date: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: {
    street: string;
    landmark: string;
    city: string;
    state: string;
    pincode: string;
  };
  items: OrderItem[];
  totalAmount: number;
  discountAmount: number;
  paymentMethod: string;
  paymentStatus: 'Paid' | 'Cash on Delivery' | 'Pending';
  orderStatus: OrderStatus;
  deliveryDateEstimated: string;
  sheetsStatus?: 'disabled' | 'pending' | 'sending' | 'failed' | 'synced';
  receipt?: {
    number: string;
    issuedAt: string;
    storeName: string;
    storeAddress: string;
    subtotalPaise: number;
    discountPaise: number;
    totalPaise: number;
    currency: 'INR';
  };
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  city?: string;
  street?: string;
  landmark?: string;
  pincode?: string;
  state?: string;
  totalOrders: number;
  totalSpent: number;
  lastOrderDate: string;
  status: 'Active' | 'VIP' | 'New';
}

export type UserRole = 'customer' | 'admin' | 'platform-admin' | null;

export interface AuthState {
  role: UserRole;
  currentCustomer: Customer | null;
  adminMobile: string | null;
}

export interface SalesReportSummary {
  todaySales: number;
  todayOrders: number;
  weeklyRevenue: number;
  monthlyRevenue: number;
  totalCustomers: number;
  lowStockItemsCount: number;
}

export interface ShopkeeperSubscription {
  email: string;
  trialStartDate: number;
  trialEndDate: number;
  isAnnualActive: boolean;
  annualStartDate?: number;
  annualEndDate?: number;
  isExpiredDemo?: boolean;
}

export interface StoreSettings {
  storeName: string;
  email: string;
  mobile: string;
  gstNumber: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'Rupesh Vastralaya & Shopping Mall',
  email: 'rupesh.vastralaya@gmail.com',
  mobile: '6206875074',
  gstNumber: '10MXOPK2445Q1ZT',
  address: 'Shubhai Chowk, Mahua Road',
  city: 'Hajipur',
  state: 'Bihar',
  pincode: '844102',
};

