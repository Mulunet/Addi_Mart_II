import React, {useState} from 'react';
import {
  ChevronDown,
  Clock,
  Heart,
  History,
  LogOut,
  MapPin,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Truck,
  X,
} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {useCart} from '../context/CartContext';
import {useChannelContext} from '../context/ChannelContext';
import {TRENDING_SEARCHES} from '../data/mekelle';
import {formatEta, TRANSLATIONS} from '../i18n/translations';
import {OfflineIndicator} from './OfflineIndicator';
import {PWAInstallButton} from './PWAInstallButton';

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
  onOpenZones: () => void;
  onJumpToSaved: () => void;
  activeView?: 'shop' | 'ops';
  onChangeView?: (view: 'shop' | 'ops') => void;
}

export const Header: React.FC<HeaderProps> = ({
  searchQuery,
  onSearchChange,
  onOpenCart,
  onOpenOrders,
  onOpenZones,
  onJumpToSaved,
  activeView = 'shop',
  onChangeView,
}) => {
  const {user, isAdmin, signOutUser} = useAuth();
  const {
    lang,
    setLang,
    itemCount,
    subtotalEtb,
    activeSubCity,
    freeDeliveryThresholdEtb,
    hasActiveOrder,
    orders,
    savedIds,
  } = useCart();
  const {safeTopPx} = useChannelContext();
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  const t = TRANSLATIONS[lang];
  const showTrendingChips = isSearchFocused || searchQuery.trim().length > 0;

  return (
    <header
      className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe shadow-2xs"
      style={safeTopPx > 0 ? {paddingTop: `${safeTopPx}px`} : undefined}
    >
      <OfflineIndicator />

      {/* Informative Store Promise Bar (Desktop & Tablet) */}
      <div className="hidden sm:block bg-emerald-950 text-emerald-50 text-[11px] font-medium">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-emerald-400" />
              <span className="tabular-nums">
                {lang === 'ti'
                  ? `ልዕሊ ${freeDeliveryThresholdEtb.toLocaleString()} ብር ነጻ ምብጻሕ`
                  : `Free Bajaj Delivery ${freeDeliveryThresholdEtb.toLocaleString()}+ ETB`}
              </span>
            </span>
            <span className="text-emerald-700" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t.topBarHours}</span>
            </span>
          </div>
          <span className="text-emerald-200 tabular-nums">{t.topBarZonesCount}</span>
        </div>
      </div>

      {/* Main 3-Zone Header Bar */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5">
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 lg:gap-4">
          {/* Zone 1: Brand Emblem + Sub-City Selector */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 order-1">
            <a
              href="#top"
              className="inline-flex items-center gap-2.5 shrink-0 group focus-visible:outline-none"
            >
              <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs group-hover:bg-emerald-700 transition-colors shrink-0">
                <ShoppingBasket className="w-5 h-5" />
              </span>
              <span className="flex flex-col leading-none">
                <span className="text-[15px] sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
                  {t.brand}
                </span>
                <span className="text-[10px] font-medium text-slate-500 mt-0.5 whitespace-nowrap">
                  {lang === 'ti' ? 'መቐለ · ብባጃጅ' : 'Mekelle · Bajaj'}
                </span>
              </span>
            </a>

            <button
              type="button"
              onClick={onOpenZones}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 hover:bg-emerald-50/60 hover:border-emerald-200 transition-colors min-w-0 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="font-semibold text-slate-900 truncate max-w-[85px] sm:max-w-[130px]">
                {lang === 'ti' ? activeSubCity.nameTi : activeSubCity.nameEn}
              </span>
              <span className="text-slate-300 hidden xl:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500 tabular-nums hidden xl:inline shrink-0">
                {formatEta(activeSubCity.etaMinutes, lang)}
              </span>
              <span className="text-emerald-700 font-bold tabular-nums shrink-0">
                {activeSubCity.feeEtb} {t.currency}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          </div>

          {/* Zone 2: Centered Search on Desktop / Full-width Row 2 on Mobile */}
          {activeView !== 'ops' && (
            <div className="order-3 lg:order-2 basis-full lg:basis-auto lg:flex-1 lg:max-w-xl">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setIsSearchFocused(false)}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="w-full min-h-[40px] pl-10 pr-20 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[30px] px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200/70 inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{t.clearSearch}</span>
                </button>
              )}
            </div>
          </div>
          )}

          {/* Zone 3: Saved, Live Orders, Install, Language Toggle, Cart */}
          <div className="order-2 lg:order-3 flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onJumpToSaved}
              title={t.savedPantryBtn}
              aria-label={t.savedPantryBtn}
              className="hidden md:inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  savedIds.length > 0 ? 'fill-rose-500 text-rose-500' : 'text-slate-500'
                }`}
              />
              <span className="hidden xl:inline">{t.savedPantryBtn}</span>
              {savedIds.length > 0 && (
                <span className="tabular-nums text-slate-500">({savedIds.length})</span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenOrders}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {hasActiveOrder ? (
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
                </span>
              ) : (
                <History className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              )}
              <span className="hidden xs:inline">
                {hasActiveOrder ? t.activeTrackingLabel : t.navOrders}
              </span>
              {orders.length > 0 && (
                <span className="tabular-nums text-slate-500">({orders.length})</span>
              )}
            </button>

            <PWAInstallButton lang={lang} />

            {/* Bilingual Toggle (EN | ትግርኛ) */}
            <div
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200"
              role="group"
              aria-label="Language"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`min-h-[32px] px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'en'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('ti')}
                className={`min-h-[32px] px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'ti'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ትግርኛ
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenCart}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>
                {itemCount > 0
                  ? `${subtotalEtb.toLocaleString()} ${t.currency}`
                  : t.viewCart}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-700/80 text-[11px] tabular-nums font-bold">
                {itemCount}
              </span>
            </button>

            {isAdmin && user && (
              <div className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onChangeView?.(activeView === 'ops' ? 'shop' : 'ops')}
                  className="inline-flex items-center gap-1 min-h-[32px] px-2 rounded-lg text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 transition-colors cursor-pointer"
                  title={activeView === 'ops' ? 'Back to Storefront' : 'Open Store Operations'}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="max-w-[96px] truncate">
                    {(user.displayName || 'Manager').split(' ')[0]} · Mgr
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeView?.('shop');
                    void signOutUser();
                  }}
                  className="min-w-[30px] min-h-[32px] flex items-center justify-center rounded-lg text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  aria-label="Sign out manager"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Quick Trending Chips on Search Focus */}
        {activeView !== 'ops' && showTrendingChips && (
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
              {t.trendingLabel}
            </span>
            {TRENDING_SEARCHES.map((chip) => (
              <button
                key={chip.query}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSearchChange(chip.query);
                }}
                className="min-h-[30px] px-2.5 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {lang === 'ti' ? chip.ti : chip.en}
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
};
