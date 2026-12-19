import React, { useState, useEffect } from 'react';
import { 
  X, 
  Settings, 
  Store, 
  ShieldCheck, 
  Phone, 
  Mail, 
  MapPin, 
  FileText, 
  Check, 
  Sparkles,
  Layers,
  Crown
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { BusinessPackages } from '../packages/BusinessPackages';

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

  // Store & Contact Settings Form State
  const [storeForm, setStoreForm] = useState({
    storeName: storeSettings.storeName,
    email: storeSettings.email,
    mobile: storeSettings.mobile,
    gstNumber: storeSettings.gstNumber,
    address: storeSettings.address,
    city: storeSettings.city,
    pincode: storeSettings.pincode,
    deliveryPincodes: (storeSettings.deliveryPincodes ?? []).join(', '),
  });

  useEffect(() => {
    setStoreForm({
      storeName: storeSettings.storeName,
      email: storeSettings.email,
      mobile: storeSettings.mobile,
      gstNumber: storeSettings.gstNumber,
      address: storeSettings.address,
      city: storeSettings.city,
      pincode: storeSettings.pincode,
      deliveryPincodes: (storeSettings.deliveryPincodes ?? []).join(', '),
    });
  }, [storeSettings, isAdminSettingsModalOpen]);

  if (!isAdminSettingsModalOpen) return null;

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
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
      pincode: storeForm.pincode.trim(),
      deliveryPincodes: storeForm.deliveryPincodes.split(/[,\s]+/).filter(Boolean),
    });

    setIsSaving(false);
    if (saved) setIsAdminSettingsModalOpen(false);
  };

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
              <label className="block text-sm font-bold text-slate-800">Delivery PIN codes
                <input value={storeForm.deliveryPincodes} onChange={(e) => setStoreForm({ ...storeForm, deliveryPincodes: e.target.value })}
                  placeholder="844102, 844101" className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" />
              </label>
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

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Store Address / Locality
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={storeForm.address}
                        onChange={(e) => setStoreForm({ ...storeForm, address: e.target.value })}
                        required
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-800 focus:ring-2 focus:ring-brand-500 outline-none"
                      />
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PIN Code
                    </label>
                    <input
                      type="text"
                      value={storeForm.pincode}
                      onChange={(e) => setStoreForm({ ...storeForm, pincode: e.target.value })}
                      required
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-brand-700 focus:ring-2 focus:ring-brand-500 outline-none font-mono"
                    />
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

