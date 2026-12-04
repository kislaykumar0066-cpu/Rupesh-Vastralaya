import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  Product, 
  Order, 
  Customer, 
  CartItem, 
  OrderStatus, 
  ProductCategory, 
  UserRole,
  StoreSettings,
  DEFAULT_STORE_SETTINGS
} from '../types';
import { INITIAL_PRODUCTS, INITIAL_ORDERS, INITIAL_CUSTOMERS } from '../data/mockData';
import { syncOrderToGoogleSheet } from '../config';
import { insertSupabaseOrder, fetchSupabaseOrders, updateSupabaseOrderStatus } from '../lib/supabase';

export type MainView = 'storefront' | 'shop' | 'dashboard' | 'packages';
export type DashboardTab = 'overview' | 'products' | 'orders' | 'inventory' | 'customers' | 'reports' | 'settings';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning';
}

export type CategoryNavFilter =
  | 'All'
  | 'Ladies Wear'
  | 'Sarees & Lehengas'
  | 'Gents Wear'
  | 'Sherwanis & Suits'
  | 'Kids Wear'
  | 'Festive Boys & Girls';

interface ShopContextType {
  // Authentication & Portal Isolation
  authRole: UserRole;
  currentCustomer: Customer | null;
  adminMobile: string | null;
  isLoginModalOpen: boolean;
  loginModalInitialTab: 'customer' | 'admin';
  setIsLoginModalOpen: (open: boolean, initialTab?: 'customer' | 'admin') => void;
  loginAsCustomer: (customer: Customer) => void;
  loginAsAdmin: (mobile?: string) => void;
  logout: () => void;

  // Navigation & Views
  currentView: MainView;
  setCurrentView: (view: MainView) => void;
  selectedCategory: ProductCategory | 'All';
  setSelectedCategory: (category: ProductCategory | 'All') => void;
  activeNavFilter: CategoryNavFilter;
  setActiveNavFilter: (filter: CategoryNavFilter) => void;
  selectedSubcategory: string;
  setSelectedSubcategory: (subcategory: string) => void;
  applyCategoryFilter: (filter: CategoryNavFilter, targetView?: MainView) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  activeDashboardTab: DashboardTab;
  setActiveDashboardTab: (tab: DashboardTab) => void;

  // Products
  products: Product[];
  selectedProduct: Product | null;
  setSelectedProduct: (product: Product | null) => void;
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (id: string, updates: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  updateStock: (id: string, newStock: number) => void;

  // Cart
  cart: CartItem[];
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  addToCart: (product: Product, size: string, color: string, quantity?: number) => void;
  removeFromCart: (cartItemId: string) => void;
  updateCartQuantity: (cartItemId: string, quantity: number) => void;
  clearCart: () => void;
  cartTotal: number;
  cartItemCount: number;

  // Checkout
  isCheckoutOpen: boolean;
  setIsCheckoutOpen: (open: boolean) => void;
  placedOrderSuccess: Order | null;
  setPlacedOrderSuccess: (order: Order | null) => void;
  placeOrder: (orderInfo: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    address: { street: string; landmark: string; city: string; state: string; pincode: string };
    paymentMethod: string;
  }) => Order;

  // Invoice / Bill Modal
  activeInvoiceOrder: Order | null;
  setActiveInvoiceOrder: (order: Order | null) => void;

  // Orders
  orders: Order[];
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  refreshOrdersFromSupabase: () => Promise<void>;

  // Customers
  customers: Customer[];

  // Wishlist & Account
  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  isAccountOpen: boolean;
  setIsAccountOpen: (open: boolean) => void;

  // Store Settings & Dynamic Contact / GSTIN
  storeSettings: StoreSettings;
  updateStoreSettings: (updates: Partial<StoreSettings>) => void;

  // Admin Profile & Settings Modal
  isAdminSettingsModalOpen: boolean;
  setIsAdminSettingsModalOpen: (open: boolean) => void;

  // Toasts
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'info' | 'warning') => void;
  removeToast: (id: string) => void;
}

const ShopContext = createContext<ShopContextType | undefined>(undefined);

export const ShopProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Auth state with session persistence
  const [authRole, setAuthRole] = useState<UserRole>(() => {
    try {
      const saved = localStorage.getItem('rv_auth_session');
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed.role || null;
      }
    } catch {}
    return null;
  });

  const [currentCustomer, setCurrentCustomer] = useState<Customer | null>(() => {
    try {
      const saved = localStorage.getItem('rv_auth_session');
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed.currentCustomer || null;
      }
    } catch {}
    return null;
  });

  const [adminMobile, setAdminMobile] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem('rv_auth_session');
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed.adminMobile || null;
      }
    } catch {}
    return null;
  });

  // Store settings persisted in localStorage
  const [storeSettings, setStoreSettingsState] = useState<StoreSettings>(() => {
    try {
      const saved = localStorage.getItem('rv_store_settings');
      if (saved) {
        return { ...DEFAULT_STORE_SETTINGS, ...JSON.parse(saved) };
      }
    } catch {}
    return DEFAULT_STORE_SETTINGS;
  });

  const updateStoreSettings = (updates: Partial<StoreSettings>) => {
    setStoreSettingsState((prev) => {
      const next = { ...prev, ...updates };
      localStorage.setItem('rv_store_settings', JSON.stringify(next));
      return next;
    });
    showToast('Store settings & GSTIN updated successfully across all invoices and pages!', 'success');
  };

  const [isAdminSettingsModalOpen, setIsAdminSettingsModalOpen] = useState<boolean>(false);

  const [isLoginModalOpen, setIsLoginModalOpenState] = useState<boolean>(false);
  const [loginModalInitialTab, setLoginModalInitialTab] = useState<'customer' | 'admin'>('customer');

  const setIsLoginModalOpen = (open: boolean, initialTab: 'customer' | 'admin' = 'customer') => {
    setLoginModalInitialTab(initialTab);
    setIsLoginModalOpenState(open);
  };

  const loginAsCustomer = (customer: Customer) => {
    setAuthRole('customer');
    setCurrentCustomer(customer);
    setAdminMobile(null);
    localStorage.setItem(
      'rv_auth_session',
      JSON.stringify({ role: 'customer', currentCustomer: customer, adminMobile: null })
    );
  };

  const loginAsAdmin = (mobile?: string) => {
    const adminMob = mobile || storeSettings.mobile;
    setAuthRole('admin');
    setAdminMobile(adminMob);
    setCurrentCustomer(null);
    localStorage.setItem(
      'rv_auth_session',
      JSON.stringify({ role: 'admin', currentCustomer: null, adminMobile: adminMob })
    );
    setCurrentView('dashboard');
  };

  const logout = () => {
    setAuthRole(null);
    setCurrentCustomer(null);
    setAdminMobile(null);
    localStorage.removeItem('rv_auth_session');
    if (currentView === 'dashboard' || currentView === 'packages') {
      setCurrentView('storefront');
    }
    showToast('Signed out successfully', 'info');
  };

  // Views & Navigation
  const [currentView, setCurrentViewState] = useState<MainView>('storefront');
  const [selectedCategory, setSelectedCategoryState] = useState<ProductCategory | 'All'>('All');
  const [activeNavFilter, setActiveNavFilter] = useState<CategoryNavFilter>('All');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeDashboardTab, setActiveDashboardTab] = useState<DashboardTab>('overview');

  // Guard setCurrentView so only admin can access dashboard or packages
  const setCurrentView = (view: MainView) => {
    if (view === 'dashboard' && authRole !== 'admin') {
      showToast('Admin access required. Please sign in with merchant credentials.', 'warning');
      setIsLoginModalOpen(true, 'admin');
      return;
    }
    if (view === 'packages' && authRole !== 'admin') {
      showToast('Business packages are reserved for store admin preview.', 'info');
      return;
    }
    setCurrentViewState(view);
  };

  const setSelectedCategory = (category: ProductCategory | 'All') => {
    setSelectedCategoryState(category);
    setActiveNavFilter(category);
    setSelectedSubcategory('All');
  };

  const applyCategoryFilter = (filter: CategoryNavFilter, targetView?: MainView) => {
    setActiveNavFilter(filter);
    setSelectedSubcategory('All');

    const normalized = filter.toLowerCase();
    if (normalized === 'all') {
      setSelectedCategoryState('All');
    } else if (normalized.includes('ladies') || normalized.includes('sarees') || normalized.includes('lehengas')) {
      setSelectedCategoryState('Ladies Wear');
    } else if (normalized.includes('gents') || normalized.includes('sherwanis') || normalized.includes('suits')) {
      setSelectedCategoryState('Gents Wear');
    } else if (normalized.includes('kids') || normalized.includes('festive')) {
      setSelectedCategoryState('Kids Wear');
    } else {
      setSelectedCategoryState('All');
    }

    if (targetView) {
      setCurrentView(targetView);
      if (targetView === currentView) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (currentView !== 'storefront' && currentView !== 'shop') {
      setCurrentView('shop');
    }
  };

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [placedOrderSuccess, setPlacedOrderSuccess] = useState<Order | null>(null);
  const [activeInvoiceOrder, setActiveInvoiceOrder] = useState<Order | null>(null);

  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);

  // Sync orders from Supabase on start
  const refreshOrdersFromSupabase = async () => {
    try {
      const supaOrders = await fetchSupabaseOrders();
      if (supaOrders && supaOrders.length > 0) {
        // Merge Supabase orders with mock orders ensuring no duplicates by orderNumber
        setOrders((prev) => {
          const map = new Map<string, Order>();
          // Put fetched orders first
          supaOrders.forEach((o) => map.set(o.orderNumber, o));
          // Put previous orders if not in map
          prev.forEach((o) => {
            if (!map.has(o.orderNumber)) {
              map.set(o.orderNumber, o);
            }
          });
          return Array.from(map.values());
        });
      }
    } catch (err) {
      console.warn('Initial Supabase orders sync notice:', err);
    }
  };

  useEffect(() => {
    refreshOrdersFromSupabase();
  }, []);

  const [wishlist, setWishlist] = useState<string[]>(['prod-lw-1', 'prod-gw-1']);
  const [isAccountOpen, setIsAccountOpen] = useState<boolean>(false);

  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    const id = Date.now().toString() + Math.random().toString().slice(2, 6);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, 4000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Cart calculations
  const cartTotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const cartItemCount = cart.reduce((count, item) => count + item.quantity, 0);

  const addToCart = (product: Product, size: string, color: string, quantity = 1) => {
    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.product.id === product.id && item.selectedSize === size && item.selectedColor === color
      );

      if (existingIndex > -1) {
        const updated = [...prev];
        updated[existingIndex].quantity += quantity;
        return updated;
      } else {
        return [
          ...prev,
          {
            id: `${product.id}-${size}-${color}-${Date.now()}`,
            product,
            selectedSize: size,
            selectedColor: color,
            quantity,
          },
        ];
      }
    });

    showToast(`Added "${product.name.slice(0, 28)}..." to your cart!`, 'success');
  };

  const removeFromCart = (cartItemId: string) => {
    setCart((prev) => prev.filter((item) => item.id !== cartItemId));
    showToast('Item removed from cart', 'info');
  };

  const updateCartQuantity = (cartItemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(cartItemId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => (item.id === cartItemId ? { ...item, quantity } : item))
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      const exists = prev.includes(productId);
      if (exists) {
        showToast('Removed from Wishlist', 'info');
        return prev.filter((id) => id !== productId);
      } else {
        showToast('Saved to Wishlist ❤️', 'success');
        return [...prev, productId];
      }
    });
  };

  // Product CRUD
  const addProduct = (newProdData: Omit<Product, 'id'>) => {
    const newProduct: Product = {
      ...newProdData,
      id: `prod-${Date.now()}`,
    };
    setProducts((prev) => [newProduct, ...prev]);
    showToast(`New item "${newProduct.name}" added to catalogue!`, 'success');
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...updates } : p))
    );
    showToast('Product details updated successfully', 'success');
  };

  const deleteProduct = (id: string) => {
    const prod = products.find((p) => p.id === id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
    showToast(`"${prod?.name || 'Product'}" has been deleted`, 'warning');
  };

  const updateStock = (id: string, newStock: number) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          return {
            ...p,
            stockCount: Math.max(0, newStock),
            inStock: newStock > 0,
          };
        }
        return p;
      })
    );
    showToast('Stock quantity updated in inventory', 'info');
  };

  // Orders
  const updateOrderStatus = async (orderId: string, status: OrderStatus) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, orderStatus: status } : o))
    );

    if (targetOrder) {
      // Async update in Supabase orders table
      updateSupabaseOrderStatus(orderId, targetOrder.orderNumber, status).catch(() => {});
    }

    showToast(`Order status updated to "${status}"`, 'info');
  };

  const placeOrder = (orderInfo: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    address: { street: string; landmark: string; city: string; state: string; pincode: string };
    paymentMethod: string;
  }): Order => {
    const newOrder: Order = {
      id: `ord-${Date.now()}`,
      orderNumber: `RV-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      customerName: orderInfo.customerName,
      customerPhone: orderInfo.customerPhone,
      customerEmail: orderInfo.customerEmail,
      shippingAddress: orderInfo.address,
      items: cart.map((c) => ({
        productId: c.product.id,
        productName: c.product.name,
        price: c.product.price,
        quantity: c.quantity,
        selectedSize: c.selectedSize,
        selectedColor: c.selectedColor,
        image: c.product.images[0],
      })),
      totalAmount: cartTotal,
      discountAmount: cartTotal > 2000 ? 200 : 0,
      paymentMethod: orderInfo.paymentMethod,
      paymentStatus: orderInfo.paymentMethod.includes('Cash') ? 'Cash on Delivery' : 'Paid',
      orderStatus: 'Order Placed',
      deliveryDateEstimated: 'In 2-3 business days across Hajipur / Vaishali',
    };

    setOrders((prev) => [newOrder, ...prev]);

    // Save order to Supabase orders table
    insertSupabaseOrder(newOrder).catch((err) => {
      console.warn('insertSupabaseOrder background call:', err);
    });

    // Update or add customer in customer list
    setCustomers((prev) => {
      const existing = prev.find((c) => c.phone === orderInfo.customerPhone || c.email === orderInfo.customerEmail);
      if (existing) {
        return prev.map((c) =>
          c.id === existing.id
            ? {
                ...c,
                totalOrders: c.totalOrders + 1,
                totalSpent: c.totalSpent + cartTotal,
                lastOrderDate: 'Just now',
              }
            : c
        );
      } else {
        return [
          {
            id: `cust-${Date.now()}`,
            name: orderInfo.customerName,
            email: orderInfo.customerEmail,
            phone: orderInfo.customerPhone,
            street: orderInfo.address.street,
            landmark: orderInfo.address.landmark,
            city: orderInfo.address.city,
            pincode: orderInfo.address.pincode,
            state: orderInfo.address.state,
            totalOrders: 1,
            totalSpent: cartTotal,
            lastOrderDate: 'Just now',
            status: 'New',
          },
          ...prev,
        ];
      }
    });

    // Deduct stock
    cart.forEach((item) => {
      updateStock(item.product.id, Math.max(0, item.product.stockCount - item.quantity));
    });

    // Ensure customer session is active in header badge & order tracking
    if (!currentCustomer) {
      const cleanPhone = orderInfo.customerPhone.replace(/\D/g, '').slice(-10);
      const activeCust: Customer = {
        id: `cust-${cleanPhone || Date.now()}`,
        name: orderInfo.customerName,
        email: orderInfo.customerEmail,
        phone: cleanPhone,
        street: orderInfo.address.street,
        landmark: orderInfo.address.landmark,
        city: orderInfo.address.city,
        pincode: orderInfo.address.pincode,
        state: orderInfo.address.state,
        totalOrders: 1,
        totalSpent: cartTotal,
        lastOrderDate: 'Just now',
        status: 'Active',
      };
      loginAsCustomer(activeCust);
    }

    clearCart();
    setPlacedOrderSuccess(newOrder);
    setIsCheckoutOpen(false);

    // Automatically sync new order to permanently active Google Sheet Webhook
    syncOrderToGoogleSheet({
      timestamp: new Date().toISOString(),
      action: 'NEW_ORDER',
      orderNumber: newOrder.orderNumber,
      orderDate: newOrder.date,
      customerName: newOrder.customerName,
      customerPhone: newOrder.customerPhone,
      customerEmail: newOrder.customerEmail,
      deliveryStreet: newOrder.shippingAddress.street,
      deliveryCity: newOrder.shippingAddress.city,
      deliveryPincode: newOrder.shippingAddress.pincode,
      totalAmount: newOrder.totalAmount,
      paymentMethod: newOrder.paymentMethod,
      paymentStatus: newOrder.paymentStatus,
      orderStatus: newOrder.orderStatus,
      itemsCount: newOrder.items.length,
      itemsSummary: newOrder.items.map((it) => `${it.productName} (${it.selectedSize}/${it.selectedColor} x${it.quantity})`).join('; '),
      storeLocation: 'Shubhai Chowk, Mahua Road, Hajipur, Bihar 844102',
    });

    showToast(`Order #${newOrder.orderNumber} placed & saved to Supabase!`, 'success');
    return newOrder;
  };

  // Scroll to top on view change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentView]);

  return (
    <ShopContext.Provider
      value={{
        authRole,
        currentCustomer,
        adminMobile,
        isLoginModalOpen,
        loginModalInitialTab,
        setIsLoginModalOpen,
        loginAsCustomer,
        loginAsAdmin,
        logout,
        currentView,
        setCurrentView,
        selectedCategory,
        setSelectedCategory,
        activeNavFilter,
        setActiveNavFilter,
        selectedSubcategory,
        setSelectedSubcategory,
        applyCategoryFilter,
        searchQuery,
        setSearchQuery,
        activeDashboardTab,
        setActiveDashboardTab,
        products,
        selectedProduct,
        setSelectedProduct,
        addProduct,
        updateProduct,
        deleteProduct,
        updateStock,
        cart,
        isCartOpen,
        setIsCartOpen,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        cartTotal,
        cartItemCount,
        isCheckoutOpen,
        setIsCheckoutOpen,
        placedOrderSuccess,
        setPlacedOrderSuccess,
        activeInvoiceOrder,
        setActiveInvoiceOrder,
        placeOrder,
        orders,
        updateOrderStatus,
        refreshOrdersFromSupabase,
        customers,
        wishlist,
        toggleWishlist,
        isAccountOpen,
        setIsAccountOpen,
        storeSettings,
        updateStoreSettings,
        isAdminSettingsModalOpen,
        setIsAdminSettingsModalOpen,
        toasts,
        showToast,
        removeToast,
      }}
    >
      {children}
    </ShopContext.Provider>
  );
};

export const useShop = () => {
  const context = useContext(ShopContext);
  if (!context) {
    throw new Error('useShop must be used within a ShopProvider');
  }
  return context;
};
