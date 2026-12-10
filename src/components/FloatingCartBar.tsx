import React from 'react';
import {ChevronRight, ShoppingBag} from 'lucide-react';
import {useCart} from '../context/CartContext';
import {useChannelContext} from '../context/ChannelContext';
import {TRANSLATIONS} from '../i18n/translations';

interface FloatingCartBarProps {
  isCartOpen: boolean;
  onOpenCart: () => void;
}

export const FloatingCartBar: React.FC<FloatingCartBarProps> = ({
  isCartOpen,
  onOpenCart,
}) => {
  const {
    lang,
    itemCount,
    subtotalEtb,
    remainingForFree,
    freeProgressPct,
    qualifiesFreeDelivery,
  } = useCart();
  const {isTelegram, safeBottomPx} = useChannelContext();

  if (isTelegram || isCartOpen || itemCount === 0) return null;

  const t = TRANSLATIONS[lang];

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-safe pointer-events-none"
      style={safeBottomPx > 0 ? {paddingBottom: `${safeBottomPx + 8}px`} : undefined}
    >
      <div className="max-w-lg mx-auto pointer-events-auto">
        <button
          type="button"
          onClick={onOpenCart}
          className="w-full rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-950/15 hover:bg-emerald-700 active:scale-[0.99] transition-all overflow-hidden cursor-pointer"
        >
          <div className="h-1 w-full bg-emerald-800/40">
            <div
              className="h-full bg-amber-300 transition-all duration-200"
              style={{width: `${freeProgressPct}%`}}
            />
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <div className="text-left min-w-0">
                <p className="text-xs font-bold tabular-nums leading-tight">
                  {itemCount} {t.floatingCartItems} · {subtotalEtb.toLocaleString()} {t.currency}
                </p>
                <p className="text-[11px] text-emerald-100 truncate leading-tight">
                  {qualifiesFreeDelivery
                    ? t.freeDeliveryUnlocked
                    : `${t.freeDeliveryRemainingPrefix} ${remainingForFree.toLocaleString()} ${t.freeDeliveryRemainingSuffix}`}
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap shrink-0">
              <span>{t.openCheckout}</span>
              <ChevronRight className="w-4 h-4" />
            </span>
          </div>
        </button>
      </div>
    </div>
  );
};
