import React, { useEffect, useId, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import type { DeliveryLocation } from '../../types';

export const deliveryMapUrl = ({ latitude, longitude }: DeliveryLocation) =>
  'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${latitude},${longitude}`);

interface Props {
  value: DeliveryLocation | null;
  onChange: (point: DeliveryLocation | null) => void;
  disabled?: boolean;
  locateLabel?: string;
}

export function DeliveryPointPicker({ value, onChange, disabled, locateLabel = 'Use current location' }: Props) {
  const id = useId();
  const request = useRef(0);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [manual, setManual] = useState(false);
  const [coordinates, setCoordinates] = useState('');

  useEffect(() => () => { request.current += 1; }, []);

  function useDeviceLocation() {
    setError('');
    if (!navigator.geolocation) {
      setError('Your browser cannot share its location. Enter a map pin manually.');
      return;
    }
    const attempt = ++request.current;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request.current !== attempt) return;
      setLocating(false);
      if (!Number.isFinite(coords.accuracy) || coords.accuracy > 250) {
        setError('This location is too approximate. Move somewhere with a clear signal or enter an exact map pin.');
        return;
      }
      onChange({ latitude: Number(coords.latitude.toFixed(6)), longitude: Number(coords.longitude.toFixed(6)) });
    }, (failure) => {
      if (request.current !== attempt) return;
      setLocating(false);
      setError(failure.code === 1
        ? 'Location permission is off. Allow location in your browser or enter a map pin manually.'
        : 'Your location could not be found. Try again or enter a map pin manually.');
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 });
  }

  function applyCoordinates() {
    const parsed = /^([+-]?\d{1,3}(?:\.\d{1,12})?)\s*,\s*([+-]?\d{1,3}(?:\.\d{1,12})?)$/.exec(coordinates.trim());
    const latitude = Number(parsed?.[1]);
    const longitude = Number(parsed?.[2]);
    if (!parsed || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      setError('Enter latitude and longitude separated by a comma, for example 25.12345, 85.12345.');
      return;
    }
    request.current += 1;
    setLocating(false);
    setManual(false);
    setError('');
    onChange({ latitude, longitude });
  }

  return (
    <div className="space-y-2 text-xs text-slate-700">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={disabled || locating} onClick={useDeviceLocation}
          className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-white px-3 py-2 font-semibold text-brand-700 disabled:opacity-50">
          <Crosshair className="h-4 w-4" />
          {locating ? 'Finding location…' : locateLabel}
        </button>
        <button type="button" disabled={disabled} aria-expanded={manual} onClick={() => setManual(!manual)}
          className="px-2 py-2 font-semibold text-brand-700 disabled:opacity-50">
          Enter map pin manually
        </button>
      </div>
      {manual && (
        <div className="space-y-1">
          <label htmlFor={id} className="block font-semibold">Latitude, longitude</label>
          <p>Drop a pin at the address in your map app, then copy its coordinates here.</p>
          <div className="flex flex-wrap gap-2">
            <input id={id} type="text" maxLength={64} disabled={disabled} value={coordinates}
              onChange={(event) => setCoordinates(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); applyCoordinates(); } }}
              placeholder="25.12345, 85.12345" className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <button type="button" disabled={disabled} onClick={applyCoordinates}
              className="rounded-lg bg-brand-700 px-3 py-2 font-semibold text-white disabled:opacity-50">
              Use this pin
            </button>
          </div>
        </div>
      )}
      {value && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>Selected pin {value.latitude.toFixed(6)}, {value.longitude.toFixed(6)}</span>
          <a href={deliveryMapUrl(value)} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline">View on map</a>
          <button type="button" disabled={disabled} onClick={() => {
            request.current += 1;
            setLocating(false);
            setError('');
            onChange(null);
          }} className="underline disabled:opacity-50">Clear selection</button>
        </div>
      )}
      {error && <p role="status" className="font-medium text-rose-700">{error}</p>}
    </div>
  );
}
