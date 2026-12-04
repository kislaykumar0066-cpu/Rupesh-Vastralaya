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
import { INITIAL_PRODUCTS } from '../data/mockData';
import { AuthSession, authApi } from '../lib/supabase';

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
  // Authentication state is restored from the server-owned HttpOnly session.
  authRole: UserRole;
  authStatus: 'loading' | 'anonymous' | 'authenticated';
  authEmail: string | null;
  currentCustomer: Customer | null;
  isLoginModalOpen: boolean;
  loginModalInitialTab: 'customer' | 'admin';
  setIsLoginModalOpen: (open: boolean, initialTab?: 'customer' | 'admin') => void;
  completeAuth: (session: AuthSession, resumePending?: boolean) => void;
  cancelPendingAuth: () => void;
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
    couponCode?: string;
  }) => Promise<Order>;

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
  const [authRole, setAuthRole] = useState<UserRole>(null);
  const [authStatus, setAuthStatus] = useState<'loading' | 'anonymous' | 'authenticated'>('loading');
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [currentCustomer, setCurrentCustomer] = useState<Customer | null>(null);
  const [pendingAuthAction, setPendingAuthAction] = useState<'checkout' | 'account' | null>(() => {
    try { return sessionStorage.getItem('rv_pending_auth_action') as 'checkout' | 'account' | null; } catch { return null; }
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

  const mapSessionCustomer = (session: AuthSession): Customer | null => {
    if (session.role !== 'customer') return null;
    return session.profile || {
      id: session.user.id,
      name: session.user.name || session.user.email.split('@')[0] || 'Customer',
      email: session.user.email,
      phone: '',
      totalOrders: 0,
      totalSpent: 0,
      lastOrderDate: 'Recently',
      status: 'Active',
    };
  };

  const completeAuth = (session: AuthSession, resumePending = true) => {
    setAuthRole(session.role);
    setAuthEmail(session.user.email);
    setCurrentCustomer(mapSessionCustomer(session));
    setAuthStatus('authenticated');
    setIsLoginModalOpenState(false);
    if (!resumePending) cancelPendingAuth();
    if (session.role === 'admin') setCurrentViewState('dashboard');
  };

  const cancelPendingAuth = () => {
    setPendingAuthAction(null);
    try { sessionStorage.removeItem('rv_pending_auth_action'); } catch {}
  };

  const logout = async () => {
    try {
      await authApi.logout();
      showToast('Signed out and server sessions invalidated.', 'info');
    } catch (error) {
      showToast(error instanceof Error ? `Sign out failed: ${error.message}` : 'Sign out failed.', 'warning');
    } finally {
      setAuthRole(null);
      setAuthEmail(null);
      setCurrentCustomer(null);
      setAuthStatus('anonymous');
      setOrders([]);
      setCustomers([]);
      setIsAccountOpenState(false);
      setIsCheckoutOpenState(false);
      if (currentView === 'dashboard' || currentView === 'packages') setCurrentViewState('storefront');
    }
  };

  useEffect(() => {
    // Remove credentials left by the previous browser-only demo authentication.
    for (const key of ['rv_auth_session', 'rv_admin_user_id', 'rv_admin_password']) localStorage.removeItem(key);
    let active = true;
    authApi.getSession().then((session) => {
      if (!active) return;
      if (!session) {
        setAuthStatus('anonymous');
        return;
      }
      completeAuth(session);
    }).catch((error) => {
      if (active) {
        setAuthStatus('anonymous');
        showToast(error instanceof Error ? `Authentication service unavailable: ${error.message}` : 'Authentication service unavailable.', 'warning');
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (authStatus !== 'authenticated' || !authEmail) return;
    let active = true;
    const loadPrivateData = async () => {
      try {
        if (authRole === 'customer') {
          const account = await authApi.account();
          if (active) {
            setCurrentCustomer((current) => current ? { ...current, ...(account.profile || {}) } : account.profile);
            setOrders(account.orders);
          }
        } else if (authRole === 'admin') {
          const [orderResult, customerResult] = await Promise.all([authApi.orders(), authApi.customers()]);
          if (active) {
            setOrders(orderResult.orders);
            setCustomers(customerResult.customers);
          }
        }
      } catch (error) {
        if (active) showToast(error instanceof Error ? error.message : 'Account data could not be loaded.', 'warning');
      }
    };
    void loadPrivateData();
    return () => { active = false; };
  }, [authStatus, authRole, authEmail]);

  useEffect(() => {
    if (authStatus === 'loading' || !pendingAuthAction) return;
    if (authRole === 'customer') {
      const action = pendingAuthAction;
      cancelPendingAuth();
      if (action === 'checkout') setIsCheckoutOpenState(true);
      else setIsAccountOpenState(true);
      return;
    }
    setLoginModalInitialTab('customer');
    setIsLoginModalOpenState(true);
  }, [authStatus, authRole, pendingAuthAction]);

  const requireCustomer = (action: 'checkout' | 'account') => {
    if (authStatus === 'authenticated' && authRole === 'customer') {
      if (action === 'checkout') setIsCheckoutOpenState(true);
      else setIsAccountOpenState(true);
      return;
    }
    setPendingAuthAction(action);
    try { sessionStorage.setItem('rv_pending_auth_action', action); } catch {}
    if (authStatus !== 'loading') {
      setLoginModalInitialTab('customer');
      setIsLoginModalOpenState(true);
    }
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

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('rv_cart_v1');
      return saved ? JSON.parse(saved) as CartItem[] : [];
    } catch { return []; }
  });
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isCheckoutOpen, setIsCheckoutOpenState] = useState<boolean>(false);
  const [placedOrderSuccess, setPlacedOrderSuccess] = useState<Order | null>(null);
  const [activeInvoiceOrder, setActiveInvoiceOrder] = useState<Order | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  // Supabase data is requested through authenticated same-origin API routes.
  const refreshOrdersFromSupabase = async () => {
    const result = await authApi.orders();
    setOrders(result.orders);
    if (authRole === 'admin') {
      const customerResult = await authApi.customers();
      setCustomers(customerResult.customers);
    }
  };

  useEffect(() => {
    try { localStorage.setItem('rv_cart_v1', JSON.stringify(cart)); } catch {}
  }, [cart]);

  const [wishlist, setWishlist] = useState<string[]>(['prod-lw-1', 'prod-gw-1']);
  const [isAccountOpen, setIsAccountOpenState] = useState<boolean>(false);
  const setIsCheckoutOpen = (open: boolean) => {
    if (open) requireCustomer('checkout');
    else setIsCheckoutOpenState(false);
  };
  const setIsAccountOpen = (open: boolean) => {
    if (open) requireCustomer('account');
    else setIsAccountOpenState(false);
  };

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
    try {
      const result = await authApi.updateOrderStatus(orderId, status);
      setOrders((prev) => prev.map((order) => order.id === orderId ? result.order : order));
      showToast(`Order status updated to "${status}"`, 'info');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Order status could not be updated.', 'warning');
    }
  };

  const placeOrder = async (orderInfo: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    address: { street: string; landmark: string; city: string; state: string; pincode: string };
    paymentMethod: string;
    couponCode?: string;
  }): Promise<Order> => {
    if (authStatus !== 'authenticated' || authRole !== 'customer') throw new Error('Sign in as a customer before placing an order.');
    const result = await authApi.placeOrder({
      customerName: orderInfo.customerName,
      customerPhone: orderInfo.customerPhone,
      address: orderInfo.address,
      items: cart.map((item) => ({
        productId: item.product.id,
        productName: item.product.name,
        price: item.product.price,
        quantity: item.quantity,
        selectedSize: item.selectedSize,
        selectedColor: item.selectedColor,
        image: item.product.images[0],
      })),
      paymentMethod: orderInfo.paymentMethod,
      couponCode: orderInfo.couponCode,
    });
    const newOrder = result.order;
    setOrders((previous) => [newOrder, ...previous]);
    cart.forEach((item) => updateStock(item.product.id, Math.max(0, item.product.stockCount - item.quantity)));
    clearCart();
    setPlacedOrderSuccess(newOrder);
    setIsCheckoutOpenState(false);
    showToast(`Order #${newOrder.orderNumber} saved${result.sheetSynced ? ' and synced to Google Sheets' : ''}.`, 'success');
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
        authStatus,
        authEmail,
        currentCustomer,
        isLoginModalOpen,
        loginModalInitialTab,
        setIsLoginModalOpen,
        completeAuth,
        cancelPendingAuth,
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
