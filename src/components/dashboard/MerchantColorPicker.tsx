import { useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Product } from '../../types';
import palette from '../../../server/catalog-data/product-colors.json';

type ProductColor = Product['colors'][number];
const MAX_PRODUCT_COLORS = 20;
export const colorKey = (name: string) => name.trim().toLowerCase();

export function inventoryColor(name: string, savedColors: ProductColor[] = []): ProductColor {
  const key = colorKey(name);
  const known = palette.find((color) => colorKey(color.name) === key)
    ?? savedColors.find((color) => color.name === name);
  return { name, hex: known?.hex ?? '#46608c' };
}

function ColorLabel({ color }: { color: ProductColor }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border border-slate-500/50"
        style={{ backgroundColor: color.hex }} />
      <span className="break-words">{color.name}</span>
    </span>
  );
}

type Props = {
  colors: ProductColor[];
  onChange: (colors: ProductColor[]) => void;
  savedOptions?: ProductColor[];
  multiple?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
};

export function MerchantColorPicker({ colors, onChange, savedOptions = [], multiple = false, readOnly = false, disabled = false }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const choices = new Map(palette.map((color) => [colorKey(color.name), color]));
  for (const color of [...savedOptions, ...colors]) choices.set(colorKey(color.name), color);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const choose = (color: ProductColor) => {
    if (multiple) {
      const selected = colors.some((item) => item.name === color.name);
      onChange(selected ? colors.filter((item) => item.name !== color.name) : [...colors, color]);
    } else {
      onChange([color]);
      close();
    }
  };
  const label = multiple ? 'Colours' : 'Colour';
  const chosen = colors.length > 0
    ? colors.map((color) => <ColorLabel key={color.name} color={color} />)
    : <span className="text-slate-500">{readOnly ? 'No colour' : 'Choose ' + label.toLowerCase()}</span>;
  const field = 'mt-1 flex min-h-10 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-300 px-2.5 py-2 text-left text-sm';

  return (
    <div className="min-w-0" onKeyDown={(event) => {
      if (open && event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    }}>
      <span id={id + '-label'} className="font-semibold text-slate-700">{label}</span>
      {readOnly ? (
        <div className={field + ' bg-slate-100'}>{chosen}</div>
      ) : (
        <button ref={trigger} type="button" aria-labelledby={id + '-label ' + id + '-choice'}
          aria-expanded={open} aria-controls={open ? id + '-palette' : undefined} disabled={disabled}
          className={field + ' bg-white hover:border-brand-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-60'}
          onClick={() => setOpen(!open)}>
          <span id={id + '-choice'} className="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1">{chosen}</span>
          <ChevronDown aria-hidden="true" className={'h-4 w-4 ' + (open ? 'rotate-180' : '')} />
        </button>
      )}
      {open && !readOnly && (
        <div id={id + '-palette'} role="group" aria-label="Colour palette"
          className="mt-2 grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2 sm:grid-cols-3 lg:grid-cols-4">
          {!multiple && (
            <button type="button" aria-pressed={!colors.length} disabled={disabled}
              className="min-h-10 rounded-md border border-slate-200 bg-white px-2 py-1 text-left text-sm text-slate-600 hover:border-brand-500 aria-pressed:border-brand-600 aria-pressed:bg-brand-50"
              onClick={() => { onChange([]); close(); }}>
              No colour
            </button>
          )}
          {[...choices.values()].map((color) => {
            const selected = colors.some((item) => item.name === color.name);
            return (
              <button key={color.name} type="button" aria-pressed={selected}
                disabled={disabled || (multiple && !selected && colors.length >= MAX_PRODUCT_COLORS)}
                onClick={() => choose(color)}
                className="min-h-10 min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-left text-sm text-slate-900 hover:border-brand-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 aria-pressed:border-brand-600 aria-pressed:bg-brand-50 disabled:opacity-50">
                <ColorLabel color={color} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
