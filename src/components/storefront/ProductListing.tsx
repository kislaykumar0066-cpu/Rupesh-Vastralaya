import React, { useState, useMemo } from 'react';
import { Filter, SlidersHorizontal, ArrowUpDown, X, Search, Sparkles } from 'lucide-react';
import { useShop, CategoryNavFilter } from '../../context/ShopContext';
import { Product, ProductCategory } from '../../types';
import { listingPriceLabel, listingPrices, productSearchScore, sellerNameOf } from '../../lib/marketplace';
import { ProductCard } from './ProductCard';

const matchesCategoryFilter = (
  p: Product,
  activeNavFilter: CategoryNavFilter,
  selectedCategory: ProductCategory | 'All'
): boolean => {
  const effectiveFilter = activeNavFilter !== 'All' ? activeNavFilter : selectedCategory;
  const filterLower = effectiveFilter.toLowerCase();

  if (filterLower === 'all') return true;

  const catLower = p.category.toLowerCase();
  const subLower = p.subcategory.toLowerCase();
  const nameLower = p.name.toLowerCase();
  const occasionLower = (p.occasion || '').toLowerCase();
  const tagsLower = (p.tags || []).map((t) => t.toLowerCase());
  const combinedMeta = `${catLower} ${subLower} ${nameLower} ${occasionLower} ${tagsLower.join(' ')}`;

  const isLadies = catLower.includes('ladies') || catLower.includes('women');
  const isGents = catLower.includes('gents') || /\bmen\b/.test(catLower);
  const isKids = catLower.includes('kids') || catLower.includes('boys') || catLower.includes('girls');

  if (filterLower === 'ladies wear') {
    return isLadies;
  }

  if (filterLower === 'sarees & lehengas') {
    return (
      isLadies &&
      (subLower.includes('saree') ||
        subLower.includes('lehenga') ||
        subLower.includes('ethnic') ||
        combinedMeta.includes('saree') ||
        combinedMeta.includes('lehenga') ||
        tagsLower.some((t) => t.includes('saree') || t.includes('lehenga') || t.includes('ethnic') || t.includes('bridal')))
    );
  }

  if (filterLower === 'gents wear') {
    return isGents;
  }

  if (filterLower === 'sherwanis & suits') {
    return (
      isGents &&
      (subLower.includes('sherwani') ||
        subLower.includes('suit') ||
        subLower.includes('blazer') ||
        /\bsuits?\b/.test(nameLower) ||
        combinedMeta.includes('sherwani') ||
        combinedMeta.includes('blazer') ||
        tagsLower.some((t) => t.includes('sherwani') || t.includes('suit') || t.includes('formal') || t.includes('groom')))
    );
  }

  if (filterLower === 'kids wear') {
    return isKids;
  }

  if (filterLower === 'festive boys & girls') {
    return (
      isKids &&
      (subLower.includes('festive') ||
        subLower.includes('ethnic') ||
        combinedMeta.includes('festive') ||
        combinedMeta.includes('festival') ||
        combinedMeta.includes('ethnic') ||
        combinedMeta.includes('diwali') ||
        combinedMeta.includes('wedding'))
    );
  }

  return catLower === filterLower;
};

export const ProductListing: React.FC = () => {
  const {
    products,
    selectedCategory,
    setSelectedCategory,
    activeNavFilter,
    setActiveNavFilter,
    selectedSubcategory,
    setSelectedSubcategory,
    searchQuery,
    setSearchQuery,
    setSelectedProduct,
  } = useShop();

  const [priceFilter, setPriceFilter] = useState<'all' | 'under1500' | '1500to3000' | '3000to6000' | 'above6000'>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'popularity' | 'priceLow' | 'priceHigh' | 'rating' | 'discount' | 'newest'>('newest');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [limit, setLimit] = useState(24);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Available subcategories based on category
  const availableSubcategories = useMemo(() => {
    let list = products;
    if (selectedCategory !== 'All') {
      list = list.filter((p) => p.category.toLowerCase() === selectedCategory.toLowerCase());
    }
    const set = new Set(list.map((p) => p.subcategory));
    return ['All', ...Array.from(set)];
  }, [products, selectedCategory]);

  // Filtered & Sorted products
  const filteredProducts = useMemo(() => {
    const prices = new Map(products.map((product) => [product.id, listingPrices(product)]));
    return products
      .filter((p) => {
        // Category & Sub-collection Filter
        if (!matchesCategoryFilter(p, activeNavFilter, selectedCategory)) return false;
        // Subcategory
        if (selectedSubcategory !== 'All' && p.subcategory.toLowerCase() !== selectedSubcategory.toLowerCase()) {
          return false;
        }
        // Stock
        if (inStockOnly && !p.inStock) return false;
        // Price
        const { price } = prices.get(p.id)!;
        if (priceFilter === 'under1500' && price >= 1500) return false;
        if (priceFilter === '1500to3000' && (price < 1500 || price > 3000)) return false;
        if (priceFilter === '3000to6000' && (price < 3000 || price > 6000)) return false;
        if (priceFilter === 'above6000' && price <= 6000) return false;
        // Search Query
        if (searchQuery.trim() && productSearchScore(p, searchQuery) < 0) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') {
          const relevance = searchQuery.trim() ? productSearchScore(b, searchQuery) - productSearchScore(a, searchQuery) : 0;
          return relevance || (b.publishedAt || '').localeCompare(a.publishedAt || '');
        }
        const aPrice = prices.get(a.id)!;
        const bPrice = prices.get(b.id)!;
        if (sortBy === 'priceLow') return aPrice.price - bPrice.price;
        if (sortBy === 'priceHigh') return bPrice.price - aPrice.price;
        if (sortBy === 'rating') return b.rating - a.rating;
        if (sortBy === 'discount') {
          return (bPrice.commonComparison ? bPrice.discountPercent : 0) -
            (aPrice.commonComparison ? aPrice.discountPercent : 0);
        }
        return b.ratingCount - a.ratingCount; // Popularity default
      });
  }, [products, activeNavFilter, selectedCategory, selectedSubcategory, inStockOnly, priceFilter, searchQuery, sortBy]);

  const resetFilters = () => {
    setActiveNavFilter('All');
    setSelectedCategory('All');
    setSelectedSubcategory('All');
    setPriceFilter('all');
    setInStockOnly(false);
    setSearchQuery('');
    setSortBy('popularity');
  };

  const hasActiveFilters =
    activeNavFilter !== 'All' ||
    selectedCategory !== 'All' ||
    selectedSubcategory !== 'All' ||
    priceFilter !== 'all' ||
    inStockOnly ||
    searchQuery.trim().length > 0;

  return (
    <div id="featured-products-section" className="py-8 bg-slate-50 min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        
        {/* Top Control Bar */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center flex-wrap gap-2">
              <span>Rupesh Vastralaya Catalogue</span>
              <span className="text-xs bg-brand-100 text-brand-800 font-bold px-2 py-0.5 rounded-full">
                {filteredProducts.length} Items Found
              </span>
              {activeNavFilter !== 'All' && (
                <span className="text-xs bg-amber-100 text-amber-800 border border-amber-200 font-bold px-2.5 py-0.5 rounded-full">
                  {activeNavFilter}
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Authentic Indian fashion for Ladies, Gents &amp; Kids in Hajipur, Bihar
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Mobile Filter Toggle */}
            <button
              onClick={() => setShowMobileFilters(!showMobileFilters)}
              className="lg:hidden flex min-h-11 items-center gap-1.5 px-3 py-2 bg-slate-100 rounded-xl text-xs font-bold text-slate-700"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filters ({hasActiveFilters ? 'Active' : 'All'})</span>
            </button>

            {/* Sort Dropdown */}
            <div className="flex min-h-11 min-w-0 max-w-full items-center gap-1.5 text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
              <ArrowUpDown className="w-3.5 h-3.5 text-brand-600" />
              <span className="font-semibold">Sort by:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                aria-label="Sort garments"
                className="min-w-0 bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="newest">Newest listings</option>
                <option value="popularity">Popularity (Most Reviewed)</option>
                <option value="priceLow">Price: Low to High</option>
                <option value="priceHigh">Price: High to Low</option>
                <option value="rating">Customer Rating</option>
                <option value="discount">Biggest Discount</option>
              </select>
            </div>

            <button type="button" onClick={() => setLayout(layout === 'grid' ? 'list' : 'grid')} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold">{layout === 'grid' ? 'List view' : 'Grid view'}</button>
            {/* Reset Filters button */}
            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="text-xs text-rose-600 hover:text-rose-700 font-semibold px-2 py-1 rounded bg-rose-50 flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Main Content Layout: Sidebar Filters + Products Grid */}
        <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-12">
          
          {/* Desktop Filter Sidebar */}
          <div className={`lg:col-span-3 min-w-0 space-y-5 ${showMobileFilters ? 'block' : 'hidden lg:block'}`}>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-6">
              
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-brand-600" />
                  Filter Products
                </span>
                {hasActiveFilters && (
                  <button onClick={resetFilters} className="text-[11px] font-semibold text-brand-600 hover:underline">
                    Reset
                  </button>
                )}
              </div>

              {/* Category Filter */}
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                  Category
                </label>
                <div className="space-y-1">
                  {(['All', 'Ladies Wear', 'Gents Wear', 'Kids Wear'] as const).map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        setSelectedCategory(cat);
                        setActiveNavFilter(cat);
                        setSelectedSubcategory('All');
                      }}
                      className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center justify-between ${
                        selectedCategory === cat
                          ? 'bg-brand-500 text-white font-bold shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>{cat}</span>
                      <span className={`text-[10px] ${selectedCategory === cat ? 'text-brand-100' : 'text-slate-400'}`}>
                        {cat === 'All'
                          ? products.length
                          : products.filter((p) => p.category.toLowerCase() === cat.toLowerCase()).length}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Subcategories */}
              {availableSubcategories.length > 2 && (
                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                    Subcategory
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {availableSubcategories.map((sub) => (
                      <button
                        key={sub}
                        onClick={() => {
                          setSelectedSubcategory(sub);
                          if (activeNavFilter !== selectedCategory) {
                            setActiveNavFilter(selectedCategory);
                          }
                        }}
                        className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${
                          selectedSubcategory === sub
                            ? 'bg-brand-50 border-brand-500 text-brand-700 font-bold'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Price Range Filter */}
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                  Price Range
                </label>
                <div className="space-y-1.5 text-xs text-slate-600">
                  <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                    <input
                      type="radio"
                      name="priceRange"
                      checked={priceFilter === 'all'}
                      onChange={() => setPriceFilter('all')}
                      className="text-brand-600 focus:ring-brand-500"
                    />
                    <span>All Prices</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                    <input
                      type="radio"
                      name="priceRange"
                      checked={priceFilter === 'under1500'}
                      onChange={() => setPriceFilter('under1500')}
                      className="text-brand-600 focus:ring-brand-500"
                    />
                    <span>Under ₹1,500</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                    <input
                      type="radio"
                      name="priceRange"
                      checked={priceFilter === '1500to3000'}
                      onChange={() => setPriceFilter('1500to3000')}
                      className="text-brand-600 focus:ring-brand-500"
                    />
                    <span>₹1,500 - ₹3,000</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                    <input
                      type="radio"
                      name="priceRange"
                      checked={priceFilter === '3000to6000'}
                      onChange={() => setPriceFilter('3000to6000')}
                      className="text-brand-600 focus:ring-brand-500"
                    />
                    <span>₹3,000 - ₹6,000</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer hover:text-slate-900">
                    <input
                      type="radio"
                      name="priceRange"
                      checked={priceFilter === 'above6000'}
                      onChange={() => setPriceFilter('above6000')}
                      className="text-brand-600 focus:ring-brand-500"
                    />
                    <span>Above ₹6,000 (Bridal / Royal)</span>
                  </label>
                </div>
              </div>

              {/* Stock Filter Toggle */}
              <div className="pt-2 border-t border-slate-100">
                <label className="flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer">
                  <span>Exclude Out of Stock</span>
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300"
                  />
                </label>
              </div>

              {/* Hajipur Store Help Box */}
              <div className="bg-gradient-to-br from-gold-50 to-amber-100/50 p-3.5 rounded-xl border border-gold-300/60 text-xs">
                <p className="font-bold text-amber-900 flex items-center gap-1 mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-gold-600" />
                  Wholesale &amp; Bulk Orders
                </p>
                <p className="text-amber-800 text-[11px] leading-relaxed">
                  Looking for wedding party sets or bulk purchasing? Visit our store at Shubhai Chowk for special wholesale rates.
                </p>
              </div>

            </div>
          </div>

          {/* Product Grid Area */}
          <div className="min-w-0 lg:col-span-9">
            {filteredProducts.length > 0 ? (
              <>
                <div className={layout === 'grid' ? 'grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-5 md:grid-cols-3' : 'space-y-2'}>
                  {filteredProducts.slice(0, limit).map((product) => layout === 'grid'
                    ? <ProductCard key={product.id} product={product} />
                    : <button key={product.id} type="button" onClick={() => setSelectedProduct(product)}
                        className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left">
                        {product.images[0] && <img alt="" loading="lazy" src={product.images[0]} className="h-14 w-12 shrink-0 rounded-md object-cover" />}
                        <span className="min-w-0 flex-1"><span className="block break-words font-semibold">{product.name}</span><span className="text-xs text-slate-600">{sellerNameOf(product)}</span></span>
                        <span className="text-right text-sm font-semibold">
                          {listingPriceLabel(product)}
                          {!product.inStock && <span className="block text-xs text-rose-700">Sold out</span>}
                          <span className="block text-xs text-brand-700">View details</span>
                        </span>
                      </button>)}
                </div>
                {limit < filteredProducts.length && <button type="button" className="mx-auto mt-5 block rounded-xl border border-brand-700 px-4 py-3 text-sm font-bold text-brand-700" onClick={() => setLimit(limit + 24)}>Show more products</button>}
              </>
            ) : (
              <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                  <Search className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-slate-800 mb-1">No garments match your filters</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mb-6">
                  Try clearing some filters, searching for a broader term, or browsing our full collection.
                </p>
                <button
                  onClick={resetFilters}
                  className="bg-brand-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl hover:bg-brand-600 shadow"
                >
                  Clear All Filters
                </button>
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
};
