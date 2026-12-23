export interface StoreAddressSuggestion {
  address: string;
  city: string;
  state: string;
  pincode: string;
  nearbyPlace: string;
  areaOnly: boolean;
  accuracy: number;
}

type AddressDetails = Omit<StoreAddressSuggestion, 'accuracy'>;

export type MapLookupStatus = 'no-address' | 'unavailable' | 'ip-estimate';

type StoreLocationResult =
  | { address: StoreAddressSuggestion }
  | { address: null; streetStatus: MapLookupStatus; areaStatus: MapLookupStatus };

interface PhotonResult {
  features?: { properties?: Record<string, unknown> }[];
}

interface AreaResult {
  lookupSource?: string;
  locality?: string;
  city?: string;
  countryCode?: string;
  principalSubdivision?: string;
  postcode?: string;
  localityInfo?: { administrative?: { adminLevel?: number; name?: string }[] };
}

function placeText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function distinctPlaceParts(values: unknown[]): string[] {
  const parts = new Map<string, string>();
  for (const value of values) {
    const part = placeText(value);
    if (part && !parts.has(part.toLowerCase())) parts.set(part.toLowerCase(), part);
  }
  return [...parts.values()];
}

function readPincode(value: unknown): string {
  const pin = placeText(value);
  return /^[1-9]\d{5}$/.test(pin) ? pin : '';
}

async function lookupAddress<T>(url: URL, signal: AbortSignal): Promise<{ data: T } | null> {
  if (signal.aborted) return null;
  const request = new AbortController();
  const cancel = () => request.abort();
  signal.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(cancel, 5500);
  try {
    const response = await fetch(url, {
      signal: request.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    });
    return response.ok ? { data: await response.json() } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
}

function mappedAddress(result: PhotonResult | null): AddressDetails | null {
  const place = result?.features?.[0]?.properties;
  if (!place) return null;

  const name = placeText(place.name);
  const street = placeText(place.street) || (place.type === 'street' ? name : '');
  const cityParts = distinctPlaceParts([place.city, place.county]);
  const state = placeText(place.state);
  const administrativeAreas = new Set([...cityParts, state].map(part => part.toLowerCase()));
  const streetLine = street ? distinctPlaceParts([place.housenumber, street]).join(' ') : '';
  const placeName = place.osm_key === 'place' || place.osm_key === 'highway' ? name : '';
  const streetParts = distinctPlaceParts([streetLine, placeName, place.locality, place.district])
    .filter(part => !administrativeAreas.has(part.toLowerCase()));
  const address = (streetParts.length ? streetParts : cityParts.slice(0, 1)).join(', ').slice(0, 240);
  if (!address) return null;

  return {
    address,
    city: cityParts.filter(part => part !== address).join(', ').slice(0, 240),
    state: state.slice(0, 240),
    pincode: readPincode(place.postcode),
    nearbyPlace: !placeName && place.type !== 'street' ? name : '',
    areaOnly: !street && place.osm_key !== 'highway',
  };
}

function areaAddress(result: AreaResult | null): AddressDetails | null {
  if (result?.lookupSource !== 'reverseGeocoding') return null;
  const district = result.countryCode === 'IN' && Array.isArray(result.localityInfo?.administrative)
    ? result.localityInfo.administrative.find(area => area?.adminLevel === 6)?.name
    : '';
  const [address, ...cityParts] = distinctPlaceParts([result.locality, result.city, district]);
  if (!address) return null;

  return {
    address: address.slice(0, 240),
    city: cityParts.join(', ').slice(0, 240),
    state: placeText(result.principalSubdivision).slice(0, 240),
    pincode: readPincode(result.postcode),
    nearbyPlace: '',
    areaOnly: true,
  };
}

export async function findStoreAddress(
  { latitude, longitude, accuracy }: GeolocationCoordinates,
  signal: AbortSignal,
): Promise<StoreLocationResult> {
  const streetUrl = new URL('https://photon.komoot.io/reverse');
  streetUrl.search = new URLSearchParams({ lat: String(latitude), lon: String(longitude) }).toString();
  const streetReply = await lookupAddress<PhotonResult>(streetUrl, signal);
  const street = mappedAddress(streetReply?.data ?? null);
  if (street?.pincode) return { address: { ...street, accuracy } };

  const areaUrl = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
  areaUrl.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    localityLanguage: 'en',
  }).toString();
  const areaReply = await lookupAddress<AreaResult>(areaUrl, signal);
  const area = areaAddress(areaReply?.data ?? null);
  if (street) {
    const sameLocality = area &&
      street.state.toLowerCase() === area.state.toLowerCase() &&
      street.address.toLowerCase().split(',').some(part => part.trim() === area.address.toLowerCase());
    return { address: { ...street, pincode: sameLocality ? area.pincode : '', accuracy } };
  }
  if (area) return { address: { ...area, accuracy } };
  return {
    address: null,
    streetStatus: streetReply ? 'no-address' : 'unavailable',
    areaStatus: areaReply?.data?.lookupSource === 'ipGeolocation' ? 'ip-estimate' :
      areaReply ? 'no-address' : 'unavailable',
  };
}
