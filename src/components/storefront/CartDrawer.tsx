import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { cartItemPhoto, cartItemProblem, cartItemQuantityLimit, cartLinePaise, cutMetres, hasSellerDelivery,
  selectionLabel, sellerIdOf, sellerNameOf } from '../../lib/marketplace';
import type { CartItem } from '../../types';

export function CartDrawer() {
  const { isCartOpen, setIsCartOpen, cart, cartItemCount, cartTotal, startSellerCheckout,
    updateCartQuantity, removeFromCart, setCurrentView } = useShop();
  if (!isCartOpen) return null;

  const groups = new Map<string, CartItem[]>();
  for (const item of cart) {
    const sellerId = sellerIdOf(item.product);
    const rows = groups.get(sellerId);
    if (rows) rows.push(item);
    else groups.set(sellerId, [item]);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm">
      <aside aria-label="Shopping cart" className="absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-2xl sm:max-w-md">
        <header className="flex shrink-0 items-center justify-between bg-brand-700 p-4 text-white sm:p-5">
          <h2 className="flex items-center gap-3 text-base font-bold"><ShoppingBag className="h-5 w-5" /> Shopping cart ({cartItemCount})</h2>
          <button type="button" aria-label="Close cart" className="rounded-full p-2 hover:bg-white/15" onClick={() => setIsCartOpen(false)}>
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-5 overflow-auto bg-slate-50 p-4">
          {groups.size === 0 && (
            <div className="mx-auto mt-16 max-w-xs text-center">
              <p className="mb-4 font-bold text-slate-800">Your cart is empty</p>
              <button type="button" className="rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white"
                onClick={() => { setIsCartOpen(false); setCurrentView('shop'); }}>Explore catalogue</button>
            </div>
          )}
          {[...groups].map(([seller, items]) => {
            const name = sellerNameOf(items[0].product);
            const total = items.reduce((sum, item) => sum + cartLinePaise(item), 0) / 100;
            const hasUnavailableItems = items.some((item) => cartItemProblem(item, items));
            const hasDelivery = items.every((item) => hasSellerDelivery(item.product));
            return (
              <section key={seller} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="font-bold text-slate-900">{name}</h3>
                <ul className="my-3 divide-y divide-slate-100">
                  {items.map((item) => {
                    const photo = cartItemPhoto(item);
                    const problem = cartItemProblem(item, items);
                    const limit = cartItemQuantityLimit(item, items);
                    return <li key={item.id} className="flex gap-3 py-3">
                      {photo && <img alt={[item.product.name, selectionLabel(item.selectedSize, item.selectedColor)].filter(Boolean).join(' · ')} src={photo} className="h-16 w-14 shrink-0 rounded-lg object-cover" />}
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-semibold">{item.product.name}</p>
                        <p className="text-xs text-slate-600">{selectionLabel(item.selectedSize, item.selectedColor)}</p>
                        {problem && <p className="text-xs font-semibold text-rose-700">{problem}</p>}
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          {item.cutLengthCm === undefined ? (
                            <div className="flex items-center gap-1 rounded-lg border border-slate-200">
                              <button type="button" className="p-2" aria-label="Decrease quantity" onClick={() => updateCartQuantity(item.id, item.quantity - 1)}><Minus className="h-3 w-3" /></button>
                              <span className="text-xs font-bold">{item.quantity}</span>
                              <button type="button" className="p-2 disabled:opacity-40" aria-label="Increase quantity" disabled={item.quantity >= limit || item.unavailable} onClick={() => updateCartQuantity(item.id, item.quantity + 1)}><Plus className="h-3 w-3" /></button>
                            </div>
                          ) : <span className="text-xs font-semibold">{cutMetres(item.cutLengthCm)} cut</span>}
                          <span className="text-sm font-bold">₹{(cartLinePaise(item) / 100).toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                      <button type="button" className="self-start p-1 text-slate-500 hover:text-rose-700" aria-label={'Remove ' + item.product.name}
                        onClick={() => removeFromCart(item.id)}><Trash2 className="h-4 w-4" /></button>
                    </li>;
                  })}
                </ul>
                {hasUnavailableItems && <p className="mb-2 text-sm text-rose-700">Review the quantities and remove unavailable items to continue.</p>}
                {!hasDelivery && <p className="mb-2 text-sm text-slate-700">Online checkout opens when the seller enables delivery.</p>}
                <button type="button" disabled={hasUnavailableItems || !hasDelivery} className="flex w-full items-center justify-between gap-2 rounded-xl bg-brand-700 px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => { setIsCartOpen(false); startSellerCheckout(seller); }}>
                  <span>Checkout with {name}</span><span className="flex shrink-0 items-center gap-1">₹{total.toLocaleString('en-IN')} <ArrowRight className="h-4 w-4" /></span>
                </button>
              </section>
            );
          })}
        </div>
        {groups.size > 0 && <footer className="flex shrink-0 justify-between border-t border-slate-200 p-4 text-sm font-bold"><span>Cart subtotal</span><span>₹{cartTotal.toLocaleString('en-IN')}</span></footer>}
      </aside>
    </div>
  );
}

