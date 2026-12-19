import React, { useMemo, useRef, useState } from 'react';
import { 
  ShoppingBag, 
  Search, 
  ShoppingCart, 
  Heart, 
  User, 
  Phone, 
  LayoutDashboard, 
  Sparkles, 
  Menu, 
  X,
  Layers,
  LogOut,
  ShieldCheck,
  ChevronDown,
  Settings,
  Crown,
  Eye,
  Package
} from 'lucide-react';
import { useShop, CategoryNavFilter, MainView } from '../../context/ShopContext';
import { productSearchScore, sellerNameOf } from '../../lib/marketplace';
import { VisitorLocation } from './VisitorLocation';

export const Header: React.FC = () => {
  const {
    authRole,
    currentCustomer,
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

  const suggestionsRef = useRef<HTMLDivElement>(null);
  const filteredProducts = useMemo(() => searchQuery.trim()
    ? products.map((product) => ({ product, score: productSearchScore(product, searchQuery) }))
        .filter((entry) => entry.score >= 0)
        .sort((a, b) => b.score - a.score ||
          (b.product.publishedAt ?? '').localeCompare(a.product.publishedAt ?? ''))
        .slice(0, 6)
        .map((entry) => entry.product)
    : [], [products, searchQuery]);

  const submitSearch = () => {
    applyCategoryFilter('All', 'shop');
    setShowSearchDropdown(false);
  };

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
    <header className="relative z-40 bg-white shadow-md lg:sticky lg:top-0">
      <div className="border-b border-brand-800 bg-brand-900 px-3 text-xs text-slate-100 sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 lg:py-0.5">
          <div className="flex min-w-0 items-center gap-3">
            {isStorefrontView && <VisitorLocation />}
            <a href={"tel:+91" + storeSettings.mobile} className="hidden shrink-0 items-center gap-1.5 text-slate-200 hover:text-white sm:flex">
              <Phone aria-hidden="true" className="h-3.5 w-3.5 text-gold-400" />
              <span>Helpline +91 {storeSettings.mobile}</span>
            </a>
          </div>
          <div className="hidden shrink-0 items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 p-0.5 lg:flex">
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
            {
              <button
                onClick={() => window.location.assign('/merchant/')}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all flex items-center gap-1 ${
                  currentView === 'dashboard'
                    ? 'bg-amber-600 text-white shadow-sm font-semibold'
                    : 'text-amber-300 hover:text-amber-100'
                }`}
              >
                <LayoutDashboard className="w-3 h-3" />
                <span>Merchant Sign In</span>
              </button>
            }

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

      <div className="bg-brand-500 px-3 py-2.5 text-white sm:px-6 sm:py-3">
        <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2.5 xl:grid-cols-[auto_minmax(0,1fr)_auto] xl:gap-x-6">
          <button
            type="button"
            aria-label="Rupesh Vastralaya storefront"
            onClick={() => { setCurrentView('storefront'); setSelectedCategory('All'); }}
            className="group flex min-w-0 items-center gap-2 rounded text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-300 sm:gap-2.5"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-white p-0.5 ring-2 ring-gold-400/90 sm:h-12 sm:w-12">
              <img src="/logo.png" alt="" className="h-full w-full rounded-full object-cover" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-tight tracking-tight sm:text-xl">Rupesh Vastralaya</span>
              <span className="block text-[11px] font-medium text-brand-100 sm:text-xs">&amp; Shopping Mall</span>
            </span>
          </button>

          <div
            className="relative col-span-2 col-start-1 row-start-2 min-w-0 xl:col-span-1 xl:col-start-2 xl:row-start-1"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setShowSearchDropdown(false);
            }}
            onKeyDown={(event) => { if (event.key === 'Escape') setShowSearchDropdown(false); }}
          >
            <form role="search" onSubmit={(event) => {
              event.preventDefault();
              submitSearch();
            }} className="flex min-w-0 items-center gap-2 rounded-lg bg-white p-1 pl-3 text-slate-900 shadow-inner focus-within:ring-2 focus-within:ring-gold-400">
              <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-600" />
              <input
                type="search"
                aria-label="Search garments"
                placeholder="Search products, fabrics or shops…"
                aria-controls={showSearchDropdown && searchQuery.trim() ? 'product-search-suggestions' : undefined}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' && showSearchDropdown) {
                    const first = suggestionsRef.current?.querySelector('button');
                    if (first) { event.preventDefault(); first.focus(); }
                  }
                }}
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setShowSearchDropdown(true);
                }}
                onFocus={() => {
                  setMobileMenuOpen(false);
                  setShowSearchDropdown(true);
                }}
                className="min-w-0 flex-1 bg-transparent text-base text-slate-800 outline-none placeholder:text-slate-500 sm:text-sm"
              />
              <button type="submit" className="min-h-9 shrink-0 rounded-md bg-brand-700 px-3 text-xs font-semibold text-white hover:bg-brand-800">
                Search
              </button>
            </form>
            {showSearchDropdown && searchQuery.trim() && (
              <div id="product-search-suggestions" ref={suggestionsRef} role="region" aria-label="Product suggestions" className="absolute inset-x-0 top-full z-50 mt-1 max-h-[min(20rem,45dvh)] overflow-y-auto rounded-lg border border-slate-200 bg-white text-slate-800 shadow-xl">
                {filteredProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => {
                      setSelectedProduct(product);
                      setShowSearchDropdown(false);
                    }}
                    className="flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2 text-left hover:bg-brand-50 focus-visible:bg-brand-50"
                  >
                    {product.images[0] && <img src={product.images[0]} alt="" className="h-11 w-9 shrink-0 rounded object-cover" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">{product.name}</span>
                      <span className="block truncate text-xs text-slate-500">{product.category} · {sellerNameOf(product)}</span>
                    </span>
                    <span className="shrink-0 text-xs font-bold text-brand-700">₹{product.price.toLocaleString('en-IN')}{product.inventory?.kind === 'fabric' ? '/m' : ''}</span>
                  </button>
                ))}
                {filteredProducts.length > 0 ? (
                  <button type="button" onClick={submitSearch} className="min-h-11 w-full bg-slate-50 px-3 text-xs font-bold text-brand-700 hover:bg-brand-50">
                    View all results
                  </button>
                ) : (
                  <p role="status" className="p-4 text-xs text-slate-600">No matching products. Try another search.</p>
                )}
              </div>
            )}
          </div>
          {/* Action Buttons: Customer / Admin Profile, Track Orders, Wishlist, Cart */}
          <div className="col-start-2 row-start-1 flex items-center justify-end gap-1.5 sm:gap-2 xl:col-start-3">
            <div className="hidden items-center gap-2 lg:flex">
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
                    title="Sign in to your account"
                  >
                    <User className="w-3.5 h-3.5 text-gold-300" />
                    <span className="hidden sm:inline">Sign in</span>
                    <span className="sm:hidden">Login</span>
                  </button>
                </div>
              )}

            </div>

            {/* Wishlist Button */}
            <button
              onClick={() => setIsAccountOpen(true)}
              className="relative grid h-11 w-11 shrink-0 place-items-center rounded-lg text-white transition-colors hover:bg-brand-600"
              aria-label="Saved wishlist"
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
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label={cartItemCount ? "Shopping cart, " + cartItemCount + (cartItemCount === 1 ? " item" : " items") : "Shopping cart"}
              className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg bg-gold-500 px-2.5 text-xs font-bold text-slate-950 shadow-md transition-colors hover:bg-gold-600 sm:px-3.5 sm:text-sm"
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
              type="button"
              aria-label={mobileMenuOpen ? "Close shop menu" : "Open shop menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-shop-navigation"
              onClick={() => setMobileMenuOpen(open => !open)}
              className="grid h-11 w-11 place-items-center rounded-lg text-white hover:bg-brand-600 lg:hidden"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

      </div>

      {/* 3. Category Navigation Bar (Flipkart Style Subnav) */}
      <nav className="bg-white border-b border-slate-200 px-3 sm:px-6 hidden lg:block" aria-label="Shop categories">
        <div className="mx-auto flex max-w-7xl min-w-0 items-center justify-between gap-2 text-sm font-medium text-slate-700">
          <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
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
        <nav id="mobile-shop-navigation" aria-label="Shop menu" className="max-h-[65dvh] space-y-1.5 overflow-y-auto border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider pb-1">Shop Categories</div>
          {categoryNavItems.map((item) => {
            const active = isNavItemActive(item);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleCategoryClick(item.filter, item.targetView)}
                className={`flex min-h-11 w-full items-center justify-between rounded px-3 py-2 text-left text-sm transition-colors ${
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
                  <span aria-hidden="true" className="text-xs text-brand-600 font-semibold">&rarr;</span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleCategoryClick('All', 'shop')}
            className={`flex min-h-11 w-full items-center justify-between rounded px-3 py-2 text-left text-sm transition-colors ${
              currentView === 'shop' && activeNavFilter === 'All'
                ? 'bg-brand-50 text-brand-700 font-bold border-l-4 border-brand-600'
                : 'hover:bg-slate-100 font-medium text-slate-700'
            }`}
          >
            <span>Full Catalogue &amp; Filters</span>
            <span aria-hidden="true" className="text-xs text-brand-600 font-semibold">&rarr;</span>
          </button>
          <div className="flex flex-col gap-2 border-t border-slate-100 pt-2">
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
                <a href="/merchant/" className="w-full rounded border border-amber-200 bg-amber-50 py-2 text-center text-xs font-bold text-amber-900">Merchant Sign In</a>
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
                    window.location.assign('/merchant/');
                  }}
                  className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded text-center font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Merchant Sign In</span>
                </button>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
};
