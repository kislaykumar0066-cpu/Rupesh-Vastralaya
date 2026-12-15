import React from 'react';
import { 
  X, 
  Trash2, 
  Plus, 
  Minus, 
  ShoppingBag, 
  ArrowRight, 
  ShieldCheck, 
  Truck, 
  Tag
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';

export const CartDrawer: React.FC = () => {
  const { 
    isCartOpen, 
    setIsCartOpen, 
    cart, 
    removeFromCart, 
    updateCartQuantity, 
    cartTotal, 
    cartItemCount,
    setIsCheckoutOpen,
    setCurrentView
  } = useShop();

  if (!isCartOpen) return null;

  // Calculate total original MRP to show customer savings
  const originalTotal = cart.reduce(
    (sum, item) => sum + item.product.originalPrice * item.quantity, 
    0
  );
  const totalSavings = originalTotal - cartTotal;

  const handleProceedToCheckout = () => {
    setIsCartOpen(false);
    setIsCheckoutOpen(true);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="absolute inset-y-0 right-0 flex w-full sm:max-w-md">
        <div className="flex h-full min-w-0 flex-1 flex-col bg-white shadow-2xl">
          
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between bg-brand-500 p-3 text-white shadow-md sm:p-5">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-gold-300" />
              <div>
                <h2 className="text-base font-bold">Shopping Cart</h2>
                <p className="text-[11px] text-brand-100">
                  {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} selected
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsCartOpen(false)}
              className="p-1.5 rounded-full hover:bg-brand-600 transition-colors text-white"
              aria-label="Close Cart"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Cart Items List */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5 divide-y divide-slate-100">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                <div className="w-20 h-20 rounded-full bg-brand-50 flex items-center justify-center text-brand-500 shadow-inner">
                  <ShoppingBag className="w-10 h-10" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">Your shopping cart is empty</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs">
                    Explore our exquisite bridal sarees, groom sherwanis and festive kids wear from Hajipur.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setIsCartOpen(false);
                    setCurrentView('shop');
                  }}
                  className="bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow transition-transform active:scale-95"
                >
                  Explore Garments Now
                </button>
              </div>
            ) : (
              <div className="space-y-4 pt-1">
                {cart.map((item) => (
                  <div key={item.id} className="flex items-start gap-2.5 pt-3 first:pt-0 sm:gap-3.5">
                    {/* Item Thumbnail */}
                    <img
                      src={item.product.images[0]}
                      alt={item.product.name}
                      className="w-16 h-20 object-cover rounded-xl border border-slate-200 shadow-sm shrink-0"
                    />

                    {/* Details */}
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-bold text-slate-800 truncate leading-snug">
                        {item.product.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Size: <span className="font-semibold text-slate-700">{item.selectedSize}</span> | Color:{' '}
                        <span className="font-semibold text-slate-700">{item.selectedColor}</span>
                      </p>

                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-sm font-black text-slate-900">
                          ₹{(item.product.price * item.quantity).toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-slate-400 line-through">
                          ₹{(item.product.originalPrice * item.quantity).toLocaleString('en-IN')}
                        </span>
                      </div>

                      {/* Quantity Controls */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1">
                        <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                          <button
                            onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                            className="p-1 hover:bg-slate-200 text-slate-600 transition-colors"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-bold text-slate-800">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                            className="p-1 hover:bg-slate-200 text-slate-600 transition-colors"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Remove Button */}
                        <button
                          onClick={() => removeFromCart(item.id)}
                          className="text-slate-400 hover:text-rose-500 p-1 transition-colors"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {/* Local Free Delivery Hint */}
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center gap-2 text-xs text-emerald-800 font-medium">
                  <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Free express delivery included for all Hajipur &amp; Vaishali addresses!</span>
                </div>
              </div>
            )}
          </div>

          {/* Footer & Order Summary */}
          {cart.length > 0 && (
            <div className="shrink-0 space-y-2.5 border-t border-slate-200 bg-slate-50 p-3 sm:space-y-3.5 sm:p-5">
              
              {/* Savings banner */}
              {totalSavings > 0 && (
                <div className="flex items-center justify-between text-xs font-bold bg-gold-50 text-gold-800 px-3 py-1.5 rounded-lg border border-gold-300">
                  <span className="flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-gold-600" />
                    Total Festival Savings:
                  </span>
                  <span>₹{totalSavings.toLocaleString('en-IN')}</span>
                </div>
              )}

              {/* Price Details */}
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Total MRP</span>
                  <span>₹{originalTotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>Product Discount</span>
                  <span>- ₹{totalSavings.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between">
                  <span>Delivery Charges</span>
                  <span className="text-emerald-600 font-bold">FREE</span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between text-sm sm:text-base font-black text-slate-900">
                  <span>Subtotal Amount</span>
                  <span className="text-brand-600">₹{cartTotal.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {/* Checkout CTA */}
              <button
                onClick={handleProceedToCheckout}
                className="w-full py-3 px-4 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2 text-sm"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center justify-center gap-2 text-[10px] text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>100% Secure Checkout &bull; Rupesh Vastralaya Guarantee</span>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};

