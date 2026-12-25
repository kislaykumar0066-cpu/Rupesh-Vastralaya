export type ProductCategory = 'Ladies Wear' | 'Gents Wear' | 'Kids Wear';

export interface DeliveryLocation { latitude: number; longitude: number }
export type DeliveryMode = 'radius' | 'pincode' | 'unavailable';
export type DeliveryStatus = 'eligible' | 'needs-location' | 'outside-radius' | 'needs-pincode' | 'outside-pincode' | 'unavailable';
export interface DeliveryCheck { mode: DeliveryMode; status: DeliveryStatus }

export interface VariantStock { id: string; size: string; color: string; available: number; photoIds?: string[] }
export interface VariantPhotoUpload { id: string; dataUrl: string }
export interface FabricRoll { id: string; label: string; color: string; availableCm: number }
export type Inventory =
  | { kind: 'variants'; variants: VariantStock[] }
  | { kind: 'fabric'; minCutCm: number; stepCm: number; rolls?: FabricRoll[]; limits?: Array<{ color: string; maxCm: number }> };

export interface ProductColor {
  name: string;
  hex: string;
  swatchImage?: string;
}

export interface Product {
  id: string;
  sourceId?: string;
  sellerId?: string;
  sellerName?: string;
  deliveryPincodes?: string[];
  deliveryMode?: DeliveryMode;
  publication?: 'draft' | 'published';
  publishedAt?: string;
  stockRevision?: number;
  inventory?: Inventory;
  variantPhotoUrls?: Record<string, string>;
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
  colors: ProductColor[];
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

export type MerchantProductDraft = Omit<Product, 'id' | 'stockCount' | 'inStock' | 'sizes' | 'colors'> &
  Partial<Pick<Product, 'stockCount' | 'inStock' | 'sizes' | 'colors'>> & { variantPhotoUploads?: VariantPhotoUpload[] };
export type MerchantProductEdit = Partial<Product> & {
  expectedStockCount?: number;
  expectedRevision?: number;
  variantPhotoUploads?: VariantPhotoUpload[];
};

export interface CartItem {
  id: string;
  product: Product;
  cutLengthCm?: number;
  unavailable?: boolean;
  selectedSize: string;
  selectedColor: string;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  cutLengthCm?: number;
  unitPricePaise?: number;
  lineTotalPaise?: number;
  rollLabel?: string;
  productName: string;
  price: number;
  quantity: number;
  selectedSize: string;
  selectedColor: string;
  image: string;
}

export type OrderSelection = Pick<OrderItem, 'productId' | 'quantity' | 'selectedSize' | 'selectedColor' | 'cutLengthCm'>;

export interface OrderEditInput {
  revision: number;
  lines: Array<Pick<OrderItem, 'quantity' | 'cutLengthCm'>>;
  additions: OrderSelection[];
}

export interface OrderEditPreview {
  order: Order;
  quoteKey: string;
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

export type OrderAction = OrderStatus | 'Start cutting' | 'Confirm cut' | 'Confirm uncut';

export interface Order {
  id: string;
  orderNumber: string;
  sellerId?: string;
  cutState?: 'reserved' | 'cutting' | 'cut' | null;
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
  deliveryLocation?: DeliveryLocation;
  items: OrderItem[];
  totalAmount: number;
  discountAmount: number;
  paymentMethod: string;
  paymentStatus: 'Paid' | 'Cash on Delivery' | 'Pending';
  orderStatus: OrderStatus;
  revision?: number;
  canCustomerChange?: boolean;
  customerChange?: 'edited' | 'cancelled';
  cancelledBy?: 'customer' | 'merchant';
  cancellationRemark?: string;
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
  deliveryPincodes?: string[];
  deliveryLocation?: DeliveryLocation;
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

