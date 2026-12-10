import React, {useState} from 'react';
import {Heart, Minus, Plus, RefreshCw} from 'lucide-react';
import {useCart} from '../context/CartContext';
import {CATEGORIES} from '../data/mekelle';
import {formatLowStock, formatUnit, TRANSLATIONS, UNIT_LABELS} from '../i18n/translations';
import {makeCartKey} from '../services/api';
import {Product} from '../types';
import {ProductVisual} from './ProductVisual';

interface ProductCardProps {
  product: Product;
  onInspect: (product: Product) => void;
  onOpenAlternatives: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onInspect,
  onOpenAlternatives,
}) => {
  const {lang, cartMap, savedIds, toggleSaved, incrementItem, decrementItem} = useCart();
  const t = TRANSLATIONS[lang];
  const variants = product.variants && product.variants.length > 0 ? product.variants : null;

  const defaultVariant = variants
    ? variants.find((v) => v.unitAmount === product.unitAmount) ?? variants[0]
    : null;

  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(
    defaultVariant?.id,
  );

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
  const isSaved = savedIds.includes(product.id);

  const title = lang === 'ti' ? product.nameTi : product.nameEn;
  const categoryObj = CATEGORIES.find((c) => c.id === product.category);
  const categoryName = categoryObj ? (lang === 'ti' ? categoryObj.nameTi : categoryObj.nameEn) : '';
  const originName = lang === 'ti' ? product.originTi : product.originEn;
  const unitLabel = formatUnit(activeUnit, activeAmount, lang);

  const isOutOfStock = activeStockStatus === 'out_of_stock' || activeStockCount <= 0;
  const atMaxStock = quantity >= activeStockCount;

  const stockLabel = isOutOfStock
    ? t.outOfStock
    : activeStockStatus === 'low_stock' || activeStockCount <= 6
      ? formatLowStock(activeStockCount, lang)
      : t.inStock;

  const stockTextColor = isOutOfStock
    ? 'text-rose-700'
    : activeStockStatus === 'low_stock' || activeStockCount <= 6
      ? 'text-amber-700'
      : 'text-emerald-700';

  const numericAmount = Number.parseFloat(activeAmount);
  const showUnitEconomics =
    (activeUnit === 'kg' || activeUnit === 'liter') &&
    Number.isFinite(numericAmount) &&
    numericAmount > 1;
  const perUnitPrice = showUnitEconomics ? Math.round(activePrice / numericAmount) : null;
  const savingsEtb = activeCompare && activeCompare > activePrice ? activeCompare - activePrice : 0;

  const handleCardPrimaryClick = () => {
    if (isOutOfStock) {
      onOpenAlternatives(product);
    } else {
      onInspect(product);
    }
  };

  return (
    <article className="group flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden transition-transform duration-150 hover:-translate-y-0.5 min-w-0">
      <div className="relative">
        <button
          type="button"
          onClick={handleCardPrimaryClick}
          className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer block"
          aria-label={isOutOfStock ? `${title} - ${t.similarAlternatives}` : title}
        >
          <div className={isOutOfStock ? 'opacity-60 grayscale-[35%]' : ''}>
            <ProductVisual product={product} unitDisplay={unitLabel} />
          </div>
        </button>

        {savingsEtb > 0 && !isOutOfStock && (
          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-bold tracking-tight tabular-nums shadow-xs">
            -{savingsEtb.toLocaleString()} {t.currency}
          </span>
        )}

        <button
          type="button"
          onClick={() => toggleSaved(product.id)}
          aria-label={isSaved ? 'Remove from saved pantry' : 'Save to pantry'}
          className="absolute top-2 right-2 min-w-[34px] min-h-[34px] sm:min-w-[38px] sm:min-h-[38px] flex items-center justify-center rounded-full bg-white/90 border border-slate-200/80 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
        >
          <Heart
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
              isSaved ? 'fill-rose-500 text-rose-500' : 'text-slate-500'
            }`}
          />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-2.5 sm:p-3.5 min-w-0">
        {/* Zero-pill inline metadata with origin & exact stock urgency */}
        <div className="flex flex-wrap items-center gap-x-1 text-[11px] text-slate-500 min-w-0 leading-tight">
          <span className="truncate max-w-[90px] sm:max-w-none">{originName || categoryName}</span>
          <span aria-hidden="true">·</span>
          <span className={`shrink-0 font-semibold ${stockTextColor}`}>{stockLabel}</span>
        </div>

        <button
          type="button"
          onClick={handleCardPrimaryClick}
          className="mt-1 text-left text-xs sm:text-[15px] font-semibold text-slate-900 leading-snug line-clamp-2 hover:text-emerald-700 transition-colors cursor-pointer"
        >
          {title}
        </button>

        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
          {unitLabel}
          {perUnitPrice !== null && (
            <span>
              {' '}
              · {perUnitPrice.toLocaleString()} {t.currency}/{UNIT_LABELS[activeUnit][lang]}
            </span>
          )}
        </p>

        {/* Multi-size pack variant selector */}
        {variants && (
          <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Pack size">
            {variants.map((v) => {
              const selected = v.id === activeVariant?.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVariantId(v.id)}
                  className={`min-h-[28px] px-2 rounded-md border text-[10px] sm:text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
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

        <div className="mt-auto pt-2.5 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-col min-w-0">
            <span className="text-sm sm:text-base font-bold text-slate-900 tabular-nums leading-tight">
              {activePrice.toLocaleString()} {t.currency}
            </span>
            {activeCompare && activeCompare > activePrice && (
              <span className="text-[11px] text-slate-400 line-through tabular-nums">
                {activeCompare.toLocaleString()} {t.currency}
              </span>
            )}
          </div>

          {isOutOfStock ? (
            <button
              type="button"
              onClick={() => onOpenAlternatives(product)}
              className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-[40px] px-2 sm:px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-[11px] sm:text-xs font-semibold hover:bg-amber-100 transition-colors shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3 shrink-0" />
              <span className="truncate max-w-[95px] sm:max-w-[130px]">
                {t.similarAlternatives}
              </span>
            </button>
          ) : quantity > 0 ? (
            <div className="inline-flex items-center rounded-lg bg-emerald-600 text-white shrink-0">
              <button
                type="button"
                onClick={() => decrementItem(cartKey)}
                className="min-w-[30px] sm:min-w-[34px] min-h-[38px] sm:min-h-[40px] flex items-center justify-center hover:bg-emerald-700 rounded-l-lg transition-colors cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 sm:px-2 text-xs sm:text-sm font-bold tabular-nums select-none">
                {quantity}
              </span>
              <button
                type="button"
                disabled={atMaxStock}
                title={atMaxStock ? t.maxStockReached : undefined}
                onClick={() => incrementItem(cartKey)}
                className="min-w-[30px] sm:min-w-[34px] min-h-[38px] sm:min-h-[40px] flex items-center justify-center hover:bg-emerald-700 disabled:opacity-45 rounded-r-lg transition-colors cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => incrementItem(cartKey)}
              className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-lg border border-emerald-600/30 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-600 hover:text-white active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.add}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
