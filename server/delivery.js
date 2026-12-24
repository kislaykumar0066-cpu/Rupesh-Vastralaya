const RADIUS_KM = 10;
const EARTH_RADIUS_KM = 6371.0088;
const toRadians = (degrees) => degrees * Math.PI / 180;

export function readDeliveryLocation(value) {
  const { latitude, longitude } = value ?? {};
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

export function deliveryModeFor(settings, primaryShop) {
  if (readDeliveryLocation(settings?.deliveryLocation)) return 'radius';
  return primaryShop || settings?.deliveryPincodes?.length ? 'pincode' : 'unavailable';
}

function distanceKm(from, to) {
  const latitude = toRadians(to.latitude - from.latitude);
  const longitude = toRadians(to.longitude - from.longitude);
  const a = Math.sin(latitude / 2) ** 2 + Math.cos(toRadians(from.latitude)) *
    Math.cos(toRadians(to.latitude)) * Math.sin(longitude / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function checkDelivery(settings, primaryShop, { location, pincode }) {
  const shop = readDeliveryLocation(settings?.deliveryLocation);
  if (shop) {
    const point = readDeliveryLocation(location);
    if (!point) return { mode: 'radius', status: 'needs-location' };
    return { mode: 'radius', status: distanceKm(shop, point) <= RADIUS_KM + 1e-9 ? 'eligible' : 'outside-radius' };
  }
  const pins = settings?.deliveryPincodes;
  if (!primaryShop && !pins?.length) return { mode: 'unavailable', status: 'unavailable' };
  if (!/^\d{6}$/.test(pincode ?? '')) return { mode: 'pincode', status: 'needs-pincode' };
  return { mode: 'pincode', status: !pins?.length || pins.includes(pincode) ? 'eligible' : 'outside-pincode' };
}

export const deliveryErrors = {
  'needs-location': ['Set the map pin for your delivery address to continue.', 'DELIVERY_LOCATION_REQUIRED'],
  'outside-radius': ['This address is outside the seller’s 10 km delivery area. Choose another delivery address.', 'OUTSIDE_DELIVERY_RADIUS'],
  'outside-pincode': ['This seller does not offer cash on delivery to that PIN code.', 'OUTSIDE_DELIVERY_PINCODE'],
  unavailable: ['This seller has not enabled online delivery yet.', 'DELIVERY_UNAVAILABLE'],
};
