import React, { useState } from 'react';
import { 
  Check, 
  X, 
  Sparkles, 
  ShieldCheck, 
  Layers, 
  Send,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';

interface PackageTier {
  id: string;
  name: string;
  tagline: string;
  badge?: string;
  isPopular?: boolean;
  description: string;
  highlights: string[];
  features: {
    [key: string]: boolean | string;
  };
  ctaText: string;
}

const PACKAGES: PackageTier[] = [
  {
    id: 'starter',
    name: 'STARTER – BEGINNER',
    tagline: 'Essential Online Storefront',
    description: 'Perfect for retail shops wanting an elegant digital presence and product catalogue to showcase their collection online.',
    highlights: [
      'Digital Garment Catalogue & Showcase',
      'Mobile-Optimized Responsive Experience',
      'Store Location, Maps & Contact Integration',
      'Direct Customer Inquiry & Call Actions'
    ],
    features: {
      'Online Storefront Design': true,
      'Product Catalogue': 'Up to 100 Garments',
      'Flipkart-Inspired Modern Theme': true,
      'Mobile & Tablet Responsive': true,
      'Store Location & Landmark Map': true,
      'Interactive Shopping Cart': false,
      'Customer Checkout & Order Generation': false,
      'Customer Accounts & Order Tracking': false,
      'Shopkeeper Admin Dashboard': false,
      'Live Inventory & Stock Manager': false,
      'Order Status & Fulfillment Queue': false,
      'Coupons & Festival Discount Codes': false,
      'VIP Loyalty Rewards': false,
      'GST Invoice Generator': false,
      'Advanced Sales Analytics & AI Insights': false,
    },
    ctaText: 'Select Starter Package'
  },
  {
    id: 'business',
    name: 'BUSINESS – PRO',
    tagline: 'Complete E-Commerce & Management System',
    badge: 'MOST RECOMMENDED FOR RUPESH VASTRALAYA',
    isPopular: true,
    description: 'Comprehensive solution designed specifically for thriving Indian retail garment shops like Rupesh Vastralaya wanting full order processing and merchant controls.',
    highlights: [
      'Interactive Shopping Cart & Express Checkout',
      'Customer Profile, Saved Addresses & Wishlist',
      'Shopkeeper Dashboard with Stock Tracking',
      'Live Order Processing (Pending, Shipped, Delivered)'
    ],
    features: {
      'Online Storefront Design': true,
      'Product Catalogue': 'Unlimited Garments',
      'Flipkart-Inspired Modern Theme': true,
      'Mobile & Tablet Responsive': true,
      'Store Location & Landmark Map': true,
      'Interactive Shopping Cart': true,
      'Customer Checkout & Order Generation': true,
      'Customer Accounts & Order Tracking': true,
      'Shopkeeper Admin Dashboard': true,
      'Live Inventory & Stock Manager': true,
      'Order Status & Fulfillment Queue': true,
      'Coupons & Festival Discount Codes': true,
      'VIP Loyalty Rewards': false,
      'GST Invoice Generator': false,
      'Advanced Sales Analytics & AI Insights': false,
    },
    ctaText: 'Choose Business Pro (Recommended)'
  },
  {
    id: 'enterprise',
    name: 'ENTERPRISE – ADVANCE',
    tagline: 'High-Scale Retail & AI Innovations',
    badge: 'ENTERPRISE GRADE',
    description: 'All Pro capabilities expanded with GST compliance, loyalty point systems, deep financial reporting, multi-branch support, and upcoming AI fashion recommendations.',
    highlights: [
      'All Business Pro Features Included',
      'Automated GST Billing & Tax Invoices',
      'Customer Loyalty Points & Festival Club',
      'Executive Analytics & Future AI Integrations'
    ],
    features: {
      'Online Storefront Design': true,
      'Product Catalogue': 'Unlimited + Multi-Branch',
      'Flipkart-Inspired Modern Theme': true,
      'Mobile & Tablet Responsive': true,
      'Store Location & Landmark Map': true,
      'Interactive Shopping Cart': true,
      'Customer Checkout & Order Generation': true,
      'Customer Accounts & Order Tracking': true,
      'Shopkeeper Admin Dashboard': true,
      'Live Inventory & Stock Manager': true,
      'Order Status & Fulfillment Queue': true,
      'Coupons & Festival Discount Codes': true,
      'VIP Loyalty Rewards': true,
      'GST Invoice Generator': true,
      'Advanced Sales Analytics & AI Insights': true,
    },
    ctaText: 'Inquire for Enterprise'
  }
];

const COMPARISON_ROWS = [
  'Online Storefront Design',
  'Product Catalogue',
  'Flipkart-Inspired Modern Theme',
  'Mobile & Tablet Responsive',
  'Store Location & Landmark Map',
  'Interactive Shopping Cart',
  'Customer Checkout & Order Generation',
  'Customer Accounts & Order Tracking',
  'Shopkeeper Admin Dashboard',
  'Live Inventory & Stock Manager',
  'Order Status & Fulfillment Queue',
  'Coupons & Festival Discount Codes',
  'VIP Loyalty Rewards',
  'GST Invoice Generator',
  'Advanced Sales Analytics & AI Insights',
];

export const BusinessPackages: React.FC = () => {
  const { showToast } = useShop();
  const [inquirySent, setInquirySent] = useState(false);

  const [inquiryForm, setInquiryForm] = useState({
    name: 'Rupesh Kumar',
    businessName: 'Rupesh Vastralaya & Shopping Mall',
    phone: '6206875074',
    preferredPackage: 'BUSINESS – PRO',
    notes: 'We want to launch online shopping with order management for our showroom at Shubhai Chowk, Hajipur.',
  });

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setInquirySent(true);
    showToast(`Inquiry for ${inquiryForm.preferredPackage} submitted successfully!`, 'success');
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        
        {/* Page Hero Header */}
        <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-900 border border-purple-200 mb-3 shadow-xs">
            <Layers className="w-3.5 h-3.5 text-purple-600" />
            <span>Digital Transformation Packages</span>
          </div>
          
          <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight mb-4">
            Custom E-Commerce Packages Tailored for{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-600 via-indigo-600 to-purple-600">
              Rupesh Vastralaya &amp; Shopping Mall
            </span>
          </h1>

          <p className="text-xs sm:text-base text-slate-600 leading-relaxed">
            Select the digital solution that matches your business vision. From an essential digital showroom catalogue to an end-to-end e-commerce store with merchant stock controls.
          </p>

          <div className="mt-4 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Tailor-made for Indian Retail Stores &bull; Transparent Consultation</span>
          </div>
        </div>

        {/* 3 Packages Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-16 items-stretch">
          {PACKAGES.map((pkg) => (
            <div
              key={pkg.id}
              className={`relative rounded-3xl p-6 sm:p-8 flex flex-col justify-between transition-all duration-300 ${
                pkg.isPopular
                  ? 'bg-white border-2 border-brand-500 shadow-xl ring-4 ring-brand-500/10 scale-100 lg:-translate-y-2'
                  : 'bg-white border border-slate-200 shadow-md hover:shadow-lg'
              }`}
            >
              {/* Recommended Badge */}
              {pkg.badge && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-gradient-to-r from-brand-600 to-indigo-600 text-white font-extrabold text-[10px] tracking-wider uppercase px-4 py-1 rounded-full shadow-md">
                  {pkg.badge}
                </div>
              )}

              <div>
                {/* Header */}
                <div className="mb-4">
                  <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight mb-1">
                    {pkg.name}
                  </h3>
                  <p className="text-xs font-bold text-brand-600 uppercase tracking-wide">
                    {pkg.tagline}
                  </p>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed mb-6">
                  {pkg.description}
                </p>

                {/* Key Highlights */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2 mb-6 text-xs">
                  <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px] block mb-1">
                    Core Capabilities:
                  </span>
                  {pkg.highlights.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Button */}
              <div className="pt-4 border-t border-slate-100">
                <button
                  onClick={() => {
                    setInquiryForm((prev) => ({ ...prev, preferredPackage: pkg.name }));
                    const el = document.getElementById('consultation-inquiry-section');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`w-full py-3 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md active:scale-95 ${
                    pkg.isPopular
                      ? 'bg-brand-500 hover:bg-brand-600 text-white shadow-brand-500/20'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  <span>{pkg.ctaText}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

            </div>
          ))}
        </div>

        {/* Detailed Feature Comparison Matrix Table */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-md p-6 sm:p-8 mb-16 overflow-hidden">
          <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mb-1">
              Detailed Feature Comparison Matrix
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Side-by-side technical breakdown across all three business development tiers
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-700">
                  <th className="py-3 px-4 font-bold text-slate-900 text-sm">Feature / Capability</th>
                  <th className="py-3 px-4 font-bold text-center text-slate-700">Starter – Beginner</th>
                  <th className="py-3 px-4 font-black text-center text-brand-600 bg-brand-50/70 rounded-t-xl">
                    Business – Pro
                  </th>
                  <th className="py-3 px-4 font-bold text-center text-purple-700">Enterprise – Advance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPARISON_ROWS.map((rowName, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 font-medium text-slate-800">{rowName}</td>
                    
                    {/* Starter */}
                    <td className="py-3 px-4 text-center">
                      {typeof PACKAGES[0].features[rowName] === 'boolean' ? (
                        PACKAGES[0].features[rowName] ? (
                          <Check className="w-4 h-4 text-emerald-600 mx-auto" />
                        ) : (
                          <X className="w-4 h-4 text-slate-300 mx-auto" />
                        )
                      ) : (
                        <span className="font-semibold text-slate-700">{PACKAGES[0].features[rowName]}</span>
                      )}
                    </td>

                    {/* Business Pro */}
                    <td className="py-3 px-4 text-center bg-brand-50/40">
                      {typeof PACKAGES[1].features[rowName] === 'boolean' ? (
                        PACKAGES[1].features[rowName] ? (
                          <Check className="w-4 h-4 text-emerald-600 mx-auto stroke-[2.5]" />
                        ) : (
                          <X className="w-4 h-4 text-slate-300 mx-auto" />
                        )
                      ) : (
                        <span className="font-black text-brand-700">{PACKAGES[1].features[rowName]}</span>
                      )}
                    </td>

                    {/* Enterprise */}
                    <td className="py-3 px-4 text-center">
                      {typeof PACKAGES[2].features[rowName] === 'boolean' ? (
                        PACKAGES[2].features[rowName] ? (
                          <Check className="w-4 h-4 text-purple-600 mx-auto" />
                        ) : (
                          <X className="w-4 h-4 text-slate-300 mx-auto" />
                        )
                      ) : (
                        <span className="font-bold text-purple-700">{PACKAGES[2].features[rowName]}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Free Consultation & Proposal Form Section */}
        <div id="consultation-inquiry-section" className="bg-gradient-to-br from-slate-900 via-brand-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-10 shadow-2xl border border-slate-800">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            
            <div className="lg:col-span-6 space-y-4">
              <span className="px-3 py-1 rounded-full bg-gold-400/20 text-gold-300 font-bold text-xs border border-gold-400/30 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-gold-400" />
                Schedule a Private Walkthrough
              </span>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                Ready to take Rupesh Vastralaya to the next digital tier?
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Connect with our senior technical architect for a customized demonstration and deployment roadmap crafted specifically for your Hajipur garment showroom.
              </p>
              
              <div className="pt-2 space-y-2 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Personalized consultation with 15+ years UI/UX &amp; React engineering experts</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>On-site staff training for Hajipur shop assistants</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>No payment gateway commissions required to get started</span>
                </div>
              </div>
            </div>

            {/* Inquiry Form Card */}
            <div className="lg:col-span-6 bg-white text-slate-900 p-6 sm:p-8 rounded-2xl shadow-xl">
              {inquirySent ? (
                <div className="text-center py-8 space-y-3">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">Inquiry Received!</h3>
                  <p className="text-xs text-slate-600 max-w-sm mx-auto">
                    Thank you. We will contact Rupesh Vastralaya &amp; Shopping Mall at +91 {inquiryForm.phone} with the detailed proposal for <strong>{inquiryForm.preferredPackage}</strong>.
                  </p>
                  <button
                    onClick={() => setInquirySent(false)}
                    className="text-xs text-brand-600 font-bold underline"
                  >
                    Submit another question
                  </button>
                </div>
              ) : (
                <form onSubmit={handleInquirySubmit} className="space-y-3.5 text-xs">
                  <h3 className="text-base font-bold text-slate-900 mb-2">Request Custom Proposal</h3>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Your Name</label>
                    <input
                      type="text"
                      required
                      value={inquiryForm.name}
                      onChange={(e) => setInquiryForm({ ...inquiryForm, name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Business Name</label>
                      <input
                        type="text"
                        required
                        value={inquiryForm.businessName}
                        onChange={(e) => setInquiryForm({ ...inquiryForm, businessName: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Mobile / WhatsApp</label>
                      <input
                        type="tel"
                        required
                        value={inquiryForm.phone}
                        onChange={(e) => setInquiryForm({ ...inquiryForm, phone: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Preferred Package</label>
                    <select
                      value={inquiryForm.preferredPackage}
                      onChange={(e) => setInquiryForm({ ...inquiryForm, preferredPackage: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none font-semibold text-slate-800"
                    >
                      <option value="STARTER – BEGINNER">STARTER – BEGINNER (Catalogue Storefront)</option>
                      <option value="BUSINESS – PRO">BUSINESS – PRO (Full E-Commerce &amp; Inventory)</option>
                      <option value="ENTERPRISE – ADVANCE">ENTERPRISE – ADVANCE (GST, AI &amp; Analytics)</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Special Requirements / Notes</label>
                    <textarea
                      rows={2}
                      value={inquiryForm.notes}
                      onChange={(e) => setInquiryForm({ ...inquiryForm, notes: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 px-4 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl shadow-md transition-transform active:scale-95 flex items-center justify-center gap-2 text-xs sm:text-sm"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send Proposal Request</span>
                  </button>
                </form>
              )}
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};
