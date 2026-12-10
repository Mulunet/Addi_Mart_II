import React from 'react';
import {Minus, Plus, RotateCcw} from 'lucide-react';
import {useCart} from '../context/CartContext';
import {formatUnit, TRANSLATIONS} from '../i18n/translations';
import {
  getDefaultCartKey,
  makeCartKey,
  resolveCatalogSelection,
} from '../services/api';

interface BuyAgainShelfProps {
  onOpenCart: () => void;
}

export const BuyAgainShelf: React.FC<BuyAgainShelfProps> = ({onOpenCart}) => {
  const {
    lang,
    orders,
    products,
    cartMap,
    incrementItem,
    decrementItem,
    reorderLastBasket,
  } = useCart();

  const t = TRANSLATIONS[lang];

  const boughtEntries: Array<{productId: string; variantId?: string}> = [];
  const seenKeys = new Set<string>();
  for (const order of orders) {
    for (const item of order.items) {
      const key = makeCartKey(item.productId, item.variantId);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        boughtEntries.push({productId: item.productId, variantId: item.variantId});
      }
    }
  }

  const shelfSelections = boughtEntries
    .map(({productId, variantId}) => {
      const product = products.find((p) => p.id === productId);
      if (!product) return null;
      const targetKey = variantId
        ? makeCartKey(product.id, variantId)
        : getDefaultCartKey(product);
      const selection = resolveCatalogSelection(products, targetKey);
      if (!selection || selection.stockStatus === 'out_of_stock' || selection.stockCount <= 0) {
        return null;
      }
      return {cartKey: targetKey, selection};
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .slice(0, 6);

  if (orders.length === 0 || shelfSelections.length === 0) {
    return null;
  }

  return (
    <section className="max-w-7xl mx-auto w-full px-3 sm:px-6 mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900">{t.buyAgainTitle}</h2>
          <p className="text-xs text-slate-500">{t.buyAgainSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => reorderLastBasket(onOpenCart)}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t.reorderLastBasket}</span>
        </button>
      </div>

      <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
        {shelfSelections.map(({cartKey, selection}) => {
          const qty = cartMap[cartKey] || 0;
          const atMaxStock = qty >= selection.stockCount;
          return (
            <div
              key={cartKey}
              className="flex items-center justify-between gap-3 min-w-[235px] max-w-[270px] shrink-0 bg-white border border-slate-200 rounded-xl p-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {lang === 'ti' ? selection.product.nameTi : selection.product.nameEn}
                </p>
                <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                  {formatUnit(selection.unit, selection.unitAmount, lang)} ·{' '}
                  {selection.priceEtb.toLocaleString()} {t.currency}
                </p>
              </div>

              {qty > 0 ? (
                <div className="inline-flex items-center rounded-lg bg-emerald-600 text-white shrink-0">
                  <button
                    type="button"
                    onClick={() => decrementItem(cartKey)}
                    className="min-w-[32px] min-h-[38px] flex items-center justify-center hover:bg-emerald-700 rounded-l-lg transition-colors cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 text-xs font-bold tabular-nums select-none">{qty}</span>
                  <button
                    type="button"
                    disabled={atMaxStock}
                    onClick={() => incrementItem(cartKey)}
                    className="min-w-[32px] min-h-[38px] flex items-center justify-center hover:bg-emerald-700 disabled:opacity-45 rounded-r-lg transition-colors cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => incrementItem(cartKey)}
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-600 hover:text-white transition-colors shrink-0 cursor-pointer"
                  aria-label={t.add}
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
