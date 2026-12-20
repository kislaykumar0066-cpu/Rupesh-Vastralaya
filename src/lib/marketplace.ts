import type { CartItem, Order, OrderAction, Product, VariantStock } from '../types';

export const PRIMARY_SHOP = 'rupesh-vastralaya';
export const sellerIdOf = (product: Product) => product.sellerId || PRIMARY_SHOP;
export const sellerNameOf = (product: Product) => product.sellerName || 'Rupesh Vastralaya';
export const hasSellerDelivery = (product: Product) =>
  sellerIdOf(product) === PRIMARY_SHOP || Boolean(product.deliveryPincodes?.length);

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
  const price = Math.round(item.product.price * 100);
  return item.cutLengthCm === undefined ? price * item.quantity : Math.round(price * item.cutLengthCm / 100);
};

export const selectionLabel = (size: string, color: string) =>
  [size, color].filter((label) => label && label !== 'Standard').join(' · ');

export function variantForSelection(product: Product, size: string, color: string): VariantStock | undefined {
  if (product.inventory?.kind !== 'variants') return;
  return product.inventory.variants.find((row) =>
    row.size === (product.sizes.length ? size : '') && row.color === (product.colors.length ? color : ''));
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
