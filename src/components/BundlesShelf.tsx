import React from 'react';
import {PackagePlus} from 'lucide-react';
import {useCart} from '../context/CartContext';
import {GROCERY_BUNDLES} from '../data/mekelle';
import {TRANSLATIONS} from '../i18n/translations';
import {Product} from '../types';

export const BundlesShelf: React.FC = () => {
  const {lang, products, addBundle} = useCart();
  const t = TRANSLATIONS[lang];

  return (
    <section className="max-w-7xl mx-auto w-full px-3 sm:px-6 mt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900">{t.bundlesHeading}</h2>
          <p className="text-xs text-slate-500">{t.bundlesSubheading}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {GROCERY_BUNDLES.map((bundle) => {
          const matchedProducts = bundle.productIds
            .map((id) => products.find((p) => p.id === id))
            .filter(
              (p): p is Product =>
                Boolean(p && p.stockStatus !== 'out_of_stock' && p.stockCount > 0),
            );

          if (matchedProducts.length === 0) return null;

          const totalEtb = matchedProducts.reduce((sum, p) => sum + p.priceEtb, 0);
          const compareTotal = matchedProducts.reduce(
            (sum, p) =>
              sum + (p.compareAtEtb && p.compareAtEtb > p.priceEtb ? p.compareAtEtb : p.priceEtb),
            0,
          );
          const savingsEtb = Math.max(0, compareTotal - totalEtb);

          return (
            <div
              key={bundle.id}
              className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {lang === 'ti' ? bundle.titleTi : bundle.titleEn}
                </h3>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  {lang === 'ti' ? bundle.subtitleTi : bundle.subtitleEn}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {totalEtb.toLocaleString()} {t.currency}
                  </span>
                  {savingsEtb > 0 && (
                    <span className="text-[11px] font-semibold text-amber-700 tabular-nums">
                      {t.saveLabel} {savingsEtb.toLocaleString()} {t.currency}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => addBundle(matchedProducts.map((p) => p.id))}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold hover:bg-emerald-600 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  <span>{t.addBundle}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
