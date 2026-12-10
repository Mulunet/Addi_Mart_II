import React from 'react';
import {
  Clock,
  Lock,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Send,
  ShoppingBasket,
  Truck,
} from 'lucide-react';
import {MERCHANT_CONFIG} from '../config/merchant';
import {useAuth} from '../context/AuthContext';
import {useCart} from '../context/CartContext';
import {CATEGORIES, MEKELLE_SUBCITIES} from '../data/mekelle';
import {TRANSLATIONS} from '../i18n/translations';
import {CategoryId} from '../types';

interface FooterProps {
  onSelectCategory: (id: CategoryId) => void;
  onOpenZones: () => void;
  onOpenOrders: () => void;
  onOpenAdminAuth: () => void;
}

function formatEthiopianDisplayPhone(digits: string): string {
  if (digits.startsWith('251') && digits.length === 12) {
    return `+251 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`;
  }
  return digits;
}

export const Footer: React.FC<FooterProps> = ({
  onSelectCategory,
  onOpenZones,
  onOpenOrders,
  onOpenAdminAuth,
}) => {
  const {isAdmin} = useAuth();
  const {lang} = useCart();
  const t = TRANSLATIONS[lang];

  const shopCategories = CATEGORIES.filter(
    (c) => c.id !== 'all' && c.id !== 'saved',
  );
  const formattedPhone = formatEthiopianDisplayPhone(MERCHANT_CONFIG.whatsappNumber);
  const telHref = `tel:+${MERCHANT_CONFIG.whatsappNumber}`;
  const waHref = `https://wa.me/${MERCHANT_CONFIG.whatsappNumber}`;

  const handleCategoryClick = (id: CategoryId) => {
    onSelectCategory(id);
    const el = document.getElementById('catalog');
    el?.scrollIntoView({behavior: 'smooth'});
  };

  return (
    <footer className="bg-white border-t border-slate-200 mt-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
          {/* Column 1: Brand Identity, Operating Hours & Accepted Payments */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <ShoppingBasket className="w-5 h-5" />
              </span>
              <div>
                <p className="text-base font-bold text-slate-900">
                  {MERCHANT_CONFIG.brandNameEn} / {MERCHANT_CONFIG.brandNameTi}
                </p>
                <p className="text-xs text-slate-500">
                  {lang === 'ti' ? MERCHANT_CONFIG.cityTi : MERCHANT_CONFIG.cityEn}
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {t.footerTagline}
            </p>

            <div className="space-y-1.5 text-xs text-slate-600">
              <p className="inline-flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{t.topBarHours}</span>
              </p>
              <p className="flex items-center gap-2">
                <Truck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  {lang === 'ti'
                    ? 'ልዕሊ 1,500 ብር ነጻ ምብጻሕ (ንኲሓ 2,500+ ብር)'
                    : 'Free Bajaj Delivery 1,500+ ETB (2,500+ ETB Quiha)'}
                </span>
              </p>
            </div>

            <div className="pt-1">
              <p className="text-[11px] font-semibold text-slate-500 mb-1.5">
                {t.footerPaymentsLabel}
              </p>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-700">
                <span className="px-2 py-1 rounded border border-slate-200 bg-slate-50">COD</span>
                <span className="px-2 py-1 rounded border border-slate-200 bg-slate-50">
                  Telebirr
                </span>
                <span className="px-2 py-1 rounded border border-slate-200 bg-slate-50">
                  CBE Birr
                </span>
                <span className="px-2 py-1 rounded border border-slate-200 bg-slate-50">
                  M-Pesa
                </span>
              </div>
            </div>
          </div>

          {/* Column 2: Shop Aisles */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              {t.footerShopHeading}
            </h3>
            <ul className="space-y-2">
              {shopCategories.map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => handleCategoryClick(cat.id)}
                    className="text-xs sm:text-sm text-slate-600 hover:text-emerald-700 transition-colors text-left cursor-pointer"
                  >
                    {lang === 'ti' ? cat.nameTi : cat.nameEn}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Transparent Mekelle Delivery Zones */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              {t.footerZonesHeading}
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-600">
              {MEKELLE_SUBCITIES.map((zone) => (
                <li key={zone.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {lang === 'ti' ? zone.nameTi : zone.nameEn}
                  </span>
                  <span className="tabular-nums font-semibold text-slate-800 shrink-0">
                    {zone.feeEtb} {t.currency}
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onOpenZones}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 pt-1 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{t.footerChangeZoneBtn}</span>
            </button>
          </div>

          {/* Column 4: Customer Care & Ordering Channels */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              {t.footerSupportHeading}
            </h3>
            <div className="space-y-2.5 text-xs sm:text-sm">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-slate-700 hover:text-emerald-700 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <p className="font-semibold text-xs">{t.footerWhatsappLabel}</p>
                  <p className="text-xs text-slate-500 tabular-nums">{formattedPhone}</p>
                </div>
              </a>

              <a
                href={telHref}
                className="flex items-center gap-2 text-slate-700 hover:text-emerald-700 transition-colors"
              >
                <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <p className="font-semibold text-xs">{t.footerCallLabel}</p>
                  <p className="text-xs text-slate-500 tabular-nums">{formattedPhone}</p>
                </div>
              </a>

              <div className="flex items-center gap-2 text-slate-700">
                <Send className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <p className="font-semibold text-xs">{t.footerTelegramLabel}</p>
                  <p className="text-xs text-slate-500">{MERCHANT_CONFIG.telegramBotHandle}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenOrders}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-800 transition-colors cursor-pointer"
              >
                <PackageCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t.myOrdersDrawerTitle}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Trust Strip (Zero developer/channel telemetry) */}
        <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <p>{t.footerCopyright}</p>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-slate-600 font-medium">{t.footerTrustLine}</p>
            <button
              type="button"
              onClick={onOpenAdminAuth}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-emerald-700 transition-colors cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              <span>{isAdmin ? 'Store Ops' : 'Manager Sign-In'}</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
