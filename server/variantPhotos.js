import { createHash } from 'node:crypto';

export const PHOTO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const PHOTO_LIMIT = 6;
const PRODUCT_PHOTO_LIMIT = 120;
const MAX_PHOTO_LENGTH = 165_000;
const MAX_UPLOAD_LENGTH = 4_500_000;

const variantsOf = (product) => product.inventory?.kind === 'variants' ? product.inventory.variants : [];
const photoIdsOf = (product) => new Set(variantsOf(product).flatMap((row) => row.photoIds ?? []));

export function variantPhotoIds(value, fail) {
  if (!Array.isArray(value) || value.length > PHOTO_LIMIT ||
      value.some((id) => typeof id !== 'string' || !PHOTO_ID.test(id)) || new Set(value).size !== value.length) {
    fail('Choose up to six different photos for each variant.');
  }
  return value;
}

export function variantPhotoUrl(workspace, productId, photoId) {
  return '/api/catalog/' + [workspace, productId].map(encodeURIComponent).join('/') + '/variant-photos/' + encodeURIComponent(photoId);
}

function merchantPhotoUrl(productId, photoId) {
  return '/api/merchant/products/' + encodeURIComponent(productId) + '/variant-photos/' + encodeURIComponent(photoId);
}

export function withVariantPhotoUrls(product, workspace, { publicView = false } = {}) {
  const photoIds = photoIdsOf(product);
  if (!photoIds.size) return product;
  const url = (id) => publicView ? variantPhotoUrl(workspace, product.id, id) : merchantPhotoUrl(product.id, id);
  const rows = variantsOf(product);
  const cover = rows.find((row) => row.available > 0 && row.photoIds?.length) ?? rows.find((row) => row.photoIds?.length);
  return {
    ...product,
    images: cover.photoIds.map(url),
    variantPhotoUrls: Object.fromEntries([...photoIds].map((id) => [id, url(id)])),
  };
}

export function decodePhoto(dataUrl) {
  if (typeof dataUrl !== 'string' || dataUrl.length > MAX_PHOTO_LENGTH) return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/]+={0,2})$/i.exec(dataUrl);
  if (!match || match[2].length % 4 !== 0) return null;
  const type = match[1].toLowerCase();
  const bytes = Buffer.from(match[2], 'base64');
  const matchesType = type === 'image/jpeg'
    ? bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : type === 'image/png'
      ? bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  return matchesType ? { type, bytes } : null;
}

function photoKey(workspace, productId, photoId) {
  return createHash('sha256').update([workspace, productId, photoId].join(':')).digest('hex');
}

export function createVariantPhotos(firestore, HttpError) {
  const collection = firestore.collection('merchant_variant_photos');
  const photoRef = (workspace, productId, photoId) => collection.doc(photoKey(workspace, productId, photoId));
  const invalid = (message, code = 'INVALID_VARIANT_PHOTOS') => { throw new HttpError(400, message, code); };

  function prepare(input, current, product, { wasPublished = false, willPublish = product.publication === 'published' } = {}) {
    const rows = variantsOf(product);
    const priorRows = variantsOf(current);
    const previous = photoIdsOf(current);
    const referenced = photoIdsOf(product);
    if (referenced.size > PRODUCT_PHOTO_LIMIT) invalid('Use up to 120 different photos per product. Reuse photos for sizes in the same colour.');
    const uploads = input.variantPhotoUploads ?? [];
    if (!Array.isArray(uploads) || uploads.length > PRODUCT_PHOTO_LIMIT) invalid('Select valid product photos.');

    let total = 0;
    const newPhotos = new Map();
    for (const entry of uploads) {
      if (!entry || typeof entry.id !== 'string' || !PHOTO_ID.test(entry.id) || previous.has(entry.id) ||
          newPhotos.has(entry.id) || !referenced.has(entry.id) || !decodePhoto(entry.dataUrl)) {
        invalid('A variant photo is invalid. Remove it and choose a JPG, PNG or WebP file.');
      }
      total += entry.dataUrl.length;
      if (total > MAX_UPLOAD_LENGTH) invalid('Too many new photos for one save. Save as a draft and add the rest in a second edit.');
      newPhotos.set(entry.id, entry.dataUrl);
    }

    const colors = new Map();
    for (const row of rows) {
      const color = row.color.trim().toLowerCase();
      for (const id of row.photoIds ?? []) {
        if (!previous.has(id) && !newPhotos.has(id)) invalid('Choose photos that belong to this product.');
        if (colors.has(id) && colors.get(id) !== color) invalid('Only reuse photos between variants with the same colour.');
        colors.set(id, color);
      }
    }

    const hasNewVariant = rows.some((row) => !priorRows.some((prior) => prior.id === row.id));
    if (rows.length && willPublish &&
        (!wasPublished || hasNewVariant || referenced.size > 0 || previous.size > 0)) {
      const missing = rows.find((row) => !row.photoIds?.length);
      if (missing) {
        const option = [missing.size, missing.color].filter(Boolean).join(' / ');
        invalid('Add at least one photo for ' + option + ' before publishing, or save a draft.', 'VARIANT_PHOTO_REQUIRED');
      }
    }

    return {
      async write(transaction, workspace) {
        for (const [id, dataUrl] of newPhotos) {
          await transaction.set(photoRef(workspace, product.id, id), {
            workspace_id: workspace, product_id: product.id, photo_id: id, data_url: dataUrl,
          });
        }
        for (const id of previous) {
          if (!referenced.has(id)) await transaction.delete(photoRef(workspace, product.id, id));
        }
      },
    };
  }

  async function read(workspace, product, photoId) {
    if (!PHOTO_ID.test(photoId) || !photoIdsOf(product).has(photoId)) throw new HttpError(404, 'Photo not found.');
    const row = (await photoRef(workspace, product.id, photoId).get()).data();
    if (!row || row.workspace_id !== workspace || row.product_id !== product.id || row.photo_id !== photoId) {
      throw new HttpError(404, 'Photo not found.');
    }
    const decoded = decodePhoto(row.data_url);
    if (!decoded) throw new HttpError(404, 'Photo not found.');
    return decoded;
  }

  return { prepare, read };
}
