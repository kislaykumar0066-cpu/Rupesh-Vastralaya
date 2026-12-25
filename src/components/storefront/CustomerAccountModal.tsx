import { cutMetres, selectionLabel } from '../../lib/marketplace';
import React, { useEffect, useState } from 'react';
import { 
  X, 
  User, 
  Package, 
  MapPin, 
  Heart, 
  Phone, 
  Truck, 
  Trash2,
  Eye,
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
import { CancelCustomerOrder, EditCustomerOrder } from './CustomerOrderChanges';
import { OrderCancellationDetails } from '../common/OrderCancellation';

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
    case 'Processing':
      return 0;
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
    setSelectedProduct,
    setActiveInvoiceOrder,
    currentCustomer,
    logout,
    refreshOrdersFromFirestore,
    showToast,
    setCurrentView
  } = useShop();

  const [activeTab, setActiveTab] = useState<'orders' | 'profile' | 'addresses' | 'wishlist'>('orders');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [orderAction, setOrderAction] = useState<{ id: string; kind: 'edit' | 'cancel' } | null>(null);
  useEffect(() => {
    if (!isAccountOpen || activeTab !== 'orders') setOrderAction(null);
  }, [isAccountOpen, activeTab]);

  if (!isAccountOpen || !currentCustomer) return null;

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

  // The server returns only orders owned by the authenticated Firebase user.
  const displayedOrders = orders;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshOrdersFromFirestore();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Customer account"
        className="bg-white rounded-3xl max-w-3xl w-full max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-slate-200 relative flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex min-w-0 items-center justify-between gap-2 border-b border-brand-800 bg-brand-900 p-3 text-white sm:p-6">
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
                onClick={() => { void logout(); }}
                className="text-[11px] text-brand-200 hover:text-white underline cursor-pointer hidden sm:inline"
                title="Sign out of your account"
              >
                Sign out
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsAccountOpen(false)}
              className="p-1.5 rounded-full hover:bg-brand-800 text-white transition-colors cursor-pointer"
              aria-label="Close customer account"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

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
                      <p className="text-xs text-slate-500">Order history and printable summaries</p>
                    </div>
                    <button
                      onClick={handleRefresh}
                      disabled={isRefreshing}
                      className="px-2.5 py-1 text-xs font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                      title="Refresh order status from Firestore"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                      <span>Refresh Status</span>
                    </button>
                  </div>

                  {displayedOrders.length === 0 ? (
                    <div className="text-center py-12 text-slate-400">
                      <Package className="w-12 h-12 mx-auto mb-2 text-slate-300" />
                      <p className="font-bold text-slate-700">No orders yet</p>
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
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  onClick={() => setActiveInvoiceOrder(order)}
                                  className="px-2.5 py-1 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                                  title="Print order summary"
                                >
                                  <FileText className="w-3.5 h-3.5 text-gold-300" />
                                  <span>View E-Invoice</span>
                                </button>
                                {order.canCustomerChange && (
                                  <>
                                    <button type="button" onClick={() => setOrderAction({ id: order.id, kind: 'edit' })}
                                      className="min-h-8 rounded-lg border border-brand-200 px-2.5 py-1 font-bold text-brand-700">
                                      Edit Order
                                    </button>
                                    <button type="button" onClick={() => setOrderAction({ id: order.id, kind: 'cancel' })}
                                      className="min-h-8 rounded-lg border border-rose-200 px-2.5 py-1 font-bold text-rose-700">
                                      Cancel Order
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Tracking Progress Bar */}
                            <div className="p-4 sm:p-5 bg-white border-b border-slate-100">
                              <div className="mb-2 flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-700">Shipment Status:</span>
                                <span className={`rounded-full border px-2 py-0.5 font-black ${order.orderStatus === 'Cancelled'
                                  ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-brand-100 bg-brand-50 text-brand-600'}`}>
                                  {order.orderStatus}
                                </span>
                              </div>

                              {order.orderStatus === 'Cancelled' ? (
                                <>
                                  <p className="text-xs text-slate-600">No payment is due.</p>
                                  <OrderCancellationDetails order={order} />
                                </>
                              ) :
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
                              </div>}
                              {!order.canCustomerChange && ['Order Placed', 'Pending', 'Processing', 'Packed'].includes(order.orderStatus) && (
                                <p className="mt-2 text-xs text-slate-600">Contact the store for changes to this order.</p>
                              )}
                            </div>

                            {/* Items in this Order */}
                            <div className="p-4 divide-y divide-slate-100">
                              {order.items.map((item, idx) => (
                                <div key={idx} className="py-2 flex items-center justify-between gap-3 text-xs">
                                  <div className="flex-1 min-w-0">
                                    <p className="font-bold text-slate-900 truncate">{item.productName}</p>
                                    <p className="text-[11px] text-slate-500">
                                      {selectionLabel(item.selectedSize, item.selectedColor)} · {item.cutLengthCm === undefined ? item.quantity + ' pcs' : cutMetres(item.cutLengthCm)}
                                    </p>
                                  </div>
                                  <span className="font-bold text-slate-900 shrink-0">
                                    ₹{(item.lineTotalPaise === undefined ? item.price * item.quantity : item.lineTotalPaise / 100).toLocaleString('en-IN')}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {orderAction?.id === order.id && (orderAction.kind === 'edit' ?
                              <EditCustomerOrder order={order} onClose={() => setOrderAction(null)} /> :
                              <CancelCustomerOrder order={order} onClose={() => setOrderAction(null)} />)}

                            {order.orderStatus !== 'Cancelled' && <div className="px-4 py-2.5 bg-slate-50 text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-100">
                              <span className="flex items-center gap-1 truncate">
                                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">
                                  {order.shippingAddress.street}, {order.shippingAddress.city} - {order.shippingAddress.pincode}
                                </span>
                              </span>
                              <span className="text-emerald-700 font-bold shrink-0">
                                Free Doorstep Delivery
                              </span>
                            </div>}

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
                                type="button"
                                onClick={() => {
                                  setIsAccountOpen(false);
                                  setSelectedProduct(p);
                                }}
                                className="px-2 py-1 bg-brand-500 text-white rounded font-bold text-[10px] flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View details</span>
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
                    <p className="text-xs text-slate-500">Synced with Firestore customer records</p>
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
                      <p className="font-bold text-brand-600 mt-0.5">{displayedOrders.length} in history</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>

      </div>
    </div>
  );
};
