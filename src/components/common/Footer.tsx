import React from 'react';
import { 
  MapPin, 
  Phone, 
  Clock, 
  ShieldCheck, 
  Truck, 
  RefreshCw, 
  Award, 
  Sparkles,
  LayoutDashboard,
  Layers,
  ShoppingBag,
  User,
  Settings
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { STORE_INFO } from '../../data/mockData';

export const Footer: React.FC = () => {
  const { 
    setCurrentView, 
    setSelectedCategory, 
    storeSettings, 
    authRole, 
    setIsAccountOpen, 
    setIsAdminSettingsModalOpen 
  } = useShop();

  return (
    <footer className="bg-slate-900 text-slate-300 pt-12 pb-8 border-t-4 border-gold-500">
      {/* 1. Value Badges Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 bg-slate-800/70 p-6 rounded-2xl border border-slate-700/80 shadow-lg">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-brand-500/10 border border-brand-500/20 text-brand-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-gold-400" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">100% Genuine Fabrics</h4>
              <p className="text-xs text-slate-400">Authentic silk, cotton &amp; zari</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-brand-500/10 border border-brand-500/20 text-brand-400 flex items-center justify-center shrink-0">
              <Truck className="w-6 h-6 text-gold-400" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Fast Hajipur Delivery</h4>
              <p className="text-xs text-slate-400">Doorstep delivery across Vaishali</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-brand-500/10 border border-brand-500/20 text-brand-400 flex items-center justify-center shrink-0">
              <RefreshCw className="w-6 h-6 text-gold-400" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Easy Store Exchange</h4>
              <p className="text-xs text-slate-400">Exchange at our Hajipur mall</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-brand-500/10 border border-brand-500/20 text-brand-400 flex items-center justify-center shrink-0">
              <Award className="w-6 h-6 text-gold-400" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Trusted Since 2011</h4>
              <p className="text-xs text-slate-400">Serving thousands of families</p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main Footer Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-12">
        {/* Col 1: Store Bio */}
        <div>
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-11 h-11 rounded-full bg-white p-0.5 ring-2 ring-gold-400/90 overflow-hidden shrink-0 shadow-md flex items-center justify-center">
              <img
                src="/logo.png"
                alt="Rupesh Vastralaya & Shopping Mall Logo"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            <div>
              <span className="text-lg font-bold text-white block leading-tight">Rupesh Vastralaya</span>
              <span className="text-[11px] text-gold-300 font-semibold">&amp; Shopping Mall ★ Shubhai Chowk</span>
            </div>
          </div>
          <p className="text-xs text-slate-400 mb-4 leading-relaxed">
            {STORE_INFO.tagline}. We take pride in delivering the finest bridal sarees, groom sherwanis, festive lehengas, and children's ethnic garments at unbeatable retail and wholesale rates.
          </p>
          <div className="space-y-1.5 text-xs text-slate-400">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-gold-400 shrink-0 mt-0.5" />
              <span>{storeSettings.address}, {storeSettings.city}, {storeSettings.state} - {storeSettings.pincode}</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-gold-400 shrink-0" />
              <span>Call &amp; WhatsApp: +91 {storeSettings.mobile}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-gold-400 shrink-0" />
              <span>{STORE_INFO.workingHours}</span>
            </div>
          </div>
        </div>

        {/* Col 2: Categories */}
        <div>
          <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-4 border-b border-slate-800 pb-2 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-gold-400" />
            Popular Collections
          </h4>
          <ul className="space-y-2 text-xs text-slate-400">
            <li>
              <button 
                onClick={() => { setSelectedCategory('Ladies Wear'); setCurrentView('storefront'); }}
                className="hover:text-gold-400 transition-colors"
              >
                Banarasi &amp; Kanjivaram Sarees
              </button>
            </li>
            <li>
              <button 
                onClick={() => { setSelectedCategory('Ladies Wear'); setCurrentView('storefront'); }}
                className="hover:text-gold-400 transition-colors"
              >
                Bridal &amp; Party Wear Lehengas
              </button>
            </li>
            <li>
              <button 
                onClick={() => { setSelectedCategory('Ladies Wear'); setCurrentView('storefront'); }}
                className="hover:text-gold-400 transition-colors"
              >
                Chanderi Suits &amp; Designer Kurtis
              </button>
            </li>
            <li>
              <button 
                onClick={() => { setSelectedCategory('Gents Wear'); setCurrentView('storefront'); }}
                className="hover:text-gold-400 transition-colors"
              >
                Groom Sherwanis &amp; Indo-Western
              </button>
            </li>
            <li>
              <button 
                onClick={() => { setSelectedCategory('Gents Wear'); setCurrentView('storefront'); }}
                className="hover:text-gold-400 transition-colors"
              >
                Silk Kurta Pajama &amp; Nehru Jackets
              </button>
            </li>
            <li>
              <button 
                onClick={() => { setSelectedCategory('Kids Wear'); setCurrentView('storefront'); }}
                className="hover:text-gold-400 transition-colors"
              >
                Kids Festive Dhoti Kurta &amp; Frocks
              </button>
            </li>
          </ul>
        </div>

        {/* Col 3: Quick Navigation */}
        <div>
          <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-4 border-b border-slate-800 pb-2">
            Store Navigation
          </h4>
          <ul className="space-y-2 text-xs text-slate-400">
            <li>
              <button 
                onClick={() => setCurrentView('storefront')}
                className="hover:text-gold-400 transition-colors flex items-center gap-1.5 text-white"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-brand-400" />
                Customer Storefront
              </button>
            </li>
            <li>
              <button 
                onClick={() => setCurrentView('shop')}
                className="hover:text-gold-400 transition-colors"
              >
                All Products &amp; Filter Search
              </button>
            </li>
            <li>
              <button 
                onClick={() => setIsAccountOpen(true)}
                className="hover:text-gold-400 transition-colors flex items-center gap-1.5"
              >
                <User className="w-3.5 h-3.5 text-gold-400" />
                My Account &amp; Order Tracking
              </button>
            </li>
            {authRole === 'admin' && (
              <>
                <li className="pt-2 border-t border-slate-800">
                  <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block mb-1">
                    Admin Access
                  </span>
                  <button 
                    onClick={() => setCurrentView('dashboard')}
                    className="hover:text-gold-400 transition-colors flex items-center gap-1.5 text-amber-300 font-semibold"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-amber-400" />
                    Shopkeeper Admin Dashboard
                  </button>
                </li>
                <li>
                  <button 
                    onClick={() => setIsAdminSettingsModalOpen(true)}
                    className="hover:text-gold-400 transition-colors flex items-center gap-1.5 text-slate-300"
                  >
                    <Settings className="w-3.5 h-3.5 text-gold-400" />
                    Shopkeeper Profile &amp; Settings
                  </button>
                </li>
                <li>
                  <button 
                    onClick={() => setCurrentView('packages')}
                    className="hover:text-purple-300 transition-colors flex items-center gap-1.5 text-purple-300 font-semibold"
                  >
                    <Layers className="w-3.5 h-3.5 text-purple-400" />
                    3 Business Packages (WaaS Demo)
                  </button>
                </li>
              </>
            )}
            <li className="pt-1">
              <span className="text-slate-500">Visit Us: Shubhai Chowk ({storeSettings.pincode})</span>
            </li>
          </ul>
        </div>

        {/* Col 4: Store Visit & Trust Note */}
        <div>
          <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-4 border-b border-slate-800 pb-2">
            Visit Our Shubhai Chowk Mall
          </h4>
          <p className="text-xs text-slate-400 mb-3 leading-relaxed">
            Planning a wedding or festive family shopping? Visit our 3-floor grand showroom at Shubhai Chowk for live trial rooms and personalized consultation.
          </p>
          <div className="bg-slate-800 p-3 rounded-lg border border-slate-700 text-xs">
            <span className="text-gold-400 font-semibold block mb-1">📍 Landmark:</span>
            <p className="text-slate-300">Shubhai Chowk, Mahua Road, Hajipur, Bihar - 844102</p>
            <p className="text-slate-400 mt-1">Open 7 days a week: 9:30 AM to 9:00 PM</p>
          </div>
        </div>
      </div>

      {/* 3. Bottom Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3">
        <p>&copy; {new Date().getFullYear()} Rupesh Vastralaya &amp; Shopping Mall &bull; Shubhai Chowk (844102). All Rights Reserved.</p>
        <p className="flex items-center gap-1 text-slate-400">
          Crafted for Indian Retail Excellence with <span className="text-red-500">♥</span> in Bihar
        </p>
      </div>
    </footer>
  );
};
