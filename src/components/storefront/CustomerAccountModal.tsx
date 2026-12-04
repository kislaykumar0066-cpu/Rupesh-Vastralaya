import React, { useState } from 'react';
import { 
  X, 
  User, 
  Package, 
  MapPin, 
  Heart, 
  Phone, 
  Truck, 
  Trash2,
  ShoppingCart,
  FileText,
  CheckCircle2,
  Check,
  Clock,
  Sparkles,
  ShieldCheck,
  RefreshCw,
  Search,
  ArrowRight,
  Loader2,
  ShoppingBag
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { OrderStatus, Customer } from '../../types';
import { findCustomerByPhone, fetchCustomerOrdersByPhone } from '../../lib/supabase';

const TRACKING_STEPS: { status: OrderStatus; label: string; desc: string }[] = [
  { status: 'Order Placed', label: 'Order Placed', desc: 'Received at Shubhai Chowk' },
  { status: 'Packed', label: 'Packed', desc: 'Quality checked & packed' },
  { status: 'Out for Delivery', label: 'Out for Delivery', desc: 'With local courier partner' },
  { status: 'Delivered', label: 'Delivered', desc: 'Handed over to customer' },
];

const getStepIndex = (status: OrderStatus): number => {
  switch (status) {
    case 'Order Placed':
    case 'Pending':
      return 0;
    case 'Processing':
    case 'Packed':
      return 1;
    case 'Shipped':
    case 'Out for Delivery':
      return 2;
    case 'Delivered':
      return 3;
    case 'Cancelled':
      return -1;
    default:
      return 0;
  }
};

export const CustomerAccountModal: React.FC = () => {
  const { 
    isAccountOpen, 
    setIsAccountOpen, 
    orders, 
    wishlist, 
    products, 
    toggleWishlist, 
    addToCart,
    setActiveInvoiceOrder,
    currentCustomer,
    loginAsCustomer,
    logout,
    refreshOrdersFromSupabase,
    showToast,
    setCurrentView
  } = useShop();

  const [activeTab, setActiveTab] = useState<'orders' | 'profile' | 'addresses' | 'wishlist'>('orders');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Phone lookup state for returning visitors without an active session
  const [lookupPhone, setLookupPhone] = useState('');
  const [isSearchingLookup, setIsSearchingLookup] = useState(false);
  const [lookupError, setLookupError] = useState('');

  if (!isAccountOpen) return null;

  // Handle mobile number lookup
  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    const clean = lookupPhone.replace(/\D/g, '').slice(-10);
    if (clean.length !== 10) {
      setLookupError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setIsSearchingLookup(true);

    try {
      // 1. Check Supabase `customers` table
      const foundCust = await findCustomerByPhone(clean);
      // 2. Fetch past orders from Supabase `orders` table
      const supabaseOrders = await fetchCustomerOrdersByPhone(clean);

      // Check existing in-memory orders as well
      const localOrders = orders.filter((o) => {
        const oPhone = o.customerPhone.replace(/\D/g, '').slice(-10);
        return oPhone === clean;
      });

      const totalFoundOrders = supabaseOrders.length > 0 ? supabaseOrders.length : localOrders.length;

      if (foundCust || totalFoundOrders > 0) {
        const customerProfile: Customer = foundCust || {
          id: `cust-${clean}`,
          name: localOrders[0]?.customerName || 'Valued Shopper',
          phone: clean,
          email: localOrders[0]?.customerEmail || '',
          street: localOrders[0]?.shippingAddress.street || 'Shubhai Chowk',
          landmark: localOrders[0]?.shippingAddress.landmark || '',
          city: localOrders[0]?.shippingAddress.city || 'Hajipur',
          pincode: localOrders[0]?.shippingAddress.pincode || '844102',
          state: localOrders[0]?.shippingAddress.state || 'Bihar',
          totalOrders: totalFoundOrders,
          totalSpent: 0,
          lastOrderDate: 'Recently',
          status: 'Active',
        };

        loginAsCustomer(customerProfile);
        showToast(`Orders loaded for +91 ${clean}! Welcome back, ${customerProfile.name}.`, 'success');
      } else {
        setLookupError(`No orders found for +91 ${clean} yet. Place an order or check your number.`);
      }
    } catch (err) {
      console.warn('Lookup error:', err);
      setLookupError('Could not connect to database. Please check your connection and try again.');
    } finally {
      setIsSearchingLookup(false);
    }
  };

  const wishlistedProducts = products.filter((p) => wishlist.includes(p.id));

  // Determine customer info
  const customerName = currentCustomer?.name || 'Customer';
  const customerPhone = currentCustomer?.phone ? currentCustomer.phone.replace(/\D/g, '').slice(-10) : '';
  const customerEmail = currentCustomer?.email || '';
  const customerStreet = currentCustomer?.street || 'Shubhai Chowk, Mahua Road';
  const customerLandmark = currentCustomer?.landmark || '';
  const customerCity = currentCustomer?.city || 'Hajipur';
  const customerPincode = currentCustomer?.pincode || '844102';
  const customerState = currentCustomer?.state || 'Bihar';

  const customerInitials = customerName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'RV';

  // Filter orders for this customer if a customer phone is known
  const cleanPhone = customerPhone.replace(/\D/g, '').slice(-10);
  const customerOrders = orders.filter((o) => {
    if (!cleanPhone) return true;
    const oPhone = o.customerPhone.replace(/\D/g, '').slice(-10);
    return oPhone === cleanPhone || o.customerName.toLowerCase() === customerName.toLowerCase();
  });

  const displayedOrders = customerOrders;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshOrdersFromSupabase();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in">
      <div 
        className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 relative flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="p-4 sm:p-6 bg-brand-900 text-white flex items-center justify-between border-b border-brand-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-brand-500 border-2 border-gold-400 flex items-center justify-center font-bold text-lg text-white shadow shrink-0">
              {currentCustomer ? customerInitials : <Package className="w-6 h-6 text-gold-300" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold">
                  {currentCustomer ? customerName : 'My Orders & Delivery Tracker'}
                </h2>
                {currentCustomer && (
                  <span className="text-[10px] bg-gold-400 text-slate-950 px-2 py-0.5 rounded-full font-black flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5" />
                    <span>Customer Profile</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-brand-200 flex items-center gap-2">
                <span>Rupesh Vastralaya &bull; Shubhai Chowk, Hajipur</span>
                {customerPhone && (
                  <>
                    <span>&bull;</span>
                    <span className="font-mono">+91 {customerPhone}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentCustomer && (
              <button
                type="button"
                onClick={() => {
                  logout();
                  setLookupPhone('');
                  setLookupError('');
                }}
                className="text-[11px] text-brand-200 hover:text-white underline cursor-pointer hidden sm:inline"
                title="Search orders for another mobile number"
              >
                (Switch Mobile)
              </button>
            )}
            <button
              onClick={() => setIsAccountOpen(false)}
              className="p-1.5 rounded-full hover:bg-brand-800 text-white transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ======================================================== */}
        {/* CASE A: NO ACTIVE SESSION -> PROMPT 10-DIGIT MOBILE LOOKUP */}
        {/* ======================================================== */}
        {!currentCustomer ? (
          <div className="p-6 sm:p-10 flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-5">
            <div className="w-16 h-16 rounded-3xl bg-brand-50 text-brand-600 flex items-center justify-center border border-brand-200 shadow-sm">
              <Package className="w-8 h-8 text-brand-600" />
            </div>

            <div>
              <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                Track Your Orders &amp; E-Invoices
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Enter your 10-digit mobile number below to retrieve your live garment shipments, delivery tracking, and official GST purchase invoices.
              </p>
            </div>

            {lookupError && (
              <div className="w-full p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center justify-center gap-2">
                <span>{lookupError}</span>
              </div>
            )}

            <form onSubmit={handleLookupSubmit} className="w-full space-y-3">
              <div className="relative text-left">
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Customer Mobile Number
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-400">
                    +91
                  </span>
                  <input
                    type="tel"
                    maxLength={10}
                    required
                    placeholder="e.g. 9431458210"
                    value={lookupPhone}
                    onChange={(e) => {
                      setLookupPhone(e.target.value.replace(/\D/g, ''));
                      setLookupError('');
                    }}
                    className="w-full pl-12 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold tracking-wider font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    autoFocus
                  />
                  <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSearchingLookup || lookupPhone.length !== 10}
                className="w-full py-3 bg-brand-500 hover:bg-brand-600 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-md text-sm flex items-center justify-center gap-2 transition-transform active:scale-98 cursor-pointer"
              >
                {isSearchingLookup ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Searching Supabase Cloud...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4 text-gold-300" />
                    <span>Look Up My Orders</span>
                  </>
                )}
              </button>
            </form>

            <div className="pt-2 border-t border-slate-100 w-full flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsAccountOpen(false);
                  setCurrentView('storefront');
                }}
                className="text-xs text-brand-600 hover:text-brand-800 font-bold hover:underline flex items-center gap-1"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Browse Storefront &amp; Catalog Instead</span>
              </button>
            </div>
          </div>
        ) : (
          /* ======================================================== */
          /* CASE B: ACTIVE CUSTOMER SESSION -> FULL ACCOUNT TABS */
          /* ======================================================== */
          <>
            {/* Account Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-4 sm:px-6 overflow-x-auto text-xs font-bold text-slate-600">
              <button
                onClick={() => setActiveTab('orders')}
                className={`py-3 px-3 border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${
                  activeTab === 'orders'
                    ? 'border-brand-500 text-brand-600 font-black'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                <Package className="w-4 h-4" />
                <span>My Orders ({displayedOrders.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('wishlist')}
                className={`py-3 px-3 border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${
                  activeTab === 'wishlist'
                    ? 'border-brand-500 text-brand-600 font-black'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                <Heart className="w-4 h-4" />
                <span>Saved Wishlist ({wishlist.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('addresses')}
                className={`py-3 px-3 border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${
                  activeTab === 'addresses'
                    ? 'border-brand-500 text-brand-600 font-black'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                <MapPin className="w-4 h-4" />
                <span>Saved Address</span>
              </button>

              <button
                onClick={() => setActiveTab('profile')}
                className={`py-3 px-3 border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${
                  activeTab === 'profile'
                    ? 'border-brand-500 text-brand-600 font-black'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                <User className="w-4 h-4" />
                <span>Customer Profile</span>
              </button>
            </div>

            {/* Tab Contents */}
            <div className="p-4 sm:p-6 flex-1 overflow-y-auto">
              {/* TAB 1: ORDERS & LIVE TRACKING */}
              {activeTab === 'orders' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">Garment Orders &amp; Live Tracking</h3>
                      <p className="text-xs text-slate-500">Official retail tax invoices with GSTIN 10MXOPK2445Q1ZT</p>
                    </div>
                    <button
                      onClick={handleRefresh}
                      disabled={isRefreshing}
                      className="px-2.5 py-1 text-xs font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                      title="Refresh order status from Supabase"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                      <span>Refresh Status</span>
                    </button>
                  </div>

                  {displayedOrders.length === 0 ? (
                    <div className="text-center py-12 text-slate-400">
                      <Package className="w-12 h-12 mx-auto mb-2 text-slate-300" />
                      <p className="font-bold text-slate-700">No orders found for this mobile number</p>
                      <p className="text-xs text-slate-500 mt-1">Browse our ethnic collections and place your first order!</p>
                      <button
                        onClick={() => {
                          setIsAccountOpen(false);
                          setCurrentView('shop');
                        }}
                        className="mt-4 px-4 py-2 bg-brand-500 text-white rounded-xl font-bold text-xs shadow hover:bg-brand-600 transition-colors"
                      >
                        Explore Catalogue
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {displayedOrders.map((order) => {
                        const stepIdx = getStepIndex(order.orderStatus);

                        return (
                          <div 
                            key={order.id} 
                            className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow"
                          >
                            {/* Card Header */}
                            <div className="p-3.5 sm:p-4 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div>
                                <span className="text-slate-400 text-[10px] uppercase font-bold block">Order Number</span>
                                <span className="font-mono font-bold text-brand-700">{order.orderNumber}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 text-[10px] uppercase font-bold block">Date</span>
                                <span className="text-slate-700 font-medium">{order.date}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 text-[10px] uppercase font-bold block">Total Amount</span>
                                <span className="font-bold text-slate-900">₹{order.totalAmount.toLocaleString('en-IN')}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 text-[10px] uppercase font-bold block">Payment</span>
                                <span className={`font-semibold ${order.paymentStatus === 'Paid' ? 'text-emerald-700' : 'text-amber-700'}`}>
                                  {order.paymentMethod}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => setActiveInvoiceOrder(order)}
                                  className="px-2.5 py-1 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                                  title="Print or download retail invoice"
                                >
                                  <FileText className="w-3.5 h-3.5 text-gold-300" />
                                  <span>View E-Invoice</span>
                                </button>
                              </div>
                            </div>

                            {/* Tracking Progress Bar */}
                            <div className="p-4 sm:p-5 bg-white border-b border-slate-100">
                              <div className="mb-2 flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-700">Shipment Status:</span>
                                <span className="font-black text-brand-600 bg-brand-50 px-2 py-0.5 rounded-full border border-brand-100">
                                  {order.orderStatus}
                                </span>
                              </div>

                              <div className="grid grid-cols-4 gap-2 pt-2">
                                {TRACKING_STEPS.map((step, idx) => {
                                  const isCompleted = stepIdx >= idx;
                                  const isCurrent = stepIdx === idx;

                                  return (
                                    <div key={step.status} className="text-center relative">
                                      <div className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                                        isCompleted
                                          ? 'bg-emerald-600 text-white shadow'
                                          : 'bg-slate-100 text-slate-400 border border-slate-200'
                                      } ${isCurrent ? 'ring-2 ring-emerald-300 animate-pulse' : ''}`}>
                                        {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                                      </div>
                                      <p className={`text-[11px] font-bold mt-1.5 ${isCompleted ? 'text-slate-900' : 'text-slate-400'}`}>
                                        {step.label}
                                      </p>
                                      <p className="text-[9px] text-slate-400 hidden sm:block leading-tight">
                                        {step.desc}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Items in this Order */}
                            <div className="p-4 divide-y divide-slate-100">
                              {order.items.map((item, idx) => (
                                <div key={idx} className="py-2 flex items-center justify-between gap-3 text-xs">
                                  <div className="flex-1 min-w-0">
                                    <p className="font-bold text-slate-900 truncate">{item.productName}</p>
                                    <p className="text-[11px] text-slate-500">
                                      Size: {item.selectedSize} &bull; Color: {item.selectedColor} &bull; Qty: {item.quantity}
                                    </p>
                                  </div>
                                  <span className="font-bold text-slate-900 shrink-0">
                                    ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* Delivery Location Note */}
                            <div className="px-4 py-2.5 bg-slate-50 text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-100">
                              <span className="flex items-center gap-1 truncate">
                                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">
                                  {order.shippingAddress.street}, {order.shippingAddress.city} - {order.shippingAddress.pincode}
                                </span>
                              </span>
                              <span className="text-emerald-700 font-bold shrink-0">
                                Free Doorstep Delivery
                              </span>
                            </div>

                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: SAVED ADDRESS */}
              {activeTab === 'addresses' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Saved Delivery Address</h3>
                    <p className="text-xs text-slate-500">Auto-filled during checkout for instant delivery</p>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-brand-600" />
                        <span>Default Residence (Hajipur)</span>
                      </span>
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    </div>

                    <p className="font-bold text-slate-800">{customerName}</p>
                    <p className="text-slate-600 leading-relaxed">
                      {customerStreet}
                      {customerLandmark ? `, ${customerLandmark}` : ''}
                      <br />
                      {customerCity}, {customerState} - <strong className="text-brand-700 font-mono">{customerPincode}</strong>
                    </p>
                    <p className="text-slate-600 font-medium">Contact: +91 {customerPhone}</p>
                    {customerEmail && <p className="text-slate-500 font-mono text-[11px]">Email: {customerEmail}</p>}
                  </div>
                </div>
              )}

              {/* TAB 3: WISHLIST */}
              {activeTab === 'wishlist' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Saved Wishlist ({wishlistedProducts.length})</h3>
                    <p className="text-xs text-slate-500">Garments saved for later review</p>
                  </div>

                  {wishlistedProducts.length === 0 ? (
                    <div className="text-center py-10 text-slate-400">
                      <Heart className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                      <p className="font-bold text-slate-700">Wishlist is empty</p>
                      <p className="text-xs text-slate-500 mt-1">Tap the heart icon on any garment to save it here!</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {wishlistedProducts.map((p) => (
                        <div key={p.id} className="p-3 bg-white rounded-xl border border-slate-200 flex gap-3 text-xs items-center">
                          <img src={p.images[0]} alt={p.name} className="w-14 h-16 object-cover rounded-lg shrink-0" />
                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-slate-900 truncate">{p.name}</h4>
                            <p className="text-brand-600 font-black mt-0.5">₹{p.price.toLocaleString('en-IN')}</p>
                            <div className="flex gap-2 mt-2">
                              <button
                                onClick={() => addToCart(p, p.sizes[0], p.colors[0]?.name || 'Standard')}
                                className="px-2 py-1 bg-brand-500 text-white rounded font-bold text-[10px] flex items-center gap-1"
                              >
                                <ShoppingCart className="w-3 h-3" />
                                <span>Move to Cart</span>
                              </button>
                              <button
                                onClick={() => toggleWishlist(p.id)}
                                className="p-1 hover:bg-slate-100 text-rose-500 rounded"
                                title="Remove from wishlist"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: PROFILE */}
              {activeTab === 'profile' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Customer Identity Details</h3>
                    <p className="text-xs text-slate-500">Synced with Supabase customer records</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-slate-400 text-[10px] uppercase font-bold block">Full Name</span>
                      <p className="font-bold text-slate-900 text-sm mt-0.5">{customerName}</p>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-slate-400 text-[10px] uppercase font-bold block">Mobile Helpline</span>
                      <p className="font-bold text-slate-900 text-sm font-mono mt-0.5">+91 {customerPhone}</p>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-slate-400 text-[10px] uppercase font-bold block">Store Location</span>
                      <p className="font-medium text-slate-800 mt-0.5">Shubhai Chowk, Hajipur - 844102</p>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-slate-400 text-[10px] uppercase font-bold block">Orders Count</span>
                      <p className="font-bold text-brand-600 mt-0.5">{displayedOrders.length} Completed / In-Transit</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

      </div>
    </div>
  );
};
