import React, { useEffect, useState } from 'react';
import { authApi } from '../../lib/auth';
import type { DeliveryLocation, DeliveryStatus } from '../../types';

type RadiusStatus = DeliveryStatus | 'checking' | 'error';

export function useRadiusCheck(seller: string | undefined, point: DeliveryLocation | null) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; status: RadiusStatus } | null>(null);
  const latitude = point?.latitude;
  const longitude = point?.longitude;
  const key = JSON.stringify([seller, latitude, longitude, attempt]);

  useEffect(() => {
    if (!seller || latitude === undefined || longitude === undefined) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    void authApi.checkSellerDelivery(seller, { latitude, longitude }, controller.signal).then((check) => {
      if (!controller.signal.aborted) setResult({ key, status: check.status });
    }, () => {
      if (!controller.signal.aborted) setResult({ key, status: 'error' });
    });
    return () => controller.abort();
  }, [key, seller, latitude, longitude]);

  const status: RadiusStatus = !point ? 'needs-location' : result?.key === key ? result.status : 'checking';
  return { status, retry: () => setAttempt((previous) => previous + 1) };
}

const messages: Record<RadiusStatus, string> = {
  'needs-location': 'Choose a map pin for your delivery address.',
  'outside-radius': 'This address is outside this shop’s 10 km delivery area. Try another delivery address.',
  eligible: 'This seller delivers to the selected address.',
  checking: 'Checking this delivery address…',
  error: 'Delivery could not be checked. Try again.',
  unavailable: 'This seller no longer offers online delivery.',
  'needs-pincode': 'The seller’s delivery settings changed. Refresh the page to check again.',
  'outside-pincode': 'The seller no longer delivers to this address.',
};

export function DeliveryAvailability({ status, retry }: ReturnType<typeof useRadiusCheck>) {
  return (
    <div className="mt-2 space-y-1 text-xs font-medium">
      <p role="status" className={status === 'eligible' ? 'text-emerald-700' :
        status === 'checking' || status === 'needs-location' ? 'text-slate-600' : 'text-rose-700'}>
        {messages[status]}
      </p>
      {status === 'error' && (
        <button type="button" onClick={retry} className="px-1 py-1 font-semibold text-brand-700 underline">Retry delivery check</button>
      )}
    </div>
  );
}
