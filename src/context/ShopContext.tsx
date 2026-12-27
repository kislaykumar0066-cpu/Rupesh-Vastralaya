import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  Product, 
  Order, 
  Customer, 
  CartItem, 
  DeliveryLocation,
  MerchantProductDraft,
  MerchantProductEdit,
  OrderAction,
  ProductCategory, 
  UserRole,
  StoreSettings,
  DEFAULT_STORE_SETTINGS
} from '../types';
import { ApiError, AuthSession, authApi } from '../lib/auth';
import { cartItemProblem, cartItemQuantityLimit, cartLinePaise, PRIMARY_SHOP, sellerIdOf } from '../lib/marketplace';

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

type BuyNowSelection = Pick<CartItem, 'selectedSize' | 'selectedColor' | 'cutLengthCm'> & { productId: string };
type CartAddition = { added: boolean; message: string };
type ProductDetailOptions = { color?: string; focusColors?: boolean };

interface ShopContextType {
  // Authentication state is restored from the server-owned HttpOnly session.
  authRole: UserRole;
  authStatus: 'loading' | 'anonymous' | 'authenticated';
  authEmail: string | null;
  merchantWorkspace: string | null;
  merchantDataState: 'loading' | 'ready' | 'error';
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
  selectedProductOptions?: ProductDetailOptions;
  setSelectedProduct: (product: Product | null, options?: ProductDetailOptions) => void;
  addProduct: (product: MerchantProductDraft) => Promise<boolean>;
  updateProduct: (id: string, updates: MerchantProductEdit) => Promise<boolean>;
  deleteProduct: (id: string) => Promise<boolean>;
  updateStock: (id: string, delta: -1 | 1) => Promise<boolean>;

  // Cart
  cart: CartItem[];
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  addToCart: (product: Product, size: string, color: string, quantity?: number, cutLengthCm?: number) => CartAddition;
  removeFromCart: (cartItemId: string) => void;
  updateCartQuantity: (cartItemId: string, quantity: number) => void;
  clearCart: () => void;
  cartTotal: number;
  cartItemCount: number;

  // Checkout
  isCheckoutOpen: boolean;
  setIsCheckoutOpen: (open: boolean) => void;
  checkoutSellerId: string;
  checkoutItems: CartItem[];
  deliveryPoint: DeliveryLocation | null;
  setDeliveryPoint: (point: DeliveryLocation | null) => void;
  startSellerCheckout: (seller: string, selection?: BuyNowSelection) => void;
  placedOrderSuccess: Order | null;
  setPlacedOrderSuccess: (order: Order | null) => void;
  placeOrder: (orderInfo: {
    customerName: string;
    customerPhone: string;
    address: { street: string; landmark: string; city: string; state: string; pincode: string };
    deliveryLocation?: DeliveryLocation;
    paymentMethod: string;
    couponCode?: string;
    expectedTotalPaise: number;
    repeatOf?: string;
  }) => Promise<Order>;

  // Invoice / Bill Modal
  activeInvoiceOrder: Order | null;
  setActiveInvoiceOrder: (order: Order | null) => void;

  // Orders
  orders: Order[];
  updateOrderStatus: (orderId: string, status: OrderAction, revision?: number, remark?: string) => Promise<boolean>;
  cancelCustomerOrder: (id: string, revision: number, remark?: string) => Promise<void>;
  refreshOrdersFromFirestore: () => Promise<void>;
  retryOrderSheets: (orderId: string) => Promise<void>;

  // Customers
  customers: Customer[];

  // Wishlist & Account
  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  isAccountOpen: boolean;
  setIsAccountOpen: (open: boolean) => void;

  // Store Settings & Dynamic Contact / GSTIN
  storeSettings: StoreSettings;
  updateStoreSettings: (updates: Partial<StoreSettings>) => Promise<boolean>;

  // Admin Profile & Settings Modal
  isAdminSettingsModalOpen: boolean;
  setIsAdminSettingsModalOpen: (open: boolean) => void;

  // Toasts
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'info' | 'warning') => void;
  removeToast: (id: string) => void;
}

const ShopContext = createContext<ShopContextType | undefined>(undefined);

export const ShopProvider: React.FC<{ children: React.ReactNode; merchantOnly?: boolean }> = ({ children, merchantOnly = false }) => {
  const [authRole, setAuthRole] = useState<UserRole>(null);
  const [authStatus, setAuthStatus] = useState<'loading' | 'anonymous' | 'authenticated'>('loading');
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [merchantWorkspace, setMerchantWorkspace] = useState<string | null>(null);
  const [merchantDataState, setMerchantDataState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [merchantProducts, setMerchantProducts] = useState<Product[]>([]);
  const [merchantSettings, setMerchantSettings] = useState<Partial<StoreSettings>>({});
  const [currentCustomer, setCurrentCustomer] = useState<Customer | null>(null);
  const [deliveryPoint, setDeliveryPoint] = useState<DeliveryLocation | null>(null);
  const [pendingAuthAction, setPendingAuthAction] = useState<'checkout' | 'account' | null>(() => {
    if (merchantOnly) return null;
    try { return sessionStorage.getItem('rv_pending_auth_action') as 'checkout' | 'account' | null; } catch { return null; }
  });

  // Store settings persisted in localStorage
  const [publicStoreSettings] = useState<StoreSettings>(() => {
    try {
      const saved = localStorage.getItem('rv_store_settings');
      if (saved) {
        return { ...DEFAULT_STORE_SETTINGS, ...JSON.parse(saved) };
      }
    } catch {}
    return DEFAULT_STORE_SETTINGS;
  });

  const updateStoreSettings = async (updates: Partial<StoreSettings>) => {
    try {
      const { settings } = await authApi.saveMerchantSettings(updates);
      setMerchantSettings(settings);
      showToast('Store settings saved.', 'success');
      return true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Store settings could not be saved.', 'warning');
      return false;
    }
  };

  const [isAdminSettingsModalOpen, setIsAdminSettingsModalOpen] = useState<boolean>(false);

  const [isLoginModalOpen, setIsLoginModalOpenState] = useState<boolean>(false);
  const [loginModalInitialTab, setLoginModalInitialTab] = useState<'customer' | 'admin'>('customer');

  const setIsLoginModalOpen = (open: boolean, initialTab: 'customer' | 'admin' = 'customer') => {
    if (open && initialTab === 'admin') { window.location.assign('/merchant/'); return; }
    setLoginModalInitialTab('customer');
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
    if (authEmail && authEmail !== session.user.email) setDeliveryPoint(null);
    setMerchantWorkspace(session.workspace ?? null);
    setAuthRole(session.role);
    setAuthEmail(session.user.email);
    setCurrentCustomer(mapSessionCustomer(session));
    setAuthStatus('authenticated');
    setIsLoginModalOpenState(false);
    if (!resumePending) cancelPendingAuth();
    if (session.role === 'admin') setCurrentViewState('dashboard');
  };

  const cancelPendingAuth = (resumeCheckout = false) => {
    setPendingAuthAction(null);
    try { sessionStorage.removeItem('rv_pending_auth_action'); } catch {}
    if (!resumeCheckout) saveBuyNowSelection(null);
  };

  const logout = async () => {
    try {
      await authApi.logout();
      showToast('Signed out and server session invalidated.', 'info');
      setAuthRole(null);
      setAuthEmail(null);
      setCurrentCustomer(null);
      setDeliveryPoint(null);
      setMerchantWorkspace(null);
      setMerchantProducts([]);
      setMerchantSettings({});
      setMerchantDataState('loading');
      setActiveInvoiceOrder(null);
      setIsAdminSettingsModalOpen(false);
      setAuthStatus('anonymous');
      setOrders([]);
      setCustomers([]);
      setIsAccountOpen(false);
      setIsCheckoutOpen(false);
      if (currentView === 'dashboard' || currentView === 'packages') setCurrentViewState('storefront');
    } catch (error) {
      showToast(error instanceof Error ? 'Sign out failed. The server session was not cleared.' : 'Sign out failed.', 'warning');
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
            acceptOrderSnapshot(account.orders);
          }
        } else if (authRole === 'admin') {
          setMerchantDataState('loading');
          const [orderResult, customerResult, workspace] = await Promise.all([
            authApi.orders(), authApi.customers(), authApi.merchantWorkspace(),
          ]);
          if (active) {
            acceptOrderSnapshot(orderResult.orders);
            setCustomers(customerResult.customers);
            setMerchantProducts(workspace.products);
            setMerchantSettings(workspace.settings);
            setMerchantDataState('ready');
          }
        }
      } catch (error) {
        if (active && authRole === 'admin') setMerchantDataState('error');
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
      cancelPendingAuth(action === 'checkout');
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
  const inMerchantView = merchantOnly || currentView === 'dashboard';
  const storeSettings = inMerchantView
    ? { ...(merchantWorkspace === 'rupesh-vastralaya' ? DEFAULT_STORE_SETTINGS : {
      storeName: 'Your store', email: '', mobile: '', gstNumber: '', address: '', city: '', state: '', pincode: '',
    }), ...merchantSettings }
    : publicStoreSettings;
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

  const [publicProducts, setPublicProducts] = useState<Product[]>([]);
  const products = inMerchantView ? merchantProducts : publicProducts;
  const [selectedProduct, setSelectedProductState] = useState<Product | null>(null);
  const [selectedProductOptions, setSelectedProductOptions] = useState<ProductDetailOptions>();
  const setSelectedProduct = (product: Product | null, options?: ProductDetailOptions) => {
    setSelectedProductState(product);
    setSelectedProductOptions(product ? options : undefined);
    const url = new URL(window.location.href);
    if (product) url.searchParams.set('product', product.id);
    else url.searchParams.delete('product');
    window.history.replaceState(null, '', url);
  };

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('rv_cart_v1');
      return saved ? JSON.parse(saved) as CartItem[] : [];
    } catch { return []; }
  });
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isCheckoutOpen, setIsCheckoutOpenState] = useState<boolean>(false);
  const [checkoutSellerId, setCheckoutSellerId] = useState(() => {
    try { return sessionStorage.getItem('rv_checkout_seller') || PRIMARY_SHOP; } catch { return PRIMARY_SHOP; }
  });
  const [buyNowSelection, setBuyNowSelection] = useState<BuyNowSelection | null>(() => {
    try {
      const saved = sessionStorage.getItem('rv_buy_now_selection');
      return saved && sessionStorage.getItem('rv_pending_auth_action') === 'checkout' ? JSON.parse(saved) : null;
    } catch { return null; }
  });
  const [placedOrderSuccess, setPlacedOrderSuccess] = useState<Order | null>(null);
  const [activeInvoiceOrder, setActiveInvoiceOrder] = useState<Order | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const latestOrders = useRef<Order[]>([]);
  useEffect(() => { latestOrders.current = orders; }, [orders]);

  const acceptOrderSnapshot = (snapshot: Order[]) => {
    setOrders((current) => {
      const byId = new Map(current.map((order) => [order.id, order]));
      return snapshot.map((order) => {
        const previous = byId.get(order.id);
        return previous && (previous.revision ?? 0) > (order.revision ?? 0) ? previous : order;
      });
    });
  };

  const acceptOrderUpdate = (updated: Order) => {
    setOrders((current) => current.map((order) => order.id === updated.id &&
      (updated.revision ?? 0) >= (order.revision ?? 0) ? updated : order));
  };

  const acceptMerchantStock = (snapshot: Product[]) => {
    setMerchantProducts((current) => {
      const byId = new Map(current.map((product) => [product.id, product]));
      return snapshot.map((product) => {
        const previous = byId.get(product.id);
        return previous && (previous.stockRevision ?? 0) > (product.stockRevision ?? 0) ? previous : product;
      });
    });
  };

  // Firestore data is requested through authenticated same-origin API routes.
  const refreshOrdersFromFirestore = async () => {
    const result = await authApi.orders();
    acceptOrderSnapshot(result.orders);
    if (authRole === 'admin') {
      const [customerResult, workspace] = await Promise.all([authApi.customers(), authApi.merchantWorkspace()]);
      setCustomers(customerResult.customers);
      acceptMerchantStock(workspace.products);
    }
  };

  useEffect(() => {
    try { localStorage.setItem('rv_cart_v1', JSON.stringify(cart)); } catch {}
  }, [cart]);

  const pendingCatalog = useRef<Promise<void> | null>(null);
  const fetchCatalog = async () => {
    const { products: catalog } = await authApi.catalog();
    const byId = new Map(catalog.map((product) => [product.id, product]));
    setPublicProducts(catalog);
    const requested = new URLSearchParams(window.location.search).get('product');
    if (requested) setSelectedProductState(byId.get(requested) ?? null);
    setCart((previous) => previous.map((item) => {
      const updated = byId.get(item.product.id);
      return updated ? { ...item, product: updated, unavailable: false } : { ...item, unavailable: true };
    }));
  };

  const refreshCatalog = () => {
    if (pendingCatalog.current) return pendingCatalog.current;
    const request = fetchCatalog().finally(() => { pendingCatalog.current = null; });
    pendingCatalog.current = request;
    return request;
  };

  useEffect(() => {
    if (merchantOnly || inMerchantView) return;
    void refreshCatalog().catch(() => showToast('The catalog is temporarily unavailable. Refresh the page to retry.', 'warning'));
    const refreshVisibleCatalog = () => {
      if (document.visibilityState === 'visible') void refreshCatalog().catch(() => {});
    };
    const timer = window.setInterval(refreshVisibleCatalog, 60_000);
    document.addEventListener('visibilitychange', refreshVisibleCatalog);
    window.addEventListener('focus', refreshVisibleCatalog);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshVisibleCatalog);
      window.removeEventListener('focus', refreshVisibleCatalog);
    };
  }, [merchantOnly, inMerchantView]);

  const [wishlist, setWishlist] = useState<string[]>(['prod-lw-1', 'prod-gw-1']);
  const [isAccountOpen, setIsAccountOpenState] = useState<boolean>(false);
  const saveBuyNowSelection = (selection: BuyNowSelection | null) => {
    setBuyNowSelection(selection);
    try {
      if (selection) sessionStorage.setItem('rv_buy_now_selection', JSON.stringify(selection));
      else sessionStorage.removeItem('rv_buy_now_selection');
    } catch {}
  };
  const startSellerCheckout = (seller: string, selection?: BuyNowSelection) => {
    saveBuyNowSelection(selection ?? null);
    setCheckoutSellerId(seller);
    try { sessionStorage.setItem('rv_checkout_seller', seller); } catch {}
    requireCustomer('checkout');
  };
  const setIsCheckoutOpen = (open: boolean) => {
    if (open) requireCustomer('checkout');
    else {
      setIsCheckoutOpenState(false);
      saveBuyNowSelection(null);
    }
  };
  const setIsAccountOpen = (open: boolean) => {
    if (open) requireCustomer('account');
    else setIsAccountOpenState(false);
  };

  const merchantOrderView = authRole === 'admin' && merchantDataState === 'ready' &&
    ['overview', 'orders', 'inventory', 'products'].includes(activeDashboardTab) ? activeDashboardTab : null;
  const watchingCustomerOrders = authRole === 'customer' && isAccountOpen;
  useEffect(() => {
    if (authStatus !== 'authenticated' || !(watchingCustomerOrders || merchantOrderView)) return;
    const controller = new AbortController();
    let loading = false;
    let refreshInventory = false;
    const sync = async () => {
      if (loading || document.visibilityState !== 'visible') return;
      loading = true;
      try {
        const result = await authApi.orders(controller.signal);
        if (controller.signal.aborted) return;
        const known = new Map(latestOrders.current.map((order) => [order.id, order.revision ?? 0]));
        refreshInventory ||= Boolean(merchantOrderView && result.orders.some((order) =>
          order.customerChange && (order.revision ?? 0) > (known.get(order.id) ?? 0)));
        acceptOrderSnapshot(result.orders);
        if (refreshInventory) {
          const workspace = await authApi.merchantWorkspace(controller.signal);
          if (!controller.signal.aborted) acceptMerchantStock(workspace.products);
          refreshInventory = false;
        }
      } catch (error) {
        if (!controller.signal.aborted && merchantOrderView && error instanceof ApiError && error.status === 401) {
          window.location.reload();
        }
        // The next refresh will retry while this view is open.
      } finally {
        loading = false;
      }
    };
    void sync();
    const timer = window.setInterval(sync, 15_000);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [authStatus, authEmail, watchingCustomerOrders, merchantOrderView]);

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
  const cartTotal = cart.reduce((sum, item) => sum + cartLinePaise(item), 0) / 100;
  const cartItemCount = cart.reduce((count, item) => count + item.quantity, 0);

  const addToCart = (product: Product, size: string, color: string, quantity = 1, cutLengthCm?: number): CartAddition => {
    const selectedSize = product.sizes.length ? size : 'Standard';
    const selectedColor = product.colors.length ? color : 'Standard';
    const candidate = { id: crypto.randomUUID(), product, selectedSize, selectedColor, quantity, cutLengthCm };
    const merge = (items: CartItem[]) => {
      const existing = cutLengthCm === undefined ? items.find((item) =>
        item.cutLengthCm === undefined && item.product.id === product.id &&
        item.selectedSize === selectedSize && item.selectedColor === selectedColor) : undefined;
      return existing ? { ...candidate, id: existing.id, quantity: existing.quantity + quantity } : candidate;
    };
    const item = merge(cart);
    const problem = cartItemProblem(item, cart);
    if (problem) {
      const reachedLimit = item.id !== candidate.id && !cartItemProblem({ ...item, quantity: item.quantity - quantity }, cart);
      return { added: false, message: reachedLimit ? 'Your cart has reached the quantity limit for this option.' : problem };
    }
    setCart((previous) => {
      const item = merge(previous);
      if (cartItemProblem(item, previous)) return previous;
      return item.id === candidate.id ? [...previous, item] :
        previous.map((line) => line.id === item.id ? item : line);
    });
    return { added: true, message: 'Added to your cart.' };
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
    setCart((previous) => previous.map((item) => {
      if (item.id !== cartItemId || item.cutLengthCm !== undefined) return item;
      if (quantity > item.quantity && (item.unavailable || quantity > cartItemQuantityLimit(item, previous))) return item;
      return { ...item, quantity };
    }));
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
  const addProduct = async (newProduct: MerchantProductDraft) => {
    try {
      const { product } = await authApi.addMerchantProduct(newProduct);
      setMerchantProducts((previous) => [product, ...previous]);
      showToast(`"${product.name}" added to inventory.`, 'success');
      return true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Product could not be added.', 'warning');
      return false;
    }
  };

  const updateProduct = async (id: string, updates: MerchantProductEdit | { stockDelta: -1 | 1 }) => {
    try {
      const { product } = await authApi.updateMerchantProduct(id, updates);
      setMerchantProducts((previous) => previous.map((item) => item.id === id ? product : item));
      showToast('Inventory saved.', 'success');
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        const workspace = await authApi.merchantWorkspace().catch(() => null);
        if (workspace) setMerchantProducts(workspace.products);
      }
      showToast(error instanceof Error ? error.message : 'Product could not be updated.', 'warning');
      return false;
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await authApi.archiveMerchantProduct(id);
      setMerchantProducts((previous) => previous.filter((item) => item.id !== id));
      showToast('Product archived.', 'success');
      return true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Product could not be archived.', 'warning');
      return false;
    }
  };

  const updateStock = (id: string, delta: -1 | 1) => updateProduct(id, { stockDelta: delta });

  // Orders
  const cancelCustomerOrder = async (id: string, revision: number, remark?: string) => {
    const { order } = await authApi.cancelCustomerOrder(id, revision, remark);
    acceptOrderUpdate(order);
    void refreshCatalog().catch(() => {});
    showToast('Order cancelled.', 'success');
  };

  const updateOrderStatus = async (orderId: string, status: OrderAction, revision?: number, remark?: string) => {
    try {
      const result = await authApi.updateOrderStatus(orderId, status, revision, remark);
      acceptOrderUpdate(result.order);
      showToast(`Order status updated to "${status}"`, 'info');
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'ORDER_CHANGED') void refreshOrdersFromFirestore().catch(() => {});
      showToast(error instanceof Error ? error.message : 'Order status could not be updated.', 'warning');
      return false;
    }
  };

  const retryOrderSheets = async (id: string) => {
    try {
      const { order } = await authApi.retryOrderSheets(id);
      acceptOrderUpdate(order);
      const synced = order.sheetsStatus === 'synced';
      showToast(synced ? 'Order exported to Google Sheets.' : 'Sheets export is pending. Try again shortly.', synced ? 'success' : 'warning');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Sheets export could not be retried.', 'warning');
    }
  };

  const buyNowProduct = buyNowSelection && publicProducts.find((product) => product.id === buyNowSelection.productId);
  const checkoutItems: CartItem[] = buyNowSelection
    ? (buyNowProduct && sellerIdOf(buyNowProduct) === checkoutSellerId ? [{
        id: buyNowProduct.id,
        product: buyNowProduct,
        quantity: 1,
        selectedSize: buyNowSelection.selectedSize,
        selectedColor: buyNowSelection.selectedColor,
        cutLengthCm: buyNowSelection.cutLengthCm,
      }] : [])
    : cart.filter((item) => sellerIdOf(item.product) === checkoutSellerId);

  const placeOrder = async (orderInfo: {
    customerName: string;
    customerPhone: string;
    address: { street: string; landmark: string; city: string; state: string; pincode: string };
    deliveryLocation?: DeliveryLocation;
    paymentMethod: string;
    couponCode?: string;
    expectedTotalPaise: number;
    repeatOf?: string;
  }): Promise<Order> => {
    if (authStatus !== 'authenticated' || authRole !== 'customer') throw new Error('Sign in as a customer before placing an order.');
    const selected = checkoutItems;
    if (!selected.length || selected.some((item) => cartItemProblem(item, selected))) {
      throw new Error('Review the available options and quantities before placing this order.');
    }
    const result = await authApi.placeOrder({
      ...orderInfo, sellerId: checkoutSellerId,
      items: selected.map((item) => ({
        productId: item.product.sourceId ?? item.product.id,
        quantity: item.quantity,
        cutLengthCm: item.cutLengthCm,
        selectedSize: item.product.sizes.length ? item.selectedSize : '',
        selectedColor: item.product.colors.length ? item.selectedColor : '',
      })),
    }).catch(async (error) => {
      if (error instanceof ApiError && error.status === 409 && error.code !== 'MATCHING_OPEN_ORDER') {
        await refreshCatalog().catch(() => {});
      }
      throw error;
    });
    const newOrder = result.order;
    setOrders((previous) => [newOrder, ...previous.filter((order) => order.id !== newOrder.id)]);
    if (!buyNowSelection) {
      const purchasedIds = new Set(selected.map((item) => item.id));
      setCart((prior) => prior.filter((item) => !purchasedIds.has(item.id)));
    }
    result.complete();
    void refreshCatalog().catch(() => {});
    setPlacedOrderSuccess(newOrder);
    setIsCheckoutOpen(false);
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
        merchantWorkspace,
        merchantDataState,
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
        selectedProductOptions,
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
        checkoutSellerId,
        checkoutItems,
        deliveryPoint,
        setDeliveryPoint,
        startSellerCheckout,
        placedOrderSuccess,
        setPlacedOrderSuccess,
        activeInvoiceOrder,
        setActiveInvoiceOrder,
        placeOrder,
        orders,
        updateOrderStatus,
        cancelCustomerOrder,
        refreshOrdersFromFirestore,
        retryOrderSheets,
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
