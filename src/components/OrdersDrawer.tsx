import React, {useEffect, useState} from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MapPin,
  MessageCircle,
  Package,
  RotateCcw,
  Share2,
  Truck,
  X,
} from 'lucide-react';
import {MERCHANT_CONFIG} from '../config/merchant';
import {useCart} from '../context/CartContext';
import {TRANSLATIONS} from '../i18n/translations';
import {
  buildWhatsAppSupportUrl,
  fetchOrderStatus,
  formatOrderReceiptText,
  REFERRAL_SHARE_CODE,
} from '../services/api';

interface OrdersDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onReorderedToCart: () => void;
}

export const OrdersDrawer: React.FC<OrdersDrawerProps> = ({
  isOpen,
  onClose,
  onReorderedToCart,
}) => {
  const {
    lang,
    orders,
    activeOrderId,
    setActiveOrderId,
    advanceOrderStage,
    reorderOrder,
  } = useCart();

  const t = TRANSLATIONS[lang];
  const [receiptCopied, setReceiptCopied] = useState(false);
  const [referralCopied, setReferralCopied] = useState(false);

  const activeOrder = orders.find((o) => o.orderId === activeOrderId) ?? orders[0] ?? null;

  const activeOrderIdKey = activeOrder?.orderId ?? null;
  const activeOrderStage = activeOrder?.stage ?? 0;
  const activeOrderStatusToken = activeOrder?.statusToken;

  // Poll verified status endpoint / GAS webhook every 20 seconds
  useEffect(() => {
    if (
      !isOpen ||
      !activeOrderIdKey ||
      activeOrderStage >= 3 ||
      (!activeOrderStatusToken && !MERCHANT_CONFIG.gasWebhookUrl)
    ) {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      const nextStage = await fetchOrderStatus(activeOrderIdKey, activeOrderStatusToken);
      if (!cancelled && nextStage !== null && nextStage !== activeOrderStage) {
        advanceOrderStage(activeOrderIdKey, nextStage);
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), 20000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isOpen, activeOrderIdKey, activeOrderStage, activeOrderStatusToken, advanceOrderStage]);

  if (!isOpen) return null;

  const handleCopyReceipt = async () => {
    if (!activeOrder) return;
    try {
      await navigator.clipboard.writeText(formatOrderReceiptText(activeOrder, lang));
      setReceiptCopied(true);
      window.setTimeout(() => setReceiptCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCopyReferral = async () => {
    try {
      await navigator.clipboard.writeText(REFERRAL_SHARE_CODE);
      setReferralCopied(true);
      window.setTimeout(() => setReferralCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const stages = [
    {label: t.stage0, icon: Clock},
    {label: t.stage1, icon: Package},
    {label: t.stage2, icon: Truck},
    {label: t.stage3, icon: CheckCircle2},
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div
        className="w-full max-w-lg bg-white h-full flex flex-col shadow-2xl border-l border-slate-200 overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label={t.myOrdersDrawerTitle}
      >
        <div className="flex items-center justify-between px-4 sm:px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Package className="w-5 h-5 text-emerald-600 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {t.myOrdersDrawerTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 pb-safe">
          {!activeOrder ? (
            <div className="py-16 text-center">
              <Package className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-base font-semibold text-slate-900">{t.noOrdersYet}</p>
              <p className="mt-1 text-sm text-slate-500">{t.noOrdersSubtitle}</p>
            </div>
          ) : (
            <>
              {/* Prominent 4-Digit Bajaj Handover PIN + Live 4-Stage Stepper */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 truncate">
                      {activeOrder.orderId} · {t.channelLabel}: {activeOrder.channel}
                    </p>
                    <p className="text-sm font-bold text-slate-900">
                      {lang === 'ti' ? activeOrder.subCity.nameTi : activeOrder.subCity.nameEn} —{' '}
                      {activeOrder.totalEtb.toLocaleString()} {t.currency}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white border border-emerald-200 px-3 py-1.5 text-right shrink-0">
                    <p className="text-[10px] font-semibold text-emerald-800 uppercase tracking-wide">
                      {t.handoverPinLabel}
                    </p>
                    <p className="text-2xl font-bold tracking-widest text-emerald-700 tabular-nums">
                      {activeOrder.deliveryPin}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-600">{t.handoverPinHint}</p>
                  {MERCHANT_CONFIG.gasWebhookUrl && activeOrder.stage < 3 && (
                    <span className="text-[11px] font-medium text-emerald-700">
                      {t.livePollingLabel}
                    </span>
                  )}
                </div>

                {/* Live 4-stage visual stepper */}
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2 pt-1">
                  {stages.map((st, idx) => {
                    const Icon = st.icon;
                    const completed = idx <= activeOrder.stage;
                    return (
                      <div key={st.label} className="flex flex-col items-center text-center min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors shrink-0 ${
                            completed
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-white border-slate-200 text-slate-400'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span
                          className={`mt-1.5 text-[10px] sm:text-[11px] leading-tight font-medium break-words ${
                            completed ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Itemized Digital Receipt */}
                <div className="rounded-lg bg-white border border-emerald-200/80 p-3 space-y-2 text-xs">
                  <p className="font-bold text-slate-900">{t.itemizedReceiptHeading}</p>
                  <div className="divide-y divide-slate-100">
                    {activeOrder.items.map((item) => (
                      <div
                        key={`${item.sku}-${item.qty}`}
                        className="py-1.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 truncate">
                            {lang === 'ti' ? item.nameTi : item.nameEn} × {item.qty}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {lang === 'ti' ? item.unitLabelTi : item.unitLabelEn}
                          </p>
                        </div>
                        <span className="tabular-nums font-semibold text-slate-900 shrink-0">
                          {item.lineTotalEtb.toLocaleString()} {t.currency}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-1 text-slate-600">
                    <div className="flex justify-between">
                      <span>{t.subtotal}</span>
                      <span className="tabular-nums">
                        {activeOrder.subtotalEtb.toLocaleString()} {t.currency}
                      </span>
                    </div>
                    {activeOrder.discountEtb > 0 && (
                      <div className="flex justify-between text-amber-700 font-semibold">
                        <span>
                          {t.discountLabel}
                          {activeOrder.promoCode ? ` (${activeOrder.promoCode})` : ''}
                        </span>
                        <span className="tabular-nums">
                          -{activeOrder.discountEtb.toLocaleString()} {t.currency}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>{t.deliveryFee}</span>
                      <span className="tabular-nums">
                        {activeOrder.deliveryFeeEtb === 0
                          ? t.freeLabel
                          : `${activeOrder.deliveryFeeEtb.toLocaleString()} ${t.currency}`}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-100">
                      <span>{t.totalPayable}</span>
                      <span className="tabular-nums">
                        {activeOrder.totalEtb.toLocaleString()} {t.currency}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <p>
                    <strong>{t.landmarkLabel}:</strong> {activeOrder.landmark}
                  </p>
                  {activeOrder.gps &&
                    activeOrder.gps.mapsUrl.startsWith('https://maps.google.com/') && (
                      <a
                        href={activeOrder.gps.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-700 font-medium underline"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>
                          Google Maps GPS ({activeOrder.gps.lat}, {activeOrder.gps.lng})
                        </span>
                      </a>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyReceipt()}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-emerald-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {receiptCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{t.receiptCopied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t.copyReceiptBtn}</span>
                      </>
                    )}
                  </button>

                  <a
                    href={buildWhatsAppSupportUrl(activeOrder.orderId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-emerald-600/30 bg-white text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{t.supportWhatsappBtn}</span>
                  </a>
                </div>
              </div>

              {/* Referral Share Card */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                    <Share2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.referralTitle}</span>
                  </p>
                  <p className="mt-0.5 text-sm font-bold tracking-wider text-slate-900 tabular-nums">
                    {REFERRAL_SHARE_CODE}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyReferral()}
                  className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-100 shrink-0 cursor-pointer"
                >
                  {referralCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{t.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{t.referralCopy}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Full Order History List */}
              {orders.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">
                    {t.orderHistoryTitle}
                  </h3>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {orders.map((order) => {
                      const isSelected = order.orderId === activeOrder.orderId;
                      return (
                        <div
                          key={order.orderId}
                          className={`p-3 flex flex-wrap items-center justify-between gap-2.5 ${
                            isSelected ? 'bg-emerald-50/40' : 'bg-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 tabular-nums">
                              {order.orderId} · {order.totalEtb.toLocaleString()} {t.currency}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              PIN: {order.deliveryPin} ·{' '}
                              {lang === 'ti' ? order.subCity.nameTi : order.subCity.nameEn} ·{' '}
                              {order.items.length} {t.itemsCountSuffix}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setActiveOrderId(order.orderId)}
                              className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              {t.viewReceiptBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => reorderOrder(order, onReorderedToCart)}
                              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{t.reorderBtn}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
