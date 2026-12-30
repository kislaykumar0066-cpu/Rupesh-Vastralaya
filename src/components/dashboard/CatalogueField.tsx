import { useId, useState } from 'react';
import type { Product, ProductCategory } from '../../types';

function matchingText(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function catalogueSuggestions(products: Product[], field: 'subcategory' | 'fabric' | 'occasion', category?: ProductCategory) {
  const values = new Map<string, string>();
  for (const product of products) {
    if (category && category !== product.category) continue;
    const stored = product[field];
    const value = typeof stored === 'string' ? stored.trim() : '';
    const key = matchingText(value);
    if (key && !values.has(key)) values.set(key, value);
  }
  return [...values.values()].sort((first, second) => first.localeCompare(second));
}

type Props = {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  fixed?: boolean;
  required?: boolean;
  placeholder?: string;
};

export function CatalogueField({ label, value, options, onChange, fixed = false, required, placeholder }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string>();
  const [active, setActive] = useState(-1);
  const choices = options.filter((option) => matchingText(option).includes(matchingText(query ?? ''))).slice(0, 8);
  const expanded = open && choices.length > 0;
  const close = () => { setOpen(false); setQuery(undefined); setActive(-1); };
  const select = (option: string) => { onChange(option); close(); };

  return <div className="relative min-w-0">
    <label htmlFor={id} className="mb-1 block font-bold text-slate-700">{label}</label>
    <input id={id} type="text" role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={expanded}
      aria-controls={expanded ? id + '-options' : undefined}
      aria-activedescendant={expanded && choices[active] ? `${id}-option-${active}` : undefined}
      required={required} placeholder={placeholder} value={fixed ? query ?? value : value}
      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
      onFocus={(event) => { setOpen(true); event.currentTarget.select(); }}
      onClick={() => setOpen(true)} onBlur={close}
      onChange={(event) => {
        const typed = event.currentTarget.value;
        setQuery(typed);
        if (!fixed) onChange(typed);
        setActive(-1);
        setOpen(true);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          event.stopPropagation();
          close();
        } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && choices.length) {
          event.preventDefault();
          const next = event.key === 'ArrowDown' ? (active + 1) % choices.length : active <= 0 ? choices.length - 1 : active - 1;
          setOpen(true);
          setActive(next);
        } else if (event.key === 'Enter' && ((expanded && choices[active]) || (fixed && query !== undefined))) {
          event.preventDefault();
          const selected = choices[active] ?? (fixed ? choices[0] : undefined);
          if (selected) select(selected);
          else close();
        }
      }} />
    {expanded && <ul role="listbox" id={id + '-options'} aria-label={label + ' suggestions'}
      className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
      {choices.map((option, index) => <li id={`${id}-option-${index}`} role="option" key={option} aria-selected={active === index}
        className={`cursor-pointer break-words px-3 py-2 hover:bg-brand-50 ${active === index ? 'bg-brand-50' : ''}`}
        onMouseDown={(event) => event.preventDefault()} onClick={() => select(option)}>{option}</li>)}
    </ul>}
  </div>;
}

const categories: ProductCategory[] = ['Ladies Wear', 'Gents Wear', 'Kids Wear'];

export function CatalogueClassificationFields({ products, category, subcategory, onCategoryChange, onSubcategoryChange }: {
  products: Product[];
  category: ProductCategory;
  subcategory: string;
  onCategoryChange: (category: ProductCategory) => void;
  onSubcategoryChange: (value: string) => void;
}) {
  return <>
    <CatalogueField label="Category" value={category} options={categories} fixed
      onChange={(value) => onCategoryChange(value as ProductCategory)} />
    <CatalogueField label="Subcategory" value={subcategory} required options={catalogueSuggestions(products, 'subcategory', category)}
      onChange={onSubcategoryChange} placeholder="e.g. Sarees, Sherwanis, Lehengas" />
  </>;
}
