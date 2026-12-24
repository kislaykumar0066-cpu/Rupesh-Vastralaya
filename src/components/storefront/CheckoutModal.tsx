import { cartItemPhoto, cartItemProblem, cartLinePaise, cutMetres, PRIMARY_SHOP, selectionLabel,
  sellerDeliveryMode, sellerDeliversToPin, sellerNameOf } from '../../lib/marketplace';
import React, { useState, useEffect, useId, useRef } from 'react';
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
import { ApiError, authApi } from '../../lib/auth';
import { DeliveryPointPicker } from '../common/DeliveryPointPicker';
import { DeliveryAvailability, useRadiusCheck } from './DeliveryAvailability';
import type { Customer } from '../../types';

function addressForm(customer: Customer | null) {
  return {
    name: customer?.name || '',
    phone: customer?.phone ? customer.phone.replace(/\D/g, '').slice(-10) : '',
    email: customer?.email || '',
    street: customer?.street || '',
    landmark: customer?.landmark || '',
    city: customer?.city || 'Hajipur',
    state: customer?.state || 'Bihar',
    pincode: customer?.pincode || '',
  };
}

export const CheckoutModal: React.FC = () => {
  const { 
    isCheckoutOpen, 
    setIsCheckoutOpen, 
    checkoutItems: cart,
    checkoutSellerId,
    deliveryPoint,
    setDeliveryPoint,
    placeOrder, 
    placedOrderSuccess, 
    setPlacedOrderSuccess,
    setActiveInvoiceOrder,
    setCurrentView,
    currentCustomer,
    setIsAccountOpen,
    refreshOrdersFromFirestore,
    showToast
  } = useShop();

  const [formData, setFormData] = useState(() => addressForm(currentCustomer));

  const [saveAddressOptIn, setSaveAddressOptIn] = useState(true);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [submissionError, setSubmissionError] = useState('');
  const [matchingOrderNumber, setMatchingOrderNumber] = useState<string>();
  const form = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);

  const [couponCode, setCouponCode] = useState('HAJIPUR10');
  const [couponApplied, setCouponApplied] = useState(true);

  const deliveryId = useId();
  const product = cart[0]?.product;
  const mode = product && sellerDeliveryMode(product);
  const radiusCheck = useRadiusCheck(isCheckoutOpen && mode === 'radius' ? checkoutSellerId : undefined, deliveryPoint);

  useEffect(() => {
    setFormData(addressForm(currentCustomer));
  }, [currentCustomer]);
  function clearSubmissionFeedback() {
    setSubmissionError('');
    setMatchingOrderNumber(undefined);
  }

  useEffect(clearSubmissionFeedback, [isCheckoutOpen, checkoutSellerId]);

  if (!isCheckoutOpen && !placedOrderSuccess) return null;

  const cartTotal = cart.reduce((sum, item) => sum + cartLinePaise(item), 0) / 100;
  const primaryShop = checkoutSellerId === PRIMARY_SHOP;
  const seller = product ? sellerNameOf(product) : 'Seller';
  const discountAmount = primaryShop && couponApplied && cartTotal >= 2000 ? 200 : 0;
  const finalPayable = Math.max(0, cartTotal - discountAmount);
  const validPin = /^\d{6}$/.test(formData.pincode);
  const outsidePins = mode === 'pincode' && validPin && product && !sellerDeliversToPin(product, formData.pincode);
  const deliveryBlocked = mode === 'unavailable' || outsidePins || (mode === 'radius' && radiusCheck.status !== 'eligible');
  const stockBlocked = !cart.length || cart.some((item) => cartItemProblem(item, cart));

  const placeReviewedOrder = async () => {
    if (submitting.current || deliveryBlocked || stockBlocked || !form.current?.reportValidity()) return;

    if (!/^[6-9]\d{9}$/.test(formData.phone)) {
      setSubmissionError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!formData.name.trim()) {
      setSubmissionError('Please enter your full name.');
      return;
    }
    if (!formData.street.trim()) {
      setSubmissionError('Please enter your delivery street address / house no.');
      return;
    }

    setSubmissionError('');
    submitting.current = true;
    setIsSubmittingOrder(true);

    try {
      const address = {
        street: formData.street.trim(),
        landmark: formData.landmark.trim(),
        city: formData.city.trim(),
        state: formData.state.trim(),
        pincode: formData.pincode.trim(),
      };
      await placeOrder({
        customerName: formData.name.trim(),
        customerPhone: formData.phone.trim(),
        address,
        ...(mode === 'radius' && deliveryPoint ? { deliveryLocation: deliveryPoint } : {}),
        paymentMethod: 'Cash on Delivery (Pay when delivered)',
        couponCode: primaryShop && couponApplied ? couponCode.trim() : '',
        expectedTotalPaise: Math.round(finalPayable * 100),
        repeatOf: matchingOrderNumber,
      });
      if (saveAddressOptIn) {
        await authApi.saveProfile({ ...address, name: formData.name.trim(), phone: formData.phone.trim() }).catch(() => {
          showToast('Your order was placed. The address could not be saved for next time.', 'warning');
        });
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MATCHING_OPEN_ORDER' && err.orderNumber) {
        setMatchingOrderNumber(err.orderNumber);
      } else {
        setSubmissionError(err instanceof Error ? err.message : 'Order could not be saved.');
        if (mode === 'radius' && err instanceof ApiError && err.status === 409) radiusCheck.retry();
      }
    } finally {
      submitting.current = false;
      setIsSubmittingOrder(false);
    }
  };

  // If order was successfully placed, render Celebration Screen
  if (placedOrderSuccess) {
    const merchantOrder = Boolean(placedOrderSuccess.sellerId && placedOrderSuccess.sellerId !== PRIMARY_SHOP);
    const confirmedSeller = merchantOrder
      ? placedOrderSuccess.receipt?.storeName || 'the seller'
      : 'Rupesh Vastralaya & Shopping Mall';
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
            Your ethnic garment order has been received by <strong className="text-slate-700">{confirmedSeller}</strong>.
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
              <span>{merchantOrder ? placedOrderSuccess.deliveryDateEstimated : 'Expected Delivery: Within 24-48 hrs in Hajipur & Vaishali'}</span>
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
              <span>View and print order summary</span>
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
        className="bg-white rounded-3xl max-w-3xl w-full max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-slate-200 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-6 bg-brand-500 text-white flex items-center justify-between sticky top-0 z-10 shadow-sm">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-gold-300" />
            <div>
              <h2 className="text-base sm:text-lg font-bold">Express Checkout &amp; Delivery</h2>
              <p className="text-xs text-brand-100">{seller}</p>
            </div>
          </div>
          <button
            onClick={() => setIsCheckoutOpen(false)}
            disabled={isSubmittingOrder}
            className="p-1.5 rounded-full hover:bg-brand-600 text-white transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Checkout Form & Order Summary */}
        <form ref={form} onSubmit={(event) => event.preventDefault()} onChange={clearSubmissionFeedback}
          className="p-4 sm:p-6 grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
          
          {/* Left Column: Shipping Address & Payment Selection */}
          <div className="lg:col-span-7 space-y-4">
            
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 text-sm font-bold text-slate-900">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-brand-600" />
                <span>1. Delivery Address</span>
              </div>
              <span className="text-[11px] font-normal text-slate-500">
                {seller} · Cash on delivery
              </span>
            </div>

            {/* Smart 10-Digit Mobile Input at the Top */}
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-brand-600" />
                  <span>Enter Your 10-Digit Mobile Number *</span>
                </label>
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
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                  className="w-full pl-12 pr-4 py-2.5 text-sm font-bold tracking-wider font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-900"
                  autoFocus={!formData.phone}
                />
              </div>
              <p className="text-[10px] text-slate-500">
                Your verified email account keeps checkout details connected to your orders.
              </p>
            </div>

            <div className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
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
                        placeholder="Your account email"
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
                    <label htmlFor={deliveryId + '-state'} className="text-[11px] font-bold text-slate-700 block mb-1">
                      State
                    </label>
                    <input
                      type="text"
                      id={deliveryId + '-state'}
                      required
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500"
                    />
                  </div>

                  <div>
                    <label htmlFor={deliveryId + '-pin'} className="text-[11px] font-bold text-slate-700 block mb-1">
                      PIN Code *
                    </label>
                    <input
                      type="text"
                      id={deliveryId + '-pin'}
                      inputMode="numeric"
                      required
                      pattern="[0-9]{6}"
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
                      <span>Save my address for faster checkout next time (Firestore database)</span>
                    </label>
                  </div>
                </div>
              </div>
            {mode === 'radius' && (
              <section aria-label="Delivery address map pin" className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <h3 className="text-xs font-bold text-slate-900">Delivery address map pin</h3>
                <p className="text-xs text-slate-700">Delivery is available within 10 km in a straight line. Check that this pin matches the address above. The seller receives the pin with your order.</p>
                <DeliveryPointPicker value={deliveryPoint} disabled={isSubmittingOrder} onChange={(point) => {
                  clearSubmissionFeedback();
                  setDeliveryPoint(point);
                }} />
                <DeliveryAvailability {...radiusCheck} />
              </section>
            )}
            {outsidePins && <p role="status" className="text-xs font-semibold text-rose-700">This seller does not deliver to {formData.pincode}. Enter a different delivery address.</p>}
            {mode === 'unavailable' && <p role="status" className="text-xs font-semibold text-rose-700">This seller has not enabled online delivery.</p>}
            {/* Payment Method Selector */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2 pb-2 text-sm font-bold text-slate-900">
                <CreditCard className="w-4 h-4 text-brand-600" />
                <span>2. Select Payment Mode</span>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <p className="font-bold">Cash on delivery</p>
                <p>Pay when your order arrives.</p>
              </div>
            </div>

          </div>

          {/* Right Column: Order Items & Price Summary */}
          <div className="lg:col-span-5 bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-4">
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider pb-2 border-b border-slate-200">
                Order Review ({cart.length} items)
              </h3>

              {/* Items scroll list */}
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 my-2">
                {cart.map((item) => {
                  const photo = cartItemPhoto(item);
                  return <div key={item.id} className="py-2 flex items-center gap-2.5">
                    {photo && <img src={photo} alt="" className="w-10 h-12 object-cover rounded shadow-xs" />}
                    <div className="flex-1 min-w-0 text-xs">
                      <p className="font-bold text-slate-800 truncate">{item.product.name}</p>
                      <p className="text-[10px] text-slate-500">{item.cutLengthCm === undefined ? item.quantity + ' ×' : cutMetres(item.cutLengthCm)} {selectionLabel(item.selectedSize, item.selectedColor)}</p>
                    </div>
                    <span className="text-xs font-black text-slate-900">
                      ₹{(cartLinePaise(item) / 100).toLocaleString('en-IN')}
                    </span>
                  </div>;
                })}
              </div>

              {/* Coupon Box */}
              {primaryShop && <div className="pt-2 border-t border-slate-200">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => { setCouponCode(e.target.value); setCouponApplied(false); }}
                    placeholder="Enter Coupon"
                    className="flex-1 px-3 py-1.5 text-xs bg-white rounded-lg border border-slate-300 uppercase font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setCouponApplied(couponCode.trim().toUpperCase() === 'HAJIPUR10')}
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

              }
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
                  <span>Delivery</span>
                  <span className="font-bold">By {seller}</span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between text-base font-black text-slate-900">
                  <span>Total Amount to Pay</span>
                  <span className="text-brand-600">₹{finalPayable.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Submit Place Order Button */}
            <div className="space-y-2 pt-2">
              {stockBlocked && <p role="status" className="text-xs font-semibold text-rose-700">Return to the cart or product details to review available items and quantities.</p>}
              {submissionError && <p role="alert" className="text-xs font-semibold text-rose-700">{submissionError}</p>}
              {matchingOrderNumber && (
                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <p role="status">Order <strong>{matchingOrderNumber}</strong> is still open with the same details.</p>
                  <button type="button" className="font-bold underline" onClick={() => {
                    setIsCheckoutOpen(false);
                    setIsAccountOpen(true);
                    void refreshOrdersFromFirestore().catch(() => {});
                  }}>View my orders</button>
                </div>
              )}
              <button
                type="button"
                onClick={() => void placeReviewedOrder()}
                disabled={isSubmittingOrder || stockBlocked || deliveryBlocked}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2 text-sm cursor-pointer disabled:bg-slate-400"
              >
                {isSubmittingOrder ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Processing Order...</span>
                  </>
                ) : (
                  <>
                    <span>{matchingOrderNumber ? 'Place another order' : 'Confirm & Place Order'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Pay on delivery.</span>
              </div>
            </div>

          </div>

        </form>

      </div>
    </div>
  );
};
