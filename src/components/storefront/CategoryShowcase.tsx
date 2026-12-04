import React from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { ProductCategory } from '../../types';

interface CategoryCard {
  name: ProductCategory;
  title: string;
  subtitle: string;
  image: string;
  bgGradient: string;
  popularItems: string[];
  itemCount: string;
}

const CATEGORIES: CategoryCard[] = [
  {
    name: 'Ladies Wear',
    title: 'Ladies Wear & Bridal Sarees',
    subtitle: 'Banarasi, Kanjivaram, Lehengas & Designer Anarkalis',
    image: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&q=80',
    bgGradient: 'from-rose-500/10 via-pink-500/5 to-transparent',
    popularItems: ['Banarasi Silk', 'Velvet Lehengas', 'Chanderi Suits', 'Shararas'],
    itemCount: '500+ Designs In Store'
  },
  {
    name: 'Gents Wear',
    title: 'Gents Wear & Royal Groom',
    subtitle: 'Sherwanis, Kurta Sets, Raymond Suits & Formal Shirts',
    image: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=600&q=80',
    bgGradient: 'from-blue-500/10 via-indigo-500/5 to-transparent',
    popularItems: ['Heritage Sherwanis', 'Nehru Jackets', 'Raymond Suits', 'Pure Cotton Shirts'],
    itemCount: '400+ Styles In Store'
  },
  {
    name: 'Kids Wear',
    title: 'Kids Wear & Festive Twirls',
    subtitle: 'Dhoti Kurta, Koti Sets, Sequined Lehengas & Frocks',
    image: 'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?auto=format&fit=crop&w=600&q=80',
    bgGradient: 'from-amber-500/10 via-yellow-500/5 to-transparent',
    popularItems: ['Boys Dhoti Sets', 'Girls Lehengas', 'Cotton Kurta Pyjama', 'Party Frocks'],
    itemCount: '250+ Varieties In Store'
  }
];

export const CategoryShowcase: React.FC = () => {
  const { setSelectedCategory, setCurrentView } = useShop();

  const handleSelect = (category: ProductCategory) => {
    setSelectedCategory(category);
    setCurrentView('storefront');
    const el = document.getElementById('featured-products-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section className="py-8 bg-white border-b border-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-6 pb-2 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-brand-600 tracking-wider uppercase mb-1">
              <Sparkles className="w-3.5 h-3.5 text-gold-500" />
              <span>Explore Top Departments</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Featured Garment Categories
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 sm:mt-0">
            Handpicked quality directly from our Shubhai Chowk showroom
          </p>
        </div>

        {/* 3 Prominent Flipkart-Style Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {CATEGORIES.map((cat) => (
            <div
              key={cat.name}
              onClick={() => handleSelect(cat.name)}
              className="group relative bg-slate-50 hover:bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-brand-500/40 shadow-sm hover:shadow-card-hover transition-all duration-300 cursor-pointer overflow-hidden flex flex-col justify-between"
            >
              {/* Decorative top corner accent */}
              <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-gold-400/20 to-transparent rounded-bl-full pointer-events-none transition-transform group-hover:scale-110"></div>

              <div>
                {/* Top Image Preview & Counter */}
                <div className="flex items-center justify-between mb-4">
                  <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden shadow-md border-2 border-white group-hover:border-gold-400 transition-colors shrink-0">
                    <img
                      src={cat.image}
                      alt={cat.title}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                  </div>
                  <span className="text-[11px] font-bold bg-white text-slate-700 px-2.5 py-1 rounded-full shadow-sm border border-slate-200">
                    {cat.itemCount}
                  </span>
                </div>

                {/* Title & Description */}
                <h3 className="text-lg font-bold text-slate-900 group-hover:text-brand-600 transition-colors mb-1">
                  {cat.title}
                </h3>
                <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                  {cat.subtitle}
                </p>

                {/* Popular Tags */}
                <div className="flex flex-wrap gap-1.5 mb-5">
                  {cat.popularItems.map((item, idx) => (
                    <span
                      key={idx}
                      className="text-[11px] bg-slate-200/60 text-slate-700 px-2 py-0.5 rounded-md font-medium"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              {/* Bottom CTA Link */}
              <div className="pt-3 border-t border-slate-200/60 flex items-center justify-between text-xs font-bold text-brand-600 group-hover:text-brand-700">
                <span>View {cat.name} Catalogue</span>
                <span className="w-6 h-6 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center group-hover:bg-brand-500 group-hover:text-white transition-all">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
};

