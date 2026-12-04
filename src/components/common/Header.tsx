import React, { useState } from 'react';
import { 
  ShoppingBag, 
  Search, 
  ShoppingCart, 
  Heart, 
  User, 
  MapPin, 
  Phone, 
  LayoutDashboard, 
  Sparkles, 
  Menu, 
  X,
  Layers,
  LogIn,
  LogOut,
  ShieldCheck,
  ChevronDown,
  Settings,
  Crown,
  Eye,
  Package
} from 'lucide-react';
import { useShop, CategoryNavFilter, MainView } from '../../context/ShopContext';

export const Header: React.FC = () => {
  const {
    authRole,
    currentCustomer,
    adminMobile,
    logout,
    setIsLoginModalOpen,
    storeSettings,
    setIsAdminSettingsModalOpen,
    currentView,
    setCurrentView,
    setSelectedCategory,
    activeNavFilter,
    applyCategoryFilter,
    searchQuery,
    setSearchQuery,
    cartItemCount,
    cartTotal,
    setIsCartOpen,
    setIsAccountOpen,
    wishlist,
    products,
    setSelectedProduct,
  } = useShop();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false);

  // Quick search predictions
  const filteredProducts = searchQuery.trim()
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.subcategory.toLowerCase().includes(searchQuery.toLowerCase())
      ).slice(0, 5)
    : [];

  const handleCategoryClick = (filter: CategoryNavFilter, targetView: MainView = 'shop') => {
    applyCategoryFilter(filter, targetView);
    setMobileMenuOpen(false);
  };

  const isStorefrontView = currentView === 'storefront' || currentView === 'shop';

  const categoryNavItems: {
    label: string;
    filter: CategoryNavFilter;
    targetView: MainView;
    isPill?: boolean;
    pillActiveClass?: string;
    pillInactiveClass?: string;
    borderActiveClass?: string;
    borderHoverClass?: string;
  }[] = [
    {
      label: 'All Garments',
      filter: 'All',
      targetView: 'storefront',
    },
    {
      label: 'Ladies Wear',
      filter: 'Ladies Wear',
      targetView: 'shop',
    },
    {
      label: 'Sarees & Lehengas',
      filter: 'Sarees & Lehengas',
      targetView: 'shop',
      isPill: true,
      pillActiveClass: 'bg-rose-600 text-white shadow-sm ring-1 ring-rose-600',
      pillInactiveClass: 'bg-rose-100 text-rose-700 hover:bg-rose-200',
      borderActiveClass: 'border-rose-600',
      borderHoverClass: 'hover:border-rose-300',
    },
    {
      label: 'Gents Wear',
      filter: 'Gents Wear',
      targetView: 'shop',
    },
    {
      label: 'Sherwanis & Suits',
      filter: 'Sherwanis & Suits',
      targetView: 'shop',
      isPill: true,
      pillActiveClass: 'bg-brand-600 text-white shadow-sm ring-1 ring-brand-600',
      pillInactiveClass: 'bg-blue-100 text-blue-700 hover:bg-blue-200',
      borderActiveClass: 'border-brand-600',
      borderHoverClass: 'hover:border-brand-300',
    },
    {
      label: 'Kids Wear',
      filter: 'Kids Wear',
      targetView: 'shop',
    },
    {
      label: 'Festive Boys & Girls',
      filter: 'Festive Boys & Girls',
      targetView: 'shop',
      isPill: true,
      pillActiveClass: 'bg-amber-600 text-white shadow-sm ring-1 ring-amber-600',
      pillInactiveClass: 'bg-amber-100 text-amber-800 hover:bg-amber-200',
      borderActiveClass: 'border-amber-600',
      borderHoverClass: 'hover:border-amber-300',
    },
  ];

  const isNavItemActive = (item: (typeof categoryNavItems)[number]) => {
    if (!isStorefrontView) return false;
    if (item.label === 'All Garments') {
      return currentView === 'storefront' && activeNavFilter === 'All';
    }
    return activeNavFilter === item.filter;
  };

  return (
    <header className="sticky top-0 z-40 bg-white shadow-md">
      {/* 1. Top Bar: Store Location, Contact & Experience Mode Switcher */}
      <div className="bg-brand-900 text-slate-100 text-xs px-3 sm:px-6 py-1.5 border-b border-brand-800">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-1.5">
          <div className="flex items-center gap-4 flex-wrap justify-center md:justify-start">
            <span className="flex items-center gap-1 text-gold-400 font-medium">
              <MapPin className="w-3.5 h-3.5 text-gold-400 shrink-0" />
              <span>{storeSettings.address}, {storeSettings.city}, {storeSettings.state} ({storeSettings.pincode})</span>
            </span>
            <span className="hidden sm:inline-block text-slate-400">|</span>
            <span className="hidden sm:flex items-center gap-1 text-slate-300">
              <Phone className="w-3 h-3 text-gold-400" />
              <span>Helpline &amp; WhatsApp: +91 {storeSettings.mobile}</span>
            </span>
          </div>

          {/* Quick Experience View Switcher Pills */}
          <div className="flex items-center gap-1.5 bg-slate-800/80 p-0.5 rounded-full border border-slate-700">
            <button
              onClick={() => setCurrentView('storefront')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all flex items-center gap-1 ${
                currentView === 'storefront' || currentView === 'shop'
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3 h-3" />
              <span>Storefront</span>
            </button>

            {/* Strict Portal Separation: Shopkeeper Dashboard is completely hidden when logged in as Customer */}
            {authRole !== 'customer' && (
              <button
                onClick={() => {
                  if (authRole === 'admin') {
                    setCurrentView('dashboard');
                  } else {
                    setIsLoginModalOpen(true, 'admin');
                  }
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all flex items-center gap-1 ${
                  currentView === 'dashboard'
                    ? 'bg-amber-600 text-white shadow-sm font-semibold'
                    : 'text-amber-300 hover:text-amber-100'
                }`}
              >
                <LayoutDashboard className="w-3 h-3" />
                <span>Shopkeeper Dashboard</span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              </button>
            )}

            {/* 3 Business Packages is only visible inside Admin Portal, strictly hidden from Customers */}
            {authRole === 'admin' && (
              <button
                onClick={() => setCurrentView('packages')}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all flex items-center gap-1 ${
                  currentView === 'packages'
                    ? 'bg-purple-600 text-white shadow-sm font-semibold'
                    : 'text-purple-300 hover:text-purple-100'
                }`}
              >
                <Crown className="w-3 h-3 text-gold-400" />
                <span>WaaS Packages (Agency)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Main Flipkart-Style Brand Blue Header */}
      <div className="bg-brand-500 text-white px-3 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 lg:gap-8">
          
          {/* Logo & Branding */}
          <div 
            onClick={() => { setCurrentView('storefront'); setSelectedCategory('All'); }}
            className="flex items-center gap-2.5 cursor-pointer group shrink-0"
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white p-0.5 shadow-md ring-2 ring-gold-400/90 overflow-hidden shrink-0 transform group-hover:scale-105 transition-transform flex items-center justify-center">
              <img
                src="/logo.png"
                alt="Rupesh Vastralaya & Shopping Mall Logo"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            <div>
              <div className="flex items-center gap-1">
                <span className="text-base sm:text-xl font-bold tracking-tight text-white flex items-center gap-1">
                  Rupesh Vastralaya
                  <Sparkles className="w-3.5 h-3.5 text-gold-300 fill-gold-400 inline" />
                </span>
              </div>
              <p className="text-[10px] sm:text-xs text-brand-100 font-medium tracking-wide flex items-center gap-1">
                <span>&amp; Shopping Mall</span>
                <span className="text-gold-300 font-semibold">★ Shubhai Chowk</span>
              </p>
            </div>
          </div>

          {/* Flipkart-Style Global Search Bar */}
          <div className="relative flex-1 max-w-2xl hidden md:block">
            <div className="relative flex items-center">
              <input
                type="text"
                placeholder="Search for Banarasi sarees, bridal lehengas, sherwanis, kurtas, kids wear..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchDropdown(true);
                }}
                onFocus={() => setShowSearchDropdown(true)}
                className="w-full pl-11 pr-24 py-2.5 rounded-lg bg-white text-slate-800 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-400 shadow-inner"
              />
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-brand-500" />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-14 text-slate-400 hover:text-slate-600 text-xs px-1"
                >
                  Clear
                </button>
              )}
              <button 
                onClick={() => {
                  setCurrentView('shop');
                  setShowSearchDropdown(false);
                }}
                className="absolute right-1 top-1 bottom-1 px-3 bg-brand-700 hover:bg-brand-800 text-white rounded text-xs font-semibold flex items-center transition-colors"
              >
                Search
              </button>
            </div>

            {/* Instant Search Autocomplete Dropdown */}
            {showSearchDropdown && searchQuery.trim() && (
              <div 
                className="absolute left-0 right-0 top-full mt-1 bg-white text-slate-800 rounded-lg shadow-xl border border-slate-200 overflow-hidden z-50 divide-y divide-slate-100"
                onMouseLeave={() => setShowSearchDropdown(false)}
              >
                {filteredProducts.length > 0 ? (
                  <>
                    <div className="px-3 py-1.5 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Matching Products ({filteredProducts.length})
                    </div>
                    {filteredProducts.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => {
                          setSelectedProduct(p);
                          setShowSearchDropdown(false);
                        }}
                        className="px-3 py-2 flex items-center gap-3 hover:bg-brand-50 cursor-pointer transition-colors"
                      >
                        <img src={p.images[0]} alt={p.name} className="w-9 h-11 object-cover rounded shadow-sm" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-slate-800 truncate">{p.name}</p>
                          <p className="text-[11px] text-slate-500">{p.category} &bull; {p.subcategory}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-bold text-brand-600">₹{p.price.toLocaleString('en-IN')}</p>
                          <span className="text-[10px] text-emerald-600 font-semibold">{p.discountPercent}% off</span>
                        </div>
                      </div>
                    ))}
                    <div 
                      onClick={() => {
                        setCurrentView('shop');
                        setShowSearchDropdown(false);
                      }}
                      className="p-2 text-center text-xs font-semibold text-brand-600 hover:bg-brand-50 cursor-pointer bg-slate-50"
                    >
                      View all results for "{searchQuery}" &rarr;
                    </div>
                  </>
                ) : (
                  <div className="p-4 text-center text-xs text-slate-500">
                    No garments matching "{searchQuery}". Try searching "Saree", "Sherwani", or "Kids".
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons: Customer / Admin Profile, Track Orders, Wishlist, Cart */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {/* Strict Two-Portal Authentication Profile / Login Widget */}
            {currentCustomer || authRole === 'customer' ? (
              <div className="flex items-center gap-1 sm:gap-2">
                <button
                  onClick={() => setIsAccountOpen(true)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-brand-600/90 hover:bg-brand-600 text-white transition-colors text-xs font-semibold border border-brand-400/50 shadow-xs cursor-pointer"
                  title="My Customer Profile & Orders"
                >
                  <div className="w-6 h-6 rounded-full bg-gold-400 text-slate-950 font-black text-[10px] flex items-center justify-center shadow-xs">
                    {(currentCustomer?.name || 'C').slice(0, 1).toUpperCase()}
                  </div>
                  <span className="max-w-[100px] sm:max-w-[130px] truncate text-xs font-bold text-white">
                    {currentCustomer?.name || 'Customer'}
                  </span>
                  <span className="text-[10px] bg-brand-800 text-gold-300 px-1.5 py-0.5 rounded font-bold hidden md:inline">
                    My Orders
                  </span>
                </button>
                <button
                  onClick={logout}
                  className="px-2 py-1.5 rounded-lg bg-brand-800/80 hover:bg-rose-600 text-brand-100 hover:text-white transition-colors text-xs font-medium flex items-center gap-1 cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            ) : authRole === 'admin' ? (
              <div className="relative flex items-center gap-1.5 sm:gap-2">
                {/* Clickable Admin Logo & Profile Menu Trigger */}
                <button
                  type="button"
                  onClick={() => setIsAdminMenuOpen(!isAdminMenuOpen)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all font-bold text-xs shadow-md border border-amber-300 ring-2 ring-gold-400/80 active:scale-95 group cursor-pointer"
                  title="Shopkeeper Profile & Admin Settings Menu"
                >
                  <div className="w-6 h-6 rounded-full bg-white p-0.5 overflow-hidden shadow-xs shrink-0 flex items-center justify-center">
                    <img src="/logo.png" alt="Admin Logo" className="w-full h-full object-cover rounded-full" />
                  </div>
                  <div className="text-left hidden sm:block">
                    <span className="block text-[11px] font-black leading-tight text-slate-950">
                      Rupesh Vastralaya
                    </span>
                    <span className="block text-[10px] text-slate-900 font-semibold font-mono">
                      +91 {storeSettings.mobile}
                    </span>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-900 transition-transform ${isAdminMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {/* Dropdown Menu */}
                {isAdminMenuOpen && (
                  <div 
                    className="absolute right-0 top-full mt-2 w-64 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2"
                  >
                    <div className="p-3.5 bg-gradient-to-r from-brand-900 to-slate-900 text-white">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gold-400 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-gold-400" />
                        <span>Store Administrator</span>
                      </p>
                      <h4 className="font-bold text-sm text-white mt-0.5 truncate">{storeSettings.storeName}</h4>
                      <p className="text-[11px] text-brand-200 font-mono mt-0.5">GSTIN: {storeSettings.gstNumber}</p>
                    </div>

                    <div className="p-1.5 space-y-0.5 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAdminSettingsModalOpen(true);
                          setIsAdminMenuOpen(false);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl text-left hover:bg-brand-50 hover:text-brand-700 flex items-center gap-2.5 transition-colors cursor-pointer group"
                      >
                        <div className="w-7 h-7 rounded-lg bg-brand-100 group-hover:bg-brand-200 text-brand-700 flex items-center justify-center shrink-0">
                          <Settings className="w-4 h-4 text-brand-600" />
                        </div>
                        <div>
                          <span className="font-bold text-slate-900 group-hover:text-brand-700 block">Shopkeeper Profile &amp; Settings</span>
                          <span className="text-[10px] text-slate-500 font-normal block">Edit Mobile, GSTIN &amp; Credentials</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCurrentView('dashboard');
                          setIsAdminMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <LayoutDashboard className="w-4 h-4 text-amber-600" />
                        <span>Shopkeeper Dashboard</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCurrentView('packages');
                          setIsAdminMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl text-left hover:bg-purple-50 hover:text-purple-700 flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Crown className="w-4 h-4 text-purple-600" />
                        <span>3 Business Packages (WaaS)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCurrentView('storefront');
                          setIsAdminMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4 text-slate-500" />
                        <span>View Customer Storefront</span>
                      </button>

                      <div className="pt-1 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            logout();
                            setIsAdminMenuOpen(false);
                          }}
                          className="w-full px-3 py-2 rounded-xl text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer font-bold"
                        >
                          <LogOut className="w-4 h-4 text-rose-600" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2">
                {/* Track Orders button for returning or current shoppers */}
                <button
                  onClick={() => setIsAccountOpen(true)}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold border border-white/30 transition-all text-xs active:scale-95 cursor-pointer"
                  title="Track Your Order & Download Invoices"
                >
                  <Package className="w-3.5 h-3.5 text-gold-300" />
                  <span className="hidden sm:inline">My Orders</span>
                  <span className="sm:hidden">Orders</span>
                </button>

                {/* Portal / Sign In Button */}
                <button
                  onClick={() => setIsLoginModalOpen(true, 'customer')}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-brand-900/40 hover:bg-brand-900/70 text-white font-semibold border border-brand-400/40 transition-all text-xs active:scale-95 cursor-pointer"
                  title="Choose Customer or Admin Portal"
                >
                  <User className="w-3.5 h-3.5 text-gold-300" />
                  <span className="hidden sm:inline">Portals</span>
                  <span className="sm:hidden">Login</span>
                </button>
              </div>
            )}

            {/* Wishlist Button */}
            <button
              onClick={() => setIsAccountOpen(true)}
              className="relative p-2 rounded-lg hover:bg-brand-600 text-white transition-colors cursor-pointer"
              title="Saved Wishlist"
            >
              <Heart className="w-5 h-5 text-white" />
              {wishlist.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                  {wishlist.length}
                </span>
              )}
            </button>

            {/* Shopping Cart Button */}
            <button
              onClick={() => setIsCartOpen(true)}
              className="flex items-center gap-2 bg-gold-500 hover:bg-gold-600 text-slate-950 font-bold px-3.5 py-2 rounded-lg shadow-md transition-transform active:scale-95 text-xs sm:text-sm"
            >
              <div className="relative">
                <ShoppingCart className="w-5 h-5 text-slate-950" />
                {cartItemCount > 0 && (
                  <span className="absolute -top-2 -right-2 bg-rose-600 text-white text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center shadow">
                    {cartItemCount}
                  </span>
                )}
              </div>
              <span className="hidden sm:inline">Cart</span>
              {cartTotal > 0 && (
                <span className="hidden lg:inline bg-white/40 px-1.5 py-0.5 rounded text-xs font-black">
                  ₹{cartTotal.toLocaleString('en-IN')}
                </span>
              )}
            </button>

            {/* Mobile Hamburger Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-1.5 md:hidden text-white rounded hover:bg-brand-600"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="mt-2.5 md:hidden relative">
          <input
            type="text"
            placeholder="Search sarees, sherwanis, kurtis..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-md bg-white text-slate-800 text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-gold-400 shadow-inner"
          />
          <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-brand-500" />
        </div>
      </div>

      {/* 3. Category Navigation Bar (Flipkart Style Subnav) */}
      <nav className="bg-white border-b border-slate-200 px-3 sm:px-6 hidden md:block">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 text-xs lg:text-sm font-medium text-slate-700">
          <div className="flex items-center gap-1 lg:gap-1.5 overflow-x-auto">
            {categoryNavItems.map((item) => {
              const active = isNavItemActive(item);
              if (item.isPill) {
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleCategoryClick(item.filter, item.targetView)}
                    className={`py-2 px-1 border-b-2 transition-all flex items-center shrink-0 ${
                      active
                        ? `${item.borderActiveClass} bg-slate-50/80`
                        : `border-transparent ${item.borderHoverClass}`
                    }`}
                  >
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded font-semibold transition-all whitespace-nowrap ${
                        active ? item.pillActiveClass : item.pillInactiveClass
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleCategoryClick(item.filter, item.targetView)}
                  className={`py-2.5 px-2.5 border-b-2 transition-all flex items-center whitespace-nowrap shrink-0 font-semibold ${
                    active
                      ? 'border-brand-600 text-brand-700 font-bold bg-brand-50/50'
                      : 'border-transparent hover:text-brand-600 hover:border-brand-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => handleCategoryClick('All', 'shop')}
              className={`py-2.5 px-2.5 border-b-2 transition-all whitespace-nowrap shrink-0 font-semibold ${
                currentView === 'shop' && activeNavFilter === 'All'
                  ? 'border-brand-600 text-brand-700 font-bold bg-brand-50/50'
                  : 'border-transparent hover:text-brand-600 hover:border-brand-200'
              }`}
            >
              Full Catalogue &amp; Filters
            </button>
          </div>

          <div className="hidden xl:flex items-center gap-3 shrink-0">
            <span className="text-xs bg-gold-100 text-gold-800 font-semibold px-2.5 py-0.5 rounded-full border border-gold-300 flex items-center gap-1 whitespace-nowrap">
              ✨ Shubhai Chowk Wedding Season Dhamaka: Up to 55% OFF
            </span>
          </div>
        </div>
      </nav>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1.5">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider pb-1">Shop Categories</div>
          {categoryNavItems.map((item) => {
            const active = isNavItemActive(item);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleCategoryClick(item.filter, item.targetView)}
                className={`w-full text-left py-2 px-3 rounded text-sm flex justify-between items-center transition-colors ${
                  item.isPill ? 'pl-6' : ''
                } ${
                  active
                    ? 'bg-brand-50 text-brand-700 font-bold border-l-4 border-brand-600'
                    : 'hover:bg-slate-100 font-medium text-slate-700'
                }`}
              >
                <span>{item.label}</span>
                {item.isPill ? (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                      active ? item.pillActiveClass : item.pillInactiveClass
                    }`}
                  >
                    Collection
                  </span>
                ) : (
                  <span className="text-xs text-brand-600 font-semibold">&rarr;</span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleCategoryClick('All', 'shop')}
            className={`w-full text-left py-2 px-3 rounded text-sm flex justify-between items-center transition-colors ${
              currentView === 'shop' && activeNavFilter === 'All'
                ? 'bg-brand-50 text-brand-700 font-bold border-l-4 border-brand-600'
                : 'hover:bg-slate-100 font-medium text-slate-700'
            }`}
          >
            <span>Full Catalogue &amp; Filters</span>
            <span className="text-xs text-brand-600 font-semibold">&rarr;</span>
          </button>
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
            {/* Strict Portal Separation in Mobile Menu */}
            {authRole === 'customer' ? (
              <>
                <button
                  onClick={() => {
                    setIsAccountOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 bg-brand-50 text-brand-700 border border-brand-200 rounded text-center font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <User className="w-3.5 h-3.5 text-brand-600" />
                  <span>My Account ({currentCustomer?.name || 'Customer'})</span>
                </button>
                <button
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 bg-rose-50 text-rose-700 border border-rose-200 rounded text-center font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : authRole === 'admin' ? (
              <>
                <button
                  onClick={() => {
                    setIsAdminSettingsModalOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 bg-brand-50 text-brand-700 border border-brand-200 rounded text-center font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Settings className="w-3.5 h-3.5 text-brand-600" />
                  <span>Shopkeeper Profile &amp; Settings</span>
                </button>
                <button
                  onClick={() => {
                    setCurrentView('dashboard');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 bg-amber-500 text-white rounded text-center font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Open Shopkeeper Dashboard</span>
                </button>
                <button
                  onClick={() => {
                    setCurrentView('packages');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 bg-purple-600 text-white rounded text-center font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>WaaS Business Packages (Agency)</span>
                </button>
                <button
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 bg-rose-50 text-rose-700 border border-rose-200 rounded text-center font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out (Admin)</span>
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setIsAccountOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 bg-brand-500 text-white rounded text-center font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Package className="w-3.5 h-3.5 text-gold-300" />
                  <span>My Orders &amp; Live Tracking</span>
                </button>
                <button
                  onClick={() => {
                    setIsLoginModalOpen(true, 'customer');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 bg-slate-800 text-white rounded text-center font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-gold-400" />
                  <span>Portals / Sign In</span>
                </button>
                <button
                  onClick={() => {
                    setIsLoginModalOpen(true, 'admin');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded text-center font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Shopkeeper Admin Portal</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
