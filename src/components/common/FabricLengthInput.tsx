import { useState, type ComponentPropsWithoutRef } from 'react';

export type FabricLengthUnit = 'cm' | 'm';

const lengthPatterns = { cm: '[0-9]+', m: '(?:[0-9]+(?:\\.[0-9]{1,2})?|\\.[0-9]{1,2})' };

type Props = Pick<ComponentPropsWithoutRef<'input'>, 'id' | 'className' | 'placeholder' | 'required'> & {
  value: number;
  unit: FabricLengthUnit;
  onValueChange: (cm: number) => void;
  blankValue?: number;
};

export function FabricLengthInput({ value, unit, onValueChange, blankValue, ...inputProps }: Props) {
  const [draft, setDraft] = useState<{ unit: FabricLengthUnit; cm: number; text: string }>();
  const pattern = lengthPatterns[unit];
  const text = draft && Object.is(draft.cm, value) && (draft.unit === unit || Number.isNaN(value))
    ? draft.text
    : value === blankValue || !Number.isFinite(value) ? '' : String(unit === 'm' ? value / 100 : value);
  return <input {...inputProps} type="text" inputMode={unit === 'm' ? 'decimal' : 'numeric'} value={text}
    pattern={pattern} title={unit === 'm' ? 'Enter metres with up to two decimal places.' : 'Enter whole centimetres.'}
    onChange={(event) => {
      const text = event.currentTarget.value.trim();
      const cm = !text && blankValue !== undefined ? blankValue : new RegExp(`^${pattern}$`).test(text)
        ? Math.round(Number(text) * (unit === 'm' ? 100 : 1)) : NaN;
      setDraft({ unit, cm, text });
      onValueChange(cm);
    }} />;
}

export function FabricLengthUnitSelect({ unit, onChange, className }: {
  unit: FabricLengthUnit;
  onChange: (unit: FabricLengthUnit) => void;
  className: string;
}) {
  return <label>Length unit
    <select className={className} value={unit} onChange={(event) => onChange(event.currentTarget.value === 'm' ? 'm' : 'cm')}>
      <option value="m">Metres (m)</option>
      <option value="cm">Centimetres (cm)</option>
    </select>
  </label>;
}
