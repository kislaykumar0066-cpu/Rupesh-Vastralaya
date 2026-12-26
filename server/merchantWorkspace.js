import { createHash, randomUUID } from 'node:crypto';
import { editStock, publicStock, withStockSummary } from './stock.js';
import { createVariantPhotos, decodePhoto, variantPhotoUrl, withVariantPhotoUrls } from './variantPhotos.js';
import { checkDelivery, deliveryModeFor, readDeliveryLocation } from './delivery.js';

export const PRIMARY_WORKSPACE = 'rupesh-vastralaya';
export const isWorkspaceId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
export const isPublished = (workspace, product) => product.publication === 'published' ||
  (workspace === PRIMARY_WORKSPACE && product.publication !== 'draft');
export const workspaceOfRecord = (record) => record.workspace_id ?? PRIMARY_WORKSPACE;
export const workspacesFor = (scope) => scope.workspaces ?? [scope.workspace];

const categories = new Set(['Ladies Wear', 'Gents Wear', 'Kids Wear']);
const textFields = {
  name: 160, subcategory: 80, description: 2000, fabric: 120, occasion: 120, careInstructions: 500,
};
const settingsFields = ['storeName', 'email', 'mobile', 'gstNumber', 'address', 'city', 'state', 'pincode'];
const productKey = (workspace, productId) => createHash('sha256').update(workspace + ':' + productId).digest('hex');
const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);
const MAX_SWATCH_LENGTH = 4096;
const MAX_SWATCHES_LENGTH = 80_000;

function isColorSwatch(value) {
  if (typeof value !== 'string' || value.length > MAX_SWATCH_LENGTH) return false;
  const photo = decodePhoto(value);
  return photo?.type === 'image/jpeg' && photo.bytes.at(-2) === 0xff && photo.bytes.at(-1) === 0xd9;
}

export function createMerchantWorkspace({ firestore, HttpError, starterProducts, requireActive = async () => {} }) {
  const inventory = firestore.collection('merchant_inventory');
  const settings = firestore.collection('merchant_settings');
  const photos = createVariantPhotos(firestore, HttpError);
  const readProducts = async (workspace) => {
    const result = await inventory.where('workspace_id', '==', workspace).get();
    const products = new Map();
    if (workspace === PRIMARY_WORKSPACE) {
      for (const product of starterProducts) products.set(product.id, product);
    }
    for (const doc of result.docs) {
      const row = doc.data();
      if (row.archived) products.delete(row.product_id);
      else products.set(row.product_id, row.product);
    }
    return [...products.values()].map((product) => ({
      ...(product.inventory ? withStockSummary(product) : product),
      publication: isPublished(workspace, product) ? 'published' : 'draft',
    }));
  };

  const publicImage = (workspace, product, image, index) => image.startsWith('data:')
    ? '/api/catalog/' + encodeURIComponent(workspace) + '/' + encodeURIComponent(product.id) + '/photos/' + index
    : image;

  async function publicProducts(workspace, fallbackName) {
    const [products, settingsDoc] = await Promise.all([readProducts(workspace), settings.doc(workspace).get()]);
    const store = settingsDoc.data();
    const sellerName = store?.storeName?.trim() || fallbackName;
    const deliveryMode = deliveryModeFor(store, workspace === PRIMARY_WORKSPACE);
    return products.filter((product) => isPublished(workspace, product)).map((product) => publicStock({
      ...withVariantPhotoUrls({
        ...product, images: (product.images ?? []).map((image, index) => publicImage(workspace, product, image, index)),
      }, workspace, { publicView: true }),
      sourceId: product.id, sellerId: workspace, sellerName,
      deliveryMode,
      deliveryPincodes: store?.deliveryPincodes ?? [],
      id: workspace === PRIMARY_WORKSPACE ? product.id : workspace + '.' + product.id,
      ...(workspace === PRIMARY_WORKSPACE ? {} : { isTrending: false, isDealOfTheDay: false, isStudioEnhanced: false }),
    }));
  }

  const checkProductId = (id) => {
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(id)) {
      throw new HttpError(400, 'Invalid product ID.');
    }
  };
  const loadProduct = async (workspace, productId, transaction, { includeArchived = false } = {}) => {
    checkProductId(productId);
    const ref = inventory.doc(productKey(workspace, productId));
    const snapshot = await transaction.get(ref);
    if (snapshot.exists) {
      const row = snapshot.data();
      if (row.workspace_id === workspace && row.product_id === productId && (!row.archived || includeArchived)) {
        return { ref, workspace, product: row.product, archived: Boolean(row.archived) };
      }
    } else if (workspace === PRIMARY_WORKSPACE && !includeArchived) {
      const product = starterProducts.find((item) => item.id === productId);
      if (product) return { ref, workspace, product };
    }
    throw new HttpError(404, 'Product not found.');
  };
  async function scopedProduct(auth, productId, reader) {
    for (const workspace of workspacesFor(auth)) {
      try {
        return await loadProduct(workspace, productId, reader);
      } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 404) throw error;
      }
    }
    throw new HttpError(404, 'Product not found.');
  }
  const storedProduct = (workspace, product) => ({
    workspace_id: workspace, product_id: product.id, product, archived: false,
  });

  const productFields = (input, id, current = {}) => {
    if (!isObject(input)) throw new HttpError(400, 'Enter valid product details.');
    const product = { ...current, id };
    for (const [field, max] of Object.entries(textFields)) {
      const value = input[field] ?? current[field] ?? '';
      if (typeof value !== 'string' || value.length > max) throw new HttpError(400, 'Invalid product ' + field + '.');
      product[field] = value.trim();
    }
    const category = input.category ?? current.category;
    const price = input.price ?? current.price;
    const originalPrice = input.originalPrice ?? current.originalPrice ?? price;
    const inventoryKind = input.inventory?.kind ?? current.inventory?.kind;
    const stockCount = inventoryKind ? 0 : (input.stockCount ?? current.stockCount);
    if (!product.name || !categories.has(category) || !Number.isFinite(price) || price < 0 || price > 1000000 ||
        !Number.isFinite(originalPrice) || originalPrice < 0 || originalPrice > 1000000 ||
        !Number.isSafeInteger(stockCount) || stockCount < 0 || stockCount > 1000000) {
      throw new HttpError(400, 'Enter a name, category, valid price, and whole stock quantity.');
    }
    Object.assign(product, { category, price, originalPrice, stockCount, inStock: stockCount > 0,
      discountPercent: originalPrice > price ? Math.round((originalPrice - price) * 100 / originalPrice) : 0 });
    for (const [field, count, length] of [['sizes', 30, 60], ['features', 20, 240], ['tags', 20, 60]]) {
      if (field === 'sizes' && inventoryKind) continue;
      const values = input[field] ?? current[field] ?? [];
      if (!Array.isArray(values) || values.length > count || values.some((item) => typeof item !== 'string' || item.length > length)) {
        throw new HttpError(400, 'Invalid product ' + field + '.');
      }
      product[field] = values.map((item) => item.trim()).filter(Boolean);
    }
    if (!inventoryKind || Object.hasOwn(input, 'colors')) {
      const colors = input.colors ?? current.colors ?? [];
      if (!Array.isArray(colors) || colors.length > (inventoryKind ? 80 : 20) || colors.some((color) =>
        !isObject(color) || typeof color.name !== 'string' || color.name.length > 60 || !/^#[a-f\d]{6}$/i.test(color.hex))) {
        throw new HttpError(400, 'Invalid product colors.');
      }
      // Older merchant clients send the colour name and hex without the sample.
      const previous = new Map((current.colors ?? []).map((color) => [color.name, color]));
      const normalized = colors.map((color) => {
        const name = color.name.trim();
        const swatchImage = Object.hasOwn(color, 'swatchImage') ? color.swatchImage : previous.get(name)?.swatchImage;
        if (swatchImage !== undefined && (!name || !isColorSwatch(swatchImage))) {
          throw new HttpError(400, 'Upload a valid colour sample image with a colour name.');
        }
        return { name, hex: color.hex, ...(swatchImage ? { swatchImage } : {}) };
      });
      product.colors = inventoryKind
        ? [...new Map([...previous, ...normalized.map((color) => [color.name, color])]).values()]
        : normalized;
    }
    const hasSavedVariantPhotos = current.inventory?.kind === 'variants' &&
      current.inventory.variants.some((row) => row.photoIds?.length);
    const images = hasSavedVariantPhotos ? (current.images ?? []) : (input.images ?? current.images ?? []);
    if (!Array.isArray(images) || images.length > 6 || images.some((image) =>
      typeof image !== 'string' || !(/^(?:https:\/\/[^\s]+|\/[^/\s][^\s]*)$/i.test(image) ||
        /^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/]+=*$/i.test(image))) ||
      images.join('').length > 650000) {
      throw new HttpError(400, 'Use HTTPS or store images. Product photos must total less than 650 KB.');
    }
    product.images = images;
    product.rating = current.rating ?? 0;
    product.ratingCount = current.ratingCount ?? 0;
    for (const flag of ['isTrending', 'isNewArrival', 'isDealOfTheDay', 'isStudioEnhanced']) {
      if (typeof input[flag] === 'boolean') product[flag] = input[flag];
    }
    product.stockRevision = (current.stockRevision ?? 0) + 1;
    const updated = editStock(input, current, product, (message, status = 400) => { throw new HttpError(status, message); });
    if ((updated.colors ?? []).reduce((total, color) => total + (color.swatchImage?.length ?? 0), 0) > MAX_SWATCHES_LENGTH) {
      throw new HttpError(400, 'The colour sample images are too large together. Use fewer custom samples.');
    }
    return updated;
  };

  const writeStock = (transaction, { ref, workspace, product, archived = false }) =>
    transaction.set(ref, { ...storedProduct(workspace, withStockSummary({
      ...product, stockRevision: (product.stockRevision ?? 0) + 1,
    })), archived });

  function mount(app, { productBody, requireAuth, requireAdmin }) {
    // The dashboard can upload compressed raster product photos. Leave other API body limits unchanged.
    const admin = [requireAuth, requireAdmin];
    const protection = (handler) => async (req, res, next) => {
      try { await handler(req, res); }
      catch (error) { next(error); }
    };
    app.get('/api/merchant/workspace', ...admin, protection(async (req, res) => {
      const workspace = req.auth.workspace;
      const [batches, store] = await Promise.all([
        Promise.all(workspacesFor(req.auth).map(async (source) =>
          (await readProducts(source)).map((product) => withVariantPhotoUrls(product, source)))),
        settings.doc(workspace).get(),
      ]);
      res.json({ workspace, products: batches.flat(),
        settings: { ...(req.auth.companyName ? { storeName: req.auth.companyName } : {}), ...store.data() }, inventoryVersion: 1 });
    }));
    app.get('/api/merchant/products/:id/variant-photos/:photoId', (req, _res, next) => {
      // Same-origin image requests cannot attach the web portal header.
      req.headers['x-rupesh-portal'] = 'merchant';
      next();
    }, ...admin, protection(async (req, res) => {
      const { workspace, product } = await scopedProduct(req.auth, req.params.id, { get: (ref) => ref.get() });
      const image = await photos.read(workspace, product, req.params.photoId);
      res.type(image.type).send(image.bytes);
    }));
    app.post('/api/merchant/products', ...admin, productBody, protection(async (req, res) => {
      const workspace = req.auth.workspace;
      const product = productFields(req.body, randomUUID());
      if (!product.publication) {
        product.publication = 'published';
        product.publishedAt = new Date().toISOString();
      }
      const media = photos.prepare(req.body, {}, product);
      await firestore.runTransaction(async (transaction) => {
        const guard = await requireActive(workspace, transaction, req.auth);
        await guard?.();
        await media.write(transaction, workspace);
        await transaction.set(inventory.doc(productKey(workspace, product.id)), storedProduct(workspace, product));
      });
      res.status(201).json({ product: withVariantPhotoUrls(product, workspace) });
    }));
    app.patch('/api/merchant/products/:id', ...admin, productBody, protection(async (req, res) => {
      const result = await firestore.runTransaction(async (transaction) => {
        const { ref, workspace, product: current } = await scopedProduct(req.auth, req.params.id, transaction);
        const guard = await requireActive(workspace, transaction, req.auth);
        let changes = req.body;
        if (Object.hasOwn(changes ?? {}, 'stockDelta')) {
          if (current.inventory) throw new HttpError(409, 'Adjust this product in the inventory editor.');
          const { stockDelta } = changes;
          if (stockDelta !== -1 && stockDelta !== 1) throw new HttpError(400, 'Invalid stock adjustment.');
          changes = { stockCount: Math.max(0, current.stockCount + stockDelta) };
        }
        if (Object.hasOwn(req.body ?? {}, 'stockCount') && !Object.hasOwn(req.body, 'stockDelta') && !Object.hasOwn(req.body, 'expectedRevision') &&
          req.body.expectedStockCount !== current.stockCount) {
          throw new HttpError(409, 'Stock changed while you were editing. Reopen the product and review its current stock.');
        }
        if (Object.hasOwn(changes ?? {}, 'expectedRevision') && changes.expectedRevision !== (current.stockRevision ?? 0)) {
          throw new HttpError(409, 'Inventory changed. Reload the product before saving.');
        }
        const updated = productFields(changes, current.id, current);
        const media = photos.prepare(changes, current, updated, {
          wasPublished: isPublished(workspace, current), willPublish: isPublished(workspace, updated),
        });
        await guard?.();
        await media.write(transaction, workspace);
        await transaction.set(ref, storedProduct(workspace, updated));
        return withVariantPhotoUrls(updated, workspace);
      });
      res.json({ product: result });
    }));
    app.delete('/api/merchant/products/:id', ...admin, protection(async (req, res) => {
      await firestore.runTransaction(async (transaction) => {
        const { ref, workspace, product } = await scopedProduct(req.auth, req.params.id, transaction);
        const guard = await requireActive(workspace, transaction, req.auth);
        await guard?.();
        await transaction.set(ref, { ...storedProduct(workspace, product), archived: true });
      });
      res.json({ ok: true });
    }));
    app.patch('/api/merchant/settings', ...admin, protection(async (req, res) => {
      if (!isObject(req.body)) throw new HttpError(400, 'Enter valid store settings.');
      const updates = {};
      for (const field of settingsFields) {
        if (!Object.hasOwn(req.body, field)) continue;
        const value = req.body[field];
        if (typeof value !== 'string' || value.length > 240) throw new HttpError(400, 'Invalid store setting.');
        updates[field] = value.trim();
      }
      const workspace = req.auth.workspace;
      if (Object.hasOwn(req.body, 'deliveryPincodes')) {
        const pincodes = req.body.deliveryPincodes;
        if (!Array.isArray(pincodes) || pincodes.length > 120 ||
          pincodes.some((value) => typeof value !== 'string' || !/^\d{6}$/.test(value))) {
          throw new HttpError(400, 'Enter valid six-digit delivery PIN codes.');
        }
        updates.deliveryPincodes = [...new Set(pincodes)];
      }
      if (Object.hasOwn(req.body, 'deliveryLocation')) {
        const location = readDeliveryLocation(req.body.deliveryLocation);
        if (!location) throw new HttpError(400, 'Enter a valid shop pin.');
        updates.deliveryLocation = location;
      }
      const ref = settings.doc(workspace);
      if (Object.keys(updates).length) await firestore.runTransaction(async (transaction) => {
        const guard = await requireActive(workspace, transaction, req.auth);
        const existing = [];
        for (const source of workspacesFor(req.auth)) {
          const target = settings.doc(source);
          existing.push({ target, previous: (await transaction.get(target)).data() ?? {} });
        }
        await guard?.();
        for (const { target, previous } of existing) await transaction.set(target, { ...previous, ...updates });
      });
      res.json({ settings: (await ref.get()).data() ?? {} });
    }));
  }

  async function publicPhoto(workspace, productId, index) {
    if (!Number.isInteger(index) || index < 0 || index > 5) throw new HttpError(404, 'Photo not found.');
    const read = { get: (ref) => ref.get() };
    const { product } = await loadProduct(workspace, productId, read);
    const encoded = product.images?.[index];
    const match = typeof encoded === 'string' ? /^data:(image\/(?:jpeg|png|webp));base64,([a-z\d+/]+=*)$/i.exec(encoded) : null;
    if (!isPublished(workspace, product) || !match) throw new HttpError(404, 'Photo not found.');
    return { type: match[1], bytes: Buffer.from(match[2], 'base64') };
  }

  async function getVariantPhoto(workspace, productId, photoId, publicOnly = true) {
    const { product } = await loadProduct(workspace, productId, { get: (ref) => ref.get() });
    if (publicOnly && !isPublished(workspace, product)) throw new HttpError(404, 'Photo not found.');
    return photos.read(workspace, product, photoId);
  }

  function orderImage(workspace, product, stockRowId) {
    if (stockRowId && product.inventory?.kind === 'variants') {
      const selected = product.inventory.variants.find((row) => row.id === stockRowId);
      if (selected?.photoIds?.length) return variantPhotoUrl(workspace, product.id, selected.photoIds[0]);
    }
    return product.images?.[0] ? publicImage(workspace, product, product.images[0], 0) : '';
  }

  async function previewDelivery(workspace, input) {
    if (!isWorkspaceId(workspace)) throw new HttpError(404, 'Seller not found.');
    const location = readDeliveryLocation(input?.location);
    if (input?.location !== undefined && !location) throw new HttpError(400, 'Enter a valid delivery pin.');
    await requireActive(workspace, { get: (ref) => ref.get() });
    const store = (await settings.doc(workspace).get()).data();
    return checkDelivery(store, workspace === PRIMARY_WORKSPACE, { location, pincode: input?.pincode });
  }

  return { readProducts, publicProducts, publicPhoto, getVariantPhoto, orderImage, loadProduct, writeStock, mount, settings, previewDelivery };
}
