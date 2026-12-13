export const MERCHANT_PATH = '/merchant/';
export const MERCHANT_CALLBACK = '/merchant/auth/callback';

export function isMerchantPath(path: string) {
  return path === '/merchant' || path === MERCHANT_PATH || path === MERCHANT_CALLBACK;
}
