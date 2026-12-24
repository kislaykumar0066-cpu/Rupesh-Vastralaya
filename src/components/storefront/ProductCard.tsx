import React from 'react';
import { Heart, Star, Eye, Sparkles } from 'lucide-react';
import { Product } from '../../types';
import { sellerNameOf } from '../../lib/marketplace';
import { useShop } from '../../context/ShopContext';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { wishlist, toggleWishlist, setSelectedProduct } = useShop();
  const isWishlisted = wishlist.includes(product.id);

  return (
    <div
      onClick={() => setSelectedProduct(product)}
      className="group relative bg-white rounded-2xl border border-slate-200/90 hover:border-brand-500/40 shadow-sm hover:shadow-card-hover transition-all duration-300 flex min-w-0 flex-col justify-between overflow-hidden cursor-pointer"
    >
      {/* 1. Image Container */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-100">
        <img
          src={product.images[0]}
          alt={product.name}
          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />

        {/* Top Badges */}
        <div className="absolute top-2 left-2 sm:left-2.5 sm:top-2.5 flex flex-col gap-1 items-start">
          {/* Discount Pill */}
          <span className="bg-emerald-600 text-white font-extrabold text-[10px] px-2 py-0.5 rounded shadow-sm tracking-wide">
            {product.discountPercent}% OFF
          </span>
          {product.isTrending && (
            <span className="bg-brand-600 text-white font-bold text-[9px] px-1.5 py-0.5 rounded shadow-sm flex items-center gap-0.5">
              <Sparkles className="w-2.5 h-2.5 text-gold-300" />
              TRENDING
            </span>
          )}
          {product.isStudioEnhanced && (
            <span className="bg-slate-900/90 text-gold-300 font-bold text-[9px] px-1.5 py-0.5 rounded shadow-sm flex items-center gap-0.5 border border-gold-400/50">
              <Sparkles className="w-2.5 h-2.5 text-gold-400" />
              PRO STUDIO
            </span>
          )}
        </div>

        {/* Wishlist Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          className={`absolute right-1.5 top-1.5 grid h-9 w-9 place-items-center rounded-full sm:right-2.5 sm:top-2.5 backdrop-blur-md transition-all ${
            isWishlisted
              ? 'bg-rose-50 text-rose-500 shadow-md scale-105'
              : 'bg-white/80 text-slate-600 hover:text-rose-500 hover:bg-white'
          }`}
          title={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
        </button>

      </div>

      {/* 2. Product Information Content */}
      <div className="flex min-w-0 flex-1 flex-col justify-between p-2.5 sm:p-4">
        <div>
          {/* Category & Assured Badge */}
          <div className="mb-1 flex min-w-0 items-center justify-between gap-1 text-[11px]">
            <span className="min-w-0 truncate font-medium text-slate-600">
              {product.category} &bull; {product.subcategory}
            </span>
            <span className="bg-gold-50 text-gold-800 border border-gold-300/80 px-1.5 py-0.5 hidden shrink-0 items-center gap-0.5 whitespace-nowrap rounded text-[10px] font-bold xl:flex">
              <span>{product.sellerId && product.sellerId !== 'rupesh-vastralaya' ? 'Marketplace' : 'RV Assured'}</span>
              <Sparkles className="w-2.5 h-2.5 text-gold-600" />
            </span>
          </div>

          {/* Product Name */}
          <h3 className="text-xs sm:text-sm font-semibold text-slate-800 line-clamp-2 leading-snug group-hover:text-brand-600 transition-colors mb-1.5">
            <button type="button" className="block w-full text-left" onClick={(event) => {
              event.stopPropagation();
              setSelectedProduct(product);
            }}>
              {product.name}
            </button>
          </h3>

          {/* Star Rating & Reviews */}
          <div className="mb-2 flex min-w-0 items-center gap-1.5">
            <div className="flex items-center gap-0.5 bg-emerald-600 text-white px-1.5 py-0.5 rounded text-[10px] font-bold">
              <span>{product.rating}</span>
              <Star className="w-2.5 h-2.5 fill-white" />
            </div>
            <span className="text-[11px] text-slate-500">({product.ratingCount})</span>
            <span className="text-[11px] text-slate-300">&bull;</span>
            <span className="text-[11px] text-slate-500 truncate">{product.fabric.split(' ')[0]}</span>
          </div>

          <p className="mb-1 text-xs font-medium text-slate-600">{sellerNameOf(product)}</p>
          {/* Price Section */}
          <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-base sm:text-lg font-black text-slate-900">
              ₹{product.price.toLocaleString('en-IN')}{product.inventory?.kind === 'fabric' ? '/m' : ''}
            </span>
            <span className="text-xs text-slate-400 line-through">
              ₹{product.originalPrice.toLocaleString('en-IN')}
            </span>
            <span className="hidden text-[11px] font-bold text-emerald-700 sm:inline">
              Save ₹{(product.originalPrice - product.price).toLocaleString('en-IN')}
            </span>
          </div>

          {product.sizes.length > 0 && <div className="flex items-center gap-1 overflow-x-auto pb-1 mb-2 scrollbar-none">
            <span className="text-[10px] font-medium text-slate-600 mr-1 shrink-0">Sizes</span>
            {product.sizes.slice(0, 3).map((sz) => (
              <span key={sz} className="text-[10px] px-1.5 py-0.5 rounded border border-slate-200 text-slate-600 shrink-0">
                {sz.length > 8 ? sz.slice(0, 8) + '...' : sz}
              </span>
            ))}
          </div>}
          {!product.inStock && <p className="mb-2 text-xs font-semibold text-slate-600">Sold out</p>}
        </div>

        <div className="pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setSelectedProduct(product);
            }}
            className="min-h-10 w-full rounded-xl px-1.5 py-2 text-xs font-bold sm:px-3 flex items-center justify-center gap-1.5 transition-all shadow-sm bg-brand-50 hover:bg-brand-500 text-brand-700 hover:text-white border border-brand-200 hover:border-brand-500"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View details</span>
          </button>
        </div>
      </div>
    </div>
  );
};

