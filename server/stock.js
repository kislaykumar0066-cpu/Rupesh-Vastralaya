import { variantPhotoIds } from './variantPhotos.js';
import { isValidDiscountPercent, wholeRupeesAfterDiscount } from './discountPricing.js';
import palette from './catalog-data/product-colors.json' with { type: 'json' };

const paletteHex = new Map(palette.map(({ name, hex }) => [name.toLowerCase(), hex]));

const own = (obj, key) => Object.hasOwn(obj, key);
const keyPattern = /^[a-zA-Z0-9_-]{1,60}$/;
const integer = (value, min, max = 1000000) => Number.isSafeInteger(value) && value >= min && value <= max;
const shortName = (value) => typeof value === 'string' && value.length <= 60;

export function withStockSummary(product) {
  const stock = product.inventory;
  if (!stock) return { ...product, inStock: product.stockCount > 0 };
  const stockCount = stock.kind === 'variants'
    ? stock.variants.reduce((total, variant) => total + variant.available, 0)
    : stock.rolls.reduce((total, roll) => total + roll.availableCm, 0);
  const inStock = stock.kind === 'variants' ? stockCount > 0
    : stock.rolls.some((roll) => roll.availableCm >= stock.minCutCm);
  const rows = stock.kind === 'variants' ? stock.variants : stock.rolls;
  const colors = [...new Set(rows.map((row) => row.color).filter(Boolean))].map((name) => {
    const saved = product.colors?.find((color) => color.name === name);
    return {
      name,
      hex: paletteHex.get(name.trim().toLowerCase()) ?? saved?.hex ?? '#46608c',
      ...(saved?.swatchImage ? { swatchImage: saved.swatchImage } : {}),
    };
  });
  const sizes = stock.kind === 'variants' ? [...new Set(stock.variants.map((variant) => variant.size).filter(Boolean))] : [];
  return { ...product, stockCount, inStock, sizes, colors };
}

export function editStock(input, current, product, fail) {
  const next = input.inventory;
  const prior = current.inventory;
  if (own(input, 'publication')) {
    if (!['published', 'draft'].includes(input.publication)) fail('Choose draft or published.');
    product.publication = input.publication;
    if (input.publication === 'published' && current.publication !== 'published') product.publishedAt = new Date().toISOString();
  }
  if (prior && input.expectedRevision !== (current.stockRevision ?? 0)) {
    fail('Inventory changed. Reload the product before saving.', 409);
  }
  if (prior && !own(input, 'inventory') &&
      ['stockCount', 'stockDelta', 'sizes', 'colors'].some((key) => own(input, key))) {
    fail('Use the updated inventory editor for this product.', 409);
  }
  if (!own(input, 'inventory')) return withStockSummary(product);
  if (!next || !['variants', 'fabric'].includes(next.kind)) fail('Choose a valid inventory type.');
  if (prior && prior.kind !== next.kind) fail('The inventory type cannot change after setup.');
  if (current.id && input.expectedRevision !== (current.stockRevision ?? 0)) {
    fail('Inventory changed. Reload the product before saving.', 409);
  }

  const fabric = next.kind === 'fabric';
  const field = fabric ? 'rolls' : 'variants';
  const entries = next[field];
  const stepCm = next.stepCm ?? 1;
  if (fabric) {
    if (!Array.isArray(entries) || !entries.length) fail('Add at least one roll or remnant and enter its available length.');
    if (entries.length > 80) fail('You can record up to 80 rolls or remnants per product.');
    if (!integer(next.minCutCm, 1, 100000)) fail('Enter a minimum cut between 1 cm and 1,000 m.');
    if (!integer(stepCm, 1, 100000)) fail('Enter a sale increment between 1 cm and 1,000 m, or leave it blank.');
  } else if (!Array.isArray(entries) || !entries.length || entries.length > 80) {
    fail('Enter between 1 and 80 inventory rows.');
  }
  const ids = new Set();
  const combinations = new Set();
  const before = new Map((prior?.[field] ?? []).map((entry) => [entry.id, entry]));
  const normalized = entries.map((entry, index) => {
    if (!entry || typeof entry.id !== 'string' || !keyPattern.test(entry.id) || ids.has(entry.id) || !shortName(entry.color)) {
      fail('Each inventory row needs a unique ID and valid colour.');
    }
    ids.add(entry.id);
    const color = entry.color.trim();
    const previous = before.get(entry.id);
    if (previous && previous.color !== color) fail('Keep the colour on an existing stock row. Add a new row for a new colour.');
    if (fabric) {
      if (!shortName(entry.label) || !entry.label.trim()) fail(`Enter a label for roll ${index + 1}.`);
      if (!integer(entry.availableCm, previous ? 0 : 1, 100000)) fail(`Enter the available length for roll ${index + 1}.`);
      return { id: entry.id, color, label: entry.label.trim(), availableCm: entry.availableCm };
    }
    if (!shortName(entry.size) || !integer(entry.available, 0, 100000)) fail('Enter a size and a whole stock count.');
    const size = entry.size.trim();
    if (previous && previous.size !== size) fail('Keep the size on an existing stock row. Add a new row for a new size.');
    if (!size && !color) fail('Enter a size or colour for each variant.');
    const combination = JSON.stringify([size.toLowerCase(), color.toLowerCase()]);
    if (combinations.has(combination)) fail('Enter each size and colour combination once.');
    combinations.add(combination);
    const photos = own(entry, 'photoIds') ? variantPhotoIds(entry.photoIds, fail) : previous?.photoIds;
    // Older clients omit pricing. An explicit null restores the product defaults.
    const pricing = own(entry, 'pricing') ? entry.pricing : previous?.pricing;
    const row = { id: entry.id, size, color, available: entry.available, ...(photos ? { photoIds: photos } : {}) };
    if (pricing === null || pricing === undefined) return row;
    const { originalPrice, price, discountPercent } = pricing;
    if (!integer(originalPrice, 0) || !integer(price, 0) || price > originalPrice) {
      fail(`Enter whole-rupee MRP and selling prices for variant ${index + 1}, with selling price at or below MRP.`);
    }
    // The selling price stays authoritative when an older editor updates it.
    const calculated = isValidDiscountPercent(discountPercent) && wholeRupeesAfterDiscount(originalPrice, discountPercent) === price;
    return { ...row, pricing: { originalPrice, price, ...(calculated && { discountPercent }) } };
  });
  if (new Set(normalized.map((row) => Boolean(row.color))).size > 1 ||
    (!fabric && new Set(normalized.map((row) => Boolean(row.size))).size > 1)) {
    fail('Use the same set of option fields on every stock row.');
  }
  if ([...before.keys()].some((id) => !ids.has(id))) fail('Set an existing stock row to zero to retire it.');
  const inventory = fabric ? { kind: 'fabric', minCutCm: next.minCutCm, stepCm, rolls: normalized }
    : { kind: 'variants', variants: normalized };
  return withStockSummary({ ...product, inventory });
}

export function publicStock(product) {
  if (product.inventory?.kind !== 'fabric') return product;
  const { rolls, minCutCm, stepCm } = product.inventory;
  const limits = new Map();
  for (const roll of rolls) limits.set(roll.color, Math.max(limits.get(roll.color) ?? 0, roll.availableCm));
  return {
    ...product,
    stockCount: Math.max(0, ...limits.values()),
    inventory: { kind: 'fabric', minCutCm, stepCm, limits: [...limits].map(([color, maxCm]) => ({ color, maxCm })) },
  };
}

export function reserveLine(product, item, fail) {
  const inventory = product.inventory;
  const variant = inventory?.kind === 'variants'
    ? inventory.variants.find((row) => row.size === item.selectedSize && row.color === item.selectedColor)
    : undefined;
  const pricePaise = Math.round((variant?.pricing?.price ?? product.price) * 100);
  if (!integer(pricePaise, 0, 100000000)) fail('A product price is unavailable. Review your cart.');
  if (inventory?.kind === 'fabric') {
    const len = item.cutLengthCm;
    if (!integer(len, inventory.minCutCm, 100000) || (len - inventory.minCutCm) % inventory.stepCm !== 0 ||
        item.quantity !== 1 || item.selectedSize) {
      fail('Choose a valid continuous cut length for ' + product.name + '.');
    }
    const roll = inventory.rolls.filter((entry) => entry.color === item.selectedColor && entry.availableCm >= len)
      .sort((a, b) => a.availableCm - b.availableCm || a.id.localeCompare(b.id))[0];
    if (!roll) fail('No single roll of ' + product.name + ' has that length available.');
    roll.availableCm -= len;
    return { unitPricePaise: pricePaise, lineTotalPaise: Math.round(pricePaise * len / 100), stockRowId: roll.id, rollLabel: roll.label };
  }
  if (item.cutLengthCm !== undefined) fail('Choose a quantity for ' + product.name + '.');
  if (inventory?.kind === 'variants') {
    if (!variant || variant.available < item.quantity) fail('That option of ' + product.name + ' is unavailable.');
    variant.available -= item.quantity;
    return { stockRowId: variant.id, unitPricePaise: pricePaise, lineTotalPaise: pricePaise * item.quantity };
  }
  const sizes = product.sizes ?? [];
  const colors = (product.colors ?? []).map((color) => color.name);
  if ((sizes.length ? !sizes.includes(item.selectedSize) : Boolean(item.selectedSize)) ||
    (colors.length ? !colors.includes(item.selectedColor) : Boolean(item.selectedColor))) {
    fail('A selected size or colour has changed. Review your cart.');
  }
  if (!integer(product.stockCount, item.quantity)) fail('There is not enough stock for ' + product.name + '.');
  product.stockCount -= item.quantity;
  return { lineTotalPaise: pricePaise * item.quantity };
}

export function releaseLine(product, item, fail) {
  if (item.cutLengthCm !== undefined) {
    const roll = product.inventory?.rolls?.find((entry) => entry.id === item.stockRowId);
    if (!roll) fail('The original fabric roll needs manual stock review.');
    roll.availableCm += item.cutLengthCm;
  } else if (item.stockRowId) {
    const variant = product.inventory?.variants?.find((entry) => entry.id === item.stockRowId);
    if (!variant) fail('The original variant needs manual stock review.');
    variant.available += item.quantity;
  } else if (product.inventory) {
    product.unallocatedLegacyUnits = (product.unallocatedLegacyUnits ?? 0) + item.quantity;
  } else {
    product.stockCount += item.quantity;
  }
}
