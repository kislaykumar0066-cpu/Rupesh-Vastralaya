import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type Dispatch, type SetStateAction } from 'react';
import { Camera, X } from 'lucide-react';
import type { Inventory, ProductColor, VariantPhotoUpload, VariantStock } from '../../types';
import { colorKey, inventoryColor, MerchantColorPicker } from './MerchantColorPicker';
import { optionLabel, PHOTOS_PER_VARIANT, prepareVariantPhoto } from '../../lib/variantPhotoEditor';
import { FabricLengthInput, FabricLengthUnitSelect, type FabricLengthUnit } from '../common/FabricLengthInput';
import { isValidDiscountPercent, wholeRupeesAfterDiscount } from '../../../server/discountPricing.js';

const input = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm read-only:bg-slate-100';
const newVariant = (): VariantStock => ({ id: crypto.randomUUID(), size: '', color: '', available: 0 });

type QuantityInputProps = Pick<ComponentPropsWithoutRef<'input'>, 'id' | 'className' | 'min' | 'max' | 'placeholder' | 'required'> & {
  value: number;
  onValueChange: (value: number) => void;
  showInitialZero?: boolean;
};

export function InventoryQuantityInput({ value, onValueChange, showInitialZero = false, ...inputProps }: QuantityInputProps) {
  const [showZero, setShowZero] = useState(showInitialZero);

  return <input
    {...inputProps}
    type="number"
    inputMode="numeric"
    step="1"
    value={value === 0 && !showZero ? '' : String(value)}
    onChange={(event) => {
      const text = event.currentTarget.value;
      setShowZero(text !== '');
      onValueChange(Number(text));
    }}
  />;
}

type Props = {
  value?: Inventory;
  onChange: Dispatch<SetStateAction<Inventory | undefined>>;
  lockType?: boolean;
  lockedRowIds?: ReadonlySet<string>;
  savedColors?: ProductColor[];
  catalogueColors?: ProductColor[];
  onSwatchChange: (color: ProductColor) => void;
  photoUrls: Readonly<Record<string, string>>;
  onUploads: Dispatch<SetStateAction<Record<string, string>>>;
  onPreparing: (preparing: boolean) => void;
  disabled?: boolean;
  fabricError?: string | null;
};

export function fabricInventoryError(inventory?: Inventory, savedRows?: ReadonlySet<string>) {
  if (inventory?.kind !== 'fabric') return null;
  const rolls = inventory.rolls ?? [];
  if (!rolls.length) return 'Add at least one roll or remnant and enter its available length.';
  const validLength = (cm: number, min = 1) => Number.isSafeInteger(cm) && cm >= min && cm <= 100000;
  if (!validLength(inventory.minCutCm)) return 'Enter a minimum cut between 1 cm and 1,000 m.';
  if (!validLength(inventory.stepCm)) return 'Enter a sale increment between 1 cm and 1,000 m, or leave it blank.';
  const invalidRoll = rolls.findIndex((roll) => !validLength(roll.availableCm, savedRows?.has(roll.id) ? 0 : 1));
  return invalidRoll === -1 ? null : `Enter the available length for roll ${invalidRoll + 1}.`;
}

export function variantPricingError(inventory?: Inventory) {
  if (inventory?.kind !== 'variants') return null;
  const invalidRow = inventory.variants.findIndex(({ pricing }) => pricing &&
    (![pricing.originalPrice, pricing.price].every((value) => Number.isSafeInteger(value) && value >= 0 && value <= 1000000)
      || pricing.price > pricing.originalPrice));
  return invalidRow === -1 ? null
    : `Enter whole-rupee MRP and selling prices for variant ${invalidRow + 1}, with selling price at or below MRP.`;
}

export function VariantStockSummary({ variants }: { variants: VariantStock[] }) {
  const sizes = new Map<string, string>();
  for (const { size } of variants) {
    const name = size.trim();
    if (name && !sizes.has(name.toLowerCase())) sizes.set(name.toLowerCase(), name);
  }
  const total = variants.reduce((sum, row) => sum + row.available, 0);
  return (
    <dl aria-label="Variant stock summary" aria-live="polite" className="col-span-full grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div>
        <dt className="font-semibold text-slate-600">Total stock</dt>
        <dd className="mt-1 text-sm font-bold text-slate-900">{total.toLocaleString('en-IN')} {total === 1 ? 'item' : 'items'}</dd>
      </div>
      <div>
        <dt className="font-semibold text-slate-600">Listed sizes</dt>
        <dd className="mt-1 break-words text-sm font-bold text-slate-900">{[...sizes.values()].join(', ') || 'No sizes listed'}</dd>
      </div>
    </dl>
  );
}

type VariantPricing = NonNullable<VariantStock['pricing']>;

function VariantPriceFields({ pricing, onChange }: { pricing: VariantPricing; onChange: (pricing: VariantPricing) => void }) {
  const priceInput = 'mt-1 w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900';
  const updateCalculatedPrice = (update: Partial<VariantPricing>) => {
    const next = { ...pricing, ...update };
    if (isValidDiscountPercent(next.discountPercent)) {
      next.price = wholeRupeesAfterDiscount(next.originalPrice, next.discountPercent);
    }
    onChange(next);
  };

  return <div className="grid items-end gap-2 font-bold text-slate-700 sm:grid-cols-3">
    <label>Original MRP (₹)
      <input type="number" inputMode="numeric" required min="0" max="1000000" step="1" className={priceInput}
        value={Number.isFinite(pricing.originalPrice) ? pricing.originalPrice : ''}
        onChange={(event) => updateCalculatedPrice({ originalPrice: event.currentTarget.valueAsNumber })} />
    </label>
    <label>Discount (%)
      <input type="number" inputMode="decimal" min="0" max="100" step="0.01" placeholder="e.g. 40" className={priceInput}
        value={pricing.discountPercent ?? ''}
        onChange={(event) => updateCalculatedPrice({
          discountPercent: event.currentTarget.value === '' ? undefined : event.currentTarget.valueAsNumber,
        })} />
    </label>
    <label>Selling Price (₹)
      <input type="number" inputMode="numeric" required min="0" max="1000000" step="1" className={priceInput}
        value={Number.isFinite(pricing.price) ? pricing.price : ''}
        onChange={(event) => onChange({ originalPrice: pricing.originalPrice, price: event.currentTarget.valueAsNumber })} />
    </label>
  </div>;
}

export function InventoryFields({ value, onChange, lockType = false, lockedRowIds, savedColors = [],
  catalogueColors = [], onSwatchChange, photoUrls, onUploads, onPreparing, disabled = false, fabricError }: Props) {
  const [preparingRow, setPreparingRow] = useState<string | null>(null);
  const [lengthUnit, setLengthUnit] = useState<FabricLengthUnit>('cm');
  const [photoError, setPhotoError] = useState<{ id: string; message: string } | null>(null);
  const fabricAlert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (fabricError) fabricAlert.current?.focus();
  }, [fabricError]);
  const updateVariant = (id: string, update: (row: VariantStock) => VariantStock) => onChange((current) =>
    current?.kind === 'variants' ? { ...current, variants: current.variants.map((row) => row.id === id ? update(row) : row) } : current);

  const rows = value?.kind === 'variants' ? value.variants : value?.rolls ?? [];
  const colorOptions = [
    ...catalogueColors,
    ...savedColors,
    ...[...new Set(rows.map((row) => row.color).filter(Boolean))].map((name) => inventoryColor(name, savedColors)),
  ];

  async function addPhotos(row: VariantStock, files: File[]) {
    if (!files.length || preparingRow) return;
    setPhotoError(null);
    if ((row.photoIds?.length ?? 0) + files.length > PHOTOS_PER_VARIANT) {
      setPhotoError({ id: row.id, message: 'A variant can have up to six photos. Remove a photo before adding another.' });
      return;
    }
    setPreparingRow(row.id);
    onPreparing(true);
    try {
      const uploads: VariantPhotoUpload[] = [];
      for (const file of files) uploads.push(await prepareVariantPhoto(file));
      onUploads((previous) => ({ ...previous, ...Object.fromEntries(uploads.map(({ id, dataUrl }) => [id, dataUrl])) }));
      updateVariant(row.id, (current) => ({ ...current, photoIds: [...(current.photoIds ?? []), ...uploads.map(({ id }) => id)] }));
    } catch (error) {
      setPhotoError({ id: row.id, message: error instanceof Error ? error.message : 'The photo could not be prepared.' });
    } finally {
      onPreparing(false);
      setPreparingRow(null);
    }
  }

  return (
    <fieldset disabled={disabled || preparingRow !== null} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <legend className="px-1 font-bold text-slate-800">Inventory</legend>
      <label className="block font-semibold">Sold by
        <select disabled={lockType} className={input} value={value?.kind || 'piece'} onChange={(event) => {
          if (event.target.value === 'variants') onChange({ kind: 'variants', variants: [newVariant()] });
          else if (event.target.value === 'fabric') onChange({ kind: 'fabric', minCutCm: 0, stepCm: 1, rolls: [] });
          else onChange(undefined);
        }}>
          <option value="piece">Whole pieces</option>
          <option value="variants">Size or colour variants</option>
          <option value="fabric">Fabric by the metre</option>
        </select>
      </label>
      {value?.kind === 'variants' && <>
        <p className="text-slate-600">Reuse photos from a variant of the same colour. If the colour is blank, reusing photos fills in the source colour.</p>
        {value.variants.map((row, index) => {
          const option = optionLabel(row, 'variant ' + (index + 1));
          const saved = lockedRowIds?.has(row.id);
          const rowColour = colorKey(row.color);
          const photoSources = value.variants.filter((other) => other.id !== row.id && other.photoIds?.length &&
            (!rowColour || colorKey(other.color) === rowColour));
          return (
            <div key={row.id} role="group" aria-label={'Variant ' + (index + 1)} className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
              <div className="grid grid-cols-2 gap-2">
                <label>Size<input className={input} maxLength={60} readOnly={saved} value={row.size}
                  onChange={(event) => { const size = event.target.value; updateVariant(row.id, (v) => ({ ...v, size })); }} /></label>
                <label>Available<InventoryQuantityInput min="0" max="100000" className={input} value={row.available}
                  showInitialZero={saved} onValueChange={(available) => updateVariant(row.id, (v) => ({ ...v, available }))} /></label>
              </div>
              <MerchantColorPicker colors={row.color ? [inventoryColor(row.color, savedColors)] : []}
                savedOptions={colorOptions} readOnly={saved} onChange={([selected]) => {
                  if (selected?.swatchImage) onSwatchChange(selected);
                  const color = selected?.name ?? '';
                  updateVariant(row.id, (v) => ({
                    ...v, color, ...(colorKey(color) === colorKey(v.color) ? {} : { photoIds: [] }),
                  }));
                }} />
              <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-slate-600">
                <input type="checkbox" checked={Boolean(row.pricing)} className="accent-brand-600"
                  onChange={(event) => {
                    const pricing = event.currentTarget.checked ? { originalPrice: NaN, price: NaN } : null;
                    updateVariant(row.id, (variant) => ({ ...variant, pricing }));
                  }} />
                Set different prices
              </label>
              {row.pricing && <VariantPriceFields pricing={row.pricing}
                onChange={(pricing) => updateVariant(row.id, (variant) => ({ ...variant, pricing }))} />}
              {Boolean(row.photoIds?.length) && <ul aria-label={'Photos for ' + option} className="flex flex-wrap gap-2">
                {row.photoIds!.map((id, photoIndex) => (
                  <li key={id} className="relative w-16">
                    {photoUrls[id] && <img alt={'Photo ' + (photoIndex + 1) + ' for ' + option} src={photoUrls[id]} loading="lazy"
                      className="h-20 w-16 rounded-md border border-slate-200 bg-slate-100 object-cover" />}
                    <button type="button" aria-label={'Remove photo ' + (photoIndex + 1) + ' for ' + option}
                      onClick={() => updateVariant(row.id, (v) => ({ ...v, photoIds: v.photoIds?.filter((photoId) => photoId !== id) }))}
                      className="absolute right-0.5 top-0.5 rounded-full bg-white p-1.5 text-slate-700 shadow hover:text-rose-700">
                      <X aria-hidden="true" className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>}
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-brand-200 px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 focus-within:ring-2 focus-within:ring-brand-500">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <span>{preparingRow === row.id ? 'Preparing photos…' : 'Upload photos'}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
                    aria-label={'Upload photos for variant ' + (index + 1)}
                    disabled={(row.photoIds?.length ?? 0) >= PHOTOS_PER_VARIANT}
                    onChange={(event) => {
                      const files = [...(event.target.files ?? [])];
                      event.target.value = '';
                      void addPhotos(row, files);
                    }} />
                </label>
                {photoSources.length > 0 && <select aria-label={'Reuse photos for variant ' + (index + 1)}
                  title="Reuse the selected variant’s photos and fill in the colour if it’s blank."
                  className="min-h-10 min-w-0 max-w-full rounded-lg border border-slate-300 px-2 text-sm text-slate-700" value=""
                  onChange={(event) => {
                    const source = photoSources.find((other) => other.id === event.target.value);
                    if (!source?.photoIds?.length) return;
                    const { color, photoIds } = source;
                    setPhotoError(null);
                    updateVariant(row.id, (variant) => ({
                      ...variant,
                      color: saved || variant.color.trim() ? variant.color : color,
                      photoIds: [...photoIds],
                    }));
                  }}>
                  <option value="" disabled>Reuse variant photos</option>
                  {photoSources.map((other) => <option key={other.id} value={other.id}>
                    {optionLabel(other, 'Variant ' + (value.variants.indexOf(other) + 1))} ({other.photoIds?.length})
                  </option>)}
                </select>}
                {!saved && <button type="button" className="min-h-10 px-2 text-xs font-semibold text-slate-600 hover:text-rose-700"
                  onClick={() => onChange((current) => current?.kind === 'variants'
                    ? { ...current, variants: current.variants.filter((variant) => variant.id !== row.id) } : current)}>Remove variant</button>}
              </div>
              {preparingRow === row.id && <p role="status" className="text-slate-600">Preparing images for {option}.</p>}
              {photoError?.id === row.id && <p role="alert" className="text-sm font-medium text-rose-700">{photoError.message}</p>}
            </div>
          );
        })}
        <button type="button" disabled={value.variants.length >= 80} className="min-h-10 text-sm font-bold text-brand-700 disabled:opacity-40"
          onClick={() => onChange((current) => current?.kind === 'variants' ? { ...current, variants: [...current.variants, newVariant()] } : current)}>
          Add variant
        </button>
      </>}
      {value?.kind === 'fabric' && <>
        <FabricLengthUnitSelect unit={lengthUnit} onChange={setLengthUnit} className={input} />
        <div className="grid grid-cols-2 gap-2">
          <label>Minimum cut ({lengthUnit})<FabricLengthInput unit={lengthUnit} required blankValue={0}
            placeholder={lengthUnit === 'm' ? 'e.g. 1' : 'e.g. 100'} className={input} value={value.minCutCm}
            onValueChange={(minCutCm) => onChange({ ...value, minCutCm })} /></label>
          <label>Sale increment ({lengthUnit})<FabricLengthInput unit={lengthUnit} blankValue={1}
            placeholder="Optional" className={input} value={value.stepCm}
            onValueChange={(stepCm) => onChange({ ...value, stepCm })} /></label>
        </div>
        <p className="text-slate-600">Leave the sale increment blank to let customers choose any whole-centimetre cut at or above the minimum. Set the price per metre and record each roll or remnant separately.</p>
        {(value.rolls ?? []).map((row, i) => <div key={row.id} role="group" aria-label={'Roll ' + (i + 1)}
          className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
          <div className="grid grid-cols-2 gap-2">
            <label>Roll label<input required maxLength={60} className={input} value={row.label} onChange={(e) => onChange({ ...value, rolls: value.rolls?.map((v, j) => j === i ? { ...v, label: e.target.value } : v) })} /></label>
            <label>Available length ({lengthUnit})<FabricLengthInput unit={lengthUnit} required className={input} value={row.availableCm}
              blankValue={lockedRowIds?.has(row.id) ? undefined : 0} onValueChange={(availableCm) => onChange({ ...value,
                rolls: value.rolls?.map((roll) => roll.id === row.id ? { ...roll, availableCm } : roll),
              })} /></label>
          </div>
          <MerchantColorPicker colors={row.color ? [inventoryColor(row.color, savedColors)] : []}
            savedOptions={colorOptions} readOnly={lockedRowIds?.has(row.id)}
            onChange={([selected]) => {
              if (selected?.swatchImage) onSwatchChange(selected);
              onChange((current) => current?.kind === 'fabric'
                ? { ...current, rolls: current.rolls?.map((roll) => roll.id === row.id ? { ...roll, color: selected?.name ?? '' } : roll) }
                : current);
            }} />
          {!lockedRowIds?.has(row.id) && <button type="button" className="min-h-9 text-xs font-semibold text-slate-600 hover:text-rose-700"
            onClick={() => onChange({ ...value, rolls: value.rolls?.filter((roll) => roll.id !== row.id) })}>Remove roll</button>}
        </div>)}
        {fabricError && <p ref={fabricAlert} role="alert" tabIndex={-1}
          className="rounded-lg bg-rose-50 px-3 py-2 font-semibold text-rose-700">{fabricError}</p>}
        <button type="button" disabled={(value.rolls?.length ?? 0) >= 80} className="text-sm font-bold text-brand-700 disabled:opacity-40" onClick={() => onChange({ ...value,
          rolls: [...(value.rolls ?? []), { id: crypto.randomUUID(), label: '', color: '', availableCm: 0 }],
        })}>Add roll or remnant</button>
      </>}
    </fieldset>
  );
}
