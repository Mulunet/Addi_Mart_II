import {collection, getDocs, limit, query} from 'firebase/firestore';
import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {db} from '../config/firebase';
import {MERCHANT_CONFIG} from '../config/merchant';
import {MEKELLE_SUBCITIES} from '../data/mekelle';
import {TRANSLATIONS} from '../i18n/translations';
import {
  fetchCatalog,
  flushOfflineOutbox,
  getCachedCatalogSnapshot,
  getDefaultCartKey,
  loadOfflineOutbox,
  loadOrderHistory,
  makeCartKey,
  REPEAT_PERK_DISCOUNT_ETB,
  REPEAT_PERK_MIN_SUBTOTAL_ETB,
  resolveCatalogSelection,
  ResolvedCatalogSelection,
  saveOrderHistory,
  validatePromoCode,
} from '../services/api';
import {
  Language,
  OrderRecord,
  OrderStage,
  Product,
  SubCityZone,
} from '../types';
import {useChannelContext} from './ChannelContext';

const LANG_STORAGE_KEY = 'addimart_lang_v1';
const CART_STORAGE_KEY = 'addimart_cart_v1';
const SUBCITY_STORAGE_KEY = 'addimart_subcity_v1';
const SAVED_STORAGE_KEY = 'addimart_saved_v1';

export interface CartLine {
  cartKey: string;
  selection: ResolvedCatalogSelection;
  quantity: number;
}

export interface CartContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  products: Product[];
  isCatalogLoading: boolean;
  cartMap: Record<string, number>;
  cartLines: CartLine[];
  itemCount: number;
  subtotalEtb: number;
  totalItemSavingsEtb: number;
  selectedSubCityId: string;
  setSelectedSubCityId: (id: string) => void;
  activeSubCity: SubCityZone;
  freeDeliveryThresholdEtb: number;
  qualifiesFreeDelivery: boolean;
  deliveryFeeEtb: number;
  remainingForFree: number;
  freeProgressPct: number;
  promoInput: string;
  setPromoInput: (code: string) => void;
  appliedPromoCode: string | null;
  promoError: string | null;
  setPromoError: (err: string | null) => void;
  activePromo: {code: string; discountEtb: number} | null;
  promoStatusError: string | null;
  applyPromo: () => void;
  removePromo: () => void;
  repeatPerkApplied: boolean;
  discountEtb: number;
  totalEtb: number;
  upsellProducts: Product[];
  orders: OrderRecord[];
  activeOrderId: string | null;
  setActiveOrderId: (id: string | null) => void;
  hasActiveOrder: boolean;
  savedIds: string[];
  toggleSaved: (productId: string) => void;
  cloudDefaults: {phone?: string; landmark?: string};
  pendingOutboxCount: number;
  flushedToast: boolean;
  reorderToast: boolean;
  bundleToast: boolean;
  incrementItem: (cartKey: string) => void;
  decrementItem: (cartKey: string) => void;
  addBundle: (productIds: string[]) => void;
  clearCart: () => void;
  reorderOrder: (order: OrderRecord, onAfterMerge?: () => void) => void;
  reorderLastBasket: (onAfterMerge?: () => void) => void;
  addCreatedOrder: (record: OrderRecord, queuedOffline: boolean) => void;
  advanceOrderStage: (orderId: string, nextStage: OrderStage) => void;
  refreshCatalog: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {isTelegram, loadTelegramCloudDefaults, syncTelegramCloudKey} = useChannelContext();

  const initialSnapshot = useMemo(() => getCachedCatalogSnapshot(), []);
  const [products, setProducts] = useState<Product[]>(initialSnapshot.products);
  const [isCatalogLoading, setIsCatalogLoading] = useState<boolean>(
    !initialSnapshot.hasLocalCache && Boolean(MERCHANT_CONFIG.gasWebhookUrl),
  );

  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'ti' ? 'ti' : 'en';
    } catch {
      return 'en';
    }
  });

  const [selectedSubCityId, setSelectedSubCityId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(SUBCITY_STORAGE_KEY);
      if (saved && MEKELLE_SUBCITIES.some((z) => z.id === saved)) {
        return saved;
      }
      return MEKELLE_SUBCITIES[0].id;
    } catch {
      return MEKELLE_SUBCITIES[0].id;
    }
  });

  const [cartMap, setCartMap] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  const [orders, setOrders] = useState<OrderRecord[]>(() => loadOrderHistory());
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as string[]) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);

  const [cloudDefaults, setCloudDefaults] = useState<{phone?: string; landmark?: string}>({});
  const [pendingOutboxCount, setPendingOutboxCount] = useState<number>(
    () => loadOfflineOutbox().length,
  );
  const [flushedToast, setFlushedToast] = useState(false);
  const [reorderToast, setReorderToast] = useState(false);
  const [bundleToast, setBundleToast] = useState(false);
  const [catalogRefreshTick, setCatalogRefreshTick] = useState(0);

  const refreshCatalog = useCallback(() => {
    setCatalogRefreshTick((n) => n + 1);
  }, []);

  const t = TRANSLATIONS[lang];

  // Stale-while-revalidate live catalog fetch + public Firestore catalog overrides
  useEffect(() => {
    let active = true;

    const loadAllCatalog = async () => {
      try {
        const {products: baseLoaded} = await fetchCatalog();
        let nextProducts = baseLoaded;

        if (typeof navigator === 'undefined' || navigator.onLine) {
          try {
            const snap = await getDocs(query(collection(db, 'catalog'), limit(100)));
            if (!snap.empty) {
              const overrides = new Map<
                string,
                Partial<Product> & {id?: string}
              >();
              for (const docSnap of snap.docs) {
                const data = docSnap.data() as Partial<Product> & {id?: string};
                overrides.set(docSnap.id, data);
              }
              nextProducts = baseLoaded.map((item) => {
                const live = overrides.get(item.id);
                if (!live) return item;
                return {
                  ...item,
                  nameEn: typeof live.nameEn === 'string' ? live.nameEn : item.nameEn,
                  nameTi: typeof live.nameTi === 'string' ? live.nameTi : item.nameTi,
                  priceEtb:
                    typeof live.priceEtb === 'number' && live.priceEtb > 0
                      ? live.priceEtb
                      : item.priceEtb,
                  compareAtEtb:
                    typeof live.compareAtEtb === 'number'
                      ? live.compareAtEtb
                      : item.compareAtEtb,
                  stockStatus: live.stockStatus ?? item.stockStatus,
                  stockCount:
                    typeof live.stockCount === 'number' && live.stockCount >= 0
                      ? live.stockCount
                      : item.stockCount,
                };
              });
            }
          } catch {
            // Public catalog still serves baseLoaded seamlessly if Firestore is unreachable
          }
        }

        if (active && nextProducts.length > 0) {
          setProducts(nextProducts);
        }
      } finally {
        if (active) setIsCatalogLoading(false);
      }
    };

    void loadAllCatalog();
    return () => {
      active = false;
    };
  }, [catalogRefreshTick]);

  // Hydrate Telegram CloudStorage defaults
  useEffect(() => {
    if (!isTelegram) return;
    let active = true;
    loadTelegramCloudDefaults().then((defaults) => {
      if (!active) return;
      if (defaults.locale) setLang(defaults.locale);
      if (defaults.subCity) setSelectedSubCityId(defaults.subCity);
      if (defaults.phone || defaults.landmark) {
        setCloudDefaults({phone: defaults.phone, landmark: defaults.landmark});
      }
      if (defaults.recentOrders && defaults.recentOrders.length > 0) {
        setOrders((prev) => {
          const seen = new Set(prev.map((o) => o.orderId));
          const merged = [...prev, ...defaults.recentOrders!.filter((o) => !seen.has(o.orderId))];
          saveOrderHistory(merged);
          return merged;
        });
      }
      if (defaults.savedIds && defaults.savedIds.length > 0) {
        setSavedIds((prev) => Array.from(new Set([...prev, ...defaults.savedIds!])));
      }
    });
    return () => {
      active = false;
    };
  }, [isTelegram, loadTelegramCloudDefaults]);

  // Flush offline outbox on mount & whenever connectivity returns
  useEffect(() => {
    const attemptFlush = async () => {
      const {flushedOrderIds, remainingCount} = await flushOfflineOutbox();
      setPendingOutboxCount(remainingCount);
      if (flushedOrderIds.length > 0) {
        setOrders(loadOrderHistory());
        setFlushedToast(true);
        window.setTimeout(() => setFlushedToast(false), 3500);
      }
    };

    void attemptFlush();
    const handleOnline = () => void attemptFlush();
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
      document.documentElement.lang = lang === 'ti' ? 'ti' : 'en';
      syncTelegramCloudKey('locale', lang);
    } catch {
      // Ignore storage failures
    }
  }, [lang, syncTelegramCloudKey]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartMap));
    } catch {
      // Ignore storage failures
    }
  }, [cartMap]);

  useEffect(() => {
    try {
      localStorage.setItem(SUBCITY_STORAGE_KEY, selectedSubCityId);
      syncTelegramCloudKey('subCity', selectedSubCityId);
    } catch {
      // Ignore storage failures
    }
  }, [selectedSubCityId, syncTelegramCloudKey]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
      syncTelegramCloudKey('savedIds', JSON.stringify(savedIds));
    } catch {
      // Ignore storage failures
    }
  }, [savedIds, syncTelegramCloudKey]);

  const toggleSaved = useCallback((productId: string) => {
    setSavedIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  }, []);

  const incrementItem = useCallback(
    (cartKey: string) => {
      const selection = resolveCatalogSelection(products, cartKey);
      if (!selection || selection.stockStatus === 'out_of_stock' || selection.stockCount <= 0) {
        return;
      }
      setCartMap((prev) => {
        const current = prev[cartKey] || 0;
        if (current >= selection.stockCount) return prev;
        return {...prev, [cartKey]: current + 1};
      });
    },
    [products],
  );

  const decrementItem = useCallback((cartKey: string) => {
    setCartMap((prev) => {
      const nextQty = (prev[cartKey] || 0) - 1;
      if (nextQty <= 0) {
        const copy = {...prev};
        delete copy[cartKey];
        return copy;
      }
      return {...prev, [cartKey]: nextQty};
    });
  }, []);

  const addBundle = useCallback(
    (productIds: string[]) => {
      setCartMap((prev) => {
        const nextCart = {...prev};
        for (const id of productIds) {
          const product = products.find((p) => p.id === id);
          if (!product) continue;
          const targetKey = getDefaultCartKey(product);
          const selection = resolveCatalogSelection(products, targetKey);
          if (selection && selection.stockStatus !== 'out_of_stock' && selection.stockCount > 0) {
            const current = nextCart[targetKey] || 0;
            if (current < selection.stockCount) {
              nextCart[targetKey] = current + 1;
            }
          }
        }
        return nextCart;
      });
      setBundleToast(true);
      window.setTimeout(() => setBundleToast(false), 2600);
    },
    [products],
  );

  const clearCart = useCallback(() => {
    setCartMap({});
    setAppliedPromoCode(null);
    setPromoInput('');
    setPromoError(null);
  }, []);

  const reorderOrder = useCallback(
    (order: OrderRecord, onAfterMerge?: () => void) => {
      setCartMap((prev) => {
        const nextCart = {...prev};
        for (const item of order.items) {
          const liveProduct = products.find((p) => p.id === item.productId);
          if (!liveProduct) continue;
          const targetKey = item.variantId
            ? makeCartKey(item.productId, item.variantId)
            : getDefaultCartKey(liveProduct);
          const selection = resolveCatalogSelection(products, targetKey);
          if (selection && selection.stockStatus !== 'out_of_stock' && selection.stockCount > 0) {
            const desiredQty = (nextCart[targetKey] || 0) + item.qty;
            nextCart[targetKey] = Math.min(desiredQty, selection.stockCount);
          }
        }
        return nextCart;
      });
      setReorderToast(true);
      window.setTimeout(() => setReorderToast(false), 3000);
      onAfterMerge?.();
    },
    [products],
  );

  const reorderLastBasket = useCallback(
    (onAfterMerge?: () => void) => {
      if (orders.length > 0) {
        reorderOrder(orders[0], onAfterMerge);
      }
    },
    [orders, reorderOrder],
  );

  const addCreatedOrder = useCallback(
    (record: OrderRecord, queuedOffline: boolean) => {
      setOrders((prev) => {
        const updated = [record, ...prev];
        syncTelegramCloudKey('recentOrders', JSON.stringify(updated.slice(0, 5)));
        return updated;
      });
      if (queuedOffline) {
        setPendingOutboxCount(loadOfflineOutbox().length);
      }
      setActiveOrderId(record.orderId);
    },
    [syncTelegramCloudKey],
  );

  const advanceOrderStage = useCallback((orderId: string, nextStage: OrderStage) => {
    setOrders((prev) => {
      const updated = prev.map((o) => (o.orderId === orderId ? {...o, stage: nextStage} : o));
      saveOrderHistory(updated);
      return updated;
    });
  }, []);

  const cartLines = useMemo<CartLine[]>(() => {
    return Object.entries(cartMap)
      .filter(([, qty]) => qty > 0)
      .map(([cartKey, quantity]) => {
        const selection = resolveCatalogSelection(products, cartKey);
        return selection ? {cartKey, selection, quantity} : null;
      })
      .filter((row): row is CartLine => Boolean(row));
  }, [cartMap, products]);

  const {itemCount, subtotalEtb, totalItemSavingsEtb} = useMemo(() => {
    let count = 0;
    let subtotal = 0;
    let savings = 0;
    for (const {selection, quantity} of cartLines) {
      count += quantity;
      subtotal += selection.priceEtb * quantity;
      if (selection.compareAtEtb && selection.compareAtEtb > selection.priceEtb) {
        savings += (selection.compareAtEtb - selection.priceEtb) * quantity;
      }
    }
    return {itemCount: count, subtotalEtb: subtotal, totalItemSavingsEtb: savings};
  }, [cartLines]);

  const activeSubCity = useMemo(
    () => MEKELLE_SUBCITIES.find((z) => z.id === selectedSubCityId) ?? MEKELLE_SUBCITIES[0],
    [selectedSubCityId],
  );

  const promoCheck = useMemo(
    () => (appliedPromoCode ? validatePromoCode(appliedPromoCode, subtotalEtb) : null),
    [appliedPromoCode, subtotalEtb],
  );
  const activePromo = useMemo(
    () => (promoCheck && promoCheck.valid ? {code: promoCheck.code, discountEtb: promoCheck.discountEtb} : null),
    [promoCheck],
  );
  const promoStatusError = useMemo(() => {
    if (!appliedPromoCode || !promoCheck || promoCheck.valid) return null;
    if (promoCheck.reason === 'min_1200') return t.promoMin1200;
    if (promoCheck.reason === 'min_500') return t.promoMin500;
    return t.promoInvalid;
  }, [appliedPromoCode, promoCheck, t]);

  const applyPromo = useCallback(() => {
    const res = validatePromoCode(promoInput, subtotalEtb);
    if (res.valid) {
      setAppliedPromoCode(res.code);
      setPromoError(null);
      return;
    }
    setAppliedPromoCode(null);
    if (res.reason === 'min_1200') setPromoError(t.promoMin1200);
    else if (res.reason === 'min_500') setPromoError(t.promoMin500);
    else setPromoError(t.promoInvalid);
  }, [promoInput, subtotalEtb, t]);

  const removePromo = useCallback(() => {
    setAppliedPromoCode(null);
    setPromoInput('');
    setPromoError(null);
  }, []);

  const repeatPerkApplied = orders.length > 0 && subtotalEtb >= REPEAT_PERK_MIN_SUBTOTAL_ETB;
  const promoDiscountEtb = activePromo ? activePromo.discountEtb : 0;
  const repeatDiscountEtb = repeatPerkApplied ? REPEAT_PERK_DISCOUNT_ETB : 0;
  const discountEtb = Math.min(subtotalEtb, promoDiscountEtb + repeatDiscountEtb);

  const freeDeliveryThresholdEtb = activeSubCity.freeThresholdEtb;
  const qualifiesFreeDelivery = subtotalEtb >= freeDeliveryThresholdEtb;
  const deliveryFeeEtb =
    cartLines.length === 0 ? 0 : qualifiesFreeDelivery ? 0 : activeSubCity.feeEtb;
  const totalEtb = Math.max(0, subtotalEtb - discountEtb) + deliveryFeeEtb;
  const remainingForFree = Math.max(0, freeDeliveryThresholdEtb - subtotalEtb);
  const freeProgressPct = Math.min(
    100,
    Math.round((subtotalEtb / freeDeliveryThresholdEtb) * 100),
  );

  const upsellProducts = useMemo(() => {
    const priorityIds = [
      'AM-OL-004',
      'AM-OL-005',
      'AM-BV-002',
      'AM-HH-003',
      'AM-HH-004',
      'AM-OL-007',
    ];
    const candidates = priorityIds
      .map((id) => products.find((p) => p.id === id))
      .filter(
        (p): p is Product =>
          Boolean(
            p &&
              p.stockStatus !== 'out_of_stock' &&
              p.stockCount > 0 &&
              !(cartMap[p.id] > 0) &&
              !(cartMap[getDefaultCartKey(p)] > 0),
          ),
      );

    if (remainingForFree > 0 && remainingForFree <= 500) {
      return [...candidates]
        .sort((a, b) => {
          const aUnlocks = a.priceEtb >= remainingForFree ? 0 : 1;
          const bUnlocks = b.priceEtb >= remainingForFree ? 0 : 1;
          if (aUnlocks !== bUnlocks) return aUnlocks - bUnlocks;
          if (aUnlocks === 0) return a.priceEtb - b.priceEtb;
          return 0;
        })
        .slice(0, 4);
    }

    return candidates.slice(0, 4);
  }, [products, cartMap, remainingForFree]);

  const hasActiveOrder = useMemo(() => orders.some((o) => o.stage < 3), [orders]);

  return (
    <CartContext.Provider
      value={{
        lang,
        setLang,
        products,
        isCatalogLoading,
        cartMap,
        cartLines,
        itemCount,
        subtotalEtb,
        totalItemSavingsEtb,
        selectedSubCityId,
        setSelectedSubCityId,
        activeSubCity,
        freeDeliveryThresholdEtb,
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
        orders,
        activeOrderId,
        setActiveOrderId,
        hasActiveOrder,
        savedIds,
        toggleSaved,
        cloudDefaults,
        pendingOutboxCount,
        flushedToast,
        reorderToast,
        bundleToast,
        incrementItem,
        decrementItem,
        addBundle,
        clearCart,
        reorderOrder,
        reorderLastBasket,
        addCreatedOrder,
        advanceOrderStage,
        refreshCatalog,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside <CartProvider>');
  }
  return ctx;
}
