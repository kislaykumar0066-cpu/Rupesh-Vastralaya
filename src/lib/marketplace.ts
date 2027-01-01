import type { CartItem, DeliveryMode, Order, OrderAction, Product, VariantStock } from '../types';

export const PRIMARY_SHOP = 'rupesh-vastralaya';
export const sellerIdOf = (product: Product) => product.sellerId || PRIMARY_SHOP;
export const sellerNameOf = (product: Product) => product.sellerName || 'Rupesh Vastralaya';
export function sellerDeliveryMode(product: Product): DeliveryMode {
  return product.deliveryMode ?? (sellerIdOf(product) === PRIMARY_SHOP || product.deliveryPincodes?.length ? 'pincode' : 'unavailable');
}

export const hasSellerDelivery = (product: Product) => sellerDeliveryMode(product) !== 'unavailable';
export const sellerDeliversToPin = (product: Product, pin: string) =>
  product.deliveryPincodes?.length ? product.deliveryPincodes.includes(pin) : sellerIdOf(product) === PRIMARY_SHOP;

function normalizeSearch(text: string) {
  return text.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function productSearchScore(product: Product, query: string): number {
  const phrase = normalizeSearch(query);
  if (!phrase) return query.trim() ? -1 : 0;
  const title = normalizeSearch(product.name);
  const terms = phrase.split(' ');
  const details = normalizeSearch([
    product.category, product.subcategory, product.fabric, sellerNameOf(product),
    ...(product.tags ?? []), ...product.colors.map((color) => color.name),
  ].filter(Boolean).join(' '));
  if (!terms.every((term) => title.includes(term) || details.includes(term))) return -1;

  const titleMatch = title === phrase ? 80 : title.startsWith(phrase) ? 60 : title.includes(phrase) ? 40 : 0;
  return titleMatch + terms.filter((term) => title.includes(term)).length * 4 + Number(product.inStock);
}

export const cutMetres = (cm: number) => (cm / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' m';

export const cartLinePaise = (item: CartItem) => {
  const variant = variantForSelection(item.product, item.selectedSize, item.selectedColor);
  const price = Math.round(variantPrices(item.product, variant).price * 100);
  return item.cutLengthCm === undefined ? price * item.quantity : Math.round(price * item.cutLengthCm / 100);
};

export const selectionLabel = (size: string, color: string) =>
  [size, color].filter((label) => label && label !== 'Standard').join(' · ');

export function variantForSelection(product: Product, size: string, color: string): VariantStock | undefined {
  if (product.inventory?.kind !== 'variants') return;
  return product.inventory.variants.find((row) =>
    row.size === (product.sizes.length ? size : '') && row.color === (product.colors.length ? color : ''));
}

type ProductPrice = Pick<Product, 'price' | 'originalPrice' | 'discountPercent'>;

export function variantPrices(product: ProductPrice, variant?: VariantStock) {
  if (!variant?.pricing) {
    const { originalPrice, price, discountPercent } = product;
    return { originalPrice, price, discountPercent };
  }
  const { originalPrice, price } = variant.pricing;
  const discountPercent = originalPrice > 0 ? Math.round((originalPrice - price) * 100 / originalPrice) : 0;
  return { originalPrice, price, discountPercent };
}

export function listingPrices(product: ProductPrice & Pick<Product, 'inventory'>) {
  const variants = product.inventory?.kind === 'variants' ? product.inventory.variants : [];
  const available = variants.filter((variant) => variant.available > 0);
  const options = (available.length ? available : variants).map((variant) => variantPrices(product, variant));
  const lowest = options.reduce((cheapest, option) =>
    option.price < cheapest.price ? option : cheapest, options[0] ?? variantPrices(product));
  return {
    ...lowest,
    varies: options.some((option) => option.price !== lowest.price),
    commonComparison: options.every((option) => option.price === lowest.price && option.originalPrice === lowest.originalPrice),
  };
}

export function listingPriceLabel(product: Product, pricing = listingPrices(product)) {
  return `${pricing.varies ? 'From ' : ''}₹${pricing.price.toLocaleString('en-IN')}${product.inventory?.kind === 'fabric' ? '/m' : ''}`;
}

export function orderQuantityLimit(product: Product, size: string, color: string) {
  if (!product.inStock || product.inventory?.kind === 'fabric') return 0;
  if (product.inventory?.kind === 'variants') {
    return Math.min(20, variantForSelection(product, size, color)?.available ?? 0);
  }
  if ((product.sizes.length && !product.sizes.includes(size)) ||
    (product.colors.length && !product.colors.some((option) => option.name === color))) return 0;
  return Math.min(20, Math.max(0, product.stockCount));
}

export function longestFabricCut(product: Product, color: string) {
  const inventory = product.inventory;
  if (inventory?.kind !== 'fabric') return 0;
  const stockColor = product.colors.length ? color : '';
  return inventory.limits?.find((entry) => entry.color === stockColor)?.maxCm ??
    Math.max(0, ...(inventory.rolls ?? []).filter((roll) => roll.color === stockColor).map((roll) => roll.availableCm));
}

function variantsOfColor(product: Product, color?: string) {
  if (product.inventory?.kind !== 'variants') return [];
  return color === undefined ? product.inventory.variants
    : product.inventory.variants.filter((variant) => variant.color === (product.colors.length ? color : ''));
}

export function productSelection(product: Product, requestedColor?: string, preferredSize?: string) {
  const color = product.colors.find((option) => option.name === requestedColor)?.name;
  const variants = variantsOfColor(product, color);
  const variant = variants.find((row) => row.size === preferredSize && row.available > 0)
    ?? variants.find((row) => row.available > 0)
    ?? variants.find((row) => row.size === preferredSize)
    ?? variants[0];
  const fabric = product.inventory?.kind === 'fabric' ? product.inventory : undefined;
  const availableFabricColor = fabric && !color
    ? product.colors.find((option) => longestFabricCut(product, option.name) >= fabric.minCutCm)?.name
    : undefined;
  const defaultSize = product.inventory?.kind === 'variants' && color ? 'Standard' : preferredSize || product.sizes[0] || 'Standard';
  return {
    size: variant?.size || defaultSize,
    color: color ?? (variant?.color || availableFabricColor || product.colors[0]?.name || 'Standard'),
  };
}

export function productSizesForColor(product: Product, color: string, availableOnly = false) {
  if (product.inventory?.kind !== 'variants') return product.sizes;
  return [...new Set(variantsOfColor(product, color)
    .filter((variant) => !availableOnly || (product.inStock && variant.available > 0))
    .map((variant) => variant.size).filter(Boolean))];
}

export function productColorAvailable(product: Product, color: string) {
  if (!product.inStock) return false;
  if (product.inventory?.kind === 'variants') return variantsOfColor(product, color).some((variant) => variant.available > 0);
  if (product.inventory?.kind === 'fabric') return longestFabricCut(product, color) >= product.inventory.minCutCm;
  return product.stockCount > 0;
}

export function canOrderCut(product: Product, color: string, lengthCm: number) {
  const inventory = product.inventory;
  return product.inStock && inventory?.kind === 'fabric' && Number.isSafeInteger(lengthCm) &&
    lengthCm >= inventory.minCutCm && lengthCm <= longestFabricCut(product, color) &&
    (lengthCm - inventory.minCutCm) % inventory.stepCm === 0;
}

export function cartItemQuantityLimit(item: CartItem, items: CartItem[]) {
  const { product, selectedSize, selectedColor } = item;
  const limit = orderQuantityLimit(product, selectedSize, selectedColor);
  if (product.inventory || !limit) return limit;
  const otherQuantity = items.reduce((quantity, line) =>
    line.id !== item.id && line.product.id === product.id && !line.unavailable
      ? quantity + line.quantity : quantity, 0);
  return Math.max(0, Math.min(limit, product.stockCount - otherQuantity));
}

export function cartItemProblem(item: CartItem, items: CartItem[]) {
  if (item.unavailable) return 'This item is no longer available.';
  if (item.cutLengthCm !== undefined) {
    return canOrderCut(item.product, item.selectedColor, item.cutLengthCm) ? '' : 'This fabric cut is no longer available.';
  }
  if (!orderQuantityLimit(item.product, item.selectedSize, item.selectedColor)) return 'This option is sold out or no longer listed.';
  const limit = cartItemQuantityLimit(item, items);
  if (item.quantity <= limit) return '';
  return limit ? `Reduce the quantity to ${limit} or fewer.` : 'Reduce the other quantities for this item or remove this line.';
}

export function variantGallery(product: Product, variant?: VariantStock): string[] {
  const photos = variant?.photoIds?.flatMap((id) => {
    const url = product.variantPhotoUrls?.[id];
    return url ? [url] : [];
  });
  return photos?.length ? photos : product.images;
}

export function cartItemPhoto({ product, selectedSize, selectedColor }: CartItem): string | undefined {
  return variantGallery(product, variantForSelection(product, selectedSize, selectedColor))[0];
}

export function actionsFor(order: Order): OrderAction[] {
  if (['Cancelled', 'Delivered'].includes(order.orderStatus)) return [];
  if (['Shipped', 'Out for Delivery'].includes(order.orderStatus)) return ['Out for Delivery', 'Delivered'].filter((action) =>
    action !== order.orderStatus) as OrderAction[];
  if (order.cutState === 'reserved') return ['Start cutting', 'Cancelled'];
  if (order.cutState === 'cutting') return ['Confirm cut', 'Confirm uncut'];
  if (order.orderStatus === 'Packed') return ['Shipped', 'Out for Delivery', 'Cancelled'];
  return ['Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Cancelled'].filter((action) => action !== order.orderStatus) as OrderAction[];
}
