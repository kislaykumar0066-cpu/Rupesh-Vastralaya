import React, { useState, useLayoutEffect, useId, useRef } from 'react';
import { 
  X, 
  Star, 
  Heart, 
  ShoppingCart, 
  Truck, 
  MapPin, 
  Check, 
  Sparkles
} from 'lucide-react';
import { canOrderCut, cutMetres, longestFabricCut, orderQuantityLimit, productSelection, productSizesForColor, selectionLabel, sellerDeliveryMode,
  sellerDeliversToPin, sellerIdOf, sellerNameOf, variantForSelection, variantGallery, variantPrices } from '../../lib/marketplace';
import { useShop } from '../../context/ShopContext';
import type { Product } from '../../types';
import { ColorSwatch } from '../common/ColorSwatch';
import { DeliveryPointPicker } from '../common/DeliveryPointPicker';
import { DeliveryAvailability, useRadiusCheck } from './DeliveryAvailability';
import { FabricLengthInput, FabricLengthUnitSelect, type FabricLengthUnit } from '../common/FabricLengthInput';

export const ProductDetailModal: React.FC = () => {
  const { selectedProduct, selectedProductOptions } = useShop();
  if (!selectedProduct) return null;

  return <ProductDetails key={selectedProduct.id} product={selectedProduct}
    initialColor={selectedProductOptions?.color} focusColors={selectedProductOptions?.focusColors} />;
};

function ProductDetails({ product: selectedProduct, initialColor, focusColors }: {
  product: Product;
  initialColor?: string;
  focusColors?: boolean;
}) {
  const { 
    setSelectedProduct, 
    addToCart, 
    setIsCartOpen, 
    startSellerCheckout,
    currentCustomer,
    deliveryPoint,
    setDeliveryPoint,
    wishlist, 
    toggleWishlist 
  } = useShop();

  const stock = selectedProduct.inventory;
  const fabric = stock?.kind === 'fabric' ? stock : null;
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [{ size: selectedSize, color: selectedColor }, setSelection] = useState(() => productSelection(selectedProduct, initialColor));
  const [pincode, setPincode] = useState(() => currentCustomer?.pincode || '');
  const [pincodeChecked, setPincodeChecked] = useState(false);
  const [cutLengthCm, setCutLengthCm] = useState(fabric?.minCutCm ?? NaN);
  const [lengthUnit, setLengthUnit] = useState<FabricLengthUnit>('m');
  const [shared, setShared] = useState(false);
  const [cartFeedback, setCartFeedback] = useState<ReturnType<typeof addToCart> | null>(null);
  const colorSelector = useRef<HTMLDivElement>(null);
  const deliveryNoticeId = useId();
  const mode = sellerDeliveryMode(selectedProduct);
  const radiusCheck = useRadiusCheck(mode === 'radius' ? sellerIdOf(selectedProduct) : undefined, deliveryPoint);

  useLayoutEffect(() => {
    if (!focusColors) return;
    colorSelector.current?.focus({ preventScroll: true });
    colorSelector.current?.scrollIntoView({ block: 'nearest' });
  }, [focusColors]);

  const isWishlisted = wishlist.includes(selectedProduct.id);
  const maxCut = longestFabricCut(selectedProduct, selectedColor);
  const selectedVariant = variantForSelection(selectedProduct, selectedSize, selectedColor);
  const pricing = variantPrices(selectedProduct, selectedVariant);
  const variantAvailable = Boolean(selectedVariant && selectedVariant.available > 0);
  const gallery = variantGallery(selectedProduct, selectedVariant);
  const visibleSizes = productSizesForColor(selectedProduct, selectedColor);
  const variantLabel = selectedVariant ? selectionLabel(selectedVariant.size, selectedVariant.color) : '';
  const imageLabel = [selectedProduct.name, variantLabel].filter(Boolean).join(' · ');

  const changeColor = (color: string) => {
    if (color === selectedColor) return;
    setCartFeedback(null);
    setSelection({ color, size: stock?.kind === 'variants' ? productSelection(selectedProduct, color, selectedSize).size : selectedSize });
    setActiveImageIndex(0);
  };

  const changeSize = (size: string) => {
    if (size === selectedSize) return;
    setCartFeedback(null);
    setSelection({ size, color: selectedColor });
    setActiveImageIndex(0);
  };
  const canBuy = fabric
    ? canOrderCut(selectedProduct, selectedColor, cutLengthCm)
    : orderQuantityLimit(selectedProduct, selectedSize, selectedColor) > 0;
  const offersDelivery = mode !== 'unavailable';
  const deliversToPin = sellerDeliversToPin(selectedProduct, pincode);

  const handleAddToCart = () => {
    if (canBuy) setCartFeedback(addToCart(selectedProduct, selectedSize, selectedColor, 1, fabric ? cutLengthCm : undefined));
  };

  const handleBuyNow = () => {
    if (!canBuy || !offersDelivery) return;
    setSelectedProduct(null);
    setIsCartOpen(false);
    startSellerCheckout(sellerIdOf(selectedProduct), {
      productId: selectedProduct.id,
      selectedSize,
      selectedColor,
      cutLengthCm: fabric ? cutLengthCm : undefined,
    });
  };

  return (
    <div 
      onClick={() => setSelectedProduct(null)}
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200"
    >
      <div role="dialog" aria-modal="true" aria-label={selectedProduct.name}
        className="relative bg-white rounded-3xl max-w-4xl w-full max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Close Button */}
        <button
          onClick={() => setSelectedProduct(null)}
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6 p-4 sm:p-8">
          
          {/* Left Column: Image Gallery */}
          <div className="lg:col-span-6 space-y-4">
            {/* Main Featured Image */}
            <div className="relative aspect-[3/4] w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shadow-inner group">
              {gallery.length > 0 && <img
                src={gallery[activeImageIndex] || gallery[0]}
                alt={imageLabel}
                className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
              />}

              {/* Wishlist Button Overlay */}
              <button
                onClick={() => toggleWishlist(selectedProduct.id)}
                className="absolute top-3 right-3 p-2.5 rounded-full bg-white/90 shadow-md text-slate-700 hover:text-rose-500 transition-colors"
              >
                <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
              </button>

              {/* Discount Pill */}
              <div className="absolute top-3 left-3 bg-emerald-600 text-white font-black text-xs px-2.5 py-1 rounded-md shadow">
                {pricing.discountPercent}% OFF
              </div>
            </div>

            {/* Thumbnail selector */}
            {gallery.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {gallery.map((img, idx) => (
                  <button
                    key={img + ':' + idx}
                    type="button" aria-label={'Show photo ' + (idx + 1)} aria-pressed={activeImageIndex === idx}
                    onClick={() => setActiveImageIndex(idx)}
                    className={`w-16 h-20 rounded-xl overflow-hidden border-2 transition-all shrink-0 ${
                      activeImageIndex === idx ? 'border-brand-500 shadow-md scale-95' : 'border-slate-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt="Thumbnail" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Local Store Pickup Highlight */}
            <div className="p-3.5 bg-brand-50 rounded-xl border border-brand-200 text-xs text-brand-900 flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">In-Store Trial &amp; Alteration:</span>
                <p className="text-slate-600 mt-0.5">
                  Available directly at Rupesh Vastralaya, Shubhai Chowk, Mahua Road, Hajipur. Custom blouse stitching &amp; falls available!
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Product Info & Actions */}
          <div className="lg:col-span-6 flex flex-col justify-between space-y-4">
            <div>
              {/* Category & Assured Badge */}
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-brand-600 uppercase tracking-wider">
                  {selectedProduct.category} &bull; {selectedProduct.subcategory}
                </span>
                <span className="bg-gold-50 text-gold-900 border border-gold-300 px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-gold-600" />
                  Rupesh Vastralaya Assured
                </span>
              </div>

              {/* Title */}
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight mb-2">
                {selectedProduct.name}
              </h2>

              {/* Rating */}
              <div className="flex items-center gap-2 mb-3">
                <div className="flex items-center gap-1 bg-emerald-600 text-white px-2 py-0.5 rounded text-xs font-bold">
                  <span>{selectedProduct.rating}</span>
                  <Star className="w-3 h-3 fill-white" />
                </div>
                <span className="text-xs text-slate-500">
                  {selectedProduct.ratingCount} ratings · {sellerNameOf(selectedProduct)}
                </span>
              </div>

              {/* Price Banner */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 mb-4">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900">
                    ₹{pricing.price.toLocaleString('en-IN')}{fabric ? ' / m' : ''}
                  </span>
                  <span className="text-sm text-slate-400 line-through">
                    ₹{pricing.originalPrice.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs font-extrabold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {pricing.discountPercent}% OFF
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Inclusive of all taxes &bull; Best wholesale &amp; retail price at Shubhai Chowk
                </p>
              </div>

              {/* Color Selector */}
              {selectedProduct.colors && selectedProduct.colors.length > 0 && (
                <div ref={colorSelector} role="group" aria-label="Product colours" tabIndex={-1}
                  className="mb-4 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-bold text-slate-700">Select Colour:</span>
                    <span className="text-brand-600 font-medium">{selectedColor}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedProduct.colors.map((color) => (
                      <button
                        key={color.name}
                        type="button" aria-pressed={selectedColor === color.name}
                        onClick={() => changeColor(color.name)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                          selectedColor === color.name
                            ? 'border-brand-500 bg-brand-50 text-brand-900 font-bold shadow-sm'
                            : 'border-slate-200 hover:border-slate-300 text-slate-700'
                        }`}
                      >
                        <ColorSwatch color={color} className={color.swatchImage
                          ? 'h-6 w-6 rounded-md border border-black/20'
                          : 'h-3.5 w-3.5 rounded-full border border-black/20'} />
                        <span>{color.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Size Selector */}
              {visibleSizes.length > 0 && <div className="mb-4">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-bold text-slate-700">Select Size:</span>
                  <span className="text-slate-500">Need sizing help? Visit store trial room</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {visibleSizes.map((sz) => (
                    <button
                      key={sz}
                      type="button" aria-pressed={selectedSize === sz}
                      onClick={() => changeSize(sz)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                        selectedSize === sz
                          ? 'border-brand-500 bg-brand-500 text-white font-bold shadow-sm'
                          : 'border-slate-200 hover:border-brand-500 text-slate-800 bg-white'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              }
              {Boolean(selectedVariant?.photoIds?.length && gallery.length) && <div className="mb-4 flex items-center gap-3 rounded-lg border border-slate-200 p-2 lg:hidden">
                <img src={gallery[0]} alt="" className="h-12 w-10 rounded object-cover" />
                <span className="text-xs font-semibold text-slate-700">{variantLabel}</span>
              </div>}
              {fabric && <div className="mb-4 space-y-1">
                <div className="grid grid-cols-1 gap-2 text-xs font-bold text-slate-700 sm:grid-cols-[1fr_auto]">
                  <label htmlFor="cut-length">Continuous cut length in {lengthUnit === 'm' ? 'metres' : 'centimetres'}
                    <FabricLengthInput id="cut-length" value={cutLengthCm} unit={lengthUnit} onValueChange={(cm) => {
                      setCutLengthCm(cm);
                      setCartFeedback(null);
                    }} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <FabricLengthUnitSelect unit={lengthUnit} onChange={setLengthUnit}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-normal" />
                </div>
                <p className="text-xs text-slate-600">Minimum {cutMetres(fabric.minCutCm)} · Longest cut {cutMetres(maxCut)}.
                  {fabric.stepCm > 1 ? ` Choose in steps of ${cutMetres(fabric.stepCm)} from the minimum.` : ' Choose any whole-centimetre length in this range.'}
                </p>
                {canBuy && <p className="text-sm font-bold">₹{(Math.round(Math.round(selectedProduct.price * 100) * cutLengthCm / 100) / 100).toLocaleString('en-IN')} for this cut</p>}
              </div>}
              <button type="button" className="mb-2 text-xs font-bold text-brand-700" onClick={() => {
                void navigator.clipboard.writeText(window.location.href).then(() => setShared(true), () => setShared(false));
              }}>{shared ? 'Link copied' : 'Copy product link'}</button>
              {/* Stock Indicator */}
              <div className="mb-4 flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${canBuy ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                <span className="text-xs font-bold text-slate-700">
                  {selectedVariant ? (variantAvailable ? selectedVariant.available.toLocaleString('en-IN') + ' available for this option' : 'This option is sold out')
                    : !selectedProduct.inStock ? 'Sold out' : canBuy ? 'Available' : 'Choose an available option or cut length'}
                </span>
              </div>

              {/* Delivery availability */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 mb-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-2">
                  <span className="flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-brand-600" />
                    Delivery &amp; Services
                  </span>
                  <span>{sellerNameOf(selectedProduct)}</span>
                </div>
                {mode === 'pincode' && <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Delivery PIN code"
                    value={pincode}
                    onChange={(e) => { setPincode(e.target.value.replace(/\D/g, '')); setPincodeChecked(false); }}
                    placeholder="Enter delivery PIN code"
                    className="min-w-0 flex-1 px-3 py-1.5 text-xs bg-white rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-brand-500"
                    maxLength={6}
                  />
                  <button
                    type="button"
                    disabled={!/^\d{6}$/.test(pincode)} onClick={() => setPincodeChecked(true)}
                    className="px-3 py-1.5 bg-slate-800 text-white text-xs font-bold rounded-lg enabled:hover:bg-slate-700 disabled:opacity-50"
                  >
                    Check
                  </button>
                </div>}
                {mode === 'radius' && <>
                  <p className="mb-2 text-xs text-slate-700">Cash on delivery within 10 km of this shop, measured in a straight line.</p>
                  <DeliveryPointPicker value={deliveryPoint} onChange={setDeliveryPoint} />
                  <DeliveryAvailability {...radiusCheck} />
                </>}
                {!offersDelivery && (
                  <p id={deliveryNoticeId} className="mt-2 text-xs font-medium text-slate-700">
                    You can add this item to your cart. Online checkout opens when the seller enables delivery.
                  </p>
                )}
                {mode === 'pincode' && pincodeChecked && (
                  <p role="status" className={`text-xs font-medium mt-2 ${deliversToPin ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {!selectedProduct.deliveryPincodes?.length ? 'Delivery is checked at checkout.' :
                      deliversToPin ? `This seller delivers to ${pincode}.` : `This seller does not deliver to ${pincode}.`}
                  </p>
                )}
              </div>

              {/* Product Description & Specifications */}
              <div className="space-y-2 mb-4 text-xs text-slate-600">
                <p className="leading-relaxed">{selectedProduct.description}</p>
                {selectedProduct.features && selectedProduct.features.length > 0 && (
                  <ul className="space-y-1 pt-1.5 text-[11px] text-slate-600">
                    {selectedProduct.features.map((feat, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                  <div>
                    <span className="font-bold text-slate-700">Fabric:</span> {selectedProduct.fabric}
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">Occasion:</span> {selectedProduct.occasion}
                  </div>
                  <div className="col-span-2">
                    <span className="font-bold text-slate-700">Care:</span> {selectedProduct.careInstructions}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons: Add to Cart and Buy Now */}
            {cartFeedback && (
              <div className="mb-2 flex flex-wrap items-center gap-3 text-xs font-semibold">
                <p role="status" className={cartFeedback.added ? 'text-emerald-700' : 'text-rose-700'}>{cartFeedback.message}</p>
                {cartFeedback.added && <button type="button" className="text-brand-700 underline" onClick={() => {
                  setSelectedProduct(null);
                  setIsCartOpen(true);
                }}>View cart</button>}
              </div>
            )}
            <div className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={!canBuy}
                className="py-3 px-4 rounded-xl font-bold text-xs sm:text-sm bg-brand-50 enabled:hover:bg-brand-100 text-brand-700 border-2 border-brand-500 flex items-center justify-center gap-2 transition-transform enabled:active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>Add to Cart</span>
              </button>

              <button
                type="button"
                onClick={handleBuyNow}
                disabled={!canBuy || !offersDelivery}
                aria-describedby={offersDelivery ? undefined : deliveryNoticeId}
                className="py-3 px-4 rounded-xl font-bold text-xs sm:text-sm bg-gold-500 enabled:hover:bg-gold-600 text-slate-950 enabled:shadow-lg flex items-center justify-center gap-2 transition-transform enabled:active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 fill-slate-950" />
                <span>Buy Now</span>
              </button>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
