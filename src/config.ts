/**
 * Global Project Configuration for Rupesh Vastralaya & Shopping Mall
 * Permanently active Google Sheet Webhook URL and sync helpers.
 */

export const GOOGLE_SHEET_WEBHOOK_URL: string =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_GOOGLE_SHEET_WEBHOOK_URL) ||
  'https://script.google.com/macros/s/AKfycbzo2J6_bdGUB-Jv7-G9pzWGj6wZcsO5hvCVZm64vJsvu1kXjh941wl8Bvj5DWA7BjTh_w/exec';

/**
 * Asynchronously posts order or inquiry payload to the Google Sheet webhook.
 * Uses mode 'no-cors' so Google Apps Script redirects don't trigger CORS errors in client browsers.
 */
export const syncOrderToGoogleSheet = async (orderPayload: Record<string, any>): Promise<boolean> => {
  if (!GOOGLE_SHEET_WEBHOOK_URL) return false;
  try {
    await fetch(GOOGLE_SHEET_WEBHOOK_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(orderPayload),
    });
    return true;
  } catch (error) {
    console.warn('Google Sheet webhook sync notice:', error);
    return false;
  }
};
