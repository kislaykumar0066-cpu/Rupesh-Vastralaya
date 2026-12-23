export interface StoreAddressSuggestion {
  address: string;
  city: string;
  state: string;
  pincode: string;
  nearbyPlace: string;
  accuracy: number;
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

export async function findStoreAddress(
  { latitude, longitude, accuracy }: GeolocationCoordinates,
  signal: AbortSignal,
): Promise<StoreAddressSuggestion> {
  const url = new URL('https://photon.komoot.io/reverse');
  url.search = new URLSearchParams({ lat: String(latitude), lon: String(longitude) }).toString();
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Address lookup is unavailable.');

  const result = await response.json();
  const place: Record<string, unknown> | undefined = result?.features?.[0]?.properties;
  if (!place) throw new Error('No mapped address was returned.');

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
  if (!address) throw new Error('No mapped address was returned.');

  const postcode = placeText(place.postcode);
  return {
    address,
    city: cityParts.filter(part => part !== address).join(', ').slice(0, 240),
    state: state.slice(0, 240),
    pincode: /^[1-9]\d{5}$/.test(postcode) ? postcode : '',
    nearbyPlace: !placeName && place.type !== 'street' ? name : '',
    accuracy,
  };
}
