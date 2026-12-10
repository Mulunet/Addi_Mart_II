import React, {useEffect, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  LocateFixed,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {doc, serverTimestamp, setDoc} from 'firebase/firestore';
import {db} from '../config/firebase';
import {MERCHANT_CONFIG} from '../config/merchant';
import {useAuth} from '../context/AuthContext';
import {useCart} from '../context/CartContext';
import {useChannelContext} from '../context/ChannelContext';
import {DELIVERY_SLOTS, MEKELLE_SUBCITIES} from '../data/mekelle';
import {formatUnit, TRANSLATIONS} from '../i18n/translations';
import {
  buildWhatsAppUrl,
  generateDeliveryPin,
  generateIdempotencyKey,
  generateOrderId,
  getDefaultCartKey,
  normalizeEthiopianPhone,
  submitOrder,
  validateEthiopianPhone,
} from '../services/api';
import {
  DeliverySlotId,
  GpsLocation,
  OrderItemSnapshot,
  OrderPayload,
  OrderRecord,
  PaymentMethod,
  SubstitutionPref,
} from '../types';

const SUB_PREF_STORAGE_KEY = 'addimart_sub_pref_v1';
const PHONE_STORAGE_KEY = 'addimart_phone_v1';
const LANDMARK_STORAGE_KEY = 'addimart_landmark_v1';
const CUSTOMER_NAME_STORAGE_KEY = 'addimart_customer_name_v1';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderSubmitted: (record: OrderRecord, queuedOffline: boolean) => void;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  isOpen,
  onClose,
  onOrderSubmitted,
}) => {
  const {
    lang,
    cartLines,
    subtotalEtb,
    selectedSubCityId,
    setSelectedSubCityId,
    activeSubCity,
    qualifiesFreeDelivery,
    deliveryFeeEtb,
    remainingForFree,
    freeProgressPct,
    promoInput,
    setPromoInput,
    appliedPromoCode,
    promoError,
    setPromoError,
    activePromo,
    promoStatusError,
    applyPromo,
    removePromo,
    repeatPerkApplied,
    discountEtb,
    totalEtb,
    upsellProducts,
    cloudDefaults,
    incrementItem,
    decrementItem,
    clearCart,
    addCreatedOrder,
  } = useCart();

  const {user} = useAuth();
  const {channel, telegramUser, syncTelegramCloudKey, sendTelegramOrder} = useChannelContext();
  const t = TRANSLATIONS[lang];

  const [step, setStep] = useState<'basket' | 'checkout'>('basket');

  const telegramFullName = telegramUser
    ? [telegramUser.first_name, telegramUser.last_name].filter(Boolean).join(' ')
    : '';

  const [customerName, setCustomerName] = useState(() => {
    if (telegramFullName) return telegramFullName;
    try {
      return localStorage.getItem(CUSTOMER_NAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [phone, setPhone] = useState(() => {
    try {
      return localStorage.getItem(PHONE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [landmark, setLandmark] = useState(() => {
    try {
      return localStorage.getItem(LANDMARK_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [substitutionPref, setSubstitutionPref] = useState<SubstitutionPref>(() => {
    try {
      const saved = localStorage.getItem(SUB_PREF_STORAGE_KEY);
      if (saved === 'best_match' || saved === 'call_first' || saved === 'remove') {
        return saved;
      }
    } catch {
      // Ignore storage failures
    }
    return 'best_match';
  });

  const [gps, setGps] = useState<GpsLocation | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState(false);
  const [deliverySlot, setDeliverySlot] = useState<DeliverySlotId>('express');
  const [riderNote, setRiderNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [paymentRef, setPaymentRef] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setStep('basket');
    }
  }, [isOpen]);

  useEffect(() => {
    if (telegramFullName && !customerName) {
      setCustomerName(telegramFullName);
    }
  }, [telegramFullName, customerName]);

  useEffect(() => {
    if (cloudDefaults.phone && !phone) {
      setPhone(cloudDefaults.phone);
    }
    if (cloudDefaults.landmark && !landmark) {
      setLandmark(cloudDefaults.landmark);
    }
  }, [cloudDefaults.phone, cloudDefaults.landmark, phone, landmark]);

  useEffect(() => {
    try {
      localStorage.setItem(SUB_PREF_STORAGE_KEY, substitutionPref);
    } catch {
      // Ignore storage failures
    }
  }, [substitutionPref]);

  if (!isOpen) return null;

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsError(true);
      return;
    }
    setGpsLoading(true);
    setGpsError(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setGps({
          lat,
          lng,
          mapsUrl: `https://maps.google.com/?q=${lat},${lng}`,
        });
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setGpsError(true);
      },
      {enableHighAccuracy: true, timeout: 8000},
    );
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const buildValidatedPayload = (): OrderPayload | null => {
    const nextErrors: Record<string, string> = {};
    const resolvedName = (customerName || telegramFullName).trim();

    if (!resolvedName) {
      nextErrors.customerName = t.customerNamePlaceholder;
    }
    if (!validateEthiopianPhone(phone)) {
      nextErrors.phone = t.phoneError;
    }
    if (!landmark.trim()) {
      nextErrors.landmark = t.landmarkError;
    }
    if (paymentMethod !== 'cod' && !paymentRef.trim()) {
      nextErrors.paymentRef = t.txRefError;
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || cartLines.length === 0) {
      setStep('checkout');
      return null;
    }

    const normalizedPhone = normalizeEthiopianPhone(phone);
    const trimmedLandmark = landmark.trim();

    try {
      localStorage.setItem(CUSTOMER_NAME_STORAGE_KEY, resolvedName);
      localStorage.setItem(PHONE_STORAGE_KEY, normalizedPhone);
      localStorage.setItem(LANDMARK_STORAGE_KEY, trimmedLandmark);
    } catch {
      // Ignore storage failures
    }

    syncTelegramCloudKey('phone', normalizedPhone);
    syncTelegramCloudKey('landmark', trimmedLandmark);

    const items: OrderItemSnapshot[] = cartLines.map(({selection, quantity}) => ({
      sku: selection.sku,
      productId: selection.product.id,
      variantId: selection.variant?.id,
      nameEn: selection.product.nameEn,
      nameTi: selection.product.nameTi,
      unitLabelEn: formatUnit(selection.unit, selection.unitAmount, 'en'),
      unitLabelTi: formatUnit(selection.unit, selection.unitAmount, 'ti'),
      qty: quantity,
      priceEtb: selection.priceEtb,
      lineTotalEtb: selection.priceEtb * quantity,
    }));

    return {
      idempotencyKey: generateIdempotencyKey(),
      orderId: generateOrderId(),
      channel,
      customerName: resolvedName,
      telegramUsername: telegramUser?.username,
      telegramUserId: telegramUser?.id ?? null,
      phone: normalizedPhone,
      subCity: {
        id: activeSubCity.id,
        nameEn: activeSubCity.nameEn,
        nameTi: activeSubCity.nameTi,
        feeEtb: deliveryFeeEtb,
      },
      deliverySlot,
      riderNote: riderNote.trim(),
      gps,
      landmark: trimmedLandmark,
      substitutionPref,
      items,
      paymentMethod,
      paymentRef: paymentMethod === 'cod' ? paymentRef.trim() || '' : paymentRef.trim(),
      promoCode: activePromo ? activePromo.code : null,
      discountEtb,
      repeatPerkApplied,
      deliveryPin: generateDeliveryPin(),
      subtotalEtb,
      deliveryFeeEtb,
      totalEtb,
      createdAt: new Date().toISOString(),
    };
  };

  const handleCheckoutSubmit = async (viaWhatsApp: boolean) => {
    const payload = buildValidatedPayload();
    if (!payload) return;

    setIsSubmitting(true);
    try {
      const telegramInitData =
        typeof window !== 'undefined' ? window.Telegram?.WebApp?.initData : undefined;
      const {record, queuedOffline} = await submitOrder(payload, telegramInitData);

      // Persist order to Firestore when authenticated with a verified account (e.g. store manager / signed-in shopper)
      if (user && user.emailVerified && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const firestoreOrder: Record<string, unknown> = {
            orderId: record.orderId,
            customerUid: user.uid,
            channel: record.channel,
            customerName: record.customerName.slice(0, 80),
            phone: record.phone.slice(0, 20),
            subCityId: record.subCity.id.slice(0, 32),
            subCityNameEn: record.subCity.nameEn.slice(0, 60),
            subCityNameTi: record.subCity.nameTi.slice(0, 60),
            landmark: record.landmark.slice(0, 160),
            deliverySlot: record.deliverySlot,
            riderNote: (record.riderNote || '').slice(0, 200),
            items: record.items.slice(0, 50).map((item) => ({
              sku: item.sku,
              nameEn: item.nameEn,
              qty: item.qty,
              priceEtb: item.priceEtb,
              lineTotalEtb: item.lineTotalEtb,
            })),
            substitutionPref: record.substitutionPref,
            paymentMethod: record.paymentMethod,
            paymentRef: (record.paymentRef || '').slice(0, 64),
            promoCode: (record.promoCode || '').slice(0, 32),
            subtotalEtb: record.subtotalEtb,
            discountEtb: record.discountEtb,
            deliveryFeeEtb: record.deliveryFeeEtb,
            totalEtb: record.totalEtb,
            deliveryPin: record.deliveryPin.slice(0, 8),
            stage: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (
            record.gps &&
            typeof record.gps.lat === 'number' &&
            typeof record.gps.lng === 'number'
          ) {
            firestoreOrder.gpsLat = record.gps.lat;
            firestoreOrder.gpsLng = record.gps.lng;
          }
          await setDoc(doc(db, 'orders', record.orderId), firestoreOrder);
        } catch (err) {
          console.error('Firestore order sync skipped:', err);
        }
      }

      if (channel === 'telegram') {
        sendTelegramOrder(JSON.stringify(payload));
      }

      if (viaWhatsApp) {
        const waUrl = buildWhatsAppUrl(payload, lang);
        const anchor = document.createElement('a');
        anchor.href = waUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }

      clearCart();
      addCreatedOrder(record, queuedOffline);
      onOrderSubmitted(record, queuedOffline);
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedDigitalAccount =
    paymentMethod === 'telebirr'
      ? {
          label: MERCHANT_CONFIG.payments.telebirr.accountName,
          value: MERCHANT_CONFIG.payments.telebirr.number,
        }
      : paymentMethod === 'cbe_birr'
        ? {
            label: MERCHANT_CONFIG.payments.cbe_birr.accountName,
            value: MERCHANT_CONFIG.payments.cbe_birr.accountNumber,
          }
        : paymentMethod === 'mpesa'
          ? {
              label: MERCHANT_CONFIG.payments.mpesa.accountName,
              value: MERCHANT_CONFIG.payments.mpesa.number,
            }
          : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div
        className="w-full max-w-lg bg-white h-full flex flex-col shadow-2xl border-l border-slate-200 overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label={t.cartTitle}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShoppingBag className="w-5 h-5 text-emerald-600 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {t.cartTitle}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {cartLines.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="p-2 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                aria-label="Clear basket"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2-Step Tabs & Free Delivery Progress */}
        {cartLines.length > 0 && (
          <div className="shrink-0">
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStep('basket')}
                className={`min-h-[40px] px-3 py-2 border-b-2 transition-colors cursor-pointer ${
                  step === 'basket'
                    ? 'border-emerald-600 text-emerald-800 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.basketStepLabel} ({cartLines.length})
              </button>
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className={`min-h-[40px] px-3 py-2 border-b-2 transition-colors cursor-pointer ${
                  step === 'checkout'
                    ? 'border-emerald-600 text-emerald-800 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.checkoutStepLabel}
              </button>
            </div>

            <div className="px-4 sm:px-5 py-2.5 bg-emerald-50/70 border-b border-emerald-100">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-900">
                <span className="leading-snug">
                  {qualifiesFreeDelivery
                    ? t.freeDeliveryUnlocked
                    : `${t.freeDeliveryRemainingPrefix} ${remainingForFree.toLocaleString()} ${t.freeDeliveryRemainingSuffix}`}
                </span>
                <span className="tabular-nums font-semibold shrink-0">{freeProgressPct}%</span>
              </div>
              <div className="mt-1.5 h-2 w-full rounded-full bg-emerald-200/70 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-200"
                  style={{width: `${freeProgressPct}%`}}
                />
              </div>
            </div>
          </div>
        )}

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {cartLines.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-base font-semibold text-slate-900">{t.cartEmptyTitle}</p>
              <p className="mt-1 text-sm text-slate-500">{t.cartEmptySubtitle}</p>
            </div>
          ) : step === 'basket' ? (
            <>
              {/* Itemized List */}
              <div className="divide-y divide-slate-100">
                {cartLines.map(({cartKey, selection, quantity}) => {
                  const atMaxStock = quantity >= selection.stockCount;
                  return (
                    <div key={cartKey} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {lang === 'ti' ? selection.product.nameTi : selection.product.nameEn}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatUnit(selection.unit, selection.unitAmount, lang)} ·{' '}
                          {selection.priceEtb.toLocaleString()} {t.currency}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="inline-flex items-center border border-slate-200 rounded-lg">
                          <button
                            type="button"
                            onClick={() => decrementItem(cartKey)}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-700 hover:bg-slate-100 rounded-l-lg cursor-pointer"
                            aria-label="Decrease"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 text-xs font-bold tabular-nums">{quantity}</span>
                          <button
                            type="button"
                            disabled={atMaxStock}
                            onClick={() => incrementItem(cartKey)}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 rounded-r-lg cursor-pointer"
                            aria-label="Increase"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="w-14 text-right text-sm font-semibold text-slate-900 tabular-nums">
                          {(selection.priceEtb * quantity).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Frequently Bought Together / Smart Basket Builder */}
              {upsellProducts.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    {t.upsellHeading}
                  </p>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar">
                    {upsellProducts.map((item) => {
                      const unlocksFree =
                        remainingForFree > 0 &&
                        remainingForFree <= 500 &&
                        item.priceEtb >= remainingForFree;
                      return (
                        <div
                          key={item.id}
                          className="min-w-[195px] bg-white border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-2 shrink-0"
                        >
                          <div className="min-w-0">
                            {unlocksFree && (
                              <p className="text-[10px] font-bold text-emerald-700 leading-tight mb-0.5 truncate">
                                {t.unlocksFreeDeliveryBadge}
                              </p>
                            )}
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {lang === 'ti' ? item.nameTi : item.nameEn}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {formatUnit(item.unit, item.unitAmount, lang)} ·{' '}
                              {item.priceEtb.toLocaleString()} {t.currency}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => incrementItem(getDefaultCartKey(item))}
                            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-600 hover:text-white cursor-pointer shrink-0"
                            aria-label={t.add}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Promo Code & Repeat Shopper Perk */}
              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => {
                        setPromoInput(e.target.value);
                        if (promoError) setPromoError(null);
                      }}
                      placeholder={t.promoPlaceholder}
                      className="w-full min-h-[40px] pl-8 pr-2.5 rounded-lg border border-slate-300 text-xs font-medium uppercase placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  {activePromo ? (
                    <button
                      type="button"
                      onClick={removePromo}
                      className="min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                    >
                      {t.removePromo}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={applyPromo}
                      className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0 cursor-pointer"
                    >
                      {t.applyPromo}
                    </button>
                  )}
                </div>

                {promoError && <p className="text-xs text-rose-600">{promoError}</p>}
                {promoStatusError && !promoError && appliedPromoCode && (
                  <p className="text-xs text-amber-700">{promoStatusError}</p>
                )}
                {activePromo && (
                  <p className="text-xs font-semibold text-emerald-700 tabular-nums">
                    {t.promoApplied}: {activePromo.code} (-
                    {activePromo.discountEtb.toLocaleString()} {t.currency})
                  </p>
                )}
                {repeatPerkApplied && (
                  <p className="text-xs font-semibold text-amber-700 tabular-nums">
                    {t.repeatPerkLabel}
                  </p>
                )}
              </div>

              {/* Persisted Substitution Preference */}
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  {t.substitutionHeading}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {id: 'best_match', label: t.subBestMatch},
                      {id: 'call_first', label: t.subCallFirst},
                      {id: 'remove', label: t.subRemove},
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSubstitutionPref(opt.id)}
                      className={`min-h-[42px] px-2.5 py-2 rounded-lg border text-xs font-medium text-center transition-colors cursor-pointer ${
                        substitutionPref === opt.id
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Step 2: Frictionless Ethiopian Checkout Sheet */}
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    {t.deliveryDetailsHeading}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setStep('basket')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{t.backToBasketBtn}</span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.customerNameLabel}
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={t.customerNamePlaceholder}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  {errors.customerName && (
                    <p className="mt-1 text-xs text-rose-600">{errors.customerName}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.phoneLabel}
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t.phonePlaceholder}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    {errors.phone && (
                      <p className="mt-1 text-xs text-rose-600">{errors.phone}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.subCityLabel}
                    </label>
                    <select
                      value={activeSubCity.id}
                      onChange={(e) => setSelectedSubCityId(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      {MEKELLE_SUBCITIES.map((zone) => {
                        const zoneIsFree = subtotalEtb >= zone.freeThresholdEtb;
                        return (
                          <option key={zone.id} value={zone.id}>
                            {lang === 'ti' ? zone.nameTi : zone.nameEn} (
                            {zoneIsFree ? t.freeLabel : `${zone.feeEtb} ${t.currency}`})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.deliverySlotLabel}
                  </label>
                  <select
                    value={deliverySlot}
                    onChange={(e) => setDeliverySlot(e.target.value as DeliverySlotId)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {DELIVERY_SLOTS.map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        {lang === 'ti' ? slot.labelTi : slot.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.landmarkLabel}
                  </label>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder={t.landmarkPlaceholder}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  {errors.landmark && (
                    <p className="mt-1 text-xs text-rose-600">{errors.landmark}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.riderNoteLabel}
                  </label>
                  <input
                    type="text"
                    value={riderNote}
                    onChange={(e) => setRiderNote(e.target.value)}
                    placeholder={t.riderNotePlaceholder}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={handleCaptureGps}
                    disabled={gpsLoading}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      gps
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <LocateFixed className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {gpsLoading
                        ? t.gpsCapturing
                        : gps
                          ? `${t.gpsCaptured} (${gps.lat}, ${gps.lng})`
                          : t.gpsCaptureBtn}
                    </span>
                  </button>
                  {gps && (
                    <a
                      href={gps.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Google Maps ({gps.lat}, {gps.lng})</span>
                    </a>
                  )}
                  {gpsError && <p className="text-xs text-amber-700">{t.gpsError}</p>}
                </div>
              </div>

              {/* Payment Method Cards */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <h3 className="text-sm font-bold text-slate-900">{t.paymentHeading}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      {id: 'cod', label: t.payCod},
                      {id: 'telebirr', label: t.payTelebirr},
                      {id: 'cbe_birr', label: t.payCbe},
                      {id: 'mpesa', label: t.payMpesa},
                    ] as const
                  ).map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setPaymentMethod(method.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold text-left transition-colors cursor-pointer ${
                        paymentMethod === method.id
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {method.label}
                    </button>
                  ))}
                </div>

                {selectedDigitalAccount && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500 truncate">
                          {selectedDigitalAccount.label}
                        </p>
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {selectedDigitalAccount.value}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(paymentMethod, selectedDigitalAccount.value)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                      >
                        {copiedKey === paymentMethod ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{t.copied}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{t.copyNumber}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t.txRefLabel}
                      </label>
                      <input
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder={t.txRefPlaceholder}
                        className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      {errors.paymentRef && (
                        <p className="mt-1 text-xs text-rose-600">{errors.paymentRef}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Drawer Footer Totals & Primary Actions */}
        {cartLines.length > 0 && (
          <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50 shrink-0 space-y-3 pb-safe">
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>{t.subtotal}</span>
                <span className="tabular-nums font-medium">
                  {subtotalEtb.toLocaleString()} {t.currency}
                </span>
              </div>
              {discountEtb > 0 && (
                <div className="flex justify-between text-amber-700 font-semibold">
                  <span>{t.discountLabel}</span>
                  <span className="tabular-nums">
                    -{discountEtb.toLocaleString()} {t.currency}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span className="truncate pr-2">
                  {t.deliveryFee} ({lang === 'ti' ? activeSubCity.nameTi : activeSubCity.nameEn})
                </span>
                <span className="tabular-nums font-semibold text-emerald-700 shrink-0">
                  {deliveryFeeEtb === 0
                    ? t.freeLabel
                    : `${deliveryFeeEtb.toLocaleString()} ${t.currency}`}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-1 border-t border-slate-200">
                <span>{t.totalPayable}</span>
                <span className="tabular-nums">
                  {totalEtb.toLocaleString()} {t.currency}
                </span>
              </div>
            </div>

            {step === 'basket' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full min-h-[48px] rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{t.proceedToCheckoutBtn}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                {channel === 'telegram' && (
                  <p className="text-[11px] font-medium text-emerald-700 text-center">
                    {t.telegramSubmitNote}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleCheckoutSubmit(false)}
                    className="w-full min-h-[48px] rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting ? t.submitting : t.placeInstantOrderBtn}
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleCheckoutSubmit(true)}
                    className="w-full min-h-[44px] rounded-xl border border-emerald-600/30 bg-white text-emerald-800 text-xs font-semibold hover:bg-emerald-50 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>{t.whatsappOrderBtn}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
