import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingBag, 
  Users, 
  AlertTriangle, 
  Plus, 
  Edit3, 
  Trash2, 
  Search, 
  ArrowUpRight, 
  IndianRupee,
  Eye,
  Sparkles,
  BarChart3,
  FileText,
  Boxes,
  X,
  Upload,
  Wand2,
  Loader2,
  RotateCcw,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  Zap,
  Check,
  Crown,
  CreditCard,
  Printer,
  RefreshCw,
  Mail,
  MapPin,
  Send,
  Download,
  FileSpreadsheet,
  Settings,
  KeyRound,
  EyeOff,
  AlertCircle
} from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { fabricInventoryError, InventoryFields, InventoryQuantityInput, variantPricingError, VariantStockSummary } from './InventoryFields';
import { CatalogueClassificationFields, CatalogueField, catalogueSuggestions } from './CatalogueField';
import { colorKey, MerchantColorPicker } from './MerchantColorPicker';
import { variantPhotoError, variantUploads } from '../../lib/variantPhotoEditor';
import { actionsFor, cutMetres, listingPrices } from '../../lib/marketplace';
import { Inventory, Product, ProductCategory, OrderAction, ShopkeeperSubscription } from '../../types';
import { authApi } from '../../lib/auth';
import { deliveryMapUrl } from '../common/DeliveryPointPicker';
import { OrderCancellationDetails, OrderCancellationForm } from '../common/OrderCancellation';
import { wholeRupeesAfterDiscount } from '../../../server/discountPricing.js';

function needsProductPrices(inventory?: Inventory) {
  return inventory?.kind !== 'variants' || !inventory.variants.length || inventory.variants.some(({ pricing }) => !pricing);
}

/**
 * Generates a studio-framed, lighting-enhanced catalog image client-side using Canvas.
 * Falls back gracefully to the original image if canvas processing is unavailable.
 */
const generateProStudioImage = (sourceDataUrl: string): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const width = 600;
        const height = 800;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          resolve(sourceDataUrl);
          return;
        }

        // Studio backdrop radial gradient (bright studio center -> soft neutral edge)
        const bgGrad = ctx.createRadialGradient(
          width / 2,
          height * 0.42,
          40,
          width / 2,
          height / 2,
          width * 0.85
        );
        bgGrad.addColorStop(0, '#ffffff');
        bgGrad.addColorStop(0.65, '#f8fafc');
        bgGrad.addColorStop(1, '#e2e8f0');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        // Subtle studio floor shadow ellipse
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
        ctx.beginPath();
        ctx.ellipse(width / 2, height - 48, width * 0.34, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Compute contained dimensions inside clean studio padding
        const padX = 48;
        const padY = 56;
        const maxW = width - padX * 2;
        const maxH = height - padY * 2;
        const ratio = Math.min(maxW / img.width, maxH / img.height);
        const drawW = img.width * ratio;
        const drawH = img.height * ratio;
        const drawX = (width - drawW) / 2;
        const drawY = (height - drawH) / 2 - 6;

        // Draw rounded clipped photo with balanced studio lighting & drop shadow
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 10;
        ctx.filter = 'brightness(1.07) contrast(1.08) saturate(1.12)';
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        ctx.restore();

        // Crisp subtle studio border frame
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.7)';
        ctx.lineWidth = 4;
        ctx.strokeRect(14, 14, width - 28, height - 28);

        resolve(canvas.toDataURL('image/jpeg', 0.92));
      } catch {
        resolve(sourceDataUrl);
      }
    };
    img.onerror = () => resolve(sourceDataUrl);
    img.src = sourceDataUrl;
  });
};

export const ShopkeeperDashboard: React.FC<{ merchantOnly?: boolean }> = ({ merchantOnly = false }) => {
  const { 
    products, 
    orders, 
    customers, 
    addProduct, 
    updateProduct, 
    deleteProduct, 
    updateStock, 
    updateOrderStatus,
    retryOrderSheets,
    merchantWorkspace,
    activeDashboardTab,
    setActiveDashboardTab,
    setCurrentView,
    setActiveInvoiceOrder,
    showToast,
    refreshOrdersFromFirestore,
    storeSettings,
    authEmail,
    updateStoreSettings,
    setIsAdminSettingsModalOpen
  } = useShop();

  const [isRefreshingOrders, setIsRefreshingOrders] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [stockSavingId, setStockSavingId] = useState<string | null>(null);

  const adjustStock = async (id: string, delta: -1 | 1) => {
    if (stockSavingId) return;
    setStockSavingId(id);
    try { await updateStock(id, delta); }
    finally { setStockSavingId(null); }
  };

  // Download all orders as CSV formatted for Excel
  const handleDownloadOrdersCSV = () => {
    if (!orders || orders.length === 0) {
      showToast('No orders available to export', 'info');
      return;
    }

    const headers = [
      'Order ID',
      'Order Number',
      'Order Date',
      'Customer Name',
      'Customer Mobile',
      'Customer Email',
      'Shipping Address',
      'City',
      'PIN Code',
      'Total Amount (INR)',
      'Payment Method',
      'Payment Status',
      'Order Status',
      'Items Detail'
    ];

    const escapeCsv = (str: any) => {
      if (str === null || str === undefined) return '""';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = orders.map((o) => {
      const address = `${o.shippingAddress?.street || ''}, ${o.shippingAddress?.landmark || ''}`.trim();
      const itemsSummary = o.items
        .map((it) => `${it.productName} (${it.selectedSize || 'Free'}/${it.selectedColor || 'Standard'} x${it.quantity})`)
        .join('; ');

      return [
        escapeCsv(o.id),
        escapeCsv(o.orderNumber),
        escapeCsv(o.date),
        escapeCsv(o.customerName),
        escapeCsv(o.customerPhone),
        escapeCsv(o.customerEmail),
        escapeCsv(address),
        escapeCsv(o.shippingAddress?.city || 'Hajipur'),
        escapeCsv(o.shippingAddress?.pincode || '844102'),
        escapeCsv(o.totalAmount),
        escapeCsv(o.paymentMethod),
        escapeCsv(o.paymentStatus),
        escapeCsv(o.orderStatus),
        escapeCsv(itemsSummary)
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStr = new Date().toISOString().slice(0, 10);
    link.setAttribute('download', `Rupesh_Vastralaya_Orders_Export_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Orders sheet (.CSV) downloaded for Excel!', 'success');
  };

  // --------------------------------------------------------------------------
  // Admin Account Security & Credential Update State (Settings Tab)
  // --------------------------------------------------------------------------
  // --------------------------------------------------------------------------
  // Shopkeeper Subscription & Live Countdown Management (localStorage linked)
  // --------------------------------------------------------------------------
  const shopkeeperEmail = authEmail || '';

  const getSubStorageKey = (email: string) => `rv_shopkeeper_sub_${email.toLowerCase().trim()}`;

  const loadSubscription = (email: string): ShopkeeperSubscription => {
    const key = getSubStorageKey(email);
    const stored = localStorage.getItem(key);
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch {
        // ignore JSON parse error
      }
    }
    const now = Date.now();
    const freshSub: ShopkeeperSubscription = {
      email,
      trialStartDate: now,
      trialEndDate: now + 7 * 24 * 60 * 60 * 1000,
      isAnnualActive: false,
      isExpiredDemo: false,
    };
    localStorage.setItem(key, JSON.stringify(freshSub));
    return freshSub;
  };

  const [subscription, setSubscription] = useState<ShopkeeperSubscription>(() => 
    loadSubscription(shopkeeperEmail)
  );

  const [isPayingAnnual, setIsPayingAnnual] = useState(false);
  const [isRenewalModalOpen, setIsRenewalModalOpen] = useState(false);

  // Live countdown ticker state
  const [countdown, setCountdown] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    totalSecondsRemaining: 0,
  });

  // Keep countdown updated every second
  useEffect(() => {
    const updateCountdown = () => {
      const now = Date.now();
      const targetTime = subscription.isAnnualActive
        ? (subscription.annualEndDate || now + 365 * 86400000)
        : subscription.trialEndDate;

      const diff = Math.max(0, targetTime - now);
      const totalSec = Math.floor(diff / 1000);
      const days = Math.floor(totalSec / 86400);
      const hours = Math.floor((totalSec % 86400) / 3600);
      const minutes = Math.floor((totalSec % 3600) / 60);
      const seconds = totalSec % 60;

      setCountdown({
        days,
        hours,
        minutes,
        seconds,
        totalSecondsRemaining: totalSec,
      });
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [subscription]);

  const isTrialExpired = !merchantOnly && (subscription.isExpiredDemo || (!subscription.isAnnualActive && countdown.totalSecondsRemaining <= 0));

  // Demo: Simulate Trial Expiry
  const handleSimulateExpiry = () => {
    const updated: ShopkeeperSubscription = {
      ...subscription,
      isAnnualActive: false,
      isExpiredDemo: true,
      trialEndDate: Date.now() - 1000,
    };
    localStorage.setItem(getSubStorageKey(subscription.email), JSON.stringify(updated));
    setSubscription(updated);
    showToast('Demo: 7-Day trial expired. Renewal paywall activated.', 'warning');
  };

  // Demo: Reset to fresh 7-day trial
  const handleResetTrial = () => {
    const now = Date.now();
    const updated: ShopkeeperSubscription = {
      ...subscription,
      isAnnualActive: false,
      isExpiredDemo: false,
      trialStartDate: now,
      trialEndDate: now + 7 * 24 * 60 * 60 * 1000,
      annualStartDate: undefined,
      annualEndDate: undefined,
    };
    localStorage.setItem(getSubStorageKey(subscription.email), JSON.stringify(updated));
    setSubscription(updated);
    setIsRenewalModalOpen(false);
    showToast('Demo: Reset to fresh 7-day free trial.', 'success');
  };

  // Payment Confirmation & Activation
  const handlePayAndActivateAnnual = () => {
    setIsPayingAnnual(true);
    setTimeout(() => {
      const now = Date.now();
      const updated: ShopkeeperSubscription = {
        ...subscription,
        isAnnualActive: true,
        isExpiredDemo: false,
        annualStartDate: now,
        annualEndDate: now + 365 * 24 * 60 * 60 * 1000,
      };
      localStorage.setItem(getSubStorageKey(subscription.email), JSON.stringify(updated));
      setSubscription(updated);
      setIsPayingAnnual(false);
      setIsRenewalModalOpen(false);
      showToast('Payment of ₹10,499 Confirmed! Annual Plan Activated.', 'success');
    }, 1800);
  };

  // Search & Filter within dashboard products & stock
  const [productSearch, setProductSearch] = useState('');
  const [stockSearch, setStockSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductCategory>('All');
  
  // Modals
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [newInventory, setNewInventory] = useState<Inventory>();
  const [newPublication, setNewPublication] = useState<'published' | 'draft'>('published');
  const [newVariantUploads, setNewVariantUploads] = useState<Record<string, string>>({});
  const [editVariantUploads, setEditVariantUploads] = useState<Record<string, string>>({});
  const [preparingVariantPhotos, setPreparingVariantPhotos] = useState(false);
  const [variantFormError, setVariantFormError] = useState<string | null>(null);
  const [fabricFormError, setFabricFormError] = useState<string | null>(null);
  const [editingTyped, setEditingTyped] = useState(false);
  const [editingProduct, setEditingProduct] = useState<(Product & { expectedStockCount: number }) | null>(null);
  const showNewProductPrices = needsProductPrices(newInventory);
  const showEditProductPrices = needsProductPrices(editingProduct?.inventory);
  const savedProduct = editingProduct ? products.find((product) => product.id === editingProduct.id) : undefined;
  const savedInventory = savedProduct?.inventory;
  const savedRows = savedInventory?.kind === 'variants' ? savedInventory.variants : savedInventory?.rolls ?? [];
  const lockedRowIds = new Set(savedRows.map((row) => row.id));
  const catalogueColors = useMemo(() => {
    const samples = new Map<string, Product['colors'][number]>();
    for (const product of products) {
      for (const color of product.colors ?? []) {
        const key = colorKey(color.name);
        if (color.swatchImage && !samples.has(key)) samples.set(key, color);
      }
    }
    return [...samples.values()];
  }, [products]);

  // Add Product Image Upload & AI Studio Enhancement State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [rawUploadedImage, setRawUploadedImage] = useState<string>('');
  const [previewImage, setPreviewImage] = useState<string>('');
  const [isAiEnhancing, setIsAiEnhancing] = useState<boolean>(false);
  const [isAiEnhanced, setIsAiEnhanced] = useState<boolean>(false);
  const [imageUploadError, setImageUploadError] = useState<string>('');

  // New product form state
  const [newProductForm, setNewProductForm] = useState({
    name: '',
    category: 'Ladies Wear' as ProductCategory,
    subcategory: 'Sarees',
    price: '',
    originalPrice: '',
    discountPercent: '',
    stockCount: 0,
    sizes: '',
    fabric: 'Pure Silk Blend',
    occasion: 'Wedding & Festive',
    careInstructions: 'Dry Clean Only',
    description: '',
    colors: [] as Product['colors'],
  });

  // Calculate high-level metrics
  const salesOrders = orders.filter((order) => order.orderStatus !== 'Cancelled');
  const totalRevenue = salesOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalItemsSold = salesOrders.reduce((sum, o) => sum + o.items.reduce((iSum, i) => iSum + i.quantity, 0), 0);
  const lowStockProducts = products.filter((p) => p.stockCount <= 12);
  const totalInventoryUnits = products.reduce((sum, p) => sum + p.stockCount, 0);

  // Filtered products for Product Catalogue table
  const displayedProducts = products.filter((p) => {
    if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
    if (productSearch.trim()) {
      const q = productSearch.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Filtered products for Stock Management tab (instant search by Name, Category, or SKU)
  const stockFilteredProducts = products.filter((p) => {
    if (!stockSearch.trim()) return true;
    const q = stockSearch.toLowerCase().trim();
    return (
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.subcategory.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q)
    );
  });

  // Handle Gallery / Device File Selection
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setImageUploadError('Please select a valid image file (JPG, PNG, WEBP).');
      return;
    }

    setImageUploadError('');
    setUploadedFileName(file.name);
    setIsAiEnhanced(false);

    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result !== 'string') return;
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, 800 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) {
          setImageUploadError('This browser could not prepare the image.');
          return;
        }
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        setRawUploadedImage(compressed);
        setPreviewImage(compressed);
      };
      image.onerror = () => setImageUploadError('Choose an image your browser can open, such as JPG, PNG or WebP.');
      image.src = event.target.result;
    };
    reader.onerror = () => setImageUploadError('The image could not be read.');
    reader.readAsDataURL(file);
  };

  // Handle AI Studio Enhancement Demo Logic
  const handleEnhanceWithAI = () => {
    if (!previewImage || isAiEnhancing) return;
    setIsAiEnhancing(true);

    setTimeout(async () => {
      const studioResult = await generateProStudioImage(rawUploadedImage || previewImage);
      setPreviewImage(studioResult);
      setIsAiEnhancing(false);
      setIsAiEnhanced(true);
      showToast('AI enhanced lighting & studio catalog frame applied!', 'success');
    }, 1600);
  };

  const handleRevertToOriginal = () => {
    if (!rawUploadedImage) return;
    setPreviewImage(rawUploadedImage);
    setIsAiEnhanced(false);
  };

  const resetAddProductModal = () => {
    setNewProductForm({
      name: '',
      category: 'Ladies Wear',
      subcategory: 'Sarees',
      price: '',
      originalPrice: '',
      discountPercent: '',
      stockCount: 0,
      sizes: '',
      fabric: 'Pure Silk Blend',
      occasion: 'Wedding & Festive',
      careInstructions: 'Dry Clean Only',
      description: '',
      colors: [],
    });
    setNewInventory(undefined);
    setNewPublication('published');
    setNewVariantUploads({});
    setVariantFormError(null);
    setFabricFormError(null);
    setUploadedFileName('');
    setRawUploadedImage('');
    setPreviewImage('');
    setIsAiEnhancing(false);
    setIsAiEnhanced(false);
    setImageUploadError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const updateNewProductDiscount = (update: Partial<Pick<typeof newProductForm, 'originalPrice' | 'discountPercent'>>) => {
    setNewProductForm((current) => {
      const form = { ...current, ...update };
      const discount = Number(form.discountPercent);
      if (form.discountPercent !== '' && discount >= 0 && discount <= 100) {
        form.price = form.originalPrice === '' ? '' : String(wholeRupeesAfterDiscount(Number(form.originalPrice), discount));
      }
      return form;
    });
  };

  // Handle Add Product Submit
  const handleAddProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProduct || preparingVariantPhotos) return;
    const fabricProblem = fabricInventoryError(newInventory);
    setFabricFormError(fabricProblem);
    if (fabricProblem) return;
    const defaultPrice = Number(newProductForm.price);
    const defaultMrp = Number(newProductForm.originalPrice);
    const validSellingPrice = newProductForm.price !== '' && Number.isSafeInteger(defaultPrice) && defaultPrice >= 0;
    if (showNewProductPrices && !validSellingPrice) {
      showToast('Enter a selling price in whole rupees.', 'warning');
      return;
    }
    const photoUploads = variantUploads(newInventory, newVariantUploads);
    const variantProblem = variantPricingError(newInventory) || variantPhotoError(newInventory, newPublication, photoUploads);
    setVariantFormError(variantProblem);
    if (variantProblem) return;
    if (newInventory?.kind !== 'variants' && newPublication === 'published' && !previewImage) {
      setImageUploadError('Please upload a garment image from your gallery or device.');
      return;
    }
    const defaults = { price: defaultPrice, originalPrice: defaultMrp };
    const validDefaults = validSellingPrice && defaultPrice <= 1000000 && newProductForm.originalPrice !== '' &&
      Number.isFinite(defaultMrp) && defaultMrp >= 0 && defaultMrp <= 1000000;
    // The product record still needs a price pair even when all variants have overrides.
    const { price, originalPrice } = !showNewProductPrices && !validDefaults
      ? listingPrices({ ...defaults, discountPercent: 0, inventory: newInventory })
      : defaults;

    const sizesArray = newProductForm.sizes.split(',').map((s) => s.trim()).filter(Boolean);
    const discount = originalPrice > 0 ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;

    setIsSavingProduct(true);
    const saved = await addProduct({
      name: newProductForm.name,
      category: newProductForm.category,
      subcategory: newProductForm.subcategory,
      price,
      originalPrice,
      discountPercent: discount > 0 ? discount : 0,
      rating: 4.8,
      ratingCount: 1,
      images: newInventory?.kind !== 'variants' && previewImage ? [previewImage] : [],
      ...(!newInventory && {
        stockCount: Number(newProductForm.stockCount),
        sizes: sizesArray.length ? sizesArray : ['Free Size'],
      }),
      colors: newProductForm.colors,
      inventory: newInventory,
      variantPhotoUploads: photoUploads,
      publication: newPublication,
      description: newProductForm.description,
      features: [],
      fabric: newProductForm.fabric,
      occasion: newProductForm.occasion,
      careInstructions: newProductForm.careInstructions,
      isNewArrival: true,
      isStudioEnhanced: isAiEnhanced,
      tags: isAiEnhanced ? ['New Stock', 'Pro Studio', newProductForm.category] : ['New Stock', newProductForm.category]
    });

    setIsSavingProduct(false);
    if (!saved) return;
    setIsAddProductOpen(false);
    resetAddProductModal();
  };

  // Handle Edit Product Submit
  const handleEditProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || isSavingProduct || preparingVariantPhotos) return;
    const fabricProblem = fabricInventoryError(editingProduct.inventory, lockedRowIds);
    setFabricFormError(fabricProblem);
    if (fabricProblem) return;
    const photoUploads = variantUploads(editingProduct.inventory, editVariantUploads);
    const variantProblem = variantPricingError(editingProduct.inventory)
      || variantPhotoError(editingProduct.inventory, editingProduct.publication ?? 'draft', photoUploads,
      savedProduct?.inventory, savedProduct?.publication);
    setVariantFormError(variantProblem);
    if (variantProblem) return;

    const price = Number(editingProduct.price);
    const originalPrice = Number(editingProduct.originalPrice);
    const discount = originalPrice > 0 ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;

    setIsSavingProduct(true);
    const saved = await updateProduct(editingProduct.id, {
      name: editingProduct.name,
      category: editingProduct.category,
      subcategory: editingProduct.subcategory,
      ...(showEditProductPrices && { price, originalPrice, discountPercent: discount > 0 ? discount : 0 }),
      inventory: editingProduct.inventory,
      variantPhotoUploads: photoUploads,
      publication: editingProduct.publication,
      expectedRevision: editingProduct.stockRevision ?? 0,
      colors: editingProduct.colors,
      ...(!editingProduct.inventory && editingProduct.stockCount !== editingProduct.expectedStockCount && {
        stockCount: editingProduct.stockCount,
        expectedStockCount: editingProduct.expectedStockCount,
      }),
      fabric: editingProduct.fabric,
      occasion: editingProduct.occasion,
      description: editingProduct.description,
    });

    setIsSavingProduct(false);
    if (saved) { setEditingProduct(null); setEditVariantUploads({}); setVariantFormError(null); }
  };

  return (
    <div className="min-h-screen bg-slate-100 py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        
        {/* Top Shopkeeper Header & Banner */}
        <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-7 shadow-xl mb-6 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="px-3 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold text-xs border border-amber-500/40 flex items-center gap-1">
                <LayoutDashboard className="w-3.5 h-3.5 text-amber-400" />
                Store Admin Portal
              </span>
              {storeSettings.city && <span className="text-xs text-slate-400">{storeSettings.city}</span>}
            </div>
            <h1 className="text-xl sm:text-3xl font-black tracking-tight text-white">
              {storeSettings.storeName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Manage inventory, live customer orders, catalogue items, and daily store sales statistics.
            </p>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap sm:flex-nowrap">
            {/* Clickable Admin Logo / Profile Settings Trigger */}
            <button
              onClick={() => setIsAdminSettingsModalOpen(true)}
              className="group bg-slate-800/90 hover:bg-slate-700 border border-slate-700 hover:border-gold-400/60 px-3 py-2 rounded-xl text-xs flex items-center gap-2.5 transition-all shadow-sm cursor-pointer"
              title="Shopkeeper Profile, Store Contact & GST Settings"
            >
              <div className="w-8 h-8 rounded-full bg-white p-0.5 ring-2 ring-gold-400 overflow-hidden shrink-0 shadow">
                <img
                  src="/logo.png"
                  alt="Admin Profile Logo"
                  className="w-full h-full object-cover rounded-full"
                />
              </div>
              <div className="text-left hidden sm:block">
                <div className="text-[11px] font-bold text-white flex items-center gap-1">
                  <span>Store Profile</span>
                  <Settings className="w-3 h-3 text-gold-400 group-hover:rotate-45 transition-transform" />
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  +91 {storeSettings.mobile}
                </div>
              </div>
            </button>

            <button
              onClick={() => {
                if (isTrialExpired) {
                  showToast('Please activate your Annual Plan to add new garments.', 'warning');
                  return;
                }
                setIsAddProductOpen(true);
              }}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm shadow flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Garment</span>
            </button>

            {!merchantOnly && <button
              onClick={() => setCurrentView('storefront')}
              className="bg-white/10 hover:bg-white/20 text-white font-semibold px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm border border-white/20 flex items-center gap-1.5 transition-colors"
            >
              <Eye className="w-4 h-4 text-gold-300" />
              <span className="hidden sm:inline">View Live Storefront</span>
              <span className="sm:hidden">Storefront</span>
            </button>}
          </div>
        </div>

        {/* ======================================================== */}
        {/* SUBSCRIPTION STATUS & LIVE COUNTDOWN TOP BANNER */}
        {/* ======================================================== */}
        {!merchantOnly && (subscription.isAnnualActive ? (
          <div className="mb-6 bg-gradient-to-r from-emerald-950 via-slate-900 to-brand-950 border border-emerald-500/40 rounded-2xl p-4 sm:p-5 text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center shrink-0 shadow-sm">
                <Crown className="w-6 h-6 text-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-sm sm:text-base text-white tracking-tight">
                    Annual Plan Active — {countdown.days} Days remaining
                  </span>
                  <span className="text-[10px] bg-emerald-500 text-slate-950 font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                    VIP Merchant
                  </span>
                  <span className="text-[11px] bg-gold-400/20 text-gold-300 border border-gold-400/40 font-semibold px-2 py-0.5 rounded-full">
                    30% Launch Offer Locked (₹10,499/yr)
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Registered: <strong className="text-white">{subscription.email}</strong> &bull; Zero commission, order summaries, and catalog tools unlocked.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
              <button
                onClick={handleSimulateExpiry}
                className="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 border border-rose-500/40 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                title="Simulate expiry to test lock overlay"
              >
                Demo: Test Expiry
              </button>
            </div>
          </div>
        ) : (
          <div className={`mb-6 rounded-2xl p-4 sm:p-5 text-white shadow-lg flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border ${
            isTrialExpired
              ? 'bg-gradient-to-r from-rose-950 via-slate-900 to-red-950 border-rose-500/50'
              : 'bg-gradient-to-r from-amber-950/90 via-slate-900 to-brand-950 border-amber-500/40'
          }`}>
            <div className="flex items-center gap-3">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-sm border ${
                isTrialExpired 
                  ? 'bg-rose-500/20 text-rose-400 border-rose-500/40' 
                  : 'bg-amber-500/20 text-amber-400 border-amber-500/40'
              }`}>
                {isTrialExpired ? <Lock className="w-6 h-6 text-rose-400" /> : <Clock className="w-6 h-6 text-amber-400" />}
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-sm sm:text-base tracking-tight text-white">
                    {isTrialExpired ? '7-Day Free Trial Expired' : '7-Day Free Trial Active'}
                  </span>
                  {!isTrialExpired && (
                    <div className="flex items-center gap-1 font-mono font-bold text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2.5 py-0.5 rounded-full">
                      <span>{countdown.days}d</span>
                      <span>:</span>
                      <span>{String(countdown.hours).padStart(2, '0')}h</span>
                      <span>:</span>
                      <span>{String(countdown.minutes).padStart(2, '0')}m</span>
                      <span>:</span>
                      <span>{String(countdown.seconds).padStart(2, '0')}s</span>
                      <span className="text-[10px] font-sans font-medium text-amber-400 ml-1">remaining</span>
                    </div>
                  )}
                  <span className="text-[10px] bg-rose-600 text-white font-bold px-2 py-0.5 rounded-full uppercase">
                    30% OFF Launch Offer
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Registered: <strong className="text-white">{subscription.email}</strong> &bull; First-year offer: <strong className="text-gold-300">₹10,499/year</strong> (Reg. <span className="line-through text-slate-400">₹14,999</span>, Save ₹4,500).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-stretch lg:self-auto justify-end flex-wrap">
              <button
                onClick={() => setIsRenewalModalOpen(true)}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-brand-500 hover:from-amber-600 hover:to-brand-600 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-gold-300" />
                <span>{isTrialExpired ? 'Renew Annual Plan (₹10,499)' : 'Upgrade to Annual Plan (₹10,499)'}</span>
              </button>

              {!isTrialExpired && (
                <button
                  onClick={handleSimulateExpiry}
                  className="px-3 py-2 bg-rose-600/30 hover:bg-rose-600/50 text-rose-200 border border-rose-500/40 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Simulate trial expiry immediately"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                  <span>Simulate Expiry</span>
                </button>
              )}
            </div>
          </div>
        ))}

        {isTrialExpired ? (
          /* ======================================================== */
          /* ANNUAL PLAN RENEWAL REQUIRED LOCK SCREEN (PAYWALL) */
          /* ======================================================== */
          <div className="bg-white rounded-3xl border-2 border-rose-200 shadow-2xl p-6 sm:p-10 mb-8 relative overflow-hidden">
            {/* Top decorative gradient bar */}
            <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-rose-500 via-amber-500 to-brand-600"></div>

            <div className="max-w-3xl mx-auto text-center">
              
              {/* Lock Badge */}
              <div className="w-16 h-16 rounded-2xl bg-rose-100 border-2 border-rose-300 text-rose-600 mx-auto flex items-center justify-center mb-4 shadow-sm">
                <Lock className="w-8 h-8" />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 mb-3">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                <span>7-Day Free Trial Has Ended</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight mb-2">
                Annual Plan Renewal Required
              </h2>

              <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto mb-6 leading-relaxed">
                Your 7-day free trial for <strong className="text-slate-900">Rupesh Vastralaya &amp; Shopping Mall</strong> registered under <strong className="text-brand-600 font-mono">{subscription.email}</strong> has expired. Activate your annual merchant subscription to restore full access to stock management, orders queue, and customer billing.
              </p>

              {/* Pricing Showcase Card */}
              <div className="bg-gradient-to-b from-slate-900 to-brand-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-800 mb-8 max-w-xl mx-auto">
                <div className="flex items-center justify-between gap-2 mb-3 pb-3 border-b border-slate-800">
                  <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Crown className="w-4 h-4 text-gold-400" />
                    <span>Annual Merchant License</span>
                  </span>
                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    First-Year Launch Offer (30% OFF)
                  </span>
                </div>

                <div className="flex items-baseline justify-center gap-3 my-2">
                  <span className="text-base sm:text-lg text-slate-400 line-through font-bold">
                    ₹14,999/year
                  </span>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl sm:text-5xl font-black text-white tracking-tight">
                      ₹10,499
                    </span>
                    <span className="text-xs text-slate-300 font-medium">/ year</span>
                  </div>
                </div>

                <div className="inline-block bg-emerald-500 text-slate-950 font-black text-xs px-3 py-1 rounded-full shadow-sm mt-1 mb-4">
                  🎉 You Save ₹4,500 Today (Special 30% Launch Discount)
                </div>

                <p className="text-[11px] text-slate-400">
                  Full 365 days of uninterrupted storefront &amp; shopkeeper portal access. No hidden fees.
                </p>

                {/* Primary Pay & Activate Button */}
                <div className="mt-6 pt-4 border-t border-slate-800">
                  <button
                    onClick={handlePayAndActivateAnnual}
                    disabled={isPayingAnnual}
                    className="w-full py-4 px-6 bg-gradient-to-r from-amber-500 via-brand-500 to-brand-600 hover:from-amber-600 hover:to-brand-700 text-white font-black text-sm sm:text-base rounded-2xl shadow-xl flex items-center justify-center gap-2 transition-transform active:scale-98 disabled:opacity-50 cursor-pointer"
                  >
                    {isPayingAnnual ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Confirming Simulated Payment of ₹10,499...</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-5 h-5 text-gold-300" />
                        <span>Pay ₹10,499 &amp; Activate Annual Plan</span>
                      </>
                    )}
                  </button>
                  <p className="text-[10px] text-slate-400 mt-2">
                    Instant demo activation &bull; Updates localStorage tied to {subscription.email}
                  </p>
                </div>
              </div>

              {/* 4 Highlighted Benefits Grid */}
              <div className="text-left max-w-2xl mx-auto mb-8">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 text-center">
                  Included in Your Annual Plan
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 font-bold">
                      <IndianRupee className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs">Zero Sales Commission</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        100% of customer payments go directly to your shop UPI or bank account with 0% commission deducted.
                      </p>
                    </div>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center shrink-0 font-bold">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs">Automated Customer Invoice Generator</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        Printable order summaries with product totals and delivery information.
                      </p>
                    </div>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0 font-bold">
                      <Wand2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs">AI Catalog Image Enhancer</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        Automated studio lighting &amp; elegant backdrop framing for phone photography of sarees &amp; garments.
                      </p>
                    </div>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 font-bold">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs">Local Support</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        Direct merchant helpline (+91 6206875074) and fast on-site support at Shubhai Chowk, Mahua Road.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Demo Revert Control */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-center gap-3">
                <button
                  onClick={handleResetTrial}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Demo: Reset to Fresh 7-Day Trial</span>
                </button>
              </div>

            </div>
          </div>
        ) : (
          <>
            {/* Dashboard Navigation Tabs */}
            <div className="bg-white p-2 rounded-2xl shadow-sm border border-slate-200 mb-6 flex items-center gap-1 overflow-x-auto text-xs font-bold text-slate-600">
              <button
                onClick={() => setActiveDashboardTab('overview')}
                className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
                  activeDashboardTab === 'overview'
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'hover:bg-slate-100 text-slate-700'
                }`}
              >
            <BarChart3 className="w-4 h-4" />
            <span>Overview &amp; Stats</span>
          </button>

          <button
            onClick={() => setActiveDashboardTab('products')}
            className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeDashboardTab === 'products'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Product Catalogue ({products.length})</span>
          </button>

          <button
            onClick={() => setActiveDashboardTab('inventory')}
            className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeDashboardTab === 'inventory'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            <Boxes className="w-4 h-4" />
            <span>Stock Management</span>
            {lowStockProducts.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-rose-500"></span>
            )}
          </button>

          <button
            onClick={() => setActiveDashboardTab('orders')}
            className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeDashboardTab === 'orders'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Orders ({orders.length})</span>
            <span className="bg-amber-100 text-amber-900 px-1.5 py-0.2 rounded-full text-[10px]">
              {orders.filter((o) => ['Order Placed', 'Pending', 'Processing'].includes(o.orderStatus)).length} Pending
            </span>
          </button>

          <button
            onClick={() => setActiveDashboardTab('customers')}
            className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeDashboardTab === 'customers'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Customer Directory ({customers.length})</span>
          </button>

          <button
            onClick={() => setActiveDashboardTab('reports')}
            className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeDashboardTab === 'reports'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Sales Reports</span>
          </button>

          <button
            onClick={() => setActiveDashboardTab('settings')}
            className={`px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeDashboardTab === 'settings'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Settings &amp; Security</span>
          </button>
        </div>

        {/* ======================================================== */}
        {/* TAB 1: OVERVIEW & STATS */}
        {/* ======================================================== */}
        {activeDashboardTab === 'overview' && (
          <div className="space-y-6">
            
            {/* KPI Metrics Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
              
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Total Sales</span>
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <IndianRupee className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-slate-900">
                    ₹{totalRevenue.toLocaleString('en-IN')}
                  </div>
                  <p className="text-[11px] text-emerald-600 font-bold flex items-center gap-0.5 mt-1">
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    +18.4% from last week
                  </p>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Total Orders</span>
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-brand-600 flex items-center justify-center">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-slate-900">
                    {orders.length}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {orders.filter((o) => o.orderStatus === 'Delivered').length} Delivered &bull; {totalItemsSold} Garments
                  </p>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Stock Units</span>
                  <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                    <Boxes className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-slate-900">
                    {totalInventoryUnits}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Across {products.length} distinct designs
                  </p>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider">Low Stock Alerts</span>
                  <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-amber-600">
                    {lowStockProducts.length}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Items needing replenishment soon
                  </p>
                </div>
              </div>

            </div>

            {/* Visual Analytics & Recent Orders Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Sales breakdown by Category (Interactive CSS Bar Chart) */}
              <div className="lg:col-span-6 bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Department Sales Breakdown</h3>
                    <p className="text-xs text-slate-500">Revenue split across Ladies, Gents &amp; Kids wear</p>
                  </div>
                  <span className="text-xs bg-brand-50 text-brand-700 font-bold px-2 py-0.5 rounded">
                    Shubhai Chowk Store
                  </span>
                </div>

                <div className="space-y-4 pt-2">
                  <div>
                    <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                      <span>Ladies Wear (Sarees, Lehengas, Suits)</span>
                      <span className="text-brand-600">58% (₹52,800)</span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-rose-500 to-pink-500 rounded-full" style={{ width: '58%' }}></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                      <span>Gents Wear (Sherwanis, Kurta Sets, Raymond)</span>
                      <span className="text-brand-600">28% (₹25,500)</span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-brand-600 to-blue-500 rounded-full" style={{ width: '28%' }}></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                      <span>Kids Wear (Festive Dhoti Kurtas, Frocks)</span>
                      <span className="text-brand-600">14% (₹12,700)</span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 rounded-full" style={{ width: '14%' }}></div>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl text-xs text-slate-600 flex items-center justify-between border border-slate-200">
                  <span className="font-medium">Top demand locality in Vaishali:</span>
                  <span className="font-bold text-slate-900">Shubhai Chowk &amp; Mahua Bazar</span>
                </div>
              </div>

              {/* Quick Order Status List */}
              <div className="lg:col-span-6 bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Latest Customer Orders</h3>
                    <p className="text-xs text-slate-500">Live order status and fulfillment</p>
                  </div>
                  <button
                    onClick={() => setActiveDashboardTab('orders')}
                    className="text-xs text-brand-600 hover:text-brand-700 font-bold"
                  >
                    View All &rarr;
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {orders.slice(0, 4).map((order) => (
                    <div key={order.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{order.orderNumber}</span>
                          <span className="text-slate-400">&bull;</span>
                          <span className="font-semibold text-slate-700">{order.customerName}</span>
                        </div>
                        <p className="text-[11px] text-slate-500">{order.shippingAddress.city} &bull; {order.date}</p>
                      </div>

                      <div className="text-right">
                        <span className="font-black text-slate-900">₹{order.totalAmount.toLocaleString('en-IN')}</span>
                        <div className="mt-0.5">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            order.orderStatus === 'Delivered'
                              ? 'bg-emerald-100 text-emerald-800'
                              : order.orderStatus === 'Shipped'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {order.orderStatus}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>

          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: PRODUCT MANAGEMENT & CATALOGUE */}
        {/* ======================================================== */}
        {activeDashboardTab === 'products' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-4">
            
            {/* Top Toolbar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="relative flex-1 max-w-md">
                <input
                  type="text"
                  placeholder="Search catalogue by name or subcategory..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
                <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as any)}
                  className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:outline-none"
                >
                  <option value="All">All Categories</option>
                  <option value="Ladies Wear">Ladies Wear</option>
                  <option value="Gents Wear">Gents Wear</option>
                  <option value="Kids Wear">Kids Wear</option>
                </select>

                <button
                  onClick={() => setIsAddProductOpen(true)}
                  className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Garment
                </button>
              </div>
            </div>

            {/* Products Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[11px] border-y border-slate-200">
                  <tr>
                    <th className="py-3 px-3">Garment Preview</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Price &amp; MRP</th>
                    <th className="py-3 px-3">Stock Count</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Image Preview & Name */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.images[0]}
                            alt={p.name}
                            className="w-12 h-16 object-cover rounded-lg border border-slate-200 shrink-0 shadow-xs"
                          />
                          <div className="max-w-xs">
                            <h4 className="font-bold text-slate-900 leading-snug">{p.name}</h4>
                            <p className="text-[11px] text-slate-500">{p.fabric} &bull; {p.sizes.join(', ')}</p>
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-800">{p.category}</span>
                        <span className="block text-[11px] text-slate-500">{p.subcategory}</span>
                      </td>

                      {/* Price */}
                      <td className="py-3 px-3">
                        <span className="font-black text-slate-900">₹{p.price.toLocaleString('en-IN')}</span>
                        <span className="block text-[11px] text-slate-400 line-through">₹{p.originalPrice.toLocaleString('en-IN')}</span>
                      </td>

                      {/* Stock Count */}
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-800">{p.inventory?.kind === 'fabric' ? cutMetres(p.stockCount) : p.stockCount + ' pcs'} · {p.publication === 'draft' ? 'Draft' : 'Published'}</span>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.stockCount > 10
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.stockCount > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {p.stockCount > 10 ? 'In Stock' : p.stockCount > 0 ? 'Low Stock' : 'Out of Stock'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => { setEditVariantUploads({}); setVariantFormError(null); setFabricFormError(null); setEditingTyped(Boolean(p.inventory)); setEditingProduct({ ...p, expectedStockCount: p.stockCount }); }}
                            className="p-1.5 text-slate-600 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition-colors"
                            title="Edit Product"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteProduct(p.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Delete Product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 3: STOCK & INVENTORY MANAGEMENT */}
        {/* ======================================================== */}
        {activeDashboardTab === 'inventory' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Instant Stock &amp; Warehouse Adjuster</h3>
                <p className="text-xs text-slate-500">Quickly search and modify physical stock counts in the Shubhai Chowk showroom</p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="bg-slate-100 text-slate-700 font-bold px-3 py-1 rounded-full">
                  Showing {stockFilteredProducts.length} of {products.length} SKUs
                </span>
              </div>
            </div>

            {/* Instant Search Bar */}
            <div className="relative">
              <input
                type="text"
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                placeholder="Search by Product Name, Category, or SKU..."
                className="w-full pl-10 pr-20 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white transition-all"
              />
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-brand-500" />
              {stockSearch && (
                <button
                  onClick={() => setStockSearch('')}
                  className="absolute right-3 top-2 px-2 py-1 text-xs font-bold text-slate-500 hover:text-slate-800 bg-slate-200/70 rounded-lg flex items-center gap-1"
                >
                  <X className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>

            {stockFilteredProducts.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {stockFilteredProducts.map((p) => (
                  <div key={p.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-brand-300 transition-colors flex items-center justify-between gap-3 shadow-xs">
                    <img src={p.images[0]} alt={p.name} className="w-14 h-18 object-cover rounded-lg border border-slate-200 shadow-xs shrink-0" />
                    <div className="flex-1 min-w-0 text-xs">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="font-mono text-[10px] font-bold text-slate-400 uppercase truncate">
                          SKU: {p.id.toUpperCase()}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                          p.stockCount > 10
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.stockCount > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {p.stockCount > 10 ? 'In Stock' : p.stockCount > 0 ? 'Low Stock' : 'Out'}
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 truncate">{p.name}</h4>
                      <p className="text-[11px] text-slate-500 mb-2">{p.category} &bull; ₹{p.price.toLocaleString('en-IN')}</p>
                      
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-600 font-medium">Stock:</span>
                        <div className="flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden shadow-xs">
                          <button
                            disabled={Boolean(p.inventory) || stockSavingId !== null || p.stockCount === 0}
                            onClick={() => adjustStock(p.id, -1)}
                            className="px-2.5 py-0.5 hover:bg-slate-100 text-slate-700 font-bold"
                          >
                            -
                          </button>
                          <span className="px-2.5 py-0.5 font-bold text-xs text-slate-900 bg-white min-w-[30px] text-center">
                            {p.stockCount}
                          </span>
                          <button
                            disabled={Boolean(p.inventory) || stockSavingId !== null}
                            onClick={() => adjustStock(p.id, 1)}
                            className="px-2.5 py-0.5 hover:bg-slate-100 text-slate-700 font-bold"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-300">
                <Search className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                <p className="text-sm font-bold text-slate-700">No products match "{stockSearch}"</p>
                <p className="text-xs text-slate-500 mt-1 mb-3">Try searching another product name, category, or SKU.</p>
                <button
                  onClick={() => setStockSearch('')}
                  className="px-4 py-1.5 bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold rounded-lg"
                >
                  Clear Search
                </button>
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 4: ORDERS MANAGEMENT */}
        {/* ======================================================== */}
        {activeDashboardTab === 'orders' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Customer Order Queue (Firestore Synced)</h3>
                <p className="text-xs text-slate-500">Update fulfillment stage (Order Placed &rarr; Packed &rarr; Out for Delivery &rarr; Delivered) &amp; export data</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {/* Download CSV Button */}
                <button
                  type="button"
                  onClick={handleDownloadOrdersCSV}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm transition-transform active:scale-95"
                  title="Export orders formatted for Microsoft Excel"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-200" />
                  <span>Download Orders Sheet (.CSV)</span>
                </button>

                {/* Refresh Firestore Orders */}
                <button
                  type="button"
                  onClick={async () => {
                    setIsRefreshingOrders(true);
                    try {
                      await refreshOrdersFromFirestore();
                    } catch (error) {
                      showToast(error instanceof Error ? error.message : 'Orders could not be refreshed.', 'warning');
                    } finally {
                      setIsRefreshingOrders(false);
                    }
                  }}
                  disabled={isRefreshingOrders}
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
                  title="Sync latest orders from Firestore"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingOrders ? 'animate-spin' : ''}`} />
                  <span>Sync</span>
                </button>

                <span className="text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span>Google Sheet: Active</span>
                </span>

                <span className="text-xs bg-slate-100 text-slate-700 font-bold px-3 py-1 rounded-full">
                  {orders.length} Total Orders
                </span>
              </div>
            </div>

            <div className="space-y-4">
              {orders.map((o) => (
                <div key={o.id} className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 text-xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 text-sm">{o.orderNumber}</span>
                        <span className="text-slate-400">&bull;</span>
                        <span className="font-semibold text-slate-800">{o.customerName}</span>
                        <span className="text-slate-500 text-[11px]">({o.customerPhone})</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Placed on: {o.date} &bull; Mode: <strong className="text-slate-700">{o.paymentMethod}</strong>
                      </p>
                      {o.orderStatus === 'Cancelled' ? <OrderCancellationDetails order={o} /> :
                        o.customerChange === 'edited' && <p className="mt-1 text-xs font-semibold text-slate-700">Updated by customer</p>}
                    </div>

                    {/* Order actions */}
                    {['pending', 'failed', 'sending', 'disabled'].includes(o.sheetsStatus ?? '') && merchantWorkspace === 'rupesh-vastralaya' && (
                      <button type="button" onClick={() => void retryOrderSheets(o.id)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700">
                        Retry Sheets export
                      </button>
                    )}
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={() => setActiveInvoiceOrder(o)}
                        className="px-3 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors"
                        title="View and print order summary"
                      >
                        <FileText className="w-3.5 h-3.5 text-brand-600" />
                        <span>Generate Bill</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500 font-medium">Status:</span>
                        <select
                          value=""
                          aria-label="Order action"
                          disabled={cancellingOrderId === o.id}
                          onChange={(event) => {
                            const action = event.target.value as OrderAction;
                            if (action === 'Cancelled') setCancellingOrderId(o.id);
                            else if (action) void updateOrderStatus(o.id, action, o.revision);
                          }}
                          className={`px-3 py-1.5 rounded-xl font-bold text-xs border focus:outline-none cursor-pointer ${
                            o.orderStatus === 'Delivered'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : o.orderStatus === 'Out for Delivery' || o.orderStatus === 'Shipped'
                              ? 'bg-blue-100 text-blue-800 border-blue-300'
                              : o.orderStatus === 'Packed' || o.orderStatus === 'Processing'
                              ? 'bg-purple-100 text-purple-800 border-purple-300'
                              : o.orderStatus === 'Cancelled'
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : 'bg-amber-100 text-amber-800 border-amber-300'
                          }`}
                        >
                          <option value="">{o.orderStatus}{o.cutState ? ' · ' + o.cutState : ''}</option>
                          {actionsFor(o).map((action) => <option key={action} value={action}>{action}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>

                  {cancellingOrderId === o.id && (
                    <OrderCancellationForm order={o} canCancel={actionsFor(o).includes('Cancelled')}
                      onClose={() => setCancellingOrderId((current) => current === o.id ? null : current)}
                      onConfirm={(revision, remark) => updateOrderStatus(o.id, 'Cancelled', revision, remark)} />
                  )}

                  {/* Order items and address breakdown */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-8 space-y-2">
                      {o.items.map((it, idx) => (
                        <div key={idx} className="flex items-center gap-3 bg-white p-2.5 rounded-xl border border-slate-200">
                          <img src={it.image} alt={it.productName} className="w-10 h-12 object-cover rounded shadow-xs" />
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-slate-900 truncate">{it.productName}</p>
                            <p className="text-[11px] text-slate-500">
                              {it.cutLengthCm === undefined ? `Qty: ${it.quantity}` : cutMetres(it.cutLengthCm)}
                              {it.selectedSize && ` · Size ${it.selectedSize}`}
                              {it.selectedColor && ` · Colour ${it.selectedColor}`}
                              {it.rollLabel && ` · ${it.rollLabel}`}
                            </p>
                          </div>
                          <span className="font-black text-slate-900">
                            ₹{((it.lineTotalPaise ?? Math.round(it.price * it.quantity * 100)) / 100).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="md:col-span-4 bg-white p-3 rounded-xl border border-slate-200 text-[11px] space-y-1.5">
                      <span className="font-bold text-slate-800 block text-xs">Shipping Details</span>
                      <p className="text-slate-600">{o.shippingAddress.street}</p>
                      <p className="text-slate-600">{o.shippingAddress.city}, {o.shippingAddress.state} - {o.shippingAddress.pincode}</p>
                      {o.deliveryLocation && <a href={deliveryMapUrl(o.deliveryLocation)} target="_blank" rel="noreferrer"
                        className="mt-1 inline-block font-semibold text-brand-700 underline">View delivery pin</a>}
                      <div className="pt-2 border-t border-slate-100 flex justify-between font-bold text-slate-900 text-xs">
                        <span>{o.orderStatus === 'Cancelled' ? 'Payment due' : 'Total Paid/Payable:'}</span>
                        <span className="text-brand-600">₹{(o.orderStatus === 'Cancelled' ? 0 : o.totalAmount).toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 5: CUSTOMER DIRECTORY */}
        {/* ======================================================== */}
        {activeDashboardTab === 'customers' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Customer Records (Hajipur &amp; Vaishali)</h3>
              <p className="text-xs text-slate-500">Directory of retail shoppers, repeat buyers and contact profiles</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[11px] border-y border-slate-200">
                  <tr>
                    <th className="py-3 px-3">Customer Name</th>
                    <th className="py-3 px-3">Contact Details</th>
                    <th className="py-3 px-3">Area / Town</th>
                    <th className="py-3 px-3">Total Orders</th>
                    <th className="py-3 px-3">Total Spend</th>
                    <th className="py-3 px-3">Customer Tier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-3 font-bold text-slate-900">{c.name}</td>
                      <td className="py-3 px-3">
                        <span>{c.phone}</span>
                        <span className="block text-[11px] text-slate-400">{c.email}</span>
                      </td>
                      <td className="py-3 px-3">{c.city}</td>
                      <td className="py-3 px-3 font-bold text-slate-800">{c.totalOrders} orders</td>
                      <td className="py-3 px-3 font-black text-brand-600">₹{c.totalSpent.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          c.status === 'VIP'
                            ? 'bg-gold-100 text-gold-900 border border-gold-300'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 6: SALES REPORTS */}
        {/* ======================================================== */}
        {activeDashboardTab === 'reports' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Executive Sales &amp; Growth Report</h3>
                <p className="text-xs text-slate-500">Comprehensive summary for Rupesh Vastralaya &amp; Shopping Mall</p>
              </div>
              <span className="text-xs bg-emerald-50 text-emerald-800 font-bold px-3 py-1 rounded-full border border-emerald-200">
                Period: Current Fiscal Quarter
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                <span className="font-bold text-slate-500 uppercase tracking-wider block">Average Order Value (AOV)</span>
                <p className="text-2xl font-black text-slate-900">
                  ₹{Math.round(totalRevenue / Math.max(1, salesOrders.length)).toLocaleString('en-IN')}
                </p>
                <p className="text-slate-500 text-[11px]">Driven by high-value Banarasi sarees and wedding sherwanis</p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                <span className="font-bold text-slate-500 uppercase tracking-wider block">Fulfillment Rate</span>
                <p className="text-2xl font-black text-emerald-600">100%</p>
                <p className="text-slate-500 text-[11px]">Zero order cancellations recorded across Vaishali</p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                <span className="font-bold text-slate-500 uppercase tracking-wider block">Repeat Buyer Rate</span>
                <p className="text-2xl font-black text-brand-600">42%</p>
                <p className="text-slate-500 text-[11px]">Strong brand affinity around Shubhai Chowk &amp; Mahua Road</p>
              </div>
            </div>

            {/* Strategic Insights */}
            <div className="p-5 rounded-2xl bg-brand-50 border border-brand-200 text-xs text-brand-900 space-y-2">
              <h4 className="font-bold text-sm flex items-center gap-1.5 text-brand-950">
                <Sparkles className="w-4 h-4 text-gold-600" />
                Strategic Merchandise Insights
              </h4>
              <p className="leading-relaxed">
                1. <strong>Wedding Bridal Demand:</strong> Velvet Lehengas and Pure Banarasi Kanjivaram Sarees remain the highest revenue generators for the upcoming wedding season.
              </p>
              <p className="leading-relaxed">
                2. <strong>Kids Ethnic Growth:</strong> High turnover observed for ready-to-wear boys dhoti kurta sets due to hassle-free comfort.
              </p>
              <p className="leading-relaxed">
                3. <strong>Recommendation:</strong> Scale inventory on Gents Silk Kurta Pajamas with Nehru Jackets before upcoming festival weekends.
              </p>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 7: SETTINGS & ACCOUNT SECURITY */}
        {/* ======================================================== */}
        {activeDashboardTab === 'settings' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Settings className="w-5 h-5 text-brand-600" />
                    <span>Store Admin Settings &amp; Security</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Review merchant access and configure store billing details.
                  </p>
                </div>
                <span className="text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full flex items-center gap-1.5 w-fit">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{merchantOnly ? 'Merchant session active' : 'Admin session active'}</span>
                </span>
              </div>

              {/* Grid: 1. Account Security & Credential Update Form */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-slate-50 p-5 rounded-2xl border border-slate-200 text-xs space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-100 text-brand-700"><KeyRound className="h-4 w-4" /></div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Firebase account security</h4>
                      <p className="text-[11px] text-slate-500">Merchant access is tied to the verified account {authEmail || ''}.</p>
                    </div>
                  </div>
                  <p className="leading-relaxed text-slate-600">{merchantOnly ? 'Sign-in uses the Google account your admin approved.' :
                    'Passwords are managed by Firebase Auth. Use email recovery to change the password for this account.'}</p>
                  {!merchantOnly && <button
                    type="button"
                    onClick={async () => {
                      if (!authEmail) return;
                      try {
                        const result = await authApi.recoverPassword(authEmail);
                        showToast(result.message, 'info');
                      } catch (error) {
                        showToast(error instanceof Error ? error.message : 'Password recovery could not be started.', 'warning');
                      }
                    }}
                    className="rounded-xl bg-brand-900 px-4 py-2.5 font-bold text-gold-300 shadow-md hover:bg-slate-900"
                  >Send password recovery email</button>}
                </div>
                {/* 2. Registered Store Profile & Legal Information */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 text-xs space-y-3">
                    <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                      <span className="font-bold text-slate-900 uppercase text-[11px] text-brand-700">
                        Store Legal &amp; Billing Profile
                      </span>
                      <button
                        onClick={() => setIsAdminSettingsModalOpen(true)}
                        className="text-[11px] font-bold text-brand-600 hover:text-brand-800 flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        <Settings className="w-3 h-3" />
                        <span>Edit Details</span>
                      </button>
                    </div>

                    <div className="space-y-2 text-slate-700">
                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">Trade Name</span>
                        <p className="font-bold text-slate-900 text-sm">{storeSettings.storeName}</p>
                      </div>

                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-bold block">Store Address</span>
                        <p className="font-medium text-slate-800">{storeSettings.address}, {storeSettings.city}, {storeSettings.state}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200">
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">PIN Code</span>
                          <p className="font-bold text-brand-700 font-mono">{storeSettings.pincode}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Helpline / Mobile</span>
                          <p className="font-bold text-slate-900 font-mono">+91 {storeSettings.mobile}</p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-200 bg-gold-50 p-3 rounded-xl border border-gold-200">
                        <div className="flex items-center justify-between">
                          <span className="text-gold-900 text-[10px] uppercase font-black block">Registered GSTIN</span>
                          <span className="text-[10px] bg-gold-200/60 text-gold-950 font-bold px-1.5 py-0.5 rounded">Active</span>
                        </div>
                        <p className="font-black text-slate-950 font-mono text-sm tracking-wider mt-0.5">
                          {storeSettings.gstNumber}
                        </p>
                        <p className="text-[10px] text-gold-800 mt-1">
                          Stored with your merchant profile.
                        </p>
                      </div>

                      <button
                        onClick={() => setIsAdminSettingsModalOpen(true)}
                        className="w-full mt-2 py-2 bg-white hover:bg-slate-100 text-slate-800 font-bold rounded-xl border border-slate-300 text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-brand-600" />
                        <span>Open Full Store Profile Settings</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 text-emerald-900 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>Security Persistence</span>
                    </div>
                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      {merchantOnly ? 'The server verifies your approved Google account.' : 'Firebase Auth manages the password.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
          </>
        )}

        {/* ======================================================== */}
        {/* DEMO CONTROLS TOOLBAR (FOR CLIENT PRESENTATION) */}
        {/* ======================================================== */}
        {!merchantOnly && <div className="mt-8 bg-slate-900 text-slate-300 rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
              <Sparkles className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <p className="text-xs font-bold text-white flex items-center gap-2">
                <span>Client Demo Testing Controls</span>
                <span className="text-[10px] bg-slate-800 text-gold-300 px-2 py-0.5 rounded-full font-mono border border-slate-700">
                  Account: {subscription.email}
                </span>
              </p>
              <p className="text-[11px] text-slate-400">
                Demonstrate live trial expiration, annual renewal paywall (₹10,499), or test isolated merchant accounts in localStorage.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={async () => {
                showToast('Sending test ping to Google Sheet...', 'info');
                try {
                  const result = await authApi.testSheets();
                  showToast(result.ok ? 'Test ping dispatched to Google Sheets.' : 'Google Sheets webhook is not configured.', result.ok ? 'success' : 'warning');
                } catch (error) {
                  showToast(error instanceof Error ? error.message : 'Google Sheets test failed.', 'warning');
                }
              }}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Send a sample row to Google Sheet Webhook"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Test Google Sheet Webhook</span>
            </button>

            <button
              onClick={handleSimulateExpiry}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Demo: Simulate Trial Expiry</span>
            </button>

            <button
              onClick={handleResetTrial}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-gold-400" />
              <span>Reset 7-Day Trial</span>
            </button>
          </div>
        </div>}

      </div>

      {/* ======================================================== */}
      {/* MODAL: ANNUAL RENEWAL / UPGRADE DIALOG (MANUALLY TRIGGERED) */}
      {/* ======================================================== */}
      {isRenewalModalOpen && !isTrialExpired && (
        <div 
          onClick={() => setIsRenewalModalOpen(false)}
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-bold text-slate-900">
                  Upgrade to Annual Merchant Plan
                </h3>
              </div>
              <button
                onClick={() => setIsRenewalModalOpen(false)}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-slate-500 mb-4 leading-relaxed">
              Lock in the <strong className="text-slate-800">30% First-Year Launch Discount</strong> before your 7-day free trial ends.
            </p>

            <div className="bg-gradient-to-b from-slate-900 to-brand-950 text-white rounded-2xl p-5 mb-5 text-center">
              <span className="text-base text-slate-400 line-through font-bold block mb-1">
                Standard: ₹14,999/year
              </span>
              <div className="flex items-baseline justify-center gap-1">
                <span className="text-3xl sm:text-4xl font-black text-white">₹10,499</span>
                <span className="text-xs text-slate-300">/ year</span>
              </div>
              <span className="inline-block bg-emerald-500 text-slate-950 font-black text-[11px] px-2.5 py-0.5 rounded-full mt-2">
                Save ₹4,500 (30% Launch Offer)
              </span>
            </div>

            <div className="space-y-2 mb-6">
              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Zero Sales Commission on all apparel orders</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Printable order summaries</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>AI Catalog Image Enhancer for sarees, suits &amp; clothing</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Dedicated Local Support at Shubhai Chowk, Hajipur</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsRenewalModalOpen(false)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handlePayAndActivateAnnual}
                disabled={isPayingAnnual}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-brand-500 hover:from-amber-600 hover:to-brand-600 text-white font-bold shadow flex items-center gap-1.5"
              >
                {isPayingAnnual ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4 text-gold-300" />
                    <span>Pay ₹10,499 &amp; Activate Annual Plan</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SIMULATED PAYMENT PROCESSING OVERLAY */}
      {/* ======================================================== */}
      {isPayingAnnual && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 text-center shadow-2xl border border-slate-200">
            <div className="w-14 h-14 rounded-2xl bg-brand-500 text-white mx-auto flex items-center justify-center mb-4 shadow">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Processing Simulated Payment
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Authorizing ₹10,499 via UPI / NetBanking for Rupesh Vastralaya &amp; Shopping Mall...
            </p>
            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div className="bg-brand-500 h-full animate-pulse rounded-full w-3/4"></div>
            </div>
            <p className="text-[10px] text-slate-400 mt-3 font-mono">
              Account: {subscription.email}
            </p>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: ADD NEW PRODUCT */}
      {/* ======================================================== */}
      {isAddProductOpen && (
        <div
          onClick={() => {
            if (preparingVariantPhotos || isSavingProduct) return;
            setIsAddProductOpen(false);
            resetAddProductModal();
          }}
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog" aria-modal="true" aria-labelledby="add-product-heading"
            className="relative max-h-[calc(100dvh-1rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-6"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 id="add-product-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-5 h-5 text-brand-600" />
                Add New Garment to Catalogue
              </h3>
              <button
                onClick={() => {
                  setIsAddProductOpen(false);
                  resetAddProductModal();
                }}
                aria-label="Close Add Product" disabled={preparingVariantPhotos || isSavingProduct}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddProductSubmit} className="space-y-4 text-xs">
              <InventoryFields value={newInventory} fabricError={fabricFormError} onChange={(update) => {
                setFabricFormError(null);
                setNewInventory(update);
              }} photoUrls={newVariantUploads}
                savedColors={newProductForm.colors} catalogueColors={catalogueColors} onSwatchChange={(color) => setNewProductForm((current) => ({
                  ...current, colors: [...current.colors.filter((saved) => saved.name !== color.name), color],
                }))}
                onUploads={setNewVariantUploads} onPreparing={setPreparingVariantPhotos} disabled={isSavingProduct} />
              {!newInventory && <MerchantColorPicker multiple colors={newProductForm.colors} savedOptions={catalogueColors} disabled={isSavingProduct}
                onChange={(colors) => setNewProductForm((current) => ({ ...current, colors }))} />}
              <label className="block font-bold">Visibility
                <select className="ml-2 rounded-lg border p-2" value={newPublication} onChange={(e) => setNewPublication(e.target.value as 'draft' | 'published')}>
                  <option value="published">Save and publish to Explorer</option><option value="draft">Save private draft</option>
                </select>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Product Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Pure Georgette Zari Work Saree"
                    value={newProductForm.name}
                    onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                </div>

                <CatalogueClassificationFields products={products} category={newProductForm.category} subcategory={newProductForm.subcategory}
                  onCategoryChange={(category) => setNewProductForm((form) => category === form.category ? form : { ...form, category, subcategory: '' })}
                  onSubcategoryChange={(subcategory) => setNewProductForm((form) => ({ ...form, subcategory }))} />

                {showNewProductPrices && <fieldset className="min-w-0 sm:col-span-2">
                  {newInventory?.kind === 'variants' && <legend className="mb-2 font-bold text-slate-800">Default prices</legend>}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="new-garment-mrp" className="font-bold text-slate-700 block mb-1">Original MRP (₹)</label>
                      <input
                        id="new-garment-mrp"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        inputMode="decimal"
                        value={newProductForm.originalPrice}
                        onChange={(event) => updateNewProductDiscount({ originalPrice: event.target.value.replace(/^0+(?=\d)/, '') })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div>
                      <label htmlFor="new-garment-discount" className="font-bold text-slate-700 block mb-1">Discount (%)</label>
                      <input
                        id="new-garment-discount"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        placeholder="e.g. 40"
                        value={newProductForm.discountPercent}
                        onChange={(event) => updateNewProductDiscount({ discountPercent: event.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div>
                      <label htmlFor="new-garment-price" className="font-bold text-slate-700 block mb-1">Selling Price (₹)</label>
                      <input
                        id="new-garment-price"
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        required
                        value={newProductForm.price}
                        onChange={(event) => {
                          const price = event.target.value.replace(/^0+(?=\d)/, '');
                          setNewProductForm((current) => ({ ...current, price, discountPercent: '' }));
                        }}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
                </fieldset>}

                {newInventory?.kind === 'variants' && <VariantStockSummary variants={newInventory.variants} />}
                {!newInventory && <>
                <div>
                  <label htmlFor="new-garment-stock" className="font-bold text-slate-700 block mb-1">Initial Stock Quantity</label>
                  <InventoryQuantityInput
                    id="new-garment-stock"
                    min="0"
                    max="1000000"
                    value={newProductForm.stockCount}
                    onValueChange={(stockCount) => setNewProductForm((current) => ({ ...current, stockCount }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Sizes (comma-separated)</label>
                  <input
                    type="text"
                    value={newProductForm.sizes}
                    onChange={(e) => setNewProductForm({ ...newProductForm, sizes: e.target.value })}
                    placeholder="e.g. S, M, L, XL or Free Size"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>

                </>}
                {/* Product-wide photo for pieces and fabric */}
                {newInventory?.kind !== 'variants' && <div className="sm:col-span-2 space-y-2.5">
                  <label className="font-bold text-slate-700 block">
                    Upload Image from Gallery / Device
                  </label>

                  <input
                    ref={fileInputRef}
                    id="garment-image-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileChange}
                    className="hidden"
                  />

                  {!previewImage ? (
                    <label
                      htmlFor="garment-image-upload"
                      className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-brand-300 hover:border-brand-500 bg-brand-50/40 hover:bg-brand-50 rounded-2xl cursor-pointer transition-all text-center group"
                    >
                      <div className="w-11 h-11 rounded-full bg-brand-100 text-brand-600 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                        <Upload className="w-5 h-5" />
                      </div>
                      <span className="font-bold text-slate-800 text-xs sm:text-sm">
                        Click to Upload Image from Gallery / Device
                      </span>
                      <span className="text-[11px] text-slate-500 mt-0.5">
                        Supports JPG, PNG, WEBP &bull; Instant thumbnail &amp; AI Studio enhancement
                      </span>
                    </label>
                  ) : (
                    <div className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row items-center gap-4 ${
                      isAiEnhanced
                        ? 'bg-gradient-to-br from-white via-slate-50 to-brand-50/50 border-gold-400 shadow-md ring-2 ring-gold-400/20'
                        : 'bg-slate-50 border-slate-200'
                    }`}>
                      {/* Thumbnail Preview Container */}
                      <div className={`relative w-24 h-32 rounded-xl overflow-hidden shrink-0 flex items-center justify-center transition-all ${
                        isAiEnhanced
                          ? 'bg-white border-2 border-gold-400 shadow-lg p-1'
                          : 'bg-slate-200 border border-slate-300'
                      }`}>
                        <img
                          src={previewImage}
                          alt="Uploaded Garment Preview"
                          className={`w-full h-full object-cover rounded-lg transition-all duration-500 ${
                            isAiEnhancing ? 'opacity-40 blur-[2px] scale-95' : 'opacity-100 scale-100'
                          }`}
                        />

                        {/* Loading Overlay during AI Enhancement */}
                        {isAiEnhancing && (
                          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[1px] flex flex-col items-center justify-center p-2 text-center">
                            <Loader2 className="w-6 h-6 text-gold-400 animate-spin mb-1" />
                            <span className="text-[9px] font-bold text-white leading-tight">
                              Studio AI...
                            </span>
                          </div>
                        )}

                        {isAiEnhanced && !isAiEnhancing && (
                          <span className="absolute bottom-1 left-1 right-1 bg-slate-900/85 text-gold-300 text-[9px] font-black px-1.5 py-0.5 rounded text-center flex items-center justify-center gap-0.5">
                            <Sparkles className="w-2.5 h-2.5" />
                            PRO STUDIO
                          </span>
                        )}
                      </div>

                      {/* Preview Details & Interactive AI Enhance Button */}
                      <div className="flex-1 space-y-2.5 text-center sm:text-left w-full">
                        <div>
                          <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                            <span className="font-bold text-slate-900 truncate max-w-[200px]">
                              {uploadedFileName || 'Garment Image Selected'}
                            </span>
                            {isAiEnhanced && !isAiEnhancing && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                Studio Catalog Ready
                              </span>
                            )}
                          </div>
                          {isAiEnhancing ? (
                            <p className="text-xs font-bold text-brand-600 mt-1 flex items-center justify-center sm:justify-start gap-1.5 animate-pulse">
                              <Sparkles className="w-3.5 h-3.5 text-gold-500" />
                              <span>AI enhancing lighting &amp; studio background...</span>
                            </p>
                          ) : (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {isAiEnhanced
                                ? 'Studio lighting, balanced contrast, and clean catalog framing applied.'
                                : 'Real-time preview ready. Enhance lighting & studio background before saving.'}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                          <button
                            type="button"
                            onClick={handleEnhanceWithAI}
                            disabled={isAiEnhancing || isAiEnhanced}
                            className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm ${
                              isAiEnhancing
                                ? 'bg-slate-200 text-slate-500 cursor-wait'
                                : isAiEnhanced
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                                : 'bg-gradient-to-r from-brand-600 via-indigo-600 to-purple-600 hover:from-brand-700 hover:to-purple-700 text-white active:scale-95'
                            }`}
                          >
                            {isAiEnhancing ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>AI enhancing lighting &amp; studio background...</span>
                              </>
                            ) : isAiEnhanced ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Pro Studio Enhanced ✓</span>
                              </>
                            ) : (
                              <>
                                <Wand2 className="w-3.5 h-3.5 text-gold-300" />
                                <span>✨ Enhance to Pro Catalog Image (AI)</span>
                              </>
                            )}
                          </button>

                          {isAiEnhanced && !isAiEnhancing && (
                            <button
                              type="button"
                              onClick={handleRevertToOriginal}
                              className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-semibold text-[11px] flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Original
                            </button>
                          )}

                          <label
                            htmlFor="garment-image-upload"
                            className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer"
                          >
                            Change Photo
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {imageUploadError && (
                    <p className="text-[11px] font-bold text-rose-600 bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-200">
                      {imageUploadError}
                    </p>
                  )}
                </div>}

                <CatalogueField label="Fabric Type" value={newProductForm.fabric} options={catalogueSuggestions(products, 'fabric')}
                  onChange={(fabric) => setNewProductForm((form) => ({ ...form, fabric }))} />
                <CatalogueField label="Occasion" value={newProductForm.occasion} options={catalogueSuggestions(products, 'occasion')}
                  onChange={(occasion) => setNewProductForm((form) => ({ ...form, occasion }))} />
              </div>

              {variantFormError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 font-semibold text-rose-700">{variantFormError}</p>}
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddProductOpen(false);
                    resetAddProductModal();
                  }}
                  disabled={preparingVariantPhotos || isSavingProduct}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct || preparingVariantPhotos}
                  className="px-5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold shadow disabled:opacity-50"
                >
                  Save to Catalogue
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: EDIT PRODUCT */}
      {/* ======================================================== */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="edit-product-heading"
            className="relative max-h-[calc(100dvh-1rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 id="edit-product-heading" className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-brand-600" />
                Edit Garment: {editingProduct.name}
              </h3>
              <button
                onClick={() => setEditingProduct(null)}
                aria-label="Close Edit Product" disabled={preparingVariantPhotos || isSavingProduct}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditProductSubmit} className="space-y-3.5 text-xs">
              <InventoryFields value={editingProduct.inventory} lockType={editingTyped} lockedRowIds={lockedRowIds} fabricError={fabricFormError}
                savedColors={editingProduct.colors} catalogueColors={catalogueColors} onSwatchChange={(color) => setEditingProduct((current) => current ? {
                  ...current, colors: [...current.colors.filter((saved) => saved.name !== color.name), color],
                } : current)}
                onChange={(update) => {
                  setFabricFormError(null);
                  setEditingProduct((current) => current ? {
                    ...current, inventory: typeof update === 'function' ? update(current.inventory) : update,
                  } : current);
                }}
                photoUrls={{ ...editingProduct.variantPhotoUrls, ...editVariantUploads }} onUploads={setEditVariantUploads}
                onPreparing={setPreparingVariantPhotos} disabled={isSavingProduct} />
              {!editingProduct.inventory && <MerchantColorPicker multiple colors={editingProduct.colors}
                savedOptions={[...catalogueColors, ...(savedProduct?.colors ?? [])]} disabled={isSavingProduct}
                onChange={(colors) => setEditingProduct((current) => current ? { ...current, colors } : current)} />}
              <label className="block font-bold">Visibility
                <select className="ml-2 rounded-lg border p-2" value={editingProduct.publication || 'draft'}
                  onChange={(e) => setEditingProduct({ ...editingProduct, publication: e.target.value as 'draft' | 'published' })}>
                  <option value="published">Published in Explorer</option><option value="draft">Private draft</option>
                </select>
              </label>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Product Title</label>
                <input
                  type="text"
                  required
                  value={editingProduct.name}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <CatalogueClassificationFields products={products} category={editingProduct.category} subcategory={editingProduct.subcategory}
                  onCategoryChange={(category) => setEditingProduct(category === editingProduct.category ? editingProduct : { ...editingProduct, category, subcategory: '' })}
                  onSubcategoryChange={(subcategory) => setEditingProduct({ ...editingProduct, subcategory })} />
                {showEditProductPrices && <fieldset className="col-span-2 min-w-0">
                  {editingProduct.inventory?.kind === 'variants' && <legend className="mb-2 font-bold text-slate-800">Default prices</legend>}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="edit-garment-price" className="font-bold text-slate-700 block mb-1">Price (₹)</label>
                      <input
                        id="edit-garment-price"
                        type="number"
                        required
                        value={editingProduct.price}
                        onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div>
                      <label htmlFor="edit-garment-mrp" className="font-bold text-slate-700 block mb-1">Original MRP (₹)</label>
                      <input
                        id="edit-garment-mrp"
                        type="number"
                        required
                        value={editingProduct.originalPrice}
                        onChange={(e) => setEditingProduct({ ...editingProduct, originalPrice: Number(e.target.value) })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
                </fieldset>}

                {editingProduct.inventory?.kind === 'variants' && <VariantStockSummary variants={editingProduct.inventory.variants} />}
                {!editingProduct.inventory && <div>
                  <label htmlFor="edit-garment-stock" className="font-bold text-slate-700 block mb-1">Stock Quantity</label>
                  <InventoryQuantityInput
                    id="edit-garment-stock"
                    min="0"
                    max="1000000"
                    value={editingProduct.stockCount}
                    showInitialZero
                    onValueChange={(stockCount) => setEditingProduct((current) => current ? { ...current, stockCount } : current)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>}

                <CatalogueField label="Fabric Type" value={editingProduct.fabric} options={catalogueSuggestions(products, 'fabric')}
                  onChange={(fabric) => setEditingProduct({ ...editingProduct, fabric })} />
                <CatalogueField label="Occasion" value={editingProduct.occasion} options={catalogueSuggestions(products, 'occasion')}
                  onChange={(occasion) => setEditingProduct({ ...editingProduct, occasion })} />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editingProduct.description}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              {variantFormError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 font-semibold text-rose-700">{variantFormError}</p>}
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  disabled={preparingVariantPhotos || isSavingProduct}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct || preparingVariantPhotos}
                  className="px-5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold shadow"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
