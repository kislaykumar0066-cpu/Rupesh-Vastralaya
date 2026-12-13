import { createHash, randomUUID } from 'node:crypto';

export const PRIMARY_WORKSPACE = 'rupesh-vastralaya';
export const isWorkspaceId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
export const workspaceOfRecord = (record) => record.workspace_id ?? PRIMARY_WORKSPACE;

const categories = new Set(['Ladies Wear', 'Gents Wear', 'Kids Wear']);
const textFields = {
  name: 160, subcategory: 80, description: 2000, fabric: 120, occasion: 120, careInstructions: 500,
};
const settingsFields = ['storeName', 'email', 'mobile', 'gstNumber', 'address', 'city', 'state', 'pincode'];
const productKey = (workspace, productId) => createHash('sha256').update(workspace + ':' + productId).digest('hex');
const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

export function createMerchantWorkspace({ firestore, HttpError, starterProducts }) {
  const inventory = firestore.collection('merchant_inventory');
  const settings = firestore.collection('merchant_settings');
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
    return [...products.values()];
  };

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
        return { ref, product: row.product, archived: Boolean(row.archived) };
      }
    } else if (workspace === PRIMARY_WORKSPACE && !includeArchived) {
      const product = starterProducts.find((item) => item.id === productId);
      if (product) return { ref, product };
    }
    throw new HttpError(404, 'Product not found.');
  };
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
    const stockCount = input.stockCount ?? current.stockCount;
    if (!product.name || !categories.has(category) || !Number.isFinite(price) || price < 0 || price > 1000000 ||
        !Number.isFinite(originalPrice) || originalPrice < 0 || originalPrice > 1000000 ||
        !Number.isSafeInteger(stockCount) || stockCount < 0 || stockCount > 1000000) {
      throw new HttpError(400, 'Enter a name, category, valid price, and whole stock quantity.');
    }
    Object.assign(product, { category, price, originalPrice, stockCount, inStock: stockCount > 0,
      discountPercent: originalPrice > price ? Math.round((originalPrice - price) * 100 / originalPrice) : 0 });
    for (const [field, count, length] of [['sizes', 30, 60], ['features', 20, 240], ['tags', 20, 60]]) {
      const values = input[field] ?? current[field] ?? [];
      if (!Array.isArray(values) || values.length > count || values.some((item) => typeof item !== 'string' || item.length > length)) {
        throw new HttpError(400, 'Invalid product ' + field + '.');
      }
      product[field] = values.map((item) => item.trim()).filter(Boolean);
    }
    const colors = input.colors ?? current.colors ?? [];
    if (!Array.isArray(colors) || colors.length > 20 || colors.some((color) =>
      !isObject(color) || typeof color.name !== 'string' || color.name.length > 60 || !/^#[a-f\d]{6}$/i.test(color.hex))) {
      throw new HttpError(400, 'Invalid product colors.');
    }
    product.colors = colors.map(({ name, hex }) => ({ name: name.trim(), hex }));
    const images = input.images ?? current.images ?? [];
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
    return product;
  };

  const setStock = (transaction, { ref, product, archived = false }, stockCount) =>
    transaction.set(ref, { ...storedProduct(PRIMARY_WORKSPACE, { ...product, stockCount, inStock: stockCount > 0 }), archived });

  function mount(app, { productBody, requireAuth, requireAdmin }) {
    // The dashboard can upload compressed raster product photos. Leave other API body limits unchanged.
    const admin = [requireAuth, requireAdmin];
    const protection = (handler) => async (req, res, next) => {
      try { await handler(req, res); }
      catch (error) { next(error); }
    };
    app.get('/api/merchant/workspace', ...admin, protection(async (req, res) => {
      const workspace = req.auth.workspace;
      const [products, store] = await Promise.all([readProducts(workspace), settings.doc(workspace).get()]);
      res.json({ workspace, products, settings: store.data() ?? {} });
    }));
    app.post('/api/merchant/products', ...admin, productBody, protection(async (req, res) => {
      const workspace = req.auth.workspace;
      const product = productFields(req.body, randomUUID());
      await inventory.doc(productKey(workspace, product.id)).set(storedProduct(workspace, product));
      res.status(201).json({ product });
    }));
    app.patch('/api/merchant/products/:id', ...admin, productBody, protection(async (req, res) => {
      const workspace = req.auth.workspace;
      const product = await firestore.runTransaction(async (transaction) => {
        const { ref, product: current } = await loadProduct(workspace, req.params.id, transaction);
        let changes = req.body;
        if (Object.hasOwn(changes ?? {}, 'stockDelta')) {
          const { stockDelta } = changes;
          if (stockDelta !== -1 && stockDelta !== 1) throw new HttpError(400, 'Invalid stock adjustment.');
          changes = { stockCount: Math.max(0, current.stockCount + stockDelta) };
        }
        if (Object.hasOwn(req.body ?? {}, 'stockCount') && !Object.hasOwn(req.body, 'stockDelta') &&
          req.body.expectedStockCount !== current.stockCount) {
          throw new HttpError(409, 'Stock changed while you were editing. Reopen the product and review its current stock.');
        }
        const updated = productFields(changes, current.id, current);
        await transaction.set(ref, storedProduct(workspace, updated));
        return updated;
      });
      res.json({ product });
    }));
    app.delete('/api/merchant/products/:id', ...admin, protection(async (req, res) => {
      const workspace = req.auth.workspace;
      await firestore.runTransaction(async (transaction) => {
        const { ref, product } = await loadProduct(workspace, req.params.id, transaction);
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
      const ref = settings.doc(req.auth.workspace);
      if (Object.keys(updates).length) await ref.set(updates, { merge: true });
      res.json({ settings: (await ref.get()).data() ?? {} });
    }));
  }

  return { readProducts, loadProduct, setStock, mount, settings };
}
