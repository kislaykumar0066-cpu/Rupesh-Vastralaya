import { FileText, Printer, X } from 'lucide-react';
import { cutMetres } from '../../lib/marketplace';
import { useShop } from '../../context/ShopContext';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

export function RetailInvoiceModal() {
  const { activeInvoiceOrder, orders, setActiveInvoiceOrder, storeSettings } = useShop();
  const order = orders.find((entry) => entry.id === activeInvoiceOrder?.id) ?? activeInvoiceOrder;
  if (!order) return null;

  const receipt = order.receipt;
  const orderDate = receipt ? dateFormat.format(new Date(receipt.issuedAt)) : order.date;
  const discount = receipt ? receipt.discountPaise / 100 : order.discountAmount;
  const total = receipt ? receipt.totalPaise / 100 : order.totalAmount;
  const shipping = order.shippingAddress;
  const close = () => setActiveInvoiceOrder(null);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-sm"
      role="dialog" aria-modal="true" aria-labelledby="order-summary-title"
      onKeyDown={(event) => { if (event.key === 'Escape') close(); }}>
      <style>{'@media print { body * { visibility: hidden; } #order-summary-print, #order-summary-print * { visibility: visible; } #order-summary-print { position: absolute; inset: 0; width: 100%; } .order-summary-shell { position: absolute !important; display: block !important; overflow: visible !important; max-height: none !important; padding: 0 !important; } }'}</style>
      <section className="order-summary-shell w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl max-h-[90vh]">
        <header className="flex items-center justify-between gap-3 bg-slate-900 px-5 py-4 text-white">
          <h2 id="order-summary-title" className="flex items-center gap-2 font-bold"><FileText className="h-5 w-5" /> Order summary</h2>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => window.print()} className="flex items-center gap-2 rounded-lg bg-white/15 px-3 py-2 text-sm font-semibold">
              <Printer className="h-4 w-4" /> Print
            </button>
            <button type="button" autoFocus aria-label="Close order summary" onClick={close} className="rounded-lg p-2 hover:bg-white/20">
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div id="order-summary-print" className="space-y-5 bg-white px-5 py-6 text-sm text-slate-800 sm:px-8">
          <div className="flex flex-wrap justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <p className="text-lg font-bold text-slate-950">{receipt?.storeName || storeSettings.storeName}</p>
              {receipt?.storeAddress && <p>{receipt.storeAddress}</p>}
            </div>
            <div>
              <p className="font-semibold">{receipt?.number || order.orderNumber}</p>
              <p>{orderDate}</p>
              <p>{order.orderStatus}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="font-semibold text-slate-950">Delivery address</h3>
              <p>{order.customerName}</p>
              <p>{[shipping.street, shipping.landmark, shipping.city, shipping.state, shipping.pincode].filter(Boolean).join(', ')}</p>
              {order.customerPhone && <p>{order.customerPhone}</p>}
            </div>
            <div>
              <h3 className="font-semibold text-slate-950">Payment</h3>
              <p>{order.paymentMethod}</p>
              <p>{order.orderStatus === 'Cancelled' ? 'No payment due' : order.paymentStatus}</p>
            </div>
          </div>

          <table className="w-full border-collapse text-left">
            <thead className="border-b border-slate-200">
              <tr><th className="py-2">Item</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Amount</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {order.items.map((item, index) => (
                <tr key={index}>
                  <td className="py-3 pr-3">
                    <p className="font-medium">{item.productName}</p>
                    <p className="text-xs text-slate-600">{[item.selectedSize, item.selectedColor].filter(Boolean).join(' · ')}</p>
                  </td>
                  <td className="py-3 text-right">{item.cutLengthCm === undefined ? item.quantity : cutMetres(item.cutLengthCm)}</td>
                  <td className="py-3 text-right">{inr.format(item.lineTotalPaise === undefined ? item.price * item.quantity : item.lineTotalPaise / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="ml-auto max-w-xs space-y-2 border-t border-slate-200 pt-3">
            <div className="flex justify-between gap-2">
              <dt>Subtotal</dt><dd>{inr.format(receipt ? receipt.subtotalPaise / 100 : total + discount)}</dd>
            </div>
            {discount > 0 && <div className="flex justify-between gap-2"><dt>Discount</dt><dd>−{inr.format(discount)}</dd></div>}
            <div className="flex justify-between gap-2 font-bold"><dt>Order total</dt><dd>{inr.format(total)}</dd></div>
          </dl>
          <p className="text-xs text-slate-600">For a GST tax invoice, contact the store.</p>
        </div>
      </section>
    </div>
  );
}
