import { useId, useState } from 'react';
import type { ProductColor } from '../../types';

const SAMPLE_SIZE = 64;
const MAX_SAMPLE_LENGTH = 4096;

async function prepareSample(file: File): Promise<Pick<ProductColor, 'hex' | 'swatchImage'>> {
  if (!/^image\/(?:jpeg|png|webp)$/i.test(file.type) && !(file.type === '' && /\.(?:jpe?g|png|webp)$/i.test(file.name))) {
    throw new Error('Choose a JPG, PNG or WebP image.');
  }
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose an image smaller than 20 MB.');

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side) throw new Error('The colour sample is empty.');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SAMPLE_SIZE;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('The colour sample could not be prepared.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side,
      0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const pixel = context.getImageData(SAMPLE_SIZE / 2, SAMPLE_SIZE / 2, 1, 1).data;
    const hex = '#' + [...pixel.slice(0, 3)].map((channel) => channel.toString(16).padStart(2, '0')).join('');
    for (const quality of [0.8, 0.65, 0.5, 0.35]) {
      const swatchImage = canvas.toDataURL('image/jpeg', quality);
      if (swatchImage.startsWith('data:image/jpeg;base64,') && swatchImage.length <= MAX_SAMPLE_LENGTH) {
        return { hex, swatchImage };
      }
    }
    throw new Error('Choose a simpler image of the colour sample.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Props = {
  fixedName?: string;
  disabled: boolean;
  onAccept: (color: ProductColor) => string | void;
  onCancel: () => void;
};

export function ColorSampleEditor({ fixedName, disabled, onAccept, onCancel }: Props) {
  const id = useId();
  const [name, setName] = useState(fixedName ?? '');
  const [sample, setSample] = useState<Awaited<ReturnType<typeof prepareSample>>>();
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');
  const input = 'mt-1 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-2 text-sm';

  async function upload(file: File) {
    setSample(undefined);
    setError('');
    setPreparing(true);
    try {
      setSample(await prepareSample(file));
    } catch (cause) {
      setError(cause instanceof Error && cause.name !== 'EncodingError'
        ? cause.message : 'The image could not be opened. Choose another image.');
    } finally {
      setPreparing(false);
    }
  }

  return (
    <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
      <label htmlFor={id + '-name'} className="block font-semibold text-slate-700">
        Colour name
        <input id={id + '-name'} className={input} maxLength={60} value={name} readOnly={Boolean(fixedName)}
          disabled={disabled} onChange={(event) => setName(event.target.value)} />
      </label>
      <label htmlFor={id + '-sample'} className="block font-semibold text-slate-700">
        Colour sample image
        <input id={id + '-sample'} className={input + ' font-normal'} type="file" accept="image/jpeg,image/png,image/webp"
          disabled={disabled || preparing} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void upload(file);
          }} />
      </label>
      {preparing && <p role="status" className="text-slate-600">Preparing colour sample…</p>}
      {sample?.swatchImage && <img src={sample.swatchImage} alt="Colour sample preview"
        className="h-12 w-12 rounded-md border border-slate-300 object-cover" />}
      {error && <p role="alert" className="font-medium text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled || preparing || !name.trim() || !sample}
          className="min-h-10 rounded-lg bg-brand-700 px-3 font-semibold text-white disabled:opacity-50"
          onClick={() => {
            if (sample) setError(onAccept({ name: name.trim(), ...sample }) ?? '');
          }}>{fixedName ? 'Save colour sample' : 'Add colour'}</button>
        <button type="button" onClick={onCancel} className="min-h-10 rounded-lg px-3 font-semibold text-slate-700">Cancel</button>
      </div>
    </div>
  );
}
