import React, {useEffect, useState} from 'react';
import {Loader2, LogOut, Plus, ShieldCheck, X} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {useCart} from '../context/CartContext';
import {MEKELLE_SUBCITIES} from '../data/mekelle';
import {formatEta, formatUnit, TRANSLATIONS, UNIT_LABELS} from '../i18n/translations';
import {getDefaultCartKey, makeCartKey} from '../services/api';
import {Product} from '../types';
import {ProductVisual} from './ProductVisual';

export const ProductDetailModal: React.FC<{
  product: Product | null;
  onClose: () => void;
}> = ({product, onClose}) => {
  const {lang, cartMap, incrementItem, decrementItem} = useCart();
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!product) {
      setSelectedVariantId(undefined);
      return;
    }
    const variants = product.variants && product.variants.length > 0 ? product.variants : null;
    if (variants) {
      const def = variants.find((v) => v.unitAmount === product.unitAmount) ?? variants[0];
      setSelectedVariantId(def.id);
    } else {
      setSelectedVariantId(undefined);
    }
  }, [product]);

  if (!product) return null;
  const t = TRANSLATIONS[lang];
  const variants = product.variants && product.variants.length > 0 ? product.variants : null;
  const activeVariant = variants
    ? variants.find((v) => v.id === selectedVariantId) ?? variants[0]
    : null;

  const activeUnit = activeVariant ? activeVariant.unit : product.unit;
  const activeAmount = activeVariant ? activeVariant.unitAmount : product.unitAmount;
  const activePrice = activeVariant ? activeVariant.priceEtb : product.priceEtb;
  const activeCompare = activeVariant ? activeVariant.compareAtEtb : product.compareAtEtb;
  const activeStockStatus = activeVariant ? activeVariant.stockStatus : product.stockStatus;
  const activeStockCount = activeVariant ? activeVariant.stockCount : product.stockCount;

  const cartKey = makeCartKey(product.id, activeVariant?.id);
  const quantity = cartMap[cartKey] || 0;
  const isOutOfStock = activeStockStatus === 'out_of_stock' || activeStockCount <= 0;
  const atMaxStock = quantity >= activeStockCount;
  const unitLabel = formatUnit(activeUnit, activeAmount, lang);
  const originName = lang === 'ti' ? product.originTi : product.originEn;

  const numericAmount = Number.parseFloat(activeAmount);
  const showUnitEconomics =
    (activeUnit === 'kg' || activeUnit === 'liter') &&
    Number.isFinite(numericAmount) &&
    numericAmount > 1;
  const perUnitPrice = showUnitEconomics ? Math.round(activePrice / numericAmount) : null;
  const savingsEtb = activeCompare && activeCompare > activePrice ? activeCompare - activePrice : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
        <div className="relative shrink-0">
          <ProductVisual product={product} unitDisplay={unitLabel} />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-white/90 text-slate-700 border border-slate-200 hover:bg-white cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div>
            <p className="text-xs text-slate-500 tabular-nums">
              {originName ? `${originName} · ` : ''}
              {unitLabel}
            </p>
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              {lang === 'ti' ? product.nameTi : product.nameEn}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              {lang === 'ti' ? product.descriptionTi : product.descriptionEn}
            </p>
          </div>

          {variants && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Pack size">
              {variants.map((v) => {
                const selected = v.id === activeVariant?.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {formatUnit(v.unit, v.unitAmount, lang)}
                  </button>
                );
              })}
            </div>
          )}

          {(product.nutritionEn || product.nutritionTi) && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <p className="text-xs font-semibold text-slate-700">{t.detailsLabel}</p>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {lang === 'ti' ? product.nutritionTi : product.nutritionEn}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 gap-3">
            <div>
              <span className="text-lg font-bold text-slate-900 tabular-nums">
                {activePrice.toLocaleString()} {t.currency}
              </span>
              {(perUnitPrice !== null || savingsEtb > 0) && (
                <p className="text-xs text-slate-500 tabular-nums">
                  {perUnitPrice !== null &&
                    `${perUnitPrice.toLocaleString()} ${t.currency}/${UNIT_LABELS[activeUnit][lang]}`}
                  {perUnitPrice !== null && savingsEtb > 0 ? ' · ' : ''}
                  {savingsEtb > 0 && (
                    <span className="font-semibold text-amber-700">
                      {t.saveLabel} {savingsEtb.toLocaleString()} {t.currency}
                    </span>
                  )}
                </p>
              )}
            </div>

            {isOutOfStock ? (
              <span className="text-xs font-semibold text-rose-700">{t.outOfStock}</span>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                {quantity > 0 && (
                  <button
                    type="button"
                    onClick={() => decrementItem(cartKey)}
                    className="min-w-[40px] min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-bold cursor-pointer"
                  >
                    −
                  </button>
                )}
                <button
                  type="button"
                  disabled={atMaxStock}
                  onClick={() => incrementItem(cartKey)}
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {quantity > 0 ? `${t.add} (${quantity})` : t.add}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AlternativesModal: React.FC<{
  product: Product | null;
  onClose: () => void;
}> = ({product, onClose}) => {
  const {lang, products, incrementItem} = useCart();
  if (!product) return null;
  const t = TRANSLATIONS[lang];

  const alternatives = products
    .filter(
      (p) =>
        p.id !== product.id &&
        p.category === product.category &&
        p.stockStatus !== 'out_of_stock' &&
        p.stockCount > 0,
    )
    .sort((a, b) => {
      const aPreferred = product.alternativeIds?.includes(a.id) ? 0 : 1;
      const bPreferred = product.alternativeIds?.includes(b.id) ? 0 : 1;
      return aPreferred - bPreferred;
    });

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 sm:p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-slate-200 p-5 shadow-xl space-y-4 pb-safe">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">{t.alternativesTitle}</h3>
            <p className="mt-1 text-xs text-slate-500">{t.alternativesSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
          {alternatives.slice(0, 4).map((alt) => (
            <div key={alt.id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {lang === 'ti' ? alt.nameTi : alt.nameEn}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatUnit(alt.unit, alt.unitAmount, lang)} · {alt.priceEtb.toLocaleString()}{' '}
                  {t.currency}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  incrementItem(getDefaultCartKey(alt));
                  onClose();
                }}
                className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.replaceOrAdd}</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ZonesModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({isOpen, onClose}) => {
  const {lang, selectedSubCityId, setSelectedSubCityId} = useCart();
  if (!isOpen) return null;
  const t = TRANSLATIONS[lang];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 sm:p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-slate-200 p-5 shadow-xl space-y-4 pb-safe">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">{t.zonesModalTitle}</h3>
            <p className="mt-1 text-xs text-slate-500">{t.zonesModalSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[65vh] overflow-y-auto">
          {MEKELLE_SUBCITIES.map((zone) => {
            const active = zone.id === selectedSubCityId;
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => {
                  setSelectedSubCityId(zone.id);
                  onClose();
                }}
                className={`w-full px-4 py-3 flex items-center justify-between text-left transition-colors cursor-pointer ${
                  active ? 'bg-emerald-50' : 'bg-white hover:bg-slate-50'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {lang === 'ti' ? zone.nameTi : zone.nameEn}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {formatEta(zone.etaMinutes, lang)} · {t.freeLabel}{' '}
                    {zone.freeThresholdEtb.toLocaleString()}+ {t.currency}
                  </p>
                </div>
                <span className="text-sm font-bold text-emerald-700 tabular-nums">
                  {zone.feeEtb} {t.currency}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const AdminAuthModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onAdminAuthenticated: () => void;
}> = ({isOpen, onClose, onAdminAuthenticated}) => {
  const {
    user,
    isAdmin,
    isCheckingRole,
    authError,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  } = useAuth();

  useEffect(() => {
    if (isOpen && isAdmin) {
      onAdminAuthenticated();
      onClose();
    }
  }, [isOpen, isAdmin, onAdminAuthenticated, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 sm:p-4 backdrop-blur-xs">
      <div
        className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl space-y-4 pb-safe"
        role="dialog"
        aria-modal="true"
        aria-label="Store Manager Sign-In"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">Store Manager Sign-In</h3>
              <p className="text-xs text-slate-500">
                Authorized access for Addi Mart Store Operations
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              onClose();
            }}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isCheckingRole ? (
          <div className="py-6 flex flex-col items-center justify-center gap-2 text-xs font-medium text-slate-600">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span>Verifying store manager permissions...</span>
          </div>
        ) : user && !isAdmin ? (
          <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-semibold text-amber-900">
              Access restricted to authorized store managers.
            </p>
            <p className="text-xs text-amber-800">
              Signed in as <span className="font-mono font-semibold">{user.email}</span>.
            </p>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center justify-center gap-1.5 w-full min-h-[40px] rounded-xl border border-amber-300 bg-white text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out &amp; Switch Account</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 leading-relaxed">
              Sign in with your authorized manager Google account to manage live inventory stock,
              Bajaj orders, and store expenses.
            </p>
            {authError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {authError}
              </p>
            )}
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full min-h-[44px] rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Continue with Google</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

