import { Product, Order, Customer } from '../types';

import starterCatalog from '../../server/starterCatalog.json';

export const INITIAL_PRODUCTS = starterCatalog as Product[];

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

export const STORE_INFO = {
  name: 'Rupesh Vastralaya & Shopping Mall',
  tagline: "Shubhai Chowk's Premier Destination for Sarees, Suits, Sherwanis & Family Fashion",
  established: 'Since 2011',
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

