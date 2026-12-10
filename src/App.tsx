import {lazy, Suspense, useEffect, useMemo, useState} from 'react';
import {Archive, Loader2, RotateCcw, ShoppingCart, Store} from 'lucide-react';
import {BundlesShelf} from './components/BundlesShelf';
import {BuyAgainShelf} from './components/BuyAgainShelf';
import {CartCheckoutDrawer} from './components/CartCheckoutDrawer';
import {FloatingCartBar} from './components/FloatingCartBar';
import {Footer} from './components/Footer';
import {Header} from './components/Header';
import {
  AdminAuthModal,
  AlternativesModal,
  ProductDetailModal,
  ZonesModal,
} from './components/Modals';
import {OrdersDrawer} from './components/OrdersDrawer';
import {ProductCard} from './components/ProductCard';
import {ProductGridSkeleton} from './components/ProductGridSkeleton';
import {useAuth} from './context/AuthContext';
import {useCart} from './context/CartContext';
import {useChannelContext} from './context/ChannelContext';
import {
  CATEGORIES,
  HERO_BANNER_IMAGE,
} from './data/mekelle';
import {TRANSLATIONS} from './i18n/translations';
import {fuzzySearchProducts} from './services/api';
import {CategoryId, Product, SortOption} from './types';

const StoreOpsSuite = lazy(() => import('./components/StoreOpsSuite'));

export default function App() {
  const {isAdmin, authReady} = useAuth();
  const {isTelegram, bindMainButton, bindBackButton, safeBottomPx} = useChannelContext();
  const {
    lang,
    products,
    isCatalogLoading,
    itemCount,
    subtotalEtb,
    remainingForFree,
    qualifiesFreeDelivery,
    orders,
    savedIds,
    reorderToast,
    bundleToast,
    reorderLastBasket,
    refreshCatalog,
  } = useCart();

  const [activeView, setActiveView] = useState<'shop' | 'ops'>('shop');
  const [isAdminAuthOpen, setIsAdminAuthOpen] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [inStockOnly, setInStockOnly] = useState(false);

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isOrdersOpen, setIsOrdersOpen] = useState(false);
  const [isZonesOpen, setIsZonesOpen] = useState(false);
  const [inspectedProduct, setInspectedProduct] = useState<Product | null>(null);
  const [alternativesTarget, setAlternativesTarget] = useState<Product | null>(null);

  const t = TRANSLATIONS[lang];

  // Reset back to Shop view whenever admin signs out
  useEffect(() => {
    if (!isAdmin && activeView === 'ops') {
      setActiveView('shop');
    }
  }, [isAdmin, activeView]);

  // Support deep link ?admin=1 or #admin to open Manager Sign-In / Store Ops
  useEffect(() => {
    if (!authReady) return;
    const params = new URLSearchParams(window.location.search);
    const wantsAdmin = params.get('admin') === '1' || window.location.hash === '#admin';
    if (!wantsAdmin) return;
    if (isAdmin) {
      setActiveView('ops');
    } else {
      setIsAdminAuthOpen(true);
    }
  }, [authReady, isAdmin]);

  const hasOpenOverlay =
    isCartOpen ||
    isOrdersOpen ||
    isZonesOpen ||
    isAdminAuthOpen ||
    Boolean(inspectedProduct) ||
    Boolean(alternativesTarget);

  useEffect(() => {
    if (!isTelegram) return;
    if (!isCartOpen && itemCount > 0) {
      const freeCopy = qualifiesFreeDelivery
        ? t.freeDeliveryUnlocked
        : `${t.freeDeliveryRemainingPrefix} ${remainingForFree.toLocaleString()} ${t.freeDeliveryRemainingSuffix}`;
      return bindMainButton(
        `${t.openCheckout} (${itemCount}) · ${subtotalEtb.toLocaleString()} ${t.currency} · ${freeCopy}`,
        () => setIsCartOpen(true),
      );
    }
    return bindMainButton(null);
  }, [
    isTelegram,
    isCartOpen,
    itemCount,
    subtotalEtb,
    remainingForFree,
    qualifiesFreeDelivery,
    t.openCheckout,
    t.currency,
    t.freeDeliveryUnlocked,
    t.freeDeliveryRemainingPrefix,
    t.freeDeliveryRemainingSuffix,
    bindMainButton,
  ]);

  useEffect(() => {
    return bindBackButton(hasOpenOverlay, () => {
      if (inspectedProduct) setInspectedProduct(null);
      else if (alternativesTarget) setAlternativesTarget(null);
      else if (isAdminAuthOpen) setIsAdminAuthOpen(false);
      else if (isZonesOpen) setIsZonesOpen(false);
      else if (isOrdersOpen) setIsOrdersOpen(false);
      else if (isCartOpen) setIsCartOpen(false);
    });
  }, [
    hasOpenOverlay,
    inspectedProduct,
    alternativesTarget,
    isAdminAuthOpen,
    isZonesOpen,
    isOrdersOpen,
    isCartOpen,
    bindBackButton,
  ]);

  const filteredProducts = useMemo(() => {
    let base = products;
    if (selectedCategory === 'saved') {
      base = products.filter((p) => savedIds.includes(p.id));
    } else if (selectedCategory !== 'all') {
      base = products.filter((p) => p.category === selectedCategory);
    }

    if (inStockOnly) {
      base = base.filter((p) => p.stockStatus !== 'out_of_stock' && p.stockCount > 0);
    }

    const searched = fuzzySearchProducts(base, searchQuery);

    if (sortBy === 'price_asc') {
      return [...searched].sort((a, b) => a.priceEtb - b.priceEtb);
    }
    if (sortBy === 'price_desc') {
      return [...searched].sort((a, b) => b.priceEtb - a.priceEtb);
    }
    if (sortBy === 'savings') {
      return [...searched].sort((a, b) => {
        const savA = a.compareAtEtb ? a.compareAtEtb - a.priceEtb : 0;
        const savB = b.compareAtEtb ? b.compareAtEtb - b.priceEtb : 0;
        return savB - savA;
      });
    }
    return searched;
  }, [products, selectedCategory, savedIds, inStockOnly, searchQuery, sortBy]);

  return (
    <div
      id="top"
      className="min-h-screen flex flex-col bg-[#F9FAFB] text-slate-900 pb-24 overflow-x-hidden"
    >
      {reorderToast && (
        <div
          role="status"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white shadow-md text-center"
        >
          {t.reorderedMergedNote}
        </div>
      )}

      {bundleToast && (
        <div
          role="status"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white shadow-md text-center"
        >
          {t.bundleAddedToast}
        </div>
      )}

      {/* Sticky 3-Zone Quick-Commerce App Header */}
      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenOrders={() => setIsOrdersOpen(true)}
        onOpenZones={() => setIsZonesOpen(true)}
        onJumpToSaved={() => {
          setActiveView('shop');
          setSelectedCategory('saved');
          window.setTimeout(() => {
            document.getElementById('catalog')?.scrollIntoView({behavior: 'smooth'});
          }, 50);
        }}
        activeView={activeView}
        onChangeView={setActiveView}
      />

      {isAdmin && activeView === 'ops' ? (
        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto w-full px-4 py-16 flex items-center justify-center gap-2 text-sm text-slate-600">
              <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
              <span>Loading Store Operations Suite...</span>
            </div>
          }
        >
          <StoreOpsSuite onRefreshCatalog={refreshCatalog} />
        </Suspense>
      ) : (
        <>
          {/* Storefront Hero Section */}
          <section className="max-w-7xl mx-auto w-full px-3 sm:px-6 pt-5">
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-7 p-5 sm:p-8 lg:p-10 flex flex-col justify-center">
                <p className="text-xs font-semibold text-emerald-700">{t.heroKicker}</p>
                <h1
                  className="mt-2 text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight leading-tight max-w-2xl"
                  style={{textWrap: 'balance'}}
                >
                  {t.heroTitle}
                </h1>
                <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  {t.heroSubtitle}
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <a
                    href="#catalog"
                    className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap"
                  >
                    {t.heroPrimaryCta}
                  </a>

                  {orders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => reorderLastBasket(() => setIsCartOpen(true))}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-sm font-semibold hover:bg-amber-100 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{t.heroSecondaryCta}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 relative min-h-[190px] sm:min-h-[250px] bg-slate-100">
                <img
                  src={HERO_BANNER_IMAGE}
                  alt="Fresh Mekelle grocery delivery crate"
                  width={1200}
                  height={800}
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </section>

          {/* Buy Again Horizontal Reorder Strip */}
          <BuyAgainShelf onOpenCart={() => setIsCartOpen(true)} />

      {/* Category Filter Strip */}
      <section id="categories" className="max-w-7xl mx-auto w-full px-3 sm:px-6 mt-5">
        <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {lang === 'ti' ? cat.nameTi : cat.nameEn}
              </button>
            );
          })}
        </div>
      </section>

      {/* One-Tap Kitchen Bundles */}
      <BundlesShelf />

      {/* High-Density Quick-Commerce Catalog Grid */}
      <main id="catalog" className="max-w-7xl mx-auto w-full px-3 sm:px-6 mt-6 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5">
          <div className="flex items-baseline gap-2">
            <h2 className="text-base sm:text-xl font-bold text-slate-900">{t.catalogTitle}</h2>
            <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
              {filteredProducts.length} {t.itemsCountSuffix}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setInStockOnly((v) => !v)}
              className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                inStockOnly
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.inStockOnly}
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort products"
              className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
            >
              <option value="featured">{t.sortFeatured}</option>
              <option value="price_asc">{t.sortPriceAsc}</option>
              <option value="price_desc">{t.sortPriceDesc}</option>
              <option value="savings">{t.sortSavings}</option>
            </select>
          </div>
        </div>

        {isCatalogLoading ? (
          <ProductGridSkeleton count={10} />
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center">
            <p className="text-base font-semibold text-slate-900">
              {selectedCategory === 'saved' ? t.savedEmptyTitle : t.noResultsTitle}
            </p>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              {selectedCategory === 'saved' ? t.savedEmptySubtitle : t.noResultsSubtitle}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setInStockOnly(false);
              }}
              className="mt-4 min-h-[44px] px-5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              {t.resetFilters}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-4">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onInspect={setInspectedProduct}
                onOpenAlternatives={setAlternativesTarget}
              />
            ))}
          </div>
        )}
      </main>

          <Footer
            onSelectCategory={setSelectedCategory}
            onOpenZones={() => setIsZonesOpen(true)}
            onOpenOrders={() => setIsOrdersOpen(true)}
            onOpenAdminAuth={() => {
              if (isAdmin) {
                setActiveView('ops');
              } else {
                setIsAdminAuthOpen(true);
              }
            }}
          />
        </>
      )}

      {/* Strictly Admin-Only Bottom Switcher (Shop | Cart | Store Ops) */}
      {isAdmin ? (
        <nav
          aria-label="Manager Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
          style={safeBottomPx > 0 ? {paddingBottom: `${safeBottomPx}px`} : undefined}
        >
          <div className="max-w-lg mx-auto grid grid-cols-3 h-16 px-2">
            <button
              type="button"
              onClick={() => setActiveView('shop')}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeView === 'shop'
                  ? 'text-emerald-800'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span
                className={`px-3.5 py-1 rounded-full ${
                  activeView === 'shop' ? 'bg-emerald-50 text-emerald-800' : ''
                }`}
              >
                <Store className="w-4 h-4" />
              </span>
              <span>{t.navShop}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="relative flex flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <span className="relative px-3.5 py-1">
                <ShoppingCart className="w-4 h-4" />
                {itemCount > 0 && (
                  <span className="absolute -top-0.5 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                    {itemCount}
                  </span>
                )}
              </span>
              <span>{t.viewCart}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('ops')}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                activeView === 'ops'
                  ? 'text-emerald-800'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span
                className={`px-3.5 py-1 rounded-full ${
                  activeView === 'ops' ? 'bg-emerald-50 text-emerald-800' : ''
                }`}
              >
                <Archive className="w-4 h-4" />
              </span>
              <span>Store Ops</span>
            </button>
          </div>
        </nav>
      ) : (
        /* Thumb-Zone Floating Cart Bar for shoppers */
        <FloatingCartBar isCartOpen={isCartOpen} onOpenCart={() => setIsCartOpen(true)} />
      )}

      {/* Slide-Over Cart & Checkout Drawer */}
      <CartCheckoutDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onOrderSubmitted={() => {
          setIsCartOpen(false);
          setIsOrdersOpen(true);
        }}
      />

      {/* Slide-Over My Orders & Live 4-Stage Tracker Drawer */}
      <OrdersDrawer
        isOpen={isOrdersOpen}
        onClose={() => setIsOrdersOpen(false)}
        onReorderedToCart={() => {
          setIsOrdersOpen(false);
          setIsCartOpen(true);
        }}
      />

      <ProductDetailModal
        product={inspectedProduct}
        onClose={() => setInspectedProduct(null)}
      />

      <AlternativesModal
        product={alternativesTarget}
        onClose={() => setAlternativesTarget(null)}
      />

      <ZonesModal isOpen={isZonesOpen} onClose={() => setIsZonesOpen(false)} />

      <AdminAuthModal
        isOpen={isAdminAuthOpen}
        onClose={() => setIsAdminAuthOpen(false)}
        onAdminAuthenticated={() => setActiveView('ops')}
      />
    </div>
  );
}
