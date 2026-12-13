import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ShopProvider } from './context/ShopContext';
import { isMerchantPath } from './lib/merchantRoute';
import { MerchantApp } from './MerchantApp';
import './index.css';

const merchantOnly = isMerchantPath(window.location.pathname);
if (merchantOnly) document.title = 'Rupesh Merchant';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ShopProvider merchantOnly={merchantOnly}>
      {merchantOnly ? <MerchantApp /> : <App />}
    </ShopProvider>
  </React.StrictMode>
);

