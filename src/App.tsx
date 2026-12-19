import React from 'react';
import { useShop } from './context/ShopContext';
import { Header } from './components/common/Header';
import { Footer } from './components/common/Footer';
import { NotificationToast } from './components/common/NotificationToast';
import { MerchantArrivals } from './components/storefront/MerchantArrivals';
import { HeroBanner } from './components/storefront/HeroBanner';
import { CategoryShowcase } from './components/storefront/CategoryShowcase';
import { DealsCarousel } from './components/storefront/DealsCarousel';
import { ProductListing } from './components/storefront/ProductListing';
import { StoreInfoSection } from './components/storefront/StoreInfoSection';
import { ProductDetailModal } from './components/storefront/ProductDetailModal';
import { CartDrawer } from './components/storefront/CartDrawer';
import { CheckoutModal } from './components/storefront/CheckoutModal';
import { CustomerAccountModal } from './components/storefront/CustomerAccountModal';
import { RetailInvoiceModal } from './components/common/RetailInvoiceModal';
import { TwoPortalLoginGate } from './components/common/TwoPortalLoginGate';
import { AuthCallback } from './components/common/AuthCallback';
import { ShopkeeperDashboard } from './components/dashboard/ShopkeeperDashboard';
import { ShopkeeperProfileSettingsModal } from './components/dashboard/ShopkeeperProfileSettingsModal';
import { BusinessPackages } from './components/packages/BusinessPackages';
import { ShieldCheck, Lock, ArrowRight } from 'lucide-react';

export const App: React.FC = () => {
  const { currentView, setCurrentView, authRole, setIsLoginModalOpen } = useShop();

  if (window.location.pathname === '/auth/callback') return <AuthCallback />;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 selection:bg-brand-500 selection:text-white">
      {/* Sticky Header with Flipkart-inspired Navigation */}
      <Header />

      {/* Main View Router */}
      <main className="flex-1">
        {currentView === 'storefront' && (
          <>
            <HeroBanner />
            <MerchantArrivals />
            <CategoryShowcase />
            <DealsCarousel />
            <ProductListing />
            <StoreInfoSection />
          </>
        )}

        {currentView === 'shop' && (
          <ProductListing />
        )}

        {currentView === 'dashboard' && (
          authRole === 'admin' ? (
            <ShopkeeperDashboard />
          ) : (
            /* Strict Security Gate for Dashboard */
            <div className="max-w-xl mx-auto px-4 py-16 text-center animate-in fade-in">
              <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4 border border-amber-200 shadow-sm">
                <Lock className="w-8 h-8 text-amber-600" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mb-2">
                Merchant Admin Portal Restricted
              </h2>
              <p className="text-sm text-slate-600 mb-6">
                This dashboard is strictly reserved for the store owner of <strong className="text-slate-800">Rupesh Vastralaya &amp; Shopping Mall</strong>. Please authenticate with your registered merchant credentials.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  onClick={() => window.location.assign('/merchant/')}
                  className="w-full sm:w-auto px-6 py-3 bg-brand-900 hover:bg-slate-900 text-gold-300 font-bold rounded-xl shadow-md text-sm flex items-center justify-center gap-2 transition-transform active:scale-95"
                >
                  <ShieldCheck className="w-4 h-4 text-gold-400" />
                  <span>Sign In as Store Admin</span>
                </button>
                <button
                  onClick={() => setCurrentView('storefront')}
                  className="w-full sm:w-auto px-6 py-3 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-xl border border-slate-200 text-sm"
                >
                  Back to Customer Storefront
                </button>
              </div>
            </div>
          )
        )}

        {currentView === 'packages' && (
          authRole === 'admin' ? (
            <BusinessPackages />
          ) : (
            <div className="max-w-xl mx-auto px-4 py-16 text-center animate-in fade-in">
              <div className="w-16 h-16 rounded-3xl bg-purple-100 text-purple-700 flex items-center justify-center mx-auto mb-4 border border-purple-200 shadow-sm">
                <Lock className="w-8 h-8 text-purple-600" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mb-2">
                Merchant Proposal Restricted
              </h2>
              <p className="text-sm text-slate-600 mb-6">
                This business packages section is for store administration and client demo review only.
              </p>
              <button
                onClick={() => setCurrentView('storefront')}
                className="px-6 py-3 bg-brand-900 text-white font-bold rounded-xl text-sm hover:bg-slate-900 transition-colors"
              >
                Return to Customer Storefront
              </button>
            </div>
          )
        )}
      </main>

      {/* Persistent Global Modals and Drawers */}
      <ProductDetailModal />
      <CartDrawer />
      <CheckoutModal />
      <CustomerAccountModal />
      <RetailInvoiceModal />
      <TwoPortalLoginGate />
      <ShopkeeperProfileSettingsModal />
      <NotificationToast />

      {/* Rich Footer with Hajipur Store Info & Value Badges */}
      <Footer />
    </div>
  );
};

export default App;
