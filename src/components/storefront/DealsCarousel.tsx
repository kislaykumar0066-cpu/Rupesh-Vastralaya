import React, { useState, useEffect } from 'react';
import { Clock, Zap, ArrowRight, ShieldCheck } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { ProductCard } from './ProductCard';

export const DealsCarousel: React.FC = () => {
  const { products, setCurrentView } = useShop();

  // Fake countdown timer for Deal of the Day
  const [timeLeft, setTimeLeft] = useState({ hours: 7, minutes: 24, seconds: 48 });

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev.seconds > 0) {
          return { ...prev, seconds: prev.seconds - 1 };
        } else if (prev.minutes > 0) {
          return { ...prev, minutes: 59, seconds: 59 };
        } else if (prev.hours > 0) {
          return { ...prev, hours: prev.hours - 1, minutes: 59, seconds: 59 };
        }
        return { hours: 12, minutes: 0, seconds: 0 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const dealProducts = products.filter((p) => p.isDealOfTheDay || p.discountPercent >= 54);

  return (
    <section className="py-8 bg-gradient-to-b from-brand-50/60 to-white border-b border-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        
        {/* Deal Header with Flipkart-style Timer */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 bg-white p-4 sm:p-5 rounded-2xl border border-brand-100 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-amber-500 to-gold-400 text-slate-950 flex items-center justify-center font-bold shadow-md">
              <Zap className="w-6 h-6 fill-slate-950 text-slate-950 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Deal of the Day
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

          {/* Countdown timer pill */}
          <div className="flex items-center gap-2 bg-slate-900 text-white px-3.5 py-2 rounded-xl text-xs font-semibold shadow">
            <Clock className="w-4 h-4 text-gold-400" />
            <span className="text-slate-300">Ends in:</span>
            <div className="flex items-center gap-1 font-mono font-bold text-gold-300">
              <span className="bg-slate-800 px-1.5 py-0.5 rounded">
                {String(timeLeft.hours).padStart(2, '0')}h
              </span>
              <span>:</span>
              <span className="bg-slate-800 px-1.5 py-0.5 rounded">
                {String(timeLeft.minutes).padStart(2, '0')}m
              </span>
              <span>:</span>
              <span className="bg-slate-800 px-1.5 py-0.5 rounded text-amber-400">
                {String(timeLeft.seconds).padStart(2, '0')}s
              </span>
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

