import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, ArrowRight, ShieldCheck, Tag } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { ProductCategory } from '../../types';

interface Slide {
  id: number;
  tag: string;
  title: string;
  highlight: string;
  subtitle: string;
  category: ProductCategory;
  bgGradient: string;
  badgeBg: string;
  image: string;
  offerText: string;
}

const SLIDES: Slide[] = [
  {
    id: 1,
    tag: 'GRAND WEDDING MAHOTSAV 2026',
    title: 'Pure Banarasi & Bridal',
    highlight: 'Silk Sarees Collection',
    subtitle: 'Woven with authentic gold zari & master craftsmanship. Experience Shubhai Chowk’s finest bridal heritage.',
    category: 'Ladies Wear',
    bgGradient: 'from-brand-900 via-brand-800 to-indigo-950',
    badgeBg: 'bg-gold-500/20 text-gold-300 border-gold-400/40',
    image: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=80',
    offerText: 'FLAT 50% - 55% OFF'
  },
  {
    id: 2,
    tag: 'ROYAL GROOM & GENTS FESTIVE',
    title: 'Heritage Sherwanis &',
    highlight: 'Pure Silk Kurta Sets',
    subtitle: 'Classic Indo-Western styles, tailored Raymond suits, and brocade Nehru jackets for special moments.',
    category: 'Gents Wear',
    bgGradient: 'from-slate-900 via-brand-900 to-blue-950',
    badgeBg: 'bg-blue-500/20 text-blue-300 border-blue-400/40',
    image: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1000&q=80',
    offerText: 'SPECIAL COMBO OFFERS'
  },
  {
    id: 3,
    tag: 'LITTLE CELEBRATIONS',
    title: 'Kids Traditional Wear &',
    highlight: 'Festive Twirl Lehengas',
    subtitle: 'Skin-friendly soft fabrics, ready-to-wear dhoti kurtas & glitter net lehenga cholis.',
    category: 'Kids Wear',
    bgGradient: 'from-rose-950 via-brand-900 to-amber-950',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    image: 'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?auto=format&fit=crop&w=1000&q=80',
    offerText: 'STARTING AT ₹999'
  }
];

export const HeroBanner: React.FC = () => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const { setSelectedCategory, setCurrentView } = useShop();

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % SLIDES.length);
  };

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  };

  // Auto advance every 6 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      nextSlide();
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const slide = SLIDES[currentSlide];

  const handleCtaClick = (category: ProductCategory) => {
    setSelectedCategory(category);
    setCurrentView('storefront');
    const catalogElement = document.getElementById('featured-products-section');
    if (catalogElement) {
      catalogElement.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="relative overflow-hidden bg-slate-900 text-white select-none">
      <div className={`w-full md:min-h-[440px] bg-gradient-to-r ${slide.bgGradient} transition-colors duration-700 relative flex items-center`}>
        
        {/* Subtle Decorative Golden Glow Orbs */}
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-gold-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-brand-500/20 rounded-full blur-3xl pointer-events-none"></div>

        <div className="max-w-7xl mx-auto w-full px-4 pb-16 pt-7 sm:px-6 md:py-12 grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-8 items-center relative z-10">
          
          {/* Left Text Content */}
          <div className="min-w-0 space-y-3 md:col-span-7 md:space-y-4 text-center md:text-left">
            {/* Tag Badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase border border-gold-400/40 bg-gold-400/10 text-gold-300">
              <Sparkles className="w-3.5 h-3.5 text-gold-400 animate-spin" />
              <span>{slide.tag}</span>
            </div>

            {/* Main Headline */}
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
              {slide.title}{' '}
              <span className="block text-transparent bg-clip-text bg-gradient-to-r from-gold-300 via-amber-200 to-yellow-400 font-serif italic font-medium">
                {slide.highlight}
              </span>
            </h1>

            {/* Subtitle */}
            <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto md:mx-0 leading-relaxed">
              {slide.subtitle}
            </p>

            {/* Offer highlight pill */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 md:justify-start">
              <span className="bg-gradient-to-r from-amber-500 to-gold-600 text-slate-950 font-black text-xs sm:text-sm px-3.5 py-1.5 rounded-lg shadow-md flex items-center gap-1.5">
                <Tag className="w-4 h-4" />
                {slide.offerText}
              </span>
              <span className="text-xs text-slate-300 flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-emerald-400 inline" />
                100% Genuine Store Guarantee
              </span>
            </div>

            {/* CTA Buttons */}
            <div className="pt-2 flex flex-wrap items-center justify-center md:justify-start gap-3">
              <button
                onClick={() => handleCtaClick(slide.category)}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold px-6 py-3 rounded-xl shadow-lg hover:shadow-brand-500/25 transition-all flex items-center gap-2 text-sm sm:text-base group"
              >
                <span>Shop {slide.category}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
              <button
                onClick={() => {
                  setSelectedCategory('All');
                  setCurrentView('shop');
                }}
                className="bg-white/10 hover:bg-white/20 text-white font-semibold px-5 py-3 rounded-xl border border-white/20 transition-all text-sm sm:text-base"
              >
                Explore Full Mall
              </button>
            </div>
          </div>

          {/* Right Product Spotlight Image */}
          <div className="relative flex min-w-0 justify-center md:col-span-5">
            <div className="group relative w-full max-w-[14rem] sm:max-w-72">
              {/* Outer decorative ring */}
              <div className="absolute -inset-1.5 bg-gradient-to-tr from-gold-500 to-brand-500 rounded-2xl blur-md opacity-40 group-hover:opacity-75 transition duration-500"></div>
              
              {/* Image Container */}
              <div className="relative aspect-[4/5] w-full rounded-2xl overflow-hidden shadow-2xl border-2 border-white/20">
                <img
                  src={slide.image}
                  alt={slide.title}
                  className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700"
                />
                
                {/* Floating Store Badge */}
                <div className="absolute bottom-3 left-3 right-3 bg-slate-900/80 backdrop-blur-md p-2.5 rounded-xl border border-white/10 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-bold">
                    <span className="text-gold-300">Rupesh Vastralaya</span>
                    <span className="text-emerald-400">Available In Store</span>
                  </div>
                  <p className="text-[10px] text-slate-300 mt-0.5 truncate">Shubhai Chowk, Mahua Rd (844102)</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Carousel Prev/Next Buttons */}
        <button
          onClick={prevSlide}
          className="absolute bottom-2.5 left-[calc(50%-6rem)] h-10 w-10 md:bottom-auto md:left-2 md:top-1/2 md:-translate-y-1/2 lg:left-4 rounded-full bg-slate-900/40 hover:bg-slate-900/80 text-white flex items-center justify-center backdrop-blur-sm border border-white/20 transition-all z-20"
          aria-label="Previous Slide"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          onClick={nextSlide}
          className="absolute bottom-2.5 right-[calc(50%-6rem)] h-10 w-10 md:bottom-auto md:right-2 md:top-1/2 md:-translate-y-1/2 lg:right-4 rounded-full bg-slate-900/40 hover:bg-slate-900/80 text-white flex items-center justify-center backdrop-blur-sm border border-white/20 transition-all z-20"
          aria-label="Next Slide"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        {/* Indicators Dots */}
        <div className="absolute bottom-6 left-1/2 md:bottom-3 -translate-x-1/2 flex items-center gap-2 z-20">
          {SLIDES.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentSlide(idx)}
              className={`h-2 rounded-full transition-all ${
                currentSlide === idx ? 'w-7 bg-gold-400' : 'w-2 bg-white/40'
              }`}
              aria-label={`Go to slide ${idx + 1}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

