import React from 'react';
import { 
  MapPin, 
  Phone, 
  Clock, 
  Sparkles, 
  CheckCircle2, 
  Navigation,
  Mail,
  Store
} from 'lucide-react';
import { STORE_INFO } from '../../data/mockData';

export const StoreInfoSection: React.FC = () => {
  return (
    <section className="py-12 bg-white border-t border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-brand-50 text-brand-700 border border-brand-200 mb-2">
            <Store className="w-3.5 h-3.5 text-brand-600" />
            <span>Visit Our Physical Showroom</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Rupesh Vastralaya &amp; Shopping Mall
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-2">
            Located conveniently on Mahua Road at Shubhai Chowk in Hajipur. Enjoy complete air-conditioned comfort, expansive trial rooms, and warm Bihari hospitality.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          
          {/* Left Column: Store Details & Highlights */}
          <div className="lg:col-span-7 space-y-6 flex flex-col justify-between">
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              {/* Address Card */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-brand-500 text-white flex items-center justify-center mb-3 shadow">
                  <MapPin className="w-5 h-5 text-gold-300" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Store Address</h3>
                <p className="text-xs text-slate-600 leading-relaxed font-medium">
                  {STORE_INFO.address.street},
                </p>
                <p className="text-xs text-slate-600 font-medium">
                  {STORE_INFO.address.city}, {STORE_INFO.address.district},
                </p>
                <p className="text-xs text-slate-800 font-bold mt-1">
                  {STORE_INFO.address.state} - {STORE_INFO.address.pincode}
                </p>
              </div>

              {/* Working Hours Card */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center mb-3 shadow">
                  <Clock className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Visiting Hours</h3>
                <p className="text-xs text-slate-600 leading-relaxed font-medium">
                  Open 7 Days a Week
                </p>
                <p className="text-xs text-brand-600 font-bold mt-1">
                  9:30 AM – 9:00 PM (Daily)
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  No weekly off &bull; Ample parking available
                </p>
              </div>

              {/* Contact Card */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center mb-3 shadow">
                  <Phone className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Phone &amp; WhatsApp</h3>
                <p className="text-xs text-slate-700 font-mono font-bold">
                  {STORE_INFO.phone}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  WhatsApp: <span className="font-mono font-semibold text-emerald-700">+91 6206875074</span>
                </p>
                <p className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Instant shopping assistance
                </p>
              </div>

              {/* Email & Support */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center mb-3 shadow">
                  <Mail className="w-5 h-5 text-white" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">Inquiries &amp; Orders</h3>
                <p className="text-xs text-slate-700 font-mono">
                  {STORE_INFO.email}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Contact the store for billing and GST invoices
                </p>
              </div>

            </div>

            {/* Key Store Highlights Checklist */}
            <div className="p-5 bg-brand-900 text-white rounded-2xl border border-brand-800 shadow-lg">
              <h4 className="text-xs font-bold text-gold-300 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-gold-400" />
                Why Shubhai Chowk &amp; Vaishali Families Choose Rupesh Vastralaya
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-200">
                {STORE_INFO.keyHighlights.map((highlight, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{highlight}</span>
                  </div>
                ))}
              </div>
            </div>

          </div>

          {/* Right Column: Interactive Location Map Preview */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="h-full min-h-[340px] rounded-2xl bg-slate-100 border border-slate-200 shadow-inner overflow-hidden relative flex flex-col justify-between p-6">
              
              {/* Map Illustration Grid */}
              <div className="absolute inset-0 opacity-20 pointer-events-none" style={{
                backgroundImage: 'radial-gradient(#2874f0 1px, transparent 1px)',
                backgroundSize: '20px 20px'
              }}></div>

              <div className="relative z-10">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-white text-slate-800 shadow-sm border border-slate-200 mb-3">
                  <Navigation className="w-3.5 h-3.5 text-brand-600" />
                  <span>Interactive Location Pin</span>
                </div>
                <h4 className="text-base font-bold text-slate-900">Shubhai Chowk, Mahua Road</h4>
                <p className="text-xs text-slate-500">Major crossroads connecting Hajipur town with Mahua &amp; Vaishali</p>
              </div>

              {/* Pin representation */}
              <div className="relative z-10 my-8 text-center">
                <div className="inline-block relative">
                  <div className="w-16 h-16 rounded-full bg-white p-0.5 shadow-2xl border-4 border-gold-400 animate-bounce mx-auto overflow-hidden">
                    <img
                      src="/logo.png"
                      alt="Rupesh Vastralaya Location Pin"
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  <div className="w-8 h-2 bg-slate-400/40 rounded-full blur-xs mx-auto mt-1"></div>
                </div>
                <div className="mt-3 bg-white/95 backdrop-blur-sm px-4 py-2 rounded-xl shadow-md border border-slate-200 inline-block text-xs font-bold text-slate-800">
                  📍 Rupesh Vastralaya &amp; Shopping Mall &bull; Shubhai Chowk (844102)
                </div>
              </div>

              <div className="relative z-10 bg-white p-3.5 rounded-xl border border-slate-200 flex items-center justify-between shadow-sm">
                <div className="text-xs">
                  <span className="font-bold text-slate-800 block">Need driving directions?</span>
                  <span className="text-slate-500 text-[11px]">Shubhai Chowk, Mahua Road (PIN: 844102)</span>
                </div>
                <a
                  href="tel:+916206875074"
                  className="px-3 py-1.5 bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold rounded-lg shadow transition-colors flex items-center gap-1"
                >
                  <Phone className="w-3 h-3" />
                  Call Store
                </a>
              </div>

            </div>
          </div>

        </div>

      </div>
    </section>
  );
};
