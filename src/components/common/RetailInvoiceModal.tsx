import React from 'react';
import { 
  Printer, 
  X, 
  CheckCircle2, 
  FileText
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';

/**
 * Converts a number into Indian currency words representation.
 */
const numberToWordsINR = (num: number): string => {
  if (num === 0) return 'Zero Rupees Only';

  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const convertGroup = (n: number): string => {
    let str = '';
    if (n >= 100) {
      str += a[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      str += b[Math.floor(n / 10)] + ' ';
      n %= 10;
    }
    if (n > 0) {
      str += a[n] + ' ';
    }
    return str.trim();
  };

  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const remainder = Math.floor(num);

  let result = '';
  if (crore > 0) result += convertGroup(crore) + ' Crore ';
  if (lakh > 0) result += convertGroup(lakh) + ' Lakh ';
  if (thousand > 0) result += convertGroup(thousand) + ' Thousand ';
  if (remainder > 0) result += convertGroup(remainder) + ' ';

  return (result.trim() || 'Zero') + ' Rupees Only';
};

export const RetailInvoiceModal: React.FC = () => {
  const { activeInvoiceOrder, setActiveInvoiceOrder, storeSettings } = useShop();

  if (!activeInvoiceOrder) return null;

  const order = activeInvoiceOrder;

  // Auto-generate invoice number if not already formatted
  const invoiceNumber = order.orderNumber.startsWith('INV-')
    ? order.orderNumber
    : `INV-2026-${order.orderNumber.replace(/[^0-9]/g, '') || Math.floor(1000 + Math.random() * 9000)}`;

  // Garments in India have 5% GST (2.5% CGST + 2.5% SGST)
  // Taxable = Total / 1.05
  const grandTotal = order.totalAmount;
  const taxableValue = Math.round((grandTotal / 1.05) * 100) / 100;
  const totalGst = Math.round((grandTotal - taxableValue) * 100) / 100;
  const cgstAmount = Math.round((totalGst / 2) * 100) / 100;
  const sgstAmount = Math.round((totalGst - cgstAmount) * 100) / 100;
  const discount = order.discountAmount || 0;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in">
      {/* Print CSS styles injected strictly for this print job */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #retail-invoice-print-container,
          #retail-invoice-print-container * {
            visibility: visible !important;
          }
          #retail-invoice-print-container {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 24px !important;
            background: #ffffff !important;
            color: #000000 !important;
            box-shadow: none !important;
            border: none !important;
          }
          .no-print-action {
            display: none !important;
          }
        }
      `}</style>

      <div 
        className="bg-white rounded-3xl max-w-3xl w-full max-h-[94vh] overflow-y-auto shadow-2xl border border-slate-200 relative flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Bar (Screen Only) */}
        <div className="no-print-action bg-slate-900 text-white p-4 sm:px-6 flex items-center justify-between sticky top-0 z-10 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gold-500/20 text-gold-400 flex items-center justify-center border border-gold-500/30">
              <FileText className="w-4 h-4 text-gold-400" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <span>Customer Purchase Invoice</span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold px-2 py-0.5 rounded-full">
                  Original Receipt
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 font-mono">Invoice #{invoiceNumber}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs rounded-xl shadow flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              onClick={() => setActiveInvoiceOrder(null)}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              aria-label="Close invoice"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Retail Invoice Sheet */}
        <div id="retail-invoice-print-container" className="p-6 sm:p-8 bg-white text-slate-900 text-xs">
          {/* 1. Invoice Header */}
          <div className="border-b-2 border-slate-900 pb-5 mb-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              
              {/* Store Identity */}
              <div className="flex items-start gap-3">
                <div className="w-14 h-14 rounded-full bg-white p-0.5 border-2 border-brand-600 overflow-hidden shadow-xs shrink-0 flex items-center justify-center">
                  <img
                    src="/logo.png"
                    alt="Rupesh Vastralaya & Shopping Mall"
                    className="w-full h-full object-cover rounded-full"
                  />
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight uppercase">
                    {storeSettings.storeName}
                  </h1>
                  <p className="text-xs text-brand-700 font-bold tracking-wide">
                    Indian Garments Retail &bull; Ladies, Gents &amp; Kids Fashion
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    <strong>Address:</strong> {storeSettings.address}, {storeSettings.city}, {storeSettings.state} &bull; <strong>PIN:</strong> {storeSettings.pincode}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    <strong>Phone / WhatsApp:</strong> +91 {storeSettings.mobile} &bull; <strong>GSTIN:</strong> {storeSettings.gstNumber}
                  </p>
                </div>
              </div>

              {/* Tax Invoice Pill */}
              <div className="text-left sm:text-right shrink-0">
                <span className="inline-block bg-slate-900 text-white font-extrabold text-[11px] px-3 py-1 rounded tracking-wider uppercase">
                  Tax Invoice / Bill of Supply
                </span>
                <p className="text-[11px] text-slate-500 mt-1 font-mono">
                  Original for Recipient
                </p>
              </div>
            </div>
          </div>

          {/* 2. Invoice Meta & Customer Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 mb-4 border-b border-slate-200">
            {/* Left: Invoice & Order Data */}
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1">
              <span className="font-bold text-slate-900 uppercase tracking-wider text-[10px] text-brand-700 block mb-1">
                Invoice Details
              </span>
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice No:</span>
                <span className="font-mono font-bold text-slate-900">{invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Order Ref:</span>
                <span className="font-mono font-semibold text-slate-800">{order.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice Date:</span>
                <span className="font-medium text-slate-900">{order.date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Mode:</span>
                <span className="font-semibold text-slate-900">{order.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Status:</span>
                <span className={`font-bold px-1.5 py-0.2 rounded text-[10px] ${
                  order.paymentStatus === 'Paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {order.paymentStatus}
                </span>
              </div>
            </div>

            {/* Right: Customer Billed To */}
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1">
              <span className="font-bold text-slate-900 uppercase tracking-wider text-[10px] text-brand-700 block mb-1">
                Billed To / Customer Details
              </span>
              <p className="font-bold text-slate-950 text-sm">{order.customerName}</p>
              <p className="text-slate-700 font-medium">Contact: {order.customerPhone}</p>
              {order.customerEmail && (
                <p className="text-slate-500 text-[11px]">Email: {order.customerEmail}</p>
              )}
              <p className="text-slate-600 text-[11px] leading-relaxed pt-1">
                <strong>Delivery Address:</strong> {order.shippingAddress.street}, {order.shippingAddress.landmark ? `${order.shippingAddress.landmark}, ` : ''}{order.shippingAddress.city}, {order.shippingAddress.state} - {order.shippingAddress.pincode}
              </p>
            </div>
          </div>

          {/* 3. Itemized Product Table */}
          <div className="mb-4 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white font-bold text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3 rounded-l-lg">#</th>
                  <th className="py-2.5 px-3">Item Description</th>
                  <th className="py-2.5 px-2">Size / Color</th>
                  <th className="py-2.5 px-2 text-center">HSN</th>
                  <th className="py-2.5 px-2 text-center">Qty</th>
                  <th className="py-2.5 px-3 text-right">Unit Price</th>
                  <th className="py-2.5 px-3 rounded-r-lg text-right">Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {order.items.map((item, index) => {
                  const itemTotal = item.price * item.quantity;
                  const hsnCode = item.productName.toLowerCase().includes('saree') || item.productName.toLowerCase().includes('lehenga')
                    ? '5208'
                    : item.productName.toLowerCase().includes('kurta') || item.productName.toLowerCase().includes('sherwani')
                    ? '6203'
                    : '6204';

                  return (
                    <tr key={index} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-500">{index + 1}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-slate-900 block">{item.productName}</span>
                        <span className="text-[10px] text-slate-500">Authentic Indian Garment &bull; Rupesh Vastralaya Guarantee</span>
                      </td>
                      <td className="py-2.5 px-2 text-slate-700">
                        <span>{item.selectedSize}</span> / <span className="text-slate-500">{item.selectedColor}</span>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-[11px] text-slate-600">{hsnCode}</td>
                      <td className="py-2.5 px-2 text-center font-bold text-slate-900">{item.quantity}</td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-700">₹{item.price.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-950">₹{itemTotal.toLocaleString('en-IN')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 4. Financial Calculation Summary & Bank/GST Info */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pb-4 mb-4 border-b border-slate-200">
            {/* Left: Amount in words & Bank Account Details */}
            <div className="sm:col-span-7 space-y-2">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px] block">
                  Amount in Words:
                </span>
                <p className="font-bold text-slate-950 text-xs mt-0.5 italic">
                  {numberToWordsINR(grandTotal)}
                </p>
              </div>

              <div className="p-3 bg-brand-50/60 rounded-xl border border-brand-100 text-[11px] space-y-1">
                <span className="font-bold text-brand-900 uppercase text-[10px] block">
                  Store Bank &amp; UPI Payment Details:
                </span>
                <div className="flex justify-between text-slate-700">
                  <span>Bank: State Bank of India (Hajipur Main Branch)</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>A/C Name: Rupesh Vastralaya &amp; Shopping Mall</span>
                  <span>A/C: 38920149021</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>IFSC: SBIN0000089</span>
                  <span>UPI: {storeSettings.mobile}@upi</span>
                </div>
              </div>
            </div>

            {/* Right: Subtotal, GST Breakdown & Grand Total */}
            <div className="sm:col-span-5 bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>Items Subtotal:</span>
                <span className="font-semibold text-slate-900">
                  ₹{(grandTotal + discount).toLocaleString('en-IN')}
                </span>
              </div>

              {discount > 0 && (
                <div className="flex justify-between text-rose-600 font-semibold">
                  <span>Special Festive Discount:</span>
                  <span>- ₹{discount.toLocaleString('en-IN')}</span>
                </div>
              )}

              <div className="flex justify-between text-slate-600 pt-1 border-t border-slate-200">
                <span>Taxable Value (Apparel):</span>
                <span>₹{taxableValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>

              <div className="flex justify-between text-slate-600 text-[11px]">
                <span>CGST @ 2.5%:</span>
                <span>₹{cgstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>

              <div className="flex justify-between text-slate-600 text-[11px]">
                <span>SGST @ 2.5%:</span>
                <span>₹{sgstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>

              <div className="flex justify-between text-slate-950 font-black text-sm pt-2 border-t-2 border-slate-900">
                <span>Grand Total:</span>
                <span className="text-brand-700 font-black">₹{grandTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* 5. Terms, Conditions & Signatory */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end pt-2 text-[10px] text-slate-500">
            <div>
              <span className="font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Terms &amp; Conditions of Sale:
              </span>
              <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                <li>Goods once sold can be exchanged within 7 days at our Shubhai Chowk showroom.</li>
                <li>Original cash memo / invoice is required for any size or color exchange.</li>
                <li>No exchange on washed, altered, or damaged garments.</li>
                <li>Subject to Hajipur jurisdiction only.</li>
              </ul>
            </div>

            <div className="text-left sm:text-right pt-4 sm:pt-0">
              <p className="font-bold text-slate-900 text-xs">For Rupesh Vastralaya &amp; Shopping Mall</p>
              <div className="h-10 flex items-center justify-start sm:justify-end">
                <span className="font-serif italic text-slate-400 text-xs">[Authorized Signatory / Seal]</span>
              </div>
              <p className="text-[10px] text-slate-500 font-semibold">Shubhai Chowk, Hajipur (PIN - 844102)</p>
            </div>
          </div>

          {/* Footer Thank You */}
          <div className="mt-6 pt-3 border-t border-slate-200 text-center text-slate-500 text-[11px]">
            <p className="font-bold text-slate-700">Thank you for shopping with Rupesh Vastralaya &amp; Shopping Mall!</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Visit us again at {storeSettings.address}, {storeSettings.city} &bull; Helpline: +91 {storeSettings.mobile}</p>
          </div>
        </div>

        {/* Bottom Actions Bar (Screen Only) */}
        <div className="no-print-action p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-b-3xl">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Official retail customer bill generated automatically.</span>
          </p>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={handlePrint}
              className="flex-1 sm:flex-none px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs rounded-xl shadow flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </button>
            <button
              onClick={() => setActiveInvoiceOrder(null)}
              className="flex-1 sm:flex-none px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

