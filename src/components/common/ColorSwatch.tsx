import type { ProductColor } from '../../types';

export function ColorSwatch({ color, className }: { color: ProductColor; className: string }) {
  return (
    <span aria-hidden="true" className={'shrink-0 overflow-hidden ' + className}
      style={{ backgroundColor: color.hex }}>
      {color.swatchImage && <img src={color.swatchImage} alt="" className="h-full w-full object-cover" />}
    </span>
  );
}
