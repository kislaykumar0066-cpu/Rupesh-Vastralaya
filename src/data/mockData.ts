import { Product, Order, Customer } from '../types';

export const INITIAL_PRODUCTS: Product[] = [
  // --- LADIES WEAR ---
  {
    id: 'prod-lw-1',
    name: 'Royal Banarasi Kanjivaram Pure Silk Saree',
    category: 'Ladies Wear',
    subcategory: 'Sarees',
    price: 3499,
    originalPrice: 7999,
    discountPercent: 56,
    rating: 4.8,
    ratingCount: 342,
    images: [
      'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 18,
    sizes: ['Free Size (5.5m + Blouse 0.8m)'],
    colors: [
      { name: 'Bridal Crimson Red', hex: '#991b1b' },
      { name: 'Peacock Royal Blue', hex: '#1e3a8a' },
      { name: 'Rani Deep Pink', hex: '#be185d' },
    ],
    description: 'Exquisite authentic Banarasi Silk Saree woven with rich golden zari borders and intricate floral jaal motifs. Perfect for weddings, Chhath Puja, Diwali, and prestigious family ceremonies.',
    features: [
      'Pure Art Silk with high-density gold zari work',
      'Comes with unstitched matching designer blouse piece',
      'Lustrous sheen and opulent pallu finish',
      'Signature Rupesh Vastralaya Quality Assured'
    ],
    fabric: 'Pure Banarasi Art Silk',
    occasion: 'Bridal, Wedding Guest, Festive Celebrations',
    careInstructions: 'Dry Clean Only. Store in muslin cloth.',
    isTrending: true,
    isDealOfTheDay: true,
    tags: ['Best Seller', 'Wedding Special', 'Banarasi']
  },
  {
    id: 'prod-lw-2',
    name: 'Designer Heavy Embroidered Velvet Lehenga Choli',
    category: 'Ladies Wear',
    subcategory: 'Lehengas',
    price: 6899,
    originalPrice: 14500,
    discountPercent: 52,
    rating: 4.9,
    ratingCount: 189,
    images: [
      'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 8,
    sizes: ['Semi-Stitched (Fits up to 42" bust)'],
    colors: [
      { name: 'Maroon Velvet', hex: '#831843' },
      { name: 'Emerald Green', hex: '#065f46' },
      { name: 'Royal Navy', hex: '#172554' },
    ],
    description: 'Grand designer velvet lehenga set featuring resham thread embroidery, stone handwork, and a heavy flared gher. Includes can-can inner lining and heavy net dupatta with cut-work border.',
    features: [
      'Heavy micro-velvet fabric with dual can-can flare (4.2 meters)',
      'Intricate dori, sequins, and badla embroidery',
      'Designer heavy blouse with front & back work',
      'Soft net dupatta with 4-side zardozi border'
    ],
    fabric: 'Premium Micro Velvet & Soft Net',
    occasion: 'Bridal & Grand Receptions',
    careInstructions: 'Professional Dry Clean Only',
    isTrending: true,
    tags: ['Bridal Special', 'Heavy Flare']
  },
  {
    id: 'prod-lw-3',
    name: 'Chanderi Silk Straight Anarkali Kurta Set with Dupatta',
    category: 'Ladies Wear',
    subcategory: 'Kurti & Suits',
    price: 1899,
    originalPrice: 3999,
    discountPercent: 53,
    rating: 4.7,
    ratingCount: 412,
    images: [
      'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 25,
    sizes: ['M (38)', 'L (40)', 'XL (42)', 'XXL (44)'],
    colors: [
      { name: 'Mustard Gold', hex: '#d97706' },
      { name: 'Powder Teal', hex: '#0d9488' },
      { name: 'Pastel Peach', hex: '#fb923c' },
    ],
    description: 'Chic 3-piece festive kurta set featuring delicate gotta patti work on yoke, comfortable matching trousers with pockets, and a feather-light printed organza dupatta.',
    features: [
      'Breathable Chanderi cotton silk with soft cotton lining',
      'Elasticated waistband trouser with side pocket',
      'Graceful hand-block printed organza dupatta',
      'Perfect for pooja ceremonies and family gatherings'
    ],
    fabric: 'Chanderi Cotton Silk Blend',
    occasion: 'Festive & Casual Elegance',
    careInstructions: 'Hand wash separately in cold water or mild machine wash',
    isNewArrival: true,
    tags: ['Top Rated', 'Daily Festive']
  },
  {
    id: 'prod-lw-4',
    name: 'Handcrafted Georgette Sharara Suit Set',
    category: 'Ladies Wear',
    subcategory: 'Kurti & Suits',
    price: 2499,
    originalPrice: 5200,
    discountPercent: 52,
    rating: 4.6,
    ratingCount: 154,
    images: [
      'https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 14,
    sizes: ['S (36)', 'M (38)', 'L (40)', 'XL (42)'],
    colors: [
      { name: 'Pastel Lilac', hex: '#a855f7' },
      { name: 'Mint Sage', hex: '#10b981' },
      { name: 'Baby Pink', hex: '#f472b6' },
    ],
    description: 'Trendy tiered sharara suit in flowy faux georgette, embellished with mirror-work accents and sequin borders. Lightweight and graceful for wedding sangeet.',
    features: [
      'Flowing tiered sharara flare with elastic comfort band',
      'Detailed foil mirror work on neckline and sleeves',
      'Pure santoon lining throughout',
      'Includes chiffon dupatta with gotta border'
    ],
    fabric: 'Faux Georgette & Shantoon',
    occasion: 'Sangeet, Mehendi & Parties',
    careInstructions: 'Dry clean recommended',
    isNewArrival: true,
    tags: ['Trending Style', 'Party Wear']
  },

  // --- GENTS WEAR ---
  {
    id: 'prod-gw-1',
    name: 'Royal Heritage Indo-Western Sherwani Set with Stole',
    category: 'Gents Wear',
    subcategory: 'Sherwanis',
    price: 5999,
    originalPrice: 12999,
    discountPercent: 54,
    rating: 4.9,
    ratingCount: 220,
    images: [
      'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 12,
    sizes: ['38 (Chest 40)', '40 (Chest 42)', '42 (Chest 44)', '44 (Chest 46)'],
    colors: [
      { name: 'Ivory Royal Gold', hex: '#fef08a' },
      { name: 'Midnight Navy Blue', hex: '#1e3a8a' },
      { name: 'Wine Velvet', hex: '#831843' },
    ],
    description: 'Regal Indo-Western groom & wedding sherwani cut from jacquard silk, featuring antique metallic buttons, Mandarin collar, churidar pants, and a brocade stole.',
    features: [
      'Rich woven Banarasi jacquard pattern',
      'Padded structured shoulders for grand posture',
      'Includes comfortable matching dupion silk churidar',
      'Coordinating designer zari stole included'
    ],
    fabric: 'Banarasi Jacquard Silk Blend',
    occasion: 'Groom, Reception & Sangeet',
    careInstructions: 'Dry Clean Only',
    isTrending: true,
    isDealOfTheDay: true,
    tags: ['Groom Collection', 'Bestseller']
  },
  {
    id: 'prod-gw-2',
    name: 'Pure Silk Kurta Pajama with Woven Nehru Jacket',
    category: 'Gents Wear',
    subcategory: 'Kurta Sets',
    price: 2799,
    originalPrice: 5999,
    discountPercent: 53,
    rating: 4.8,
    ratingCount: 318,
    images: [
      'https://images.unsplash.com/photo-1617127365659-c47fa864d8bc?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 22,
    sizes: ['M (38)', 'L (40)', 'XL (42)', 'XXL (44)'],
    colors: [
      { name: 'Royal Blue & Gold', hex: '#1d4ed8' },
      { name: 'Emerald Green', hex: '#047857' },
      { name: 'Maroon Festive', hex: '#991b1b' },
    ],
    description: 'Classic 3-piece Indian ethnic ensemble comprising an art silk straight kurta, soft pyjama, and a tailored Nehru jacket with woven motifs and pocket square.',
    features: [
      'Comfortable silk blend kurta with side slits and pockets',
      'Tailored structured sleeveless Nehru jacket',
      'Drawstring pyjama with relaxed fit',
      'Rupesh Vastralaya Master Tailored Finish'
    ],
    fabric: 'Art Silk & Brocade Jacket',
    occasion: 'Festivals, Pooja & Family Functions',
    careInstructions: 'Mild dry clean or gentle hand wash',
    isNewArrival: true,
    tags: ['Festive Essential', 'Nehru Jacket']
  },
  {
    id: 'prod-gw-3',
    name: 'Raymond Suiting 2-Piece Slim-Fit Formal Suit',
    category: 'Gents Wear',
    subcategory: 'Suits & Blazers',
    price: 4999,
    originalPrice: 9999,
    discountPercent: 50,
    rating: 4.7,
    ratingCount: 176,
    images: [
      'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 15,
    sizes: ['38 Slim', '40 Regular', '42 Regular', '44 Regular'],
    colors: [
      { name: 'Charcoal Navy', hex: '#1e293b' },
      { name: 'Jet Black', hex: '#09090b' },
      { name: 'Steel Grey', hex: '#475569' },
    ],
    description: 'Precision-tailored 2-piece formal blazer and trousers crafted from premium Raymond blend fabric. Features notch lapels, flap pockets, and double back vents.',
    features: [
      'Wrinkle-resistant poly-viscose Raymond blend',
      'Single-breasted 2-button front closure',
      'Modern slim silhouette with comfortable shoulder padding',
      'Matching flat-front tailored trousers'
    ],
    fabric: 'Poly-Viscose Wool Blend',
    occasion: 'Weddings, Formal Meetings, Receptions',
    careInstructions: 'Dry Clean Only',
    tags: ['Formal Wear', 'Raymond Fabric']
  },
  {
    id: 'prod-gw-4',
    name: 'Premium 100% Cotton Italian Weave Formal Shirt',
    category: 'Gents Wear',
    subcategory: 'Shirts',
    price: 899,
    originalPrice: 1999,
    discountPercent: 55,
    rating: 4.6,
    ratingCount: 520,
    images: [
      'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 40,
    sizes: ['39 (M)', '40 (L)', '42 (XL)', '44 (XXL)'],
    colors: [
      { name: 'Classic Sky Blue', hex: '#93c5fd' },
      { name: 'Crisp White', hex: '#f8fafc' },
      { name: 'Soft Lilac', hex: '#e9d5ff' },
    ],
    description: 'High-thread-count pure combed cotton shirt with anti-stain finish. Breathable, sweat-absorbent, and perfect for the humid climate of North Bihar.',
    features: [
      '100% Combed Cotton with smooth peached finish',
      'Semi-spread collar with removable collar stays',
      'Reinforced single-needle stitching throughout',
      'Chest pocket with subtle embroidered logo'
    ],
    fabric: '100% Combed Cotton',
    occasion: 'Office, Daily Formal, Smart Casual',
    careInstructions: 'Machine wash warm, iron while damp',
    tags: ['Everyday Value', 'Pure Cotton']
  },

  // --- KIDS WEAR ---
  {
    id: 'prod-kw-1',
    name: 'Boys Traditional Dhoti Kurta with Jacquard Waistcoat',
    category: 'Kids Wear',
    subcategory: 'Boys Festive',
    price: 1299,
    originalPrice: 2899,
    discountPercent: 55,
    rating: 4.8,
    ratingCount: 260,
    images: [
      'https://images.unsplash.com/photo-1503919545889-aef636e10ad4?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 30,
    sizes: ['2-3 Yrs', '4-5 Yrs', '6-7 Yrs', '8-9 Yrs', '10-12 Yrs'],
    colors: [
      { name: 'Haldi Yellow & Maroon', hex: '#eab308' },
      { name: 'Royal Blue & Gold', hex: '#1d4ed8' },
      { name: 'Pista Green & Ivory', hex: '#84cc16' },
    ],
    description: 'Festive ready-to-wear dhoti kurta set with a vibrant floral jacquard vest. The dhoti features an elasticated waistband for hassle-free play during weddings and festivals.',
    features: [
      'Soft cotton silk blend that is gentle on sensitive skin',
      'Pre-stitched ready-to-wear dhoti with comfortable elastic',
      'Detachable brocade waistcoat with metallic buttons',
      'Ideal for Mundan, Diwali, Chhath and family weddings'
    ],
    fabric: 'Cotton Silk Blend with Jacquard',
    occasion: 'Festivals, Birthday, Family Wedding',
    careInstructions: 'Gentle hand wash in cold water',
    isTrending: true,
    isDealOfTheDay: true,
    tags: ['Kids Bestseller', 'Festive Ready']
  },
  {
    id: 'prod-kw-2',
    name: 'Girls Sequin Embroidered Net Lehenga Choli Set',
    category: 'Kids Wear',
    subcategory: 'Girls Ethnic',
    price: 1599,
    originalPrice: 3499,
    discountPercent: 54,
    rating: 4.9,
    ratingCount: 215,
    images: [
      'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 19,
    sizes: ['3-4 Yrs', '5-6 Yrs', '7-8 Yrs', '9-10 Yrs', '11-12 Yrs'],
    colors: [
      { name: 'Candy Pink & Rose Gold', hex: '#ec4899' },
      { name: 'Sky Turquoise', hex: '#06b6d4' },
      { name: 'Sunshine Yellow', hex: '#facc15' },
    ],
    description: 'Enchanting princess lehenga choli with twinkling sequins, soft flare, elasticated drawstring waistband, and lightweight organza dupatta.',
    features: [
      'Multi-layered flare with soft inner cotton lining for zero itching',
      'Short sleeve crop choli with rear zip closure',
      'Includes matching mini dupatta with lace trim',
      'Loved by young girls for festivals and family sangeet'
    ],
    fabric: 'Soft Net with Butter Crepe Lining',
    occasion: 'Sangeet, Birthday, Diwali',
    careInstructions: 'Dry clean or delicate dip wash',
    isNewArrival: true,
    tags: ['Princess Collection', 'Ethnic Girls']
  },
  {
    id: 'prod-kw-3',
    name: 'Boys Cotton Linen Kurta Pajama with Bandhani Print',
    category: 'Kids Wear',
    subcategory: 'Boys Festive',
    price: 999,
    originalPrice: 2199,
    discountPercent: 55,
    rating: 4.7,
    ratingCount: 180,
    images: [
      'https://images.unsplash.com/photo-1503919545889-aef636e10ad4?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 28,
    sizes: ['2-3 Yrs', '4-5 Yrs', '6-7 Yrs', '8-9 Yrs'],
    colors: [
      { name: 'Sunset Orange', hex: '#f97316' },
      { name: 'Indigo Blue', hex: '#3b82f6' },
    ],
    description: 'Play-friendly 100% natural cotton kurta pyjama featuring traditional Bandhani print accents on collar and placket. Soft, sweat-friendly, and very easy to wash.',
    features: [
      '100% breathable organic cotton',
      'Loose comfort fit pyjama with soft elastic',
      'Non-allergic mother-of-pearl buttons',
      'Handcrafted with love for lively little ones'
    ],
    fabric: '100% Pure Combed Cotton',
    occasion: 'Pooja, School Ethnic Day, Daily Festive',
    careInstructions: 'Machine wash regular',
    tags: ['Pure Cotton', 'Comfort First']
  },
  {
    id: 'prod-kw-4',
    name: 'Girls Festive Anarkali Frock with Gotta Patti Border',
    category: 'Kids Wear',
    subcategory: 'Girls Ethnic',
    price: 1199,
    originalPrice: 2499,
    discountPercent: 52,
    rating: 4.8,
    ratingCount: 140,
    images: [
      'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?auto=format&fit=crop&w=800&q=80',
    ],
    inStock: true,
    stockCount: 20,
    sizes: ['3-4 Yrs', '5-6 Yrs', '7-8 Yrs', '9-10 Yrs'],
    colors: [
      { name: 'Festive Red & Gold', hex: '#dc2626' },
      { name: 'Royal Peacock Blue', hex: '#0284c7' },
    ],
    description: 'Charming festive Anarkali frock with traditional gotta patti ribbon accents around the hem and neckline. Comes with comfortable churidar leggings.',
    features: [
      'Comfort-first breathable cotton lining',
      'Wide twirling flare that kids love',
      'Easy back zip with matching tie belt',
      'Includes soft stretchable churidar'
    ],
    fabric: 'Chanderi Rayon Blend',
    occasion: 'Weddings, Festivals & Stage Performances',
    careInstructions: 'Hand wash gently in cold water',
    tags: ['Twirl Special', 'Festive Favorite']
  }
];

export const INITIAL_ORDERS: Order[] = [
  {
    id: 'ord-101',
    orderNumber: 'RV-2026-9041',
    date: '10 Nov 2026, 02:45 PM',
    customerName: 'Amit Kumar Singh',
    customerPhone: '+91 94314 58210',
    customerEmail: 'amit.singh@gmail.com',
    shippingAddress: {
      street: 'Near SBI Bank, Shubhai Chowk',
      landmark: 'Mahua Road',
      city: 'Hajipur',
      state: 'Bihar',
      pincode: '844102'
    },
    items: [
      {
        productId: 'prod-lw-1',
        productName: 'Royal Banarasi Kanjivaram Pure Silk Saree',
        price: 3499,
        quantity: 1,
        selectedSize: 'Free Size',
        selectedColor: 'Bridal Crimson Red',
        image: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=400&q=80'
      },
      {
        productId: 'prod-gw-2',
        productName: 'Pure Silk Kurta Pajama with Woven Nehru Jacket',
        price: 2799,
        quantity: 1,
        selectedSize: 'L (40)',
        selectedColor: 'Royal Blue & Gold',
        image: 'https://images.unsplash.com/photo-1617127365659-c47fa864d8bc?auto=format&fit=crop&w=400&q=80'
      }
    ],
    totalAmount: 6298,
    discountAmount: 200,
    paymentMethod: 'UPI (PhonePe / Google Pay)',
    paymentStatus: 'Paid',
    orderStatus: 'Processing',
    deliveryDateEstimated: '12 Nov 2026'
  },
  {
    id: 'ord-102',
    orderNumber: 'RV-2026-9040',
    date: '10 Nov 2026, 11:15 AM',
    customerName: 'Priya Kumari',
    customerPhone: '+91 98350 14892',
    customerEmail: 'priya.hajipur@outlook.com',
    shippingAddress: {
      street: 'Ward No. 12, Dak Bungalow Road',
      landmark: 'Near Gandhi Ashram',
      city: 'Hajipur',
      state: 'Bihar',
      pincode: '844102'
    },
    items: [
      {
        productId: 'prod-lw-2',
        productName: 'Designer Heavy Embroidered Velvet Lehenga Choli',
        price: 6899,
        quantity: 1,
        selectedSize: 'Semi-Stitched',
        selectedColor: 'Maroon Velvet',
        image: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=400&q=80'
      }
    ],
    totalAmount: 6899,
    discountAmount: 0,
    paymentMethod: 'Cash on Delivery (COD)',
    paymentStatus: 'Cash on Delivery',
    orderStatus: 'Shipped',
    deliveryDateEstimated: '11 Nov 2026'
  },
  {
    id: 'ord-103',
    orderNumber: 'RV-2026-9039',
    date: '09 Nov 2026, 06:30 PM',
    customerName: 'Rajesh Mishra',
    customerPhone: '+91 91223 87441',
    customerEmail: 'mishra.rajesh@yahoo.com',
    shippingAddress: {
      street: 'Hospital Road, Near Ramshish Chowk',
      landmark: 'Opposite Sadar Hospital',
      city: 'Hajipur',
      state: 'Bihar',
      pincode: '844102'
    },
    items: [
      {
        productId: 'prod-kw-1',
        productName: 'Boys Traditional Dhoti Kurta with Jacquard Waistcoat',
        price: 1299,
        quantity: 2,
        selectedSize: '6-7 Yrs',
        selectedColor: 'Haldi Yellow & Maroon',
        image: 'https://images.unsplash.com/photo-1503919545889-aef636e10ad4?auto=format&fit=crop&w=400&q=80'
      }
    ],
    totalAmount: 2598,
    discountAmount: 100,
    paymentMethod: 'UPI (Paytm)',
    paymentStatus: 'Paid',
    orderStatus: 'Delivered',
    deliveryDateEstimated: '10 Nov 2026'
  },
  {
    id: 'ord-104',
    orderNumber: 'RV-2026-9038',
    date: '09 Nov 2026, 03:10 PM',
    customerName: 'Sunita Devi',
    customerPhone: '+91 97092 33145',
    customerEmail: 'sunita.vaishali@gmail.com',
    shippingAddress: {
      street: 'Mahua Bazar Main Road',
      landmark: 'Near Durga Mandir',
      city: 'Mahua, Vaishali',
      state: 'Bihar',
      pincode: '844122'
    },
    items: [
      {
        productId: 'prod-lw-3',
        productName: 'Chanderi Silk Straight Anarkali Kurta Set with Dupatta',
        price: 1899,
        quantity: 1,
        selectedSize: 'XL (42)',
        selectedColor: 'Mustard Gold',
        image: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=400&q=80'
      }
    ],
    totalAmount: 1899,
    discountAmount: 0,
    paymentMethod: 'Cash on Delivery (COD)',
    paymentStatus: 'Cash on Delivery',
    orderStatus: 'Delivered',
    deliveryDateEstimated: '10 Nov 2026'
  }
];

export const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: 'cust-1',
    name: 'Amit Kumar Singh',
    email: 'amit.singh@gmail.com',
    phone: '+91 94314 58210',
    city: 'Hajipur (Shubhai Chowk)',
    totalOrders: 4,
    totalSpent: 18450,
    lastOrderDate: '10 Nov 2026',
    status: 'VIP'
  },
  {
    id: 'cust-2',
    name: 'Priya Kumari',
    email: 'priya.hajipur@outlook.com',
    phone: '+91 98350 14892',
    city: 'Hajipur (Dak Bungalow)',
    totalOrders: 3,
    totalSpent: 14200,
    lastOrderDate: '10 Nov 2026',
    status: 'Active'
  },
  {
    id: 'cust-3',
    name: 'Rajesh Mishra',
    email: 'mishra.rajesh@yahoo.com',
    phone: '+91 91223 87441',
    city: 'Hajipur (Ramshish Chowk)',
    totalOrders: 2,
    totalSpent: 5198,
    lastOrderDate: '09 Nov 2026',
    status: 'Active'
  },
  {
    id: 'cust-4',
    name: 'Sunita Devi',
    email: 'sunita.vaishali@gmail.com',
    phone: '+91 97092 33145',
    city: 'Mahua, Vaishali',
    totalOrders: 1,
    totalSpent: 1899,
    lastOrderDate: '09 Nov 2026',
    status: 'New'
  },
  {
    id: 'cust-5',
    name: 'Vikas Ranjan',
    email: 'vikas.ranjan@gmail.com',
    phone: '+91 99342 78104',
    city: 'Lalganj, Vaishali',
    totalOrders: 5,
    totalSpent: 22800,
    lastOrderDate: '06 Nov 2026',
    status: 'VIP'
  }
];

export const GOOGLE_SHEET_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbzo2J6_bdGUB-Jv7-G9pzWGj6wZcsO5hvCVZm64vJsvu1kXjh941wl8Bvj5DWA7BjTh_w/exec';

export const STORE_INFO = {
  name: 'Rupesh Vastralaya & Shopping Mall',
  tagline: "Shubhai Chowk's Premier Destination for Sarees, Suits, Sherwanis & Family Fashion",
  established: 'Since 2011',
  googleSheetWebhookUrl: GOOGLE_SHEET_WEBHOOK_URL,
  address: {
    street: 'Shubhai Chowk, Mahua Road',
    city: 'Hajipur',
    district: 'Vaishali',
    state: 'Bihar',
    pincode: '844102'
  },
  phone: '+91 6206875074',
  whatsappDisplay: '+91 6206875074 (Store & WhatsApp Assistance)',
  email: 'info@rupeshvastralaya.com',
  workingHours: 'Monday to Sunday: 9:30 AM – 9:00 PM',
  keyHighlights: [
    'Largest showroom for Banarasi & Kanjivaram Bridal Sarees in Vaishali district',
    'Specialized Gents Ethnic & Wedding Groom Collection',
    'Kids Festive Wear for all traditional occasions & celebrations',
    'Wholesale & Retail pricing with guaranteed fabric authenticity',
    'Custom tailoring, falling & pico service available in-store'
  ]
};

