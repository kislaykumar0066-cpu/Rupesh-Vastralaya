import { ArrowRight } from 'lucide-react';
import { useShop } from '../../context/ShopContext';
import { PRIMARY_SHOP, sellerIdOf } from '../../lib/marketplace';
import { ProductCard } from './ProductCard';

export function MerchantArrivals() {
  const { products, applyCategoryFilter, setSearchQuery } = useShop();
  const arrivals = products
    .filter((product) => sellerIdOf(product) !== PRIMARY_SHOP)
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
    .slice(0, 4);

  if (!arrivals.length) return null;

  return (
    <section aria-labelledby="merchant-arrivals-heading" className="border-b border-slate-200 bg-white py-6 sm:py-9">
      <div className="mx-auto max-w-7xl px-3 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5">
          <h2 id="merchant-arrivals-heading" className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            New from merchants
          </h2>
          <button type="button" onClick={() => {
            setSearchQuery('');
            applyCategoryFilter('All', 'shop');
          }} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-700 hover:underline">
            View full catalogue <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 min-[365px]:grid-cols-2 sm:gap-5 lg:grid-cols-4">
          {arrivals.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      </div>
    </section>
  );
}
