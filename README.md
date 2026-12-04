# Rupesh Vastralaya & Shopping Mall

> **Modern Flipkart-Inspired Indian Fashion E-Commerce Platform**  
> **Location:** Shubhai Chowk, Mahua Road, Hajipur, Bihar (844102)  
> **Phone & WhatsApp:** +91 6206875074  
> **Tech Stack:** React 18, TypeScript, Vite, Tailwind CSS, Lucide React  

---

## 🌟 Overview

This project is a bespoke, client-ready web platform built for **Rupesh Vastralaya & Shopping Mall**, a premier Indian garments retail and wholesale destination in Hajipur, Bihar. It seamlessly integrates three comprehensive experiences:

1. 🛍️ **Customer Storefront:** Modern Indian ethnic fashion shopping experience with Flipkart-inspired blue & gold styling, Category Navigation Bar with instant filtering, rich promotional hero banners, department showcases (Ladies Wear, Gents Wear, Kids Wear), Deal of the Day countdown timer, detailed product specifications modal with Hajipur pincode checking, shopping cart drawer, simulated express checkout, automated real-time **Google Sheet Webhook sync**, real-time **Supabase customer & order sync**, printable **Retail Purchase Invoices** with GSTIN, and physical showroom showcase at Shubhai Chowk.
2. 📊 **Shopkeeper Dashboard & Admin Portal:** An interactive management back-office for store owners featuring:
   - **Strict Two-Portal Security Gate**: Distinct Customer Login (mobile auto-recognition via Supabase `customers` table) and Admin Login (Admin Phone `6206875074`, User ID & Password with SMS OTP recovery flow).
   - **Clickable Admin Profile & Settings Modal**: Edit Store Profile (Email, Mobile, GSTIN `10MXOPK2445Q1ZT`), change Admin credentials (with current password verification), and access private WaaS Business Packages.
   - **7-Day Free Trial & Annual Subscription Paywall**: Live countdown ticker, `localStorage` per-email account tracking, demo expiry simulation button, and annual renewal overlay (First-year launch offer: ₹10,499/yr, saving ₹4,500).
   - **AI Catalog Image Enhancer**: Direct device/gallery image upload with client-side Canvas AI studio lighting and backdrop framing.
   - **Stock Management with Instant Search**: Real-time filtering by garment title, category, or SKU.
   - **Customer Order Queue & Bill Generator**: 1-click **Generate Bill** button on every order creating an authentic retail tax invoice with GST breakdown and print/PDF support.
   - **Supabase & Google Sheet Automation**: Live dual sync of orders and customers.
3. 💎 **Three Business Packages Comparison (Admin Only):** A comprehensive comparison matrix presenting the 3 development tiers (Starter, Business Pro, Enterprise Advance) exclusively reserved for client proposals and consultations inside the Admin Portal.

---

## 🚀 Quick Start Guide

### 1. Start the Local Development Server
Open your terminal in this project folder and run:

```bash
npm run dev
```

### 2. View in Browser
Open your browser and navigate to the displayed URL:
```text
http://localhost:5173
```

---

## ⚡ Key Highlights & Features

### 🛍️ Customer Experience
- **Flipkart Blue & Golden Accents**: Familiar, trustworthy Indian e-commerce layout with official brand logo (`/logo.png`).
- **Category Navigation Bar**: Clickable category tabs (**All Garments**, **Ladies Wear**, **Sarees & Lehengas**, **Gents Wear**, **Sherwanis & Suits**, **Kids Wear**, **Festive Boys & Girls**, and **Full Catalogue & Filters**) with dynamic case-insensitive filtering.
- **Retail Bill Generator**: Printable A4 retail invoice modal with GST breakdown (CGST 2.5%, SGST 2.5%), auto-generated invoice number, and `window.print()` support.
- **Express Checkout**: Automated customer order generation with instant dispatch to Google Sheets.

### 📊 Merchant & Admin Experience
- **Subscription Management**: 7-Day trial countdown (Days, Hours, Minutes, Seconds) and 365-day annual plan tracking tied to the merchant's login email in `localStorage`.
- **Demo Controls**: Instant buttons to simulate trial expiry, reset to a fresh 7-day trial, or switch merchant accounts for client presentations.
- **Annual Plan Paywall**: First-year launch discount (₹10,499/year instead of ₹14,999/year, Save ₹4,500) with simulated payment activation.
- **AI Studio Enhancer**: Transforms raw mobile photos of garments into catalog-ready studio images on HTML5 Canvas.
- **Google Sheet Webhook**: Default endpoint pre-configured in `src/config.ts` and `.env` (`https://script.google.com/macros/s/AKfycbzo...`) for automated order logging.

---

## 📁 Project Architecture

```text
├── src/
│   ├── config.ts                       # Global config (Google Sheet Webhook URL & syncOrderToGoogleSheet)
│   ├── components/
│   │   ├── common/
│   │   │   ├── Header.tsx              # Top bar, switcher pills, category strip, search dropdown
│   │   │   ├── Footer.tsx              # Value trust badges, Shubhai Chowk address, helpline
│   │   │   ├── NotificationToast.tsx   # Interactive toast notifications for user & admin actions
│   │   │   └── RetailInvoiceModal.tsx  # Printable retail cash memo & tax invoice with GST breakdown
│   │   ├── storefront/
│   │   │   ├── HeroBanner.tsx          # Grand wedding & festive carousel slider
│   │   │   ├── CategoryShowcase.tsx    # Ladies, Gents, Kids wear cards
│   │   │   ├── DealsCarousel.tsx       # Deal of the day with live countdown timer
│   │   │   ├── ProductCard.tsx         # Flipkart-style garment cards with Pro Studio & discount badges
│   │   │   ├── ProductDetailModal.tsx  # Multi-image gallery, size & color chips, Hajipur delivery check
│   │   │   ├── ProductListing.tsx      # Catalogue with price, category, stock filters and sorting
│   │   │   ├── CartDrawer.tsx          # Slide-out cart with quantity controls and discount breakdown
│   │   │   ├── CheckoutModal.tsx       # Customer address form & celebratory order receipt
│   │   │   ├── CustomerAccountModal.tsx# Profile preview: My Orders, Saved Addresses, Wishlist
│   │   │   └── StoreInfoSection.tsx    # Showroom address, timings, map & helpline
│   │   ├── dashboard/
│   │   │   └── ShopkeeperDashboard.tsx # Overview, Products CRUD, Stock adjuster, Orders, Customers, Reports, Subscription Paywall & Demo Controls
│   │   └── packages/
│   │       └── BusinessPackages.tsx    # Starter, Business Pro & Enterprise comparison (No prices)
│   ├── context/
│   │   └── ShopContext.tsx             # Central reactive state management for cart, products, orders & invoices
│   ├── data/
│   │   └── mockData.ts                 # Curated realistic Indian garments & Hajipur orders data
│   ├── types/
│   │   └── index.ts                    # Clean TypeScript interfaces (Product, Order, Customer, ShopkeeperSubscription)
│   ├── App.tsx                         # Main view router & persistent global modals
│   ├── main.tsx                        # Application mount point
│   └── index.css                       # Tailwind directives and custom scrollbars
├── .env                                # Active environment variables (VITE_GOOGLE_SHEET_WEBHOOK_URL)
├── .env.example                        # Example environment template
├── package.json
├── tailwind.config.js                  # Royal blue (#2874f0) & subtle gold (#f59e0b) design system
├── tsconfig.json
└── vite.config.ts
```

---

## 🏪 Store Information
- **Store Name:** Rupesh Vastralaya & Shopping Mall
- **Address:** Shubhai Chowk, Mahua Road, Hajipur, Vaishali District, Bihar - 844102
- **Registered GSTIN:** 10MXOPK2445Q1ZT
- **Helpline & WhatsApp:** +91 6206875074
- **Working Hours:** Monday to Sunday: 9:30 AM – 9:00 PM
