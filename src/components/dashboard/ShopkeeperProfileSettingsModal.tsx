import React, { useEffect, useId, useRef, useState } from 'react';
import { 
  X, 
  Settings, 
  Store, 
  ShieldCheck, 
  Phone, 
  Mail, 
  MapPin, 
  LocateFixed,
  FileText, 
  Check, 
  Sparkles,
  Layers,
  Crown
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { BusinessPackages } from '../packages/BusinessPackages';
import { findStoreAddress, type MapLookupStatus, type StoreAddressSuggestion } from '../../lib/storeLocation';
import { BiharPostalAreaPicker, type BiharPostalArea } from './BiharPostalAreaPicker';
import { DeliveryPointPicker } from '../common/DeliveryPointPicker';

const mapLookupMessage: Record<MapLookupStatus, string> = {
  'no-address': 'returned no address',
  unavailable: 'did not respond',
  'ip-estimate': 'returned an IP estimate',
};

type LocationLookup =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'suggestion'; address: StoreAddressSuggestion }
  | { kind: 'unmapped'; streetStatus: MapLookupStatus; areaStatus: MapLookupStatus; mapUrl: string; accuracy: number }
  | { kind: 'applied'; message: string };

export const ShopkeeperProfileSettingsModal: React.FC<{ merchantOnly?: boolean }> = ({ merchantOnly = false }) => {
  const { 
    isAdminSettingsModalOpen, 
    setIsAdminSettingsModalOpen, 
    storeSettings, 
    updateStoreSettings, 
    showToast,
    setCurrentView
  } = useShop();

  const [activeTab, setActiveTab] = useState<'store' | 'packages'>('store');
  const [isSaving, setIsSaving] = useState(false);
  const [locationLookup, setLocationLookup] = useState<LocationLookup | null>(null);
  const locationRequest = useRef<AbortController | null>(null);
  const locationId = useId();

  const { storeName, email, mobile, gstNumber, address, city, state, pincode } = storeSettings;
  const [storeForm, setStoreForm] = useState({ storeName, email, mobile, gstNumber, address, city, state, pincode });
  const savedDeliveryPincodes = (storeSettings.deliveryPincodes ?? []).join(', ');
  const [deliveryPincodesInput, setDeliveryPincodesInput] = useState(savedDeliveryPincodes);
  const savedShopPin = storeSettings.deliveryLocation ?? null;
  const [shopPin, setShopPin] = useState(savedShopPin);
  const pinChanged = shopPin && (shopPin.latitude !== savedShopPin?.latitude || shopPin.longitude !== savedShopPin?.longitude);

  useEffect(() => {
    setStoreForm({ storeName, email, mobile, gstNumber, address, city, state, pincode });
  }, [storeName, email, mobile, gstNumber, address, city, state, pincode, isAdminSettingsModalOpen]);

  useEffect(() => {
    setDeliveryPincodesInput(savedDeliveryPincodes);
  }, [savedDeliveryPincodes, isAdminSettingsModalOpen]);

  useEffect(() => {
    setShopPin(savedShopPin);
  }, [savedShopPin, isAdminSettingsModalOpen]);

  useEffect(() => {
    setLocationLookup(null);
    return () => {
      locationRequest.current?.abort();
      locationRequest.current = null;
    };
  }, [isAdminSettingsModalOpen]);

  if (!isAdminSettingsModalOpen) return null;

  async function useCurrentLocation() {
    if (locationRequest.current || isSaving) return;
    if (!window.isSecureContext || !navigator.geolocation) {
      setLocationLookup({ kind: 'error', message: 'Location is unavailable in this browser. You can enter your store address manually.' });
      return;
    }
    if (!navigator.onLine) {
      setLocationLookup({ kind: 'error', message: 'Reconnect to the internet to look up your address, or enter it manually.' });
      return;
    }

    const request = new AbortController();
    locationRequest.current = request;
    setLocationLookup({ kind: 'loading' });
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 15000,
        });
      });
      if (request.signal.aborted) return;
      const result = await findStoreAddress(position.coords, request.signal);
      if (request.signal.aborted) return;
      if (result.address) {
        setLocationLookup({ kind: 'suggestion', address: result.address });
      } else {
        const { latitude, longitude, accuracy } = position.coords;
        const mapUrl = new URL('https://www.google.com/maps/search/');
        mapUrl.search = new URLSearchParams({ api: '1', query: latitude + ',' + longitude }).toString();
        setLocationLookup({ kind: 'unmapped', streetStatus: result.streetStatus, areaStatus: result.areaStatus, mapUrl: mapUrl.href, accuracy });
      }
    } catch (error) {
      if (request.signal.aborted) return;
      const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
      const message = code === 1
        ? 'Allow location in your browser settings and try again. You can also enter the address manually.'
        : code === 2 || code === 3
          ? 'Your device could not get a location. Turn on precise location and try again, or enter the address manually.'
          : 'Address lookup could not be completed. Try again or enter the store address manually.';
      setLocationLookup({ kind: 'error', message });
    } finally {
      if (locationRequest.current === request) locationRequest.current = null;
    }
  }

  function applyStoreAddress(address: StoreAddressSuggestion) {
    setStoreForm(current => ({
      ...current,
      address: address.areaOnly && current.address.trim() ? current.address : address.address,
      city: address.city || current.city,
      state: address.state || current.state,
      pincode: address.areaOnly && current.pincode.trim() ? current.pincode : address.pincode || current.pincode,
    }));
    setLocationLookup({
      kind: 'applied',
      message: address.areaOnly
        ? 'Area added. Review the street, landmark and PIN before saving.'
        : address.pincode
          ? 'Address added. Check the details and add any landmark before saving.'
          : 'Address added. Check or enter the PIN code before saving.',
    });
  }

  function applyPostalArea(area: BiharPostalArea) {
    setStoreForm(current => ({
      ...current,
      address: current.address.trim() ? current.address : area.locality,
      city: area.district,
      state: 'Bihar',
      pincode: area.pincode,
    }));
    setLocationLookup({ kind: 'applied', message: 'Postal area added. Review the street and landmark before saving.' });
  }

  function readDeliveryPincodes() {
    const pincodes = deliveryPincodesInput.split(/[,\s]+/).filter(Boolean);
    if (pincodes.length > 120 || pincodes.some(pin => !/^\d{6}$/.test(pin))) {
      showToast('Enter up to 120 six-digit delivery PIN codes.', 'warning');
      return null;
    }
    return pincodes;
  }

  async function saveDeliveryPincodes() {
    if (isSaving) return;
    const deliveryPincodes = readDeliveryPincodes();
    if (!deliveryPincodes) return;

    setIsSaving(true);
    try {
      await updateStoreSettings({ deliveryPincodes });
    } finally {
      setIsSaving(false);
    }
  }

  async function saveShopPin() {
    if (isSaving || !shopPin || !pinChanged) return;
    setIsSaving(true);
    try {
      await updateStoreSettings({ deliveryLocation: shopPin });
    } finally {
      setIsSaving(false);
    }
  }

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const deliveryPincodes = savedShopPin ? storeSettings.deliveryPincodes ?? [] : readDeliveryPincodes();
    if (!deliveryPincodes) return;
    const cleanMobile = storeForm.mobile.replace(/\D/g, '').slice(-10);
    if (cleanMobile.length !== 10) {
      showToast('Please enter a valid 10-digit mobile number', 'warning');
      return;
    }
    if (!storeForm.gstNumber.trim()) {
      showToast('Please enter a valid GST Number', 'warning');
      return;
    }

    setIsSaving(true);
    const saved = await updateStoreSettings({
      storeName: storeForm.storeName.trim(),
      email: storeForm.email.trim(),
      mobile: cleanMobile,
      gstNumber: storeForm.gstNumber.trim().toUpperCase(),
      address: storeForm.address.trim(),
      city: storeForm.city.trim(),
      state: storeForm.state.trim(),
      pincode: storeForm.pincode.trim(),
      deliveryPincodes,
    });

    setIsSaving(false);
    if (saved) setIsAdminSettingsModalOpen(false);
  };

  const suggestion = locationLookup?.kind === 'suggestion' ? locationLookup.address : null;
  const previewPincode = suggestion?.areaOnly && storeForm.pincode.trim() ? '' : suggestion?.pincode;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div 
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 relative flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-brand-900 via-brand-800 to-slate-900 text-white flex items-center justify-between border-b border-brand-700 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-white p-0.5 shadow ring-2 ring-gold-400 shrink-0 overflow-hidden flex items-center justify-center">
              <img src="/logo.png" alt="Rupesh Vastralaya Logo" className="w-full h-full object-cover rounded-full" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  Shopkeeper Profile &amp; Settings
                </h2>
                <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Admin Control</span>
                </span>
              </div>
              <p className="text-xs text-brand-200">
                Rupesh Vastralaya &amp; Shopping Mall &bull; Shubhai Chowk, Hajipur
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsAdminSettingsModalOpen(false)}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-4 sm:px-6 overflow-x-auto text-xs font-bold text-slate-600 gap-1 pt-1">
          <button
            type="button"
            onClick={() => setActiveTab('store')}
            className={`py-3 px-3.5 border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'store'
                ? 'border-brand-600 text-brand-700 font-extrabold bg-white rounded-t-lg'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <Store className="w-4 h-4 text-brand-600" />
            <span>Store &amp; Contact Settings</span>
          </button>

          <button
            type="button"
            hidden={merchantOnly}
            onClick={() => setActiveTab('packages')}
            className={`py-3 px-3.5 border-b-2 flex items-center gap-1.5 transition-colors shrink-0 ${
              activeTab === 'packages'
                ? 'border-purple-600 text-purple-700 font-extrabold bg-white rounded-t-lg'
                : 'border-transparent hover:text-purple-900'
            }`}
          >
            <Crown className="w-4 h-4 text-purple-600" />
            <span>WaaS Packages (Agency Reference)</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 flex-1 overflow-y-auto text-xs">
          {/* TAB 1: STORE & CONTACT SETTINGS */}
          {activeTab === 'store' && (
            <form onSubmit={handleSaveStoreSettings} className="space-y-4">
              <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                <h3 className="text-sm font-bold text-slate-800">Shop location for delivery</h3>
                <p className="text-xs text-slate-700">Save the pin at your shop to offer cash on delivery within 10 km in a straight line.</p>
                <DeliveryPointPicker value={shopPin} onChange={setShopPin} disabled={isSaving} locateLabel="Use current location for shop pin" />
                <p role="status" className="text-xs text-slate-600">
                  {savedShopPin
                    ? 'The 10 km delivery area is active. Save a new pin to update the area.'
                    : 'Your current delivery rules apply until you save the shop pin.'}
                </p>
                <button type="button" disabled={isSaving || !pinChanged}
                  onClick={() => void saveShopPin()}
                  className="min-h-10 rounded-lg bg-brand-700 px-3 text-xs font-semibold text-white enabled:hover:bg-brand-800 disabled:opacity-50">
                  Save shop pin
                </button>
              </div>
              {!savedShopPin && <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                <label className="block text-sm font-bold text-slate-800">Delivery PIN codes
                  <input value={deliveryPincodesInput} onChange={(e) => setDeliveryPincodesInput(e.target.value)}
                    aria-describedby={locationId + '-delivery-help'} placeholder="844102, 844101"
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" />
                </label>
                <p id={locationId + '-delivery-help'} className="text-xs text-slate-600">
                  Enter the PIN codes where this store offers cash on delivery. Use commas between codes.
                </p>
                <button type="button" disabled={isSaving || deliveryPincodesInput === savedDeliveryPincodes}
                  onClick={() => void saveDeliveryPincodes()}
                  className="min-h-10 rounded-lg bg-brand-700 px-3 text-xs font-semibold text-white enabled:hover:bg-brand-800 disabled:opacity-50">
                  Save delivery PIN codes
                </button>
              </div>}
              <div className="p-3 bg-brand-50 border border-brand-200 rounded-xl text-brand-900 text-xs flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
                <p>
                  Store details appear on order summaries in this merchant workspace.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Store Trade Name
                  </label>
                  <input
                    type="text"
                    value={storeForm.storeName}
                    onChange={(e) => setStoreForm({ ...storeForm, storeName: e.target.value })}
                    required
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-brand-500 outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Shopkeeper Email ID
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        value={storeForm.email}
                        onChange={(e) => setStoreForm({ ...storeForm, email: e.target.value })}
                        required
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-800 focus:ring-2 focus:ring-brand-500 outline-none font-medium"
                      />
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Helpline &amp; WhatsApp Mobile *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">+91</span>
                      <input
                        type="tel"
                        maxLength={10}
                        value={storeForm.mobile}
                        onChange={(e) => setStoreForm({ ...storeForm, mobile: e.target.value.replace(/\D/g, '') })}
                        required
                        className="w-full pl-11 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-brand-500 outline-none font-mono tracking-wider"
                      />
                      <Phone className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
                    </div>
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Appears in the store contact details
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Registered GST Number (GSTIN) *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={15}
                      value={storeForm.gstNumber}
                      onChange={(e) => setStoreForm({ ...storeForm, gstNumber: e.target.value.toUpperCase() })}
                      required
                      placeholder="e.g. 10MXOPK2445Q1ZT"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs font-black text-brand-800 focus:ring-2 focus:ring-brand-500 outline-none font-mono tracking-widest"
                    />
                    <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Saved for your store records
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <button
                      type="button"
                      onClick={() => void useCurrentLocation()}
                      disabled={isSaving || locationLookup?.kind === 'loading'}
                      aria-describedby={locationId + '-source'}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-200 px-3 text-xs font-bold text-brand-800 hover:bg-brand-50 disabled:opacity-60"
                    >
                      <LocateFixed className="h-4 w-4" aria-hidden="true" />
                      {locationLookup?.kind === 'loading' ? 'Finding location…' : 'Use current location'}
                    </button>
                    <p id={locationId + '-source'} className="max-w-sm text-xs leading-relaxed text-slate-600">
                      Use this at your store. Photon and BigDataCloud can use your location to look up the address or area.{' '}
                      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors</a>
                    </p>
                  </div>

                  {suggestion && (
                    <div className="space-y-2 rounded-xl border border-brand-200 bg-brand-50 p-3 text-xs text-slate-700">
                      <p role="status" className="font-semibold text-slate-900">
                        <span className="block">{suggestion.areaOnly ? 'Suggested area' : 'Suggested address'}</span>
                        {[suggestion.address, suggestion.city, suggestion.state, previewPincode].filter(Boolean).join(', ')}
                      </p>
                      {suggestion.nearbyPlace && <p>Nearby on the map · {suggestion.nearbyPlace}</p>}
                      {Number.isFinite(suggestion.accuracy) && (
                        <p>Device accuracy is about {Math.max(1, Math.round(suggestion.accuracy))} m.</p>
                      )}
                      {suggestion.areaOnly && <p>Review the street and PIN before saving. Any street and PIN already entered stay in the form.</p>}
                      {!suggestion.pincode && (
                        <p>
                          Check or enter the PIN code before saving.{' '}
                          <a href="https://dac.indiapost.gov.in/mypincode/home" target="_blank" rel="noreferrer" className="underline">Find your PIN with India Post</a>
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => applyStoreAddress(suggestion)}
                        className="min-h-11 rounded-lg bg-brand-700 px-3 font-bold text-white hover:bg-brand-800 disabled:opacity-60"
                      >
                        {suggestion.areaOnly ? 'Use this area' : 'Use this address'}
                      </button>
                    </div>
                  )}
                  {locationLookup?.kind === 'unmapped' && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                      <div role="status">
                        <p className="font-semibold text-slate-900">Device location found</p>
                        <p>The street map {mapLookupMessage[locationLookup.streetStatus]}. The locality service {mapLookupMessage[locationLookup.areaStatus]}.</p>
                        {Number.isFinite(locationLookup.accuracy) && (
                          <p>Device accuracy is about {Math.max(1, Math.round(locationLookup.accuracy))} m.</p>
                        )}
                      </div>
                      <a
                        href={locationLookup.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-brand-200 bg-white px-3 font-semibold text-brand-800 hover:bg-brand-50"
                      >
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                        Open detected point on map
                      </a>
                      <BiharPostalAreaPicker onSelect={applyPostalArea} />
                    </div>
                  )}
                  {locationLookup?.kind === 'error' && <p role="alert" className="text-xs text-rose-700">{locationLookup.message}</p>}
                  {locationLookup?.kind === 'applied' && <p role="status" className="text-xs text-emerald-800">{locationLookup.message}</p>}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label htmlFor={locationId + '-address'} className="mb-1 block text-xs font-semibold text-slate-700">
                        Store Address / Locality
                      </label>
                      <div className="relative">
                        <textarea
                          id={locationId + '-address'}
                          rows={2}
                          maxLength={240}
                          autoComplete="street-address"
                          value={storeForm.address}
                          onChange={(e) => setStoreForm({ ...storeForm, address: e.target.value })}
                          required
                          className="w-full resize-y rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-brand-500"
                        />
                        <MapPin className="absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
                      </div>
                    </div>

                    <div>
                      <label htmlFor={locationId + '-pincode'} className="mb-1 block text-xs font-semibold text-slate-700">
                        PIN Code
                      </label>
                      <input
                        id={locationId + '-pincode'}
                        type="text"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        value={storeForm.pincode}
                        onChange={(e) => setStoreForm({ ...storeForm, pincode: e.target.value })}
                        required
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-xs font-bold text-brand-700 outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                      City / District
                      <input
                        type="text"
                        autoComplete="address-level2"
                        maxLength={240}
                        value={storeForm.city}
                        onChange={(e) => setStoreForm({ ...storeForm, city: e.target.value })}
                        className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </label>

                    <label className="block text-xs font-semibold text-slate-700">
                      State
                      <input
                        type="text"
                        autoComplete="address-level1"
                        maxLength={240}
                        value={storeForm.state}
                        onChange={(e) => setStoreForm({ ...storeForm, state: e.target.value })}
                        className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAdminSettingsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 bg-brand-500 hover:bg-brand-600 text-white rounded-xl font-bold flex items-center gap-1.5 shadow transition-transform active:scale-95"
                >
                  <Check className="w-4 h-4 text-gold-300" />
                  <span>Save Store &amp; Invoice Settings</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: WAAS BUSINESS PACKAGES (DEMO REFERENCE) */}
          {activeTab === 'packages' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-purple-600" />
                    <span>Website-as-a-Service (WaaS) Business Packages</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Confidential tier comparisons for client proposal presentation (Hidden from customer portal)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsAdminSettingsModalOpen(false);
                    setCurrentView('packages');
                  }}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-xs flex items-center gap-1 transition-colors"
                >
                  <span>Open Full Screen View &rarr;</span>
                </button>
              </div>

              <div className="max-h-[60vh] overflow-y-auto rounded-2xl border border-slate-200 p-2">
                <BusinessPackages />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

