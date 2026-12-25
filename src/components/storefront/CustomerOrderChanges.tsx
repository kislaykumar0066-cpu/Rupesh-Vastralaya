import { useId, useState } from 'react';
import { useShop } from '../../context/ShopContext';
import { ApiError, authApi } from '../../lib/auth';
import { canOrderCut, cutMetres, orderQuantityLimit, PRIMARY_SHOP, selectionLabel, sellerIdOf } from '../../lib/marketplace';
import type { Order, OrderEditInput, OrderEditPreview, OrderSelection, Product } from '../../types';

const inputClass = 'min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm';
const buttonClass = 'min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 disabled:opacity-50';
const primaryButton = 'min-h-9 rounded-lg bg-brand-700 px-3 py-1.5 font-semibold text-white disabled:opacity-50';
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const parseCut = (value: string) => /^\d+(\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : NaN;

type AddedItem = { selection: OrderSelection; name: string; key: string };

function AddOrderItem({ products, onAdd }: { products: Product[]; onAdd: (item: AddedItem) => void }) {
  const productField = useId();
  const [productId, setProductId] = useState('');
  const product = products.find((entry) => entry.id === productId);
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <label htmlFor={productField} className="block font-semibold">Product to add</label>
      <select id={productField} className={inputClass} value={productId} onChange={(event) => setProductId(event.target.value)}>
        <option value="">Choose a product from this shop</option>
        {products.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {money.format(entry.price)}</option>)}
      </select>
      {product && <OrderItemOption key={product.id} product={product} onAdd={onAdd} />}
    </div>
  );
}

function OrderItemOption({ product, onAdd }: { product: Product; onAdd: (item: AddedItem) => void }) {
  const inventory = product.inventory;
  const fabric = inventory?.kind === 'fabric' ? inventory : null;
  const variants = inventory?.kind === 'variants' ? inventory.variants.filter((row) => row.available > 0) : null;
  const [variantId, setVariantId] = useState(variants?.[0]?.id ?? '');
  const [size, setSize] = useState(product.sizes[0] ?? '');
  const [colour, setColour] = useState(product.colors[0]?.name ?? '');
  const [amount, setAmount] = useState(fabric ? String(fabric.minCutCm / 100) : '1');
  const variant = variants?.find((row) => row.id === variantId);
  const selectedSize = variants ? variant?.size ?? '' : size;
  const selectedColor = variants ? variant?.color ?? '' : colour;
  const cutLengthCm = fabric ? parseCut(amount) : undefined;
  const quantity = fabric ? 1 : Number(amount);
  const limit = orderQuantityLimit(product, selectedSize, selectedColor);
  const allowed = cutLengthCm !== undefined ? canOrderCut(product, selectedColor, cutLengthCm) :
    Number.isInteger(quantity) && quantity >= 1 && quantity <= limit;
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {variants ? <label className="block font-semibold">Size and colour
          <select className={inputClass} value={variantId} onChange={(event) => setVariantId(event.target.value)}>
            {variants.map((row) => <option key={row.id} value={row.id}>{selectionLabel(row.size, row.color)}</option>)}
          </select>
        </label> : <>
          {product.sizes.length > 0 && <label className="block font-semibold">Size
            <select className={inputClass} value={size} onChange={(event) => setSize(event.target.value)}>
              {product.sizes.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>}
          {product.colors.length > 0 && <label className="block font-semibold">Colour
            <select className={inputClass} value={colour} onChange={(event) => setColour(event.target.value)}>
              {product.colors.map(({ name }) => <option key={name}>{name}</option>)}
            </select>
          </label>}
        </>}
        <label className="block font-semibold">{fabric ? 'Cut length in metres' : 'Quantity to add'}
          <input className={inputClass} type={fabric ? 'text' : 'number'} inputMode={fabric ? 'decimal' : 'numeric'}
            min={fabric ? undefined : 1} max={fabric ? undefined : 20} value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
      </div>
      {!allowed && <p className="text-slate-600">{fabric ? 'Choose an available length in ' + cutMetres(fabric.stepCm) + ' steps.'
        : 'Choose an available quantity for this option.'}</p>}
      <button type="button" className={buttonClass} disabled={!allowed} onClick={() => onAdd({
        key: crypto.randomUUID(), name: product.name,
        selection: { productId: product.sourceId ?? product.id, quantity, selectedSize, selectedColor, cutLengthCm },
      })}>Add to this order</button>
    </div>
  );
}

interface OrderChangeProps {
  order: Order;
  onClose: () => void;
}

export function EditCustomerOrder({ order, onClose }: OrderChangeProps) {
  const { products, editCustomerOrder, refreshOrdersFromFirestore } = useShop();
  const [original] = useState(order);
  const [lines, setLines] = useState(() => order.items.map((item) => ({
    quantity: String(item.quantity), length: item.cutLengthCm === undefined ? '' : String(item.cutLengthCm / 100),
  })));
  const [additions, setAdditions] = useState<AddedItem[]>([]);
  const [preview, setPreview] = useState<OrderEditPreview | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const stale = original.revision !== order.revision || !order.canCustomerChange;
  const availableProducts = products.filter((product) => product.inStock && sellerIdOf(product) === (order.sellerId ?? PRIMARY_SHOP));
  const draft: OrderEditInput = { revision: original.revision ?? 0,
    lines: lines.map((line, index) => ({
      quantity: /^\d+$/.test(line.quantity) ? Number(line.quantity) : NaN,
      ...(original.items[index].cutLengthCm !== undefined && line.quantity !== '0' ? { cutLengthCm: parseCut(line.length) } : {}),
    })),
    additions: additions.map(({ selection }) => selection),
  };
  const valid = draft.lines.every((line) => Number.isInteger(line.quantity) && line.quantity >= 0 && line.quantity <= 20 &&
    (line.cutLengthCm === undefined || (Number.isInteger(line.cutLengthCm) && line.cutLengthCm > 0 && line.cutLengthCm <= 100000)));
  const changed = additions.length > 0 || draft.lines.some((line, index) =>
    line.quantity !== original.items[index].quantity || line.cutLengthCm !== original.items[index].cutLengthCm);
  const hasItems = additions.length > 0 || draft.lines.some((line) => line.quantity > 0);

  function invalidatePreview() {
    setPreview(null);
    setError('');
  }

  function changeLine(index: number, values: Partial<(typeof lines)[number]>) {
    invalidatePreview();
    setLines((previous) => previous.map((line, i) => i === index ? { ...line, ...values } : line));
  }

  async function reviewOrSave() {
    if (busy || stale || !changed || !valid || !hasItems) return;
    setBusy(true);
    setError('');
    try {
      if (preview) {
        await editCustomerOrder(order.id, draft, preview.quoteKey);
        onClose();
      } else {
        setPreview(await authApi.previewOrderEdit(order.id, draft));
      }
    } catch (failure) {
      if (failure instanceof ApiError && ['ORDER_CHANGED', 'ORDER_LOCKED'].includes(failure.code ?? '')) {
        void refreshOrdersFromFirestore().catch(() => {});
      }
      if (failure instanceof ApiError && failure.code === 'ORDER_QUOTE_CHANGED') setPreview(null);
      setError(failure instanceof Error ? failure.message : 'The order could not be updated. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Edit Order" className="space-y-3 border-t border-slate-200 bg-slate-50 p-4 text-xs">
      <h4 className="text-sm font-bold text-slate-900">Edit Order</h4>
      {stale && <p role="status" className="text-rose-700">
        {order.canCustomerChange ? 'This order changed. Close the editor and reopen it to review the latest items.' :
          'This order can no longer be edited online. Contact the store for help.'}
      </p>}
      <fieldset disabled={busy || stale} className="space-y-2">
        {original.items.map((item, index) => {
          const removed = lines[index].quantity === '0';
          return <div key={index} className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3">
            <div className="min-w-0 flex-1 basis-48">
              <p className="font-bold text-slate-900">{item.productName}</p>
              <p className="text-slate-600">{selectionLabel(item.selectedSize, item.selectedColor)}{removed ? ' · Removed' : ''}</p>
            </div>
            {!removed && (item.cutLengthCm === undefined ?
              <label className="w-24 font-semibold">Quantity
                <input className={inputClass} type="number" inputMode="numeric" min={1} max={20} value={lines[index].quantity}
                  onChange={(event) => changeLine(index, { quantity: event.target.value })} />
              </label> :
              <label className="w-32 font-semibold">Cut length in metres
                <input className={inputClass} type="text" inputMode="decimal" value={lines[index].length}
                  onChange={(event) => changeLine(index, { length: event.target.value })} />
              </label>)}
            <button type="button" className={buttonClass} onClick={() => changeLine(index, {
              quantity: removed ? String(item.quantity) : '0',
            })}>{removed ? 'Restore item' : 'Remove item'}</button>
          </div>;
        })}
        {additions.map(({ key, name, selection }) => <div key={key}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
          <p>{name} · {selectionLabel(selection.selectedSize, selection.selectedColor)}{' '}
            {selection.cutLengthCm === undefined ? selection.quantity + ' pcs' : cutMetres(selection.cutLengthCm)}</p>
          <button type="button" className={buttonClass} onClick={() => {
            invalidatePreview();
            setAdditions((previous) => previous.filter((entry) => entry.key !== key));
          }}>Remove added item</button>
        </div>)}
        {availableProducts.length > 0 && <button type="button" className={buttonClass} aria-expanded={showAdd}
          onClick={() => setShowAdd(!showAdd)}>{showAdd ? 'Close product picker' : 'Add items from this shop'}</button>}
        {showAdd && <AddOrderItem products={availableProducts} onAdd={(item) => {
          invalidatePreview();
          setAdditions((previous) => [...previous, item]);
          setShowAdd(false);
        }} />}
      </fieldset>
      {preview && (
        <section aria-label="Revised order total" className="space-y-2 rounded-lg border border-brand-200 bg-brand-50 p-3">
          {preview.order.items.map((item, index) => (
            <div key={index} className="flex justify-between gap-3">
              <span>{[item.productName, selectionLabel(item.selectedSize, item.selectedColor),
                item.cutLengthCm === undefined ? item.quantity + ' pcs' : cutMetres(item.cutLengthCm)].filter(Boolean).join(' · ')}</span>
              <span className="shrink-0">{money.format((item.lineTotalPaise ?? Math.round(item.price * item.quantity * 100)) / 100)}</span>
            </div>
          ))}
          {preview.order.discountAmount > 0 && <p>Discount {money.format(preview.order.discountAmount)}</p>}
          <p role="status" className="flex justify-between gap-3 border-t border-brand-200 pt-2 font-bold">
            <span>Revised cash-on-delivery total</span><span>{money.format(preview.order.totalAmount)}</span>
          </p>
        </section>
      )}
      {!hasItems && <p className="text-slate-600">Use Cancel Order to remove all items.</p>}
      {error && <p role="alert" className="font-semibold text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} disabled={busy} onClick={onClose}>Close order editor</button>
        <button type="button" className={primaryButton} disabled={busy || stale || !changed || !valid || !hasItems}
          onClick={() => void reviewOrSave()}>{busy ? 'Please wait…' : preview ? 'Save order changes' : 'Review changes'}</button>
      </div>
    </section>
  );
}

export function CancelCustomerOrder({ order, onClose }: OrderChangeProps) {
  const { cancelCustomerOrder, refreshOrdersFromFirestore } = useShop();
  const [revision] = useState(order.revision ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const stale = (order.revision ?? 0) !== revision || !order.canCustomerChange;

  async function cancel() {
    if (busy || stale) return;
    setBusy(true);
    setError('');
    try {
      await cancelCustomerOrder(order.id, revision);
      onClose();
    } catch (failure) {
      void refreshOrdersFromFirestore().catch(() => {});
      setError(failure instanceof Error ? failure.message : 'The order could not be cancelled. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Cancel Order" className="space-y-2 border-t border-rose-200 bg-rose-50 p-4 text-xs">
      <h4 className="font-bold text-slate-900">Cancel order {order.orderNumber}?</h4>
      <p className="text-slate-700">{stale ? 'This order changed. Review its current status before trying again.' :
        'All items in this order will be cancelled. You can still see it in My Orders.'}</p>
      {error && <p role="alert" className="font-semibold text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} disabled={busy} onClick={onClose}>{stale ? 'Close' : 'Keep order'}</button>
        <button type="button" className="min-h-9 rounded-lg bg-rose-700 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
          disabled={busy || stale} onClick={() => void cancel()}>{busy ? 'Cancelling…' : 'Confirm cancellation'}</button>
      </div>
    </section>
  );
}
