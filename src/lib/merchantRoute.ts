export const MERCHANT_PATH = '/merchant/';
export const MERCHANT_CALLBACK = '/merchant/auth/callback';
export const MERCHANT_ADMIN_PATH = '/merchant/admin/';

export function isMerchantAdminPath(path: string) {
  return path === '/merchant/admin' || path === MERCHANT_ADMIN_PATH;
}

export function isMerchantPath(path: string) {
  return path === '/merchant' || path === MERCHANT_PATH || path === MERCHANT_CALLBACK || isMerchantAdminPath(path);
}
