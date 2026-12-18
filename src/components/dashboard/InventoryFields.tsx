import type { Inventory } from '../../types';

const input = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm';

export function InventoryFields({ value, onChange, lockType = false }: {
  value?: Inventory;
  onChange: (value?: Inventory) => void;
  lockType?: boolean;
}) {
  return (
    <fieldset className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <legend className="px-1 font-bold text-slate-800">Inventory</legend>
      <label className="block font-semibold">Sold by
        <select disabled={lockType} className={input} value={value?.kind || 'piece'} onChange={(event) => {
          if (event.target.value === 'variants') onChange({ kind: 'variants', variants: [] });
          else if (event.target.value === 'fabric') onChange({ kind: 'fabric', minCutCm: 100, stepCm: 25, rolls: [] });
          else onChange(undefined);
        }}>
          <option value="piece">Whole pieces</option>
          <option value="variants">Size or colour variants</option>
          <option value="fabric">Fabric by the metre</option>
        </select>
      </label>
      {value?.kind === 'variants' && <>
        {value.variants.map((row, i) => <div key={row.id} className="grid grid-cols-3 gap-2">
          <label>Size<input className={input} value={row.size} onChange={(e) => onChange({ ...value, variants: value.variants.map((v, j) => j === i ? { ...v, size: e.target.value } : v) })} /></label>
          <label>Colour<input className={input} value={row.color} onChange={(e) => onChange({ ...value, variants: value.variants.map((v, j) => j === i ? { ...v, color: e.target.value } : v) })} /></label>
          <label>Available<input type="number" min="0" step="1" required className={input} value={row.available} onChange={(e) => onChange({ ...value, variants: value.variants.map((v, j) => j === i ? { ...v, available: Number(e.target.value) } : v) })} /></label>
        </div>)}
        <button type="button" className="text-sm font-bold text-brand-700" onClick={() => onChange({ ...value,
          variants: [...value.variants, { id: crypto.randomUUID(), size: '', color: '', available: 0 }],
        })}>Add variant</button>
      </>}
      {value?.kind === 'fabric' && <>
        <div className="grid grid-cols-2 gap-2">
          <label>Minimum cut (cm)<input type="number" min="1" step="1" required className={input} value={value.minCutCm}
            onChange={(event) => onChange({ ...value, minCutCm: Number(event.target.value) })} /></label>
          <label>Sale increment (cm)<input type="number" min="1" step="1" required className={input} value={value.stepCm}
            onChange={(event) => onChange({ ...value, stepCm: Number(event.target.value) })} /></label>
        </div>
        <p className="text-slate-600">Set the price per metre. Record each continuous roll or remnant separately.</p>
        {(value.rolls ?? []).map((row, i) => <div key={row.id} className="grid grid-cols-3 gap-2">
          <label>Roll label<input required className={input} value={row.label} onChange={(e) => onChange({ ...value, rolls: value.rolls?.map((v, j) => j === i ? { ...v, label: e.target.value } : v) })} /></label>
          <label>Colour<input className={input} value={row.color} onChange={(e) => onChange({ ...value, rolls: value.rolls?.map((v, j) => j === i ? { ...v, color: e.target.value } : v) })} /></label>
          <label>Available (cm)<input type="number" min="0" step="1" required className={input} value={row.availableCm} onChange={(e) => onChange({ ...value, rolls: value.rolls?.map((v, j) => j === i ? { ...v, availableCm: Number(e.target.value) } : v) })} /></label>
        </div>)}
        <button type="button" className="text-sm font-bold text-brand-700" onClick={() => onChange({ ...value,
          rolls: [...(value.rolls ?? []), { id: crypto.randomUUID(), label: '', color: '', availableCm: 0 }],
        })}>Add roll or remnant</button>
      </>}
    </fieldset>
  );
}
