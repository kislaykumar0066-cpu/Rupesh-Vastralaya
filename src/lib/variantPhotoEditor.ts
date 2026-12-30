import type { Inventory, VariantPhotoUpload, VariantStock } from '../types';

export const PHOTOS_PER_VARIANT = 6;
export const MAX_PHOTOS_PER_PRODUCT = 120;
const MAX_PHOTO_LENGTH = 160_000;
const MAX_UPLOAD_LENGTH = 4_500_000;

export function optionLabel(row: VariantStock, fallback: string) {
  return [row.size.trim(), row.color.trim()].filter(Boolean).join(' / ') || fallback;
}

export function variantUploads(inventory: Inventory | undefined, uploads: Readonly<Record<string, string>>): VariantPhotoUpload[] {
  if (inventory?.kind !== 'variants') return [];
  const selected = new Set(inventory.variants.flatMap((row) => row.photoIds ?? []));
  return Object.entries(uploads).filter(([id]) => selected.has(id)).map(([id, dataUrl]) => ({ id, dataUrl }));
}

export function variantPhotoError(inventory: Inventory | undefined, publication: 'published' | 'draft',
  uploads: VariantPhotoUpload[], previous?: Inventory, previousPublication?: 'published' | 'draft') {
  if (inventory?.kind !== 'variants') return null;
  const rows = inventory.variants;
  if (!rows.length) return 'Add a size or colour variant before saving.';
  const ids = new Set(rows.flatMap((row) => row.photoIds ?? []));
  if (ids.size > MAX_PHOTOS_PER_PRODUCT) return 'Reuse photos from another variant or remove photos to stay within 120 per product.';
  if (uploads.reduce((total, photo) => total + photo.dataUrl.length, 0) > MAX_UPLOAD_LENGTH) {
    return 'There are too many new photos for one save. Save as a draft and add the rest in a second edit.';
  }
  const previousRows = previous?.kind === 'variants' ? previous.variants : [];
  const preserveLegacy = previousPublication === 'published' && previousRows.length > 0 &&
    !previousRows.some((row) => row.photoIds?.length) && !ids.size && rows.every((row) => previousRows.some((prior) => prior.id === row.id));
  if (publication === 'draft' || preserveLegacy) return null;
  const missing = rows.findIndex((row) => !row.photoIds?.length);
  return missing < 0 ? null : 'Add at least one photo for ' + optionLabel(rows[missing], 'variant ' + (missing + 1)) + ' before publishing, or save a draft.';
}

export async function prepareVariantPhoto(file: File): Promise<VariantPhotoUpload> {
  if (!/^image\/(?:jpeg|png|webp)$/i.test(file.type) && !(file.type === '' && /\.(?:jpe?g|png|webp)$/i.test(file.name))) {
    throw new Error('Choose a JPG, PNG or WebP photo.');
  }
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a photo smaller than 20 MB.');

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error('This photo could not be opened. Choose another JPG, PNG or WebP photo.');
    }
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    if (!longest) throw new Error('The image is empty.');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('This browser could not prepare the photo.');

    for (const maxSide of [1100, 850, 650]) {
      const scale = Math.min(1, maxSide / longest);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.84, 0.72, 0.60]) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.startsWith('data:image/jpeg;base64,') && dataUrl.length <= MAX_PHOTO_LENGTH) {
          return { id: crypto.randomUUID(), dataUrl };
        }
      }
    }
    throw new Error('This photo is too large after compression. Choose a smaller photo.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
