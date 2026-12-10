import {MERCHANT_CONFIG} from '../config/merchant';
import {FALLBACK_PRODUCTS} from '../data/mekelle';
import {formatUnit} from '../i18n/translations';
import {
  GasOrderPostBody,
  Language,
  OrderPayload,
  OrderRecord,
  OrderStage,
  Product,
  ProductVariant,
  StockStatus,
  UnitType,
} from '../types';
import {
  enqueueOutboxEntry,
  flushOutboxQueue,
  loadOutboxQueue,
} from './outboxQueue';

const CATALOG_CACHE_KEY = 'addi_mart_catalog_v3';
const LEGACY_CATALOG_CACHE_KEYS = ['addimart_catalog_cache_v1', 'addi_mart_catalog_v2'];
const ORDERS_STORAGE_KEY = 'addimart_orders_v1';

export const REPEAT_PERK_MIN_SUBTOTAL_ETB = 600;
export const REPEAT_PERK_DISCOUNT_ETB = 50;
export const REFERRAL_SHARE_CODE = 'ADDI-MEKELLE';

export function makeCartKey(productId: string, variantId?: string): string {
  return variantId ? `${productId}::${variantId}` : productId;
}

export function getDefaultCartKey(product: Product): string {
  if (product.variants && product.variants.length > 0) {
    const preferred =
      product.variants.find((v) => v.unitAmount === product.unitAmount) ?? product.variants[0];
    return makeCartKey(product.id, preferred.id);
  }
  return product.id;
}

export function parseCartKey(cartKey: string): {productId: string; variantId?: string} {
  const idx = cartKey.indexOf('::');
  if (idx === -1) return {productId: cartKey};
  return {
    productId: cartKey.slice(0, idx),
    variantId: cartKey.slice(idx + 2) || undefined,
  };
}

export interface ResolvedCatalogSelection {
  product: Product;
  variant?: ProductVariant;
  sku: string;
  unit: UnitType;
  unitAmount: string;
  priceEtb: number;
  compareAtEtb?: number;
  stockStatus: StockStatus;
  stockCount: number;
}

export function resolveCatalogSelection(
  products: Product[],
  cartKey: string,
): ResolvedCatalogSelection | null {
  const {productId, variantId} = parseCartKey(cartKey);
  const product = products.find((p) => p.id === productId);
  if (!product) return null;

  if (variantId && product.variants) {
    const variant = product.variants.find((v) => v.id === variantId);
    if (variant) {
      return {
        product,
        variant,
        sku: `${product.id}-${variant.id}`,
        unit: variant.unit,
        unitAmount: variant.unitAmount,
        priceEtb: variant.priceEtb,
        compareAtEtb: variant.compareAtEtb,
        stockStatus: variant.stockStatus,
        stockCount: variant.stockCount,
      };
    }
  }

  return {
    product,
    sku: product.id,
    unit: product.unit,
    unitAmount: product.unitAmount,
    priceEtb: product.priceEtb,
    compareAtEtb: product.compareAtEtb,
    stockStatus: product.stockStatus,
    stockCount: product.stockCount,
  };
}

export type PromoValidationResult =
  | {valid: true; code: string; discountEtb: number}
  | {valid: false; reason: 'invalid' | 'min_1200' | 'min_500'};

export function validatePromoCode(
  rawCode: string,
  subtotalEtb: number,
): PromoValidationResult {
  const code = rawCode.trim().toUpperCase();
  if (!code) return {valid: false, reason: 'invalid'};

  if (code === 'MEKELLE10') {
    const discountEtb = Math.min(150, Math.round(subtotalEtb * 0.1));
    return {valid: true, code, discountEtb};
  }
  if (code === 'ADDI100') {
    if (subtotalEtb < 1200) return {valid: false, reason: 'min_1200'};
    return {valid: true, code, discountEtb: 100};
  }
  if (code === 'WELCOME50') {
    if (subtotalEtb < 500) return {valid: false, reason: 'min_500'};
    return {valid: true, code, discountEtb: 50};
  }
  return {valid: false, reason: 'invalid'};
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isSafeImageSrc(src: unknown): src is string {
  if (typeof src !== 'string' || !src.trim()) return false;
  return src.startsWith('/') || src.startsWith('https://');
}

export function getCachedCatalogSnapshot(): {products: Product[]; hasLocalCache: boolean} {
  try {
    for (const legacyKey of LEGACY_CATALOG_CACHE_KEYS) {
      if (localStorage.getItem(legacyKey)) {
        localStorage.removeItem(legacyKey);
      }
    }
    const cached = localStorage.getItem(CATALOG_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as Product[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return {products: parsed, hasLocalCache: true};
      }
    }
  } catch {
    // Ignore storage read failures
  }
  return {products: FALLBACK_PRODUCTS, hasLocalCache: false};
}

export async function fetchCatalog(): Promise<{products: Product[]; fromCache: boolean}> {
  const webhookUrl = MERCHANT_CONFIG.gasWebhookUrl;

  if (webhookUrl && (typeof navigator === 'undefined' || navigator.onLine)) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const sep = webhookUrl.includes('?') ? '&' : '?';
      const response = await fetch(`${webhookUrl}${sep}action=catalog`, {
        signal: controller.signal,
      });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data?.products) && data.products.length > 0) {
          const sanitized = (data.products as Product[]).map((item) => ({
            ...item,
            image: isSafeImageSrc(item.image) ? item.image : undefined,
          }));
          localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(sanitized));
          return {products: sanitized, fromCache: false};
        }
      }
    } catch {
      // Fall through cleanly to localStorage cache or Mekelle fallback catalog
    } finally {
      clearTimeout(timeout);
    }
  }

  const snapshot = getCachedCatalogSnapshot();
  if (snapshot.hasLocalCache) {
    return {products: snapshot.products, fromCache: true};
  }

  try {
    localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(FALLBACK_PRODUCTS));
  } catch {
    // Ignore storage quota issues
  }

  return {products: FALLBACK_PRODUCTS, fromCache: false};
}

export function loadOrderHistory(): OrderRecord[] {
  try {
    const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OrderRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOrderHistory(orders: OrderRecord[]): void {
  try {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders.slice(0, 20)));
  } catch {
    // Ignore storage quota issues
  }
}

export function toGasOrderPostBody(payload: OrderPayload): GasOrderPostBody {
  return {
    idempotencyKey: payload.idempotencyKey,
    orderId: payload.orderId,
    channel: payload.channel,
    customerName: payload.customerName,
    phone: payload.phone,
    subCity: payload.subCity.nameEn,
    landmark: payload.landmark,
    deliverySlot: payload.deliverySlot,
    riderNote: payload.riderNote,
    gps: payload.gps ? {lat: payload.gps.lat, lng: payload.gps.lng} : null,
    items: payload.items.map((item) => ({
      sku: item.sku,
      nameEn: item.nameEn,
      qty: item.qty,
      priceEtb: item.priceEtb,
    })),
    substitutionPref: payload.substitutionPref,
    paymentMethod: payload.paymentMethod,
    paymentRef: payload.paymentRef,
    promoCode: payload.promoCode,
    discountEtb: payload.discountEtb,
    totalEtb: payload.totalEtb,
    deliveryPin: payload.deliveryPin,
    telegramUserId: payload.telegramUserId,
  };
}

export const loadOfflineOutbox = loadOutboxQueue;

function isNativeApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
}

export async function postToGasWebhook(body: GasOrderPostBody): Promise<boolean> {
  const webhookUrl = MERCHANT_CONFIG.gasWebhookUrl;
  if (!webhookUrl) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function submitOrder(
  payload: OrderPayload,
  telegramInitData?: string,
): Promise<{
  record: OrderRecord;
  queuedOffline: boolean;
}> {
  let finalPayload: OrderPayload = payload;
  let statusToken: string | undefined;
  let syncedToWebhook = false;
  let queuedOffline = false;
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  const webhookUrl = MERCHANT_CONFIG.gasWebhookUrl;

  if (!isOffline && !isNativeApp()) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch('/api/orders/checkout', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          idempotencyKey: payload.idempotencyKey,
          channel: payload.channel,
          customerName: payload.customerName,
          phone: payload.phone,
          subCityId: payload.subCity.id,
          landmark: payload.landmark,
          deliverySlot: payload.deliverySlot,
          riderNote: payload.riderNote,
          gps: payload.gps ? {lat: payload.gps.lat, lng: payload.gps.lng} : null,
          items: payload.items.map((i) => ({sku: i.sku, qty: i.qty})),
          substitutionPref: payload.substitutionPref,
          paymentMethod: payload.paymentMethod,
          paymentRef: payload.paymentRef,
          promoCode: payload.promoCode,
          telegramInitData: telegramInitData || '',
        }),
        signal: controller.signal,
      });

      if (res.ok) {
        const verified = (await res.json()) as {
          ok?: boolean;
          orderId?: string;
          deliveryPin?: string;
          statusToken?: string;
          phone?: string;
          subCity?: OrderPayload['subCity'];
          gps?: OrderPayload['gps'];
          promoCode?: string | null;
          subtotalEtb?: number;
          discountEtb?: number;
          deliveryFeeEtb?: number;
          totalEtb?: number;
          items?: OrderPayload['items'];
          verifiedTelegramUserId?: number | null;
          syncedToWebhook?: boolean;
          createdAt?: string;
        };
        if (verified.ok && verified.orderId && verified.deliveryPin) {
          finalPayload = {
            ...payload,
            orderId: verified.orderId,
            deliveryPin: verified.deliveryPin,
            phone: verified.phone ?? payload.phone,
            subCity: verified.subCity ?? payload.subCity,
            gps: verified.gps ?? payload.gps,
            promoCode: verified.promoCode ?? null,
            subtotalEtb: verified.subtotalEtb ?? payload.subtotalEtb,
            discountEtb: verified.discountEtb ?? payload.discountEtb,
            deliveryFeeEtb: verified.deliveryFeeEtb ?? payload.deliveryFeeEtb,
            totalEtb: verified.totalEtb ?? payload.totalEtb,
            items: verified.items ?? payload.items,
            telegramUserId: verified.verifiedTelegramUserId ?? payload.telegramUserId,
            createdAt: verified.createdAt ?? payload.createdAt,
          };
          statusToken = verified.statusToken;
          syncedToWebhook = Boolean(verified.syncedToWebhook);
        }
      }
    } catch {
      // Fall through to client GAS / offline outbox resilience
    } finally {
      clearTimeout(timeout);
    }
  }

  const gasBody = toGasOrderPostBody(finalPayload);

  if (isOffline) {
    enqueueOutboxEntry({
      orderId: finalPayload.orderId,
      idempotencyKey: finalPayload.idempotencyKey,
      body: gasBody,
      createdAt: finalPayload.createdAt,
    });
    queuedOffline = true;
  } else if (!syncedToWebhook && webhookUrl) {
    syncedToWebhook = await postToGasWebhook(gasBody);
    if (!syncedToWebhook) {
      enqueueOutboxEntry({
        orderId: finalPayload.orderId,
        idempotencyKey: finalPayload.idempotencyKey,
        body: gasBody,
        createdAt: finalPayload.createdAt,
      });
      queuedOffline = true;
    }
  }

  const record: OrderRecord = {
    ...finalPayload,
    stage: 0,
    syncedToWebhook,
    statusToken,
  };

  const existing = loadOrderHistory();
  saveOrderHistory([record, ...existing]);
  return {record, queuedOffline};
}

export async function flushOfflineOutbox(): Promise<{
  flushedOrderIds: string[];
  remainingCount: number;
}> {
  const result = await flushOutboxQueue(
    postToGasWebhook,
    Boolean(MERCHANT_CONFIG.gasWebhookUrl),
  );

  if (result.flushedOrderIds.length > 0) {
    const orders = loadOrderHistory().map((o) =>
      result.flushedOrderIds.includes(o.orderId) ? {...o, syncedToWebhook: true} : o,
    );
    saveOrderHistory(orders);
  }

  return result;
}

function mapStatusStringToStage(status: unknown): OrderStage | null {
  if (typeof status === 'number' && status >= 0 && status <= 3) {
    return status as OrderStage;
  }
  if (typeof status !== 'string') return null;
  const normalized = status.trim().toUpperCase();
  if (normalized === 'RECEIVED' || normalized === 'ORDER_RECEIVED') return 0;
  if (normalized === 'PACKING' || normalized === 'PACKING_AT_STORE') return 1;
  if (normalized === 'DISPATCHED' || normalized === 'BAJAJ_DISPATCHED') return 2;
  if (normalized === 'DELIVERED') return 3;
  return null;
}

export async function fetchOrderStatus(
  orderId: string,
  statusToken?: string,
): Promise<OrderStage | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  if (statusToken && !isNativeApp()) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}/status?token=${encodeURIComponent(statusToken)}`,
        {signal: controller.signal},
      );
      if (res.ok) {
        const data = await res.json();
        return mapStatusStringToStage(data?.status ?? data?.stage);
      }
    } catch {
      // Fall through if server endpoint is unreachable
    } finally {
      clearTimeout(timeout);
    }
  }

  const webhookUrl = MERCHANT_CONFIG.gasWebhookUrl;
  if (!webhookUrl) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const sep = webhookUrl.includes('?') ? '&' : '?';
    const res = await fetch(
      `${webhookUrl}${sep}action=orderStatus&orderId=${encodeURIComponent(orderId)}`,
      {signal: controller.signal},
    );
    if (!res.ok) return null;
    const data = await res.json();
    return mapStatusStringToStage(data?.status ?? data?.stage);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function randomFourDigits(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return 1000 + (buf[0] % 9000);
  }
  return Math.floor(1000 + Math.random() * 9000);
}

export function generateOrderId(): string {
  const num = randomFourDigits();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `AM-${stamp}${num}`;
}

export function generateDeliveryPin(): string {
  return String(randomFourDigits());
}

export function validateEthiopianPhone(rawPhone: string): boolean {
  const cleaned = rawPhone.replace(/[\s\-()]/g, '');
  return /^(?:09|07|\+2519|\+2517)\d{8}$/.test(cleaned);
}

export function normalizeEthiopianPhone(rawPhone: string): string {
  const cleaned = rawPhone.replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('09') || cleaned.startsWith('07')) {
    return `+251${cleaned.slice(1)}`;
  }
  return cleaned;
}

export function formatOrderReceiptText(order: OrderPayload, lang: Language): string {
  const isTi = lang === 'ti';
  const itemLines = order.items
    .map((item, idx) => {
      const name = isTi ? `${item.nameTi} (${item.nameEn})` : `${item.nameEn} (${item.nameTi})`;
      const unit = isTi ? item.unitLabelTi : item.unitLabelEn;
      return `${idx + 1}. ${name} × ${item.qty} [${unit}] = ${item.lineTotalEtb} ETB`;
    })
    .join('\n');

  const subCityText = isTi
    ? `${order.subCity.nameTi} (${order.subCity.nameEn})`
    : `${order.subCity.nameEn} (${order.subCity.nameTi})`;

  const gpsText = order.gps ? order.gps.mapsUrl : 'Not attached (Landmark provided)';

  return [
    `🛒 *Addi Mart / ዓዲ ማርት — Order ${order.orderId}*`,
    `👤 ${order.customerName} | 📞 ${order.phone}`,
    `📍 ${subCityText}`,
    `🕒 Window: ${order.deliverySlot}`,
    `🏠 Landmark: ${order.landmark}`,
    order.riderNote ? `📝 Note: ${order.riderNote}` : '',
    `🗺️ GPS: ${gpsText}`,
    `🔄 Substitution: ${order.substitutionPref}`,
    '',
    '*Items:*',
    itemLines,
    '',
    `Subtotal: ${order.subtotalEtb} ETB`,
    order.discountEtb > 0
      ? `Discount${order.promoCode ? ` (${order.promoCode})` : ''}: -${order.discountEtb} ETB`
      : '',
    `Delivery: ${order.deliveryFeeEtb === 0 ? 'FREE' : `${order.deliveryFeeEtb} ETB`}`,
    `*Total: ${order.totalEtb} ETB*`,
    `💳 Payment: ${order.paymentMethod.toUpperCase()}${order.paymentRef ? ` (Ref: ${order.paymentRef})` : ''}`,
    `🔐 Bajaj Handover PIN: *${order.deliveryPin}*`,
  ]
    .filter((line) => line !== undefined && line !== null && line !== '')
    .join('\n');
}

export function buildWhatsAppUrl(order: OrderPayload, lang: Language): string {
  const message = formatOrderReceiptText(order, lang);
  return `https://wa.me/${MERCHANT_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppSupportUrl(orderId: string): string {
  const text = `Hello Addi Mart / ሰላም ዓዲ ማርት — I need help with Order ${orderId}.`;
  return `https://wa.me/${MERCHANT_CONFIG.whatsappNumber}?text=${encodeURIComponent(text)}`;
}

// Fast Levenshtein distance <= 1 check for phonetic typo tolerance
function isTypoMatch(token: string, candidate: string): boolean {
  if (candidate.includes(token) || token.includes(candidate)) return true;
  if (Math.abs(token.length - candidate.length) > 1 || token.length < 3) return false;

  let i = 0;
  let j = 0;
  let diffs = 0;
  while (i < token.length && j < candidate.length) {
    if (token[i] === candidate[j]) {
      i++;
      j++;
    } else {
      diffs++;
      if (diffs > 1) return false;
      if (token.length > candidate.length) i++;
      else if (candidate.length > token.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  return diffs + (token.length - i) + (candidate.length - j) <= 1;
}

export function fuzzySearchProducts(products: Product[], rawQuery: string): Product[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return products;

  const queryTokens = query.split(/\s+/).filter(Boolean);

  return products.filter((product) => {
    const searchableStrings = [
      product.nameEn.toLowerCase(),
      product.nameTi.toLowerCase(),
      product.descriptionEn.toLowerCase(),
      product.descriptionTi.toLowerCase(),
      (product.originEn || '').toLowerCase(),
      (product.originTi || '').toLowerCase(),
      formatUnit(product.unit, product.unitAmount, 'en').toLowerCase(),
      ...product.aliases.map((a) => a.toLowerCase()),
    ];

    return queryTokens.every((token) =>
      searchableStrings.some((field) => {
        if (field.includes(token)) return true;
        const words = field.split(/[\s,/()-]+/).filter(Boolean);
        return words.some((word) => isTypoMatch(token, word));
      }),
    );
  });
}
