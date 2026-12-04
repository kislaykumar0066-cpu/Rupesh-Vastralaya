import React, { useState, useEffect } from 'react';
import { 
  X, 
  CheckCircle2, 
  MapPin, 
  CreditCard, 
  Truck, 
  ShieldCheck, 
  Sparkles, 
  ShoppingBag, 
  ArrowRight, 
  FileText, 
  Package,
  Phone,
  User,
  Mail,
  Loader2,
  Check,
  Edit2
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { findCustomerByPhone, upsertSupabaseCustomer } from '../../lib/supabase';

export const CheckoutModal: React.FC = () => {
  const { 
    isCheckoutOpen, 
    setIsCheckoutOpen, 
    cart, 
    cartTotal, 
    placeOrder, 
    placedOrderSuccess, 
    setPlacedOrderSuccess,
    setActiveInvoiceOrder,
    setCurrentView,
    currentCustomer,
    loginAsCustomer,
    setIsAccountOpen,
    showToast
  } = useShop();

  const [formData, setFormData] = useState({
    name: currentCustomer?.name || '',
    phone: currentCustomer?.phone ? currentCustomer.phone.replace(/\D/g, '').slice(-10) : '',
    email: currentCustomer?.email || '',
    street: currentCustomer?.street || '',
    landmark: currentCustomer?.landmark || '',
    city: currentCustomer?.city || 'Hajipur',
    state: currentCustomer?.state || 'Bihar',
    pincode: currentCustomer?.pincode || '844102',
    paymentMethod: 'Cash on Delivery (Pay when delivered)',
  });

  const [isSearchingPhone, setIsSearchingPhone] = useState(false);
  const [isRecognizedCustomer, setIsRecognizedCustomer] = useState(Boolean(currentCustomer));
  const [isEditingAddress, setIsEditingAddress] = useState(!currentCustomer);
  const [saveAddressOptIn, setSaveAddressOptIn] = useState(true);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  const [couponCode, setCouponCode] = useState('HAJIPUR10');
  const [couponApplied, setCouponApplied] = useState(true);

  // Sync if currentCustomer changes
  useEffect(() => {
    if (currentCustomer) {
      setFormData((prev) => ({
        ...prev,
        name: currentCustomer.name || prev.name,
        phone: currentCustomer.phone ? currentCustomer.phone.replace(/\D/g, '').slice(-10) : prev.phone,
        email: currentCustomer.email || prev.email,
        street: currentCustomer.street || prev.street,
        landmark: currentCustomer.landmark || prev.landmark,
        city: currentCustomer.city || prev.city,
        state: currentCustomer.state || prev.state,
        pincode: currentCustomer.pincode || prev.pincode,
      }));
      setIsRecognizedCustomer(true);
      setIsEditingAddress(false);
    }
  }, [currentCustomer]);

  // Handle phone input & auto-fetch from Supabase `customers` table
  const handlePhoneChange = async (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 10);
    setFormData((prev) => ({ ...prev, phone: clean }));

    if (clean.length === 10) {
      setIsSearchingPhone(true);
      try {
        const found = await findCustomerByPhone(clean);
        if (found) {
          setFormData((prev) => ({
            ...prev,
            name: found.name || prev.name,
            street: found.street || prev.street,
            landmark: found.landmark || prev.landmark,
            city: found.city || 'Hajipur',
            state: found.state || 'Bihar',
            pincode: found.pincode || '844102',
            email: found.email || prev.email,
          }));
          setIsRecognizedCustomer(true);
          setIsEditingAddress(false);
          showToast(`Welcome back, ${found.name}! Saved delivery address loaded.`, 'success');
        } else {
          setIsRecognizedCustomer(false);
          setIsEditingAddress(true);
        }
      } catch (err) {
        console.warn('Phone check error:', err);
      } finally {
        setIsSearchingPhone(false);
      }
    } else {
      setIsRecognizedCustomer(false);
    }
  };

  if (!isCheckoutOpen && !placedOrderSuccess) return null;

  const discountAmount = couponApplied && cartTotal >= 2000 ? 200 : 0;
  const finalPayable = Math.max(0, cartTotal - discountAmount);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (formData.phone.length !== 10) {
      showToast('Please enter a valid 10-digit mobile number.', 'warning');
      return;
    }
    if (!formData.name.trim()) {
      showToast('Please enter your full name.', 'warning');
      return;
    }
    if (!formData.street.trim()) {
      showToast('Please enter your delivery street address / house no.', 'warning');
      return;
    }

    setIsSubmittingOrder(true);

    try {
      // 1. Opt-in save address to Supabase `customers` table
      if (saveAddressOptIn || isRecognizedCustomer) {
        const savedCustomer = await upsertSupabaseCustomer({
          name: formData.name.trim(),
          phone: formData.phone.trim(),
          email: formData.email.trim(),
          street: formData.street.trim(),
          landmark: formData.landmark.trim(),
          city: formData.city.trim() || 'Hajipur',
          pincode: formData.pincode.trim() || '844102',
          state: formData.state.trim() || 'Bihar',
        });

        // Activate customer session in header
        loginAsCustomer(savedCustomer);
      }

      // 2. Place order & dispatch to Supabase and Google Sheet webhook
      placeOrder({
        customerName: formData.name.trim(),
        customerPhone: `+91 ${formData.phone.trim()}`,
        customerEmail: formData.email.trim(),
        address: {
          street: formData.street.trim(),
          landmark: formData.landmark.trim(),
          city: formData.city.trim() || 'Hajipur',
          state: formData.state.trim() || 'Bihar',
          pincode: formData.pincode.trim() || '844102',
        },
        paymentMethod: formData.paymentMethod,
      });
    } catch (err) {
      console.error('Order submission error:', err);
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  // If order was successfully placed, render Celebration Screen
  if (placedOrderSuccess) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
        <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 text-center relative">
          
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center mb-4 shadow-sm border-2 border-emerald-300">
            <CheckCircle2 className="w-10 h-10 animate-bounce" />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-gold-100 text-gold-800 border border-gold-300 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-gold-600" />
            <span>Order Successfully Confirmed!</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mb-1">
            Dhanyawad, {placedOrderSuccess.customerName}!
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Your ethnic garment order has been received by <strong className="text-slate-700">Rupesh Vastralaya &amp; Shopping Mall</strong>.
          </p>

          {/* Order Summary Receipt Box */}
          <div className="bg-slate-50 rounded-2xl p-4 text-left border border-slate-200 text-xs space-y-2 mb-6">
            <div className="flex justify-between pb-2 border-b border-slate-200">
              <span className="text-slate-500">Order Number:</span>
              <span className="font-mono font-bold text-brand-600">{placedOrderSuccess.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Items:</span>
              <span className="font-semibold text-slate-800">{placedOrderSuccess.items.length} garments</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Amount:</span>
              <span className="font-bold text-slate-900">₹{placedOrderSuccess.totalAmount.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Payment Mode:</span>
              <span className="font-semibold text-slate-800">{placedOrderSuccess.paymentMethod}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200">
              <span className="text-slate-500">Delivery Address:</span>
              <span className="font-medium text-slate-800 text-right max-w-[200px]">
                {placedOrderSuccess.shippingAddress.street}, {placedOrderSuccess.shippingAddress.city} - {placedOrderSuccess.shippingAddress.pincode}
              </span>
            </div>
            <div className="p-2 bg-emerald-50 rounded-lg text-emerald-800 text-[11px] font-medium flex items-center gap-1.5 mt-2">
              <Truck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Expected Delivery: Within 24-48 hrs in Hajipur &amp; Vaishali</span>
            </div>
          </div>

          {/* Live Action Buttons: Strict Customer Isolation */}
          <div className="space-y-2.5">
            <button
              onClick={() => {
                setActiveInvoiceOrder(placedOrderSuccess);
              }}
              className="w-full py-3 px-4 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl shadow-md text-xs sm:text-sm flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-gold-300" />
              <span>View &amp; Download Retail E-Invoice (GSTIN: 10MXOPK2445Q1ZT)</span>
            </button>

            <button
              onClick={() => {
                setPlacedOrderSuccess(null);
                setIsAccountOpen(true);
              }}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md text-xs flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer"
            >
              <Package className="w-4 h-4 text-emerald-200" />
              <span>Track Live Order Status in My Account</span>
            </button>

            <button
              onClick={() => {
                setPlacedOrderSuccess(null);
                setCurrentView('storefront');
              }}
              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Continue Shopping (Back to Storefront)
            </button>
          </div>

        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in">
      <div 
        className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-6 bg-brand-500 text-white flex items-center justify-between sticky top-0 z-10 shadow-sm">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-gold-300" />
            <div>
              <h2 className="text-base sm:text-lg font-bold">Express Checkout &amp; Delivery</h2>
              <p className="text-xs text-brand-100">Rupesh Vastralaya &bull; Shubhai Chowk, Hajipur</p>
            </div>
          </div>
          <button
            onClick={() => setIsCheckoutOpen(false)}
            className="p-1.5 rounded-full hover:bg-brand-600 text-white transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Checkout Form & Order Summary */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          
          {/* Left Column: Shipping Address & Payment Selection */}
          <div className="md:col-span-7 space-y-4">
            
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 text-sm font-bold text-slate-900">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-brand-600" />
                <span>1. Delivery Address</span>
              </div>
              <span className="text-[11px] font-normal text-slate-500">
                Doorstep delivery in Hajipur &amp; Vaishali
              </span>
            </div>

            {/* Smart 10-Digit Mobile Input at the Top */}
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-brand-600" />
                  <span>Enter Your 10-Digit Mobile Number *</span>
                </label>
                {isSearchingPhone && (
                  <span className="text-[10px] text-brand-600 font-bold flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Checking Supabase...</span>
                  </span>
                )}
              </div>

              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-500">
                  +91
                </span>
                <input
                  type="tel"
                  maxLength={10}
                  required
                  placeholder="e.g. 9431458210"
                  value={formData.phone}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  className="w-full pl-12 pr-4 py-2.5 text-sm font-bold tracking-wider font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-900"
                  autoFocus={!formData.phone}
                />
              </div>
              <p className="text-[10px] text-slate-500">
                ⚡ Returning shoppers with saved addresses in our database are recognized automatically!
              </p>
            </div>

            {/* Confirmation Banner for Recognized Supabase Customer */}
            {isRecognizedCustomer && !isEditingAddress && (
              <div className="bg-emerald-50 border-2 border-emerald-400/80 rounded-2xl p-4 text-xs space-y-3 shadow-xs animate-in fade-in">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <span>Saved Profile Recognized (Supabase Database)</span>
                  </span>
                  <span className="text-[10px] bg-emerald-200 text-emerald-950 font-bold px-2 py-0.5 rounded-full">
                    Returning Shopper
                  </span>
                </div>

                <p className="text-slate-700 leading-relaxed">
                  Welcome back, <strong className="text-slate-900">{formData.name}</strong>! We fetched your saved delivery address. Please confirm if you want to deliver here or edit any details below.
                </p>

                <div className="bg-white p-3 rounded-xl border border-emerald-200 text-slate-800">
                  <p className="font-bold text-sm text-slate-900">{formData.name} &bull; +91 {formData.phone}</p>
                  <p className="text-xs text-slate-600 mt-1">
                    {formData.street}, {formData.landmark ? `${formData.landmark}, ` : ''}{formData.city}, {formData.state} - <strong className="text-brand-700 font-mono">{formData.pincode}</strong>
                  </p>
                  {formData.email && (
                    <p className="text-[11px] text-slate-500 mt-0.5 font-mono">Email: {formData.email}</p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditingAddress(true)}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-lg border border-slate-300 text-xs flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-3 h-3 text-slate-500" />
                    <span>Edit Delivery Details</span>
                  </button>
                  <span className="text-xs text-emerald-800 font-bold flex items-center gap-1">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Delivery Address Confirmed</span>
                  </span>
                </div>
              </div>
            )}

            {/* Address Input Form (Shown for New Shoppers or When Editing) */}
            {(!isRecognizedCustomer || isEditingAddress) && (
              <div className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                {isEditingAddress && isRecognizedCustomer && (
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-700">Editing Delivery Address:</span>
                    <button
                      type="button"
                      onClick={() => setIsEditingAddress(false)}
                      className="text-xs text-brand-600 font-semibold hover:underline"
                    >
                      Use Saved Address
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Full Name *
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        placeholder="e.g. Ramesh Kumar"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium"
                      />
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Email Address (Optional)
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        placeholder="For digital invoice"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium"
                      />
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Street Address / House No. / Locality *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Near SBI Bank, Shubhai Chowk"
                      value={formData.street}
                      onChange={(e) => setFormData({ ...formData, street: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Landmark
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Mahua Road, Near Mandir"
                      value={formData.landmark}
                      onChange={(e) => setFormData({ ...formData, landmark: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      City / Town
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      State
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={formData.state}
                      className="w-full px-3 py-2 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-medium cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      PIN Code *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      placeholder="844102"
                      value={formData.pincode}
                      onChange={(e) => setFormData({ ...formData, pincode: e.target.value.replace(/\D/g, '') })}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500 font-bold text-brand-700 font-mono"
                    />
                  </div>

                  {/* Opt-in Save Address Checkbox */}
                  <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                    <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-slate-800 select-none">
                      <input
                        type="checkbox"
                        checked={saveAddressOptIn}
                        onChange={(e) => setSaveAddressOptIn(e.target.checked)}
                        className="w-4 h-4 text-brand-600 rounded border-slate-300 focus:ring-brand-500 cursor-pointer"
                      />
                      <span>Save my address for faster checkout next time (Supabase database)</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Payment Method Selector */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2 pb-2 text-sm font-bold text-slate-900">
                <CreditCard className="w-4 h-4 text-brand-600" />
                <span>2. Select Payment Mode</span>
              </div>

              <div className="space-y-2 text-xs">
                <label className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${
                  formData.paymentMethod.includes('Cash')
                    ? 'border-brand-500 bg-brand-50/70 text-brand-900 font-bold'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="Cash on Delivery (Pay when delivered)"
                      checked={formData.paymentMethod.includes('Cash')}
                      onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                      className="text-brand-600 focus:ring-brand-500"
                    />
                    <div>
                      <p className="font-bold">Cash on Delivery (COD)</p>
                      <p className="text-[11px] text-slate-500 font-normal">Pay cash or UPI at your doorstep in Hajipur</p>
                    </div>
                  </div>
                  <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">
                    Most Popular
                  </span>
                </label>

                <label className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${
                  formData.paymentMethod.includes('UPI')
                    ? 'border-brand-500 bg-brand-50/70 text-brand-900 font-bold'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="Online UPI (Google Pay, PhonePe, Paytm)"
                      checked={formData.paymentMethod.includes('UPI')}
                      onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                      className="text-brand-600 focus:ring-brand-500"
                    />
                    <div>
                      <p className="font-bold">UPI QR / PhonePe / Google Pay</p>
                      <p className="text-[11px] text-slate-500 font-normal">Instant digital confirmation</p>
                    </div>
                  </div>
                  <span className="text-[10px] bg-brand-100 text-brand-800 px-2 py-0.5 rounded font-bold">
                    Fast &amp; Easy
                  </span>
                </label>
              </div>
            </div>

          </div>

          {/* Right Column: Order Items & Price Summary */}
          <div className="md:col-span-5 bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-4">
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider pb-2 border-b border-slate-200">
                Order Review ({cart.length} items)
              </h3>

              {/* Items scroll list */}
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 my-2">
                {cart.map((item) => (
                  <div key={item.id} className="py-2 flex items-center gap-2.5">
                    <img src={item.product.images[0]} alt={item.product.name} className="w-10 h-12 object-cover rounded shadow-xs" />
                    <div className="flex-1 min-w-0 text-xs">
                      <p className="font-bold text-slate-800 truncate">{item.product.name}</p>
                      <p className="text-[10px] text-slate-500">Qty: {item.quantity} &bull; Size: {item.selectedSize}</p>
                    </div>
                    <span className="text-xs font-black text-slate-900">
                      ₹{(item.product.price * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>

              {/* Coupon Box */}
              <div className="pt-2 border-t border-slate-200">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="Enter Coupon"
                    className="flex-1 px-3 py-1.5 text-xs bg-white rounded-lg border border-slate-300 uppercase font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setCouponApplied(true)}
                    className="px-3 py-1.5 bg-slate-800 text-white text-xs font-bold rounded-lg hover:bg-slate-700 cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {couponApplied && discountAmount > 0 && (
                  <p className="text-[11px] text-emerald-600 font-bold mt-1">
                    ✓ Code "HAJIPUR10" applied: ₹200 savings
                  </p>
                )}
              </div>

              {/* Final Totals Breakdown */}
              <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Cart Items Total</span>
                  <span>₹{cartTotal.toLocaleString('en-IN')}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Festival Coupon Discount</span>
                    <span>- ₹{discountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Hajipur Doorstep Delivery</span>
                  <span className="text-emerald-600 font-bold">FREE</span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between text-base font-black text-slate-900">
                  <span>Total Amount to Pay</span>
                  <span className="text-brand-600">₹{finalPayable.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Submit Place Order Button */}
            <div className="space-y-2 pt-2">
              <button
                type="submit"
                disabled={isSubmittingOrder}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2 text-sm cursor-pointer disabled:bg-slate-400"
              >
                {isSubmittingOrder ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Processing Order...</span>
                  </>
                ) : (
                  <>
                    <span>Confirm &amp; Place Order</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Zero Risk: Pay only upon safe delivery at Shubhai Chowk / Hajipur</span>
              </div>
            </div>

          </div>

        </form>

      </div>
    </div>
  );
};
