import React from 'react';
import { Zap, ArrowRight, ShieldCheck } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { listingPrices, PRIMARY_SHOP, sellerIdOf } from '../../lib/marketplace';
import { ProductCard } from './ProductCard';

export const DealsCarousel: React.FC = () => {
  const { products, setCurrentView } = useShop();

  const dealProducts = products.filter((product) => {
    if (sellerIdOf(product) !== PRIMARY_SHOP || !product.inStock) return false;
    const { commonComparison, discountPercent } = listingPrices(product);
    return product.isDealOfTheDay || (commonComparison && discountPercent >= 54);
  });

  return (
    <section className="py-8 bg-gradient-to-b from-brand-50/60 to-white border-b border-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        
        {/* Deal header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 bg-white p-4 sm:p-5 rounded-2xl border border-brand-100 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-amber-500 to-gold-400 text-slate-950 flex items-center justify-center font-bold shadow-md">
              <Zap className="w-6 h-6 fill-slate-950 text-slate-950 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Featured offers
                </h2>
                <span className="text-[10px] font-extrabold bg-rose-600 text-white px-2 py-0.5 rounded uppercase">
                  Special
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Exclusive Shubhai Chowk festival discounts &bull; Handpicked wedding ensembles
              </p>
            </div>
          </div>


        </div>

        {/* Product Cards Grid */}
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {dealProducts.slice(0, 4).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        {/* Bank & Payment Offer Banner */}
        <div className="mt-8 bg-gradient-to-r from-brand-700 via-brand-600 to-indigo-800 text-white p-4 sm:p-5 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4 shadow-md">
          <div className="flex items-center gap-3 text-center md:text-left">
            <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-gold-300" />
            </div>
            <div>
              <p className="text-sm font-bold">
                Special In-Store &amp; Online Offer for Hajipur &amp; Vaishali Shoppers!
              </p>
              <p className="text-xs text-brand-100">
                Use code <span className="font-mono bg-white/20 px-2 py-0.5 rounded font-black text-white">HAJIPUR10</span> for extra ₹200 off on orders above ₹2,000.
              </p>
            </div>
          </div>

          <button
            onClick={() => setCurrentView('shop')}
            className="bg-gold-500 hover:bg-gold-600 text-slate-950 font-bold px-4 py-2 rounded-xl text-xs sm:text-sm flex items-center gap-1.5 shrink-0 transition-transform active:scale-95 shadow"
          >
            <span>View All Deals</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

      </div>
    </section>
  );
};

