import type { CartItem, Order, OrderAction, Product } from '../types';

export const PRIMARY_SHOP = 'rupesh-vastralaya';
export const sellerIdOf = (product: Product) => product.sellerId || PRIMARY_SHOP;
export const sellerNameOf = (product: Product) => product.sellerName || 'Rupesh Vastralaya';
export const cutMetres = (cm: number) => (cm / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' m';

export const cartLinePaise = (item: CartItem) => {
  const price = Math.round(item.product.price * 100);
  return item.cutLengthCm === undefined ? price * item.quantity : Math.round(price * item.cutLengthCm / 100);
};

export const selectionLabel = (size: string, color: string) =>
  [size, color].filter((label) => label && label !== 'Standard').join(' · ');

export function actionsFor(order: Order): OrderAction[] {
  if (['Cancelled', 'Delivered'].includes(order.orderStatus)) return [];
  if (['Shipped', 'Out for Delivery'].includes(order.orderStatus)) return ['Out for Delivery', 'Delivered'].filter((action) =>
    action !== order.orderStatus) as OrderAction[];
  if (order.cutState === 'reserved') return ['Start cutting', 'Cancelled'];
  if (order.cutState === 'cutting') return ['Confirm cut', 'Confirm uncut'];
  if (order.orderStatus === 'Packed') return ['Shipped', 'Out for Delivery', 'Cancelled'];
  return ['Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Cancelled'].filter((action) => action !== order.orderStatus) as OrderAction[];
}
