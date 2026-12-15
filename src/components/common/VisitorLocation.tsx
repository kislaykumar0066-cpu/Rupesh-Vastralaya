import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, MapPin, X } from 'lucide-react';

const storageKey = 'rv_last_locality';
const retentionMs = 7 * 24 * 60 * 60 * 1000;

function readLastLocation(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (
      typeof saved?.label === 'string' && saved.label.length <= 160 &&
      typeof saved.savedAt === 'number' && Date.now() - saved.savedAt < retentionMs
    ) {
      return saved.label;
    }
    localStorage.removeItem(storageKey);
  } catch {
    // The control also works when the browser blocks storage.
  }
  return null;
}

async function findLocality(latitude: string, longitude: string): Promise<string | null> {
  const url = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
  url.search = new URLSearchParams({ latitude, longitude, localityLanguage: 'en' }).toString();
  const response = await fetch(url, {
    signal: AbortSignal.timeout(4500),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) return null;

  const result = await response.json();
  if (result.lookupSource !== 'reverseGeocoding') return null;
  const places = [result.locality || result.city, result.principalSubdivision, result.countryName];
  const names = places.filter((name): name is string =>
    typeof name === 'string' && Boolean(name.trim())
  ).map(name => name.trim());
  return Array.from(new Set(names)).slice(0, 2).join(', ').slice(0, 160) || null;
}

type LocationStatus = 'idle' | 'loading' | 'current' | 'blocked' | 'unavailable' | 'unsupported';

export function VisitorLocation() {
  const panelId = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [lastLocation, setLastLocation] = useState(readLastLocation);
  const [currentLocation, setCurrentLocation] = useState<string | null>(null);
  const [status, setStatus] = useState<LocationStatus>('idle');

  useEffect(() => {
    const refreshConnection = () => {
      setOnline(navigator.onLine);
      if (!navigator.onLine) {
        setCurrentLocation(null);
        setStatus(current => current === 'loading' ? current : 'idle');
      }
    };
    window.addEventListener('online', refreshConnection);
    window.addEventListener('offline', refreshConnection);
    return () => {
      window.removeEventListener('online', refreshConnection);
      window.removeEventListener('offline', refreshConnection);
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setExpanded(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setExpanded(false);
      if (container.current?.contains(document.activeElement)) trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  async function requestLocation() {
    if (!navigator.onLine) return;
    if (!window.isSecureContext || !navigator.geolocation) {
      setStatus('unsupported');
      return;
    }
    setStatus('loading');
    setCurrentLocation(null);
    let position: GeolocationPosition;
    try {
      position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          maximumAge: 0,
          timeout: 8000,
        });
      });
    } catch (error) {
      setStatus((error as GeolocationPositionError)?.code === 1 ? 'blocked' : 'unavailable');
      return;
    }

    if (!navigator.onLine) {
      setStatus('idle');
      return;
    }
    const latitude = position.coords.latitude.toFixed(2);
    const longitude = position.coords.longitude.toFixed(2);
    const locality = await findLocality(latitude, longitude).catch(() => null);

    if (!navigator.onLine) {
      setStatus('idle');
      return;
    }
    if (locality) {
      setLastLocation(locality);
      try {
        localStorage.setItem(storageKey, JSON.stringify({ label: locality, savedAt: Date.now() }));
      } catch {
        // The current page can still display the locality.
      }
    }
    const approximatePosition = [Number(latitude), Number(longitude)].map((value, index) => {
      const direction = index === 0 ? (value < 0 ? 'S' : 'N') : (value < 0 ? 'W' : 'E');
      return Math.abs(value).toFixed(2) + '° ' + direction;
    }).join(', ');
    setCurrentLocation(locality || 'Approx. ' + approximatePosition);
    setStatus('current');
  }

  function clearLocation() {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Clear the session's display even if storage is unavailable.
    }
    setLastLocation(null);
    setCurrentLocation(null);
    setStatus('idle');
  }

  let label = lastLocation ? 'Last location · ' + lastLocation : 'Turn on location';
  if (!online) label = lastLocation ? 'Offline · ' + label : 'Offline · Location unavailable';
  else if (status === 'loading') label = 'Finding your location…';
  else if (currentLocation) label = currentLocation;
  else if (!lastLocation && status === 'blocked') label = 'Location blocked';
  else if (!lastLocation && (status === 'unavailable' || status === 'unsupported')) label = 'Location unavailable';

  let description = 'Allow location to display your current area. BigDataCloud uses your approximate location to find the place name.';
  if (!online) {
    description = 'Reconnect to the internet to update your location.';
  } else if (status === 'blocked') {
    description = 'Turn on device location and allow this site to use it in your browser settings, then try again.';
  } else if (status === 'unavailable') {
    description = 'Your device could not find its location. Turn on device location and try again.';
  } else if (status === 'unsupported') {
    description = 'Location is unavailable in this browser. Open the secure storefront in a browser that supports location access.';
  }

  return (
    <div ref={container} className="relative min-w-0">
      <button
        ref={trigger}
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-label={'Your location. ' + label}
        onClick={() => setExpanded(open => !open)}
        className="flex min-h-9 max-w-full items-center gap-1.5 rounded px-1.5 text-left font-semibold text-gold-300 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-400"
      >
        <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
        <span aria-live="polite" className="truncate">{label}</span>
        <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      </button>

      {expanded && (
        <div id={panelId} className="absolute left-0 top-full z-50 mt-1 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-slate-200 bg-white p-4 text-left text-sm text-slate-700 shadow-xl">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="min-w-0 break-words font-bold text-slate-950">{label}</p>
            <button type="button" aria-label="Close location settings" onClick={() => {
              setExpanded(false);
              trigger.current?.focus();
            }} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-slate-100">
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
          <p className="leading-relaxed">{description}</p>
          {lastLocation && <p className="mt-2 text-xs text-slate-500">This browser remembers the place name for up to 7 days.</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {online && (
              <button
                type="button"
                disabled={status === 'loading'}
                onClick={() => void requestLocation()}
                className="min-h-11 rounded-lg bg-brand-700 px-3 font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
              >
                {status === 'loading' ? 'Finding location…' : lastLocation || currentLocation ? 'Update location' : 'Use my location'}
              </button>
            )}
            {(lastLocation || currentLocation) && status !== 'loading' && (
              <button type="button" onClick={clearLocation} className="min-h-11 rounded-lg px-3 font-semibold text-slate-700 hover:bg-slate-100">
                Clear location
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
