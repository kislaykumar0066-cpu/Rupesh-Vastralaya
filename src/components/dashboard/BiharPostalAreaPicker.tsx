import { useEffect, useId, useState } from 'react';
import postalDirectoryUrl from '../../assets/merchant-postal-bihar.tsv?url';

export interface BiharPostalArea {
  locality: string;
  district: string;
  pincode: string;
}

function searchText(value: string): string {
  return value.toLowerCase().replace(/\bsh/g, 's').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function BiharPostalAreaPicker({ onSelect }: { onSelect: (area: BiharPostalArea) => void }) {
  const inputId = useId();
  const [value, setValue] = useState('');
  const [directory, setDirectory] = useState<BiharPostalArea[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    fetch(postalDirectoryUrl, { signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error('Postal directory unavailable.');
        return response.text();
      })
      .then(text => {
        const entries = text.split(/\r?\n/).flatMap(line => {
          const [locality, district, pincode] = line.split('\t');
          return locality && district && /^[1-9]\d{5}$/.test(pincode) ? [{ locality, district, pincode }] : [];
        });
        if (!entries.length) throw new Error('Postal directory unavailable.');
        if (!request.signal.aborted) setDirectory(entries);
      })
      .catch(() => {
        if (!request.signal.aborted) setUnavailable(true);
      });
    return () => request.abort();
  }, []);

  const query = searchText(value);
  const tokens = query.split(' ');
  const matches = directory && query.length >= 3
    ? directory.filter(area => {
      const searchable = searchText([area.locality, area.district, area.pincode].join(' '));
      return tokens.every(token => searchable.includes(token));
    }).slice(0, 8)
    : [];

  return (
    <div className="space-y-2 border-t border-slate-200 pt-3">
      <label htmlFor={inputId} className="block font-semibold text-slate-900">Find a Bihar locality or PIN</label>
      <input
        id={inputId}
        type="search"
        value={value}
        onChange={event => setValue(event.target.value)}
        placeholder="Village, district or six-digit PIN"
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-900 focus:outline-brand-700"
      />
      {unavailable && <p role="status">The postal directory is unavailable. Check your PIN with India Post.</p>}
      {!directory && !unavailable && <p role="status">Loading the Bihar postal directory…</p>}
      {directory && query.length >= 3 && !matches.length && <p role="status">No matches. Try a village name or PIN.</p>}
      {matches.length > 0 && (
        <ul className="max-h-44 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 bg-white">
          {matches.map(area => (
            <li key={JSON.stringify(area)}>
              <button
                type="button"
                onClick={() => onSelect(area)}
                className="flex min-h-11 w-full flex-wrap items-center justify-between gap-1 px-3 py-2 text-left hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-700"
              >
                <span className="font-semibold">{area.locality}</span>
                <span className="text-slate-600">{area.district}, Bihar · {area.pincode}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-slate-600">
        <a href="https://www.geonames.org/export/zip/" target="_blank" rel="noreferrer" className="underline">GeoNames postal data</a>
        {' · '}
        <a href="https://dac.indiapost.gov.in/mypincode/home" target="_blank" rel="noreferrer" className="underline">Check PIN with India Post</a>
      </p>
    </div>
  );
}
