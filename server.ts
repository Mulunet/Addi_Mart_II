import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import {AUTHORITATIVE_SKU_PRICES} from './src/data/catalogPricing.ts';
import {MEKELLE_SUBCITIES} from './src/data/deliveryZones.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const ORDER_SIGNING_KEY =
  process.env.ORDER_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const VALID_CHANNELS = new Set(['web', 'android_pwa', 'telegram', 'whatsapp']);
const VALID_SLOTS = new Set(['express', 'afternoon', 'evening', 'morning']);
const VALID_SUB_PREFS = new Set(['best_match', 'call_first', 'remove']);
const VALID_PAYMENTS = new Set(['cod', 'telebirr', 'cbe_birr', 'mpesa']);

function signOrderToken(orderId: string): string {
  return crypto
    .createHmac('sha256', ORDER_SIGNING_KEY)
    .update(orderId)
    .digest('hex')
    .slice(0, 32);
}

function verifyOrderToken(orderId: string, token: string): boolean {
  if (!orderId || !token || token.length !== 32) return false;
  const expected = signOrderToken(orderId);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
  } catch {
    return false;
  }
}

function verifyTelegramInitData(initDataRaw: string, botToken: string): number | null {
  try {
    const params = new URLSearchParams(initDataRaw);
    const hash = params.get('hash');
    if (!hash) return null;
    params.delete('hash');
    const dataCheckString = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');

    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();
    const computedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    if (
      computedHash.length !== hash.length ||
      !crypto.timingSafeEqual(Buffer.from(computedHash), Buffer.from(hash))
    ) {
      return null;
    }

    const userRaw = params.get('user');
    if (!userRaw) return null;
    const parsedUser = JSON.parse(userRaw) as {id?: unknown};
    return typeof parsedUser.id === 'number' ? parsedUser.id : null;
  } catch {
    return null;
  }
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function validatePhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (!/^(?:09|07|\+2519|\+2517)\d{8}$/.test(cleaned)) {
    return null;
  }
  if (cleaned.startsWith('09') || cleaned.startsWith('07')) {
    return `+251${cleaned.slice(1)}`;
  }
  return cleaned;
}

function computeServerPromo(rawCode: unknown, subtotalEtb: number): {
  code: string | null;
  discountEtb: number;
} {
  const code = sanitizeString(rawCode, 32).toUpperCase();
  if (!code) return {code: null, discountEtb: 0};
  if (code === 'MEKELLE10') {
    return {code, discountEtb: Math.min(150, Math.round(subtotalEtb * 0.1))};
  }
  if (code === 'ADDI100' && subtotalEtb >= 1200) {
    return {code, discountEtb: 100};
  }
  if (code === 'WELCOME50' && subtotalEtb >= 500) {
    return {code, discountEtb: 50};
  }
  return {code: null, discountEtb: 0};
}

function isAllowedWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.hostname === 'script.google.com';
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({limit: '128kb'}));

  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  app.post('/api/orders/checkout', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ok: false, error: 'Invalid request body'});
      return;
    }

    const idempotencyKey = sanitizeString(body.idempotencyKey, 64);
    const customerName = sanitizeString(body.customerName, 80);
    const normalizedPhone = validatePhone(sanitizeString(body.phone, 24));
    const subCityId = sanitizeString(body.subCityId, 32);
    const landmark = sanitizeString(body.landmark, 160);
    const riderNote = sanitizeString(body.riderNote, 200);
    const channelRaw = sanitizeString(body.channel, 24);
    const slotRaw = sanitizeString(body.deliverySlot, 24);
    const subPrefRaw = sanitizeString(body.substitutionPref, 24);
    const paymentRaw = sanitizeString(body.paymentMethod, 24);
    const paymentRef = sanitizeString(body.paymentRef, 64);

    if (!customerName || !normalizedPhone || !landmark) {
      res.status(400).json({ok: false, error: 'Missing required customer delivery details'});
      return;
    }

    const subCityZone = MEKELLE_SUBCITIES.find((z) => z.id === subCityId);
    if (!subCityZone) {
      res.status(400).json({ok: false, error: 'Invalid Mekelle sub-city zone'});
      return;
    }

    if (!VALID_CHANNELS.has(channelRaw) || !VALID_SLOTS.has(slotRaw) || !VALID_SUB_PREFS.has(subPrefRaw) || !VALID_PAYMENTS.has(paymentRaw)) {
      res.status(400).json({ok: false, error: 'Invalid dispatch or payment option'});
      return;
    }

    if (paymentRaw !== 'cod' && !paymentRef) {
      res.status(400).json({ok: false, error: 'SMS payment reference required for mobile transfer'});
      return;
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0 || rawItems.length > 50) {
      res.status(400).json({ok: false, error: 'Basket must contain 1 to 50 line items'});
      return;
    }

    const verifiedItems: Array<{
      sku: string;
      productId: string;
      nameEn: string;
      nameTi: string;
      unitLabelEn: string;
      unitLabelTi: string;
      qty: number;
      priceEtb: number;
      lineTotalEtb: number;
    }> = [];

    let subtotalEtb = 0;
    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object') {
        res.status(400).json({ok: false, error: 'Invalid item entry'});
        return;
      }
      const itemObj = rawItem as Record<string, unknown>;
      const sku = sanitizeString(itemObj.sku || itemObj.productId, 64);
      const qtyRaw = Number(itemObj.qty);
      if (!Number.isInteger(qtyRaw) || qtyRaw < 1 || qtyRaw > 50) {
        res.status(400).json({ok: false, error: 'Invalid item quantity'});
        return;
      }

      const catalogEntry = AUTHORITATIVE_SKU_PRICES[sku];
      if (!catalogEntry) {
        res.status(400).json({ok: false, error: `Unknown SKU: ${sku}`});
        return;
      }

      const lineTotalEtb = catalogEntry.priceEtb * qtyRaw;
      subtotalEtb += lineTotalEtb;
      verifiedItems.push({
        sku: catalogEntry.sku,
        productId: catalogEntry.productId,
        nameEn: catalogEntry.nameEn,
        nameTi: catalogEntry.nameTi,
        unitLabelEn: catalogEntry.unitLabelEn,
        unitLabelTi: catalogEntry.unitLabelTi,
        qty: qtyRaw,
        priceEtb: catalogEntry.priceEtb,
        lineTotalEtb,
      });
    }

    const promo = computeServerPromo(body.promoCode, subtotalEtb);
    const discountEtb = Math.min(subtotalEtb, promo.discountEtb);
    const deliveryFeeEtb = subtotalEtb >= subCityZone.freeThresholdEtb ? 0 : subCityZone.feeEtb;
    const totalEtb = Math.max(0, subtotalEtb - discountEtb) + deliveryFeeEtb;

    const orderId = `AM-${Date.now().toString(36).slice(-4).toUpperCase()}${crypto.randomInt(1000, 10000)}`;
    const deliveryPin = String(crypto.randomInt(1000, 10000));
    const statusToken = signOrderToken(orderId);

    let verifiedTelegramUserId: number | null = null;
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const rawInitData = sanitizeString(body.telegramInitData, 4096);
    if (botToken && rawInitData) {
      verifiedTelegramUserId = verifyTelegramInitData(rawInitData, botToken);
    }

    let gps: {lat: number; lng: number; mapsUrl: string} | null = null;
    if (body.gps && typeof body.gps === 'object') {
      const gpsObj = body.gps as Record<string, unknown>;
      const lat = Number(gpsObj.lat);
      const lng = Number(gpsObj.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        const cleanLat = Number(lat.toFixed(6));
        const cleanLng = Number(lng.toFixed(6));
        gps = {
          lat: cleanLat,
          lng: cleanLng,
          mapsUrl: `https://maps.google.com/?q=${cleanLat},${cleanLng}`,
        };
      }
    }

    let syncedToWebhook = false;
    const webhookUrl =
      process.env.GAS_WEBHOOK_URL?.trim() || process.env.VITE_GAS_WEBHOOK_URL?.trim() || '';

    if (webhookUrl && isAllowedWebhookUrl(webhookUrl)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const upstreamRes = await fetch(webhookUrl, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            idempotencyKey: idempotencyKey || crypto.randomUUID(),
            orderId,
            channel: channelRaw,
            customerName,
            phone: normalizedPhone,
            subCity: subCityZone.nameEn,
            landmark,
            deliverySlot: slotRaw,
            riderNote,
            gps: gps ? {lat: gps.lat, lng: gps.lng} : null,
            items: verifiedItems.map((i) => ({
              sku: i.sku,
              nameEn: i.nameEn,
              qty: i.qty,
              priceEtb: i.priceEtb,
            })),
            substitutionPref: subPrefRaw,
            paymentMethod: paymentRaw,
            paymentRef,
            promoCode: promo.code,
            discountEtb,
            totalEtb,
            deliveryPin,
            telegramUserId: verifiedTelegramUserId,
          }),
          signal: controller.signal,
        });
        if (upstreamRes.ok) {
          syncedToWebhook = true;
        }
      } catch {
        syncedToWebhook = false;
      } finally {
        clearTimeout(timeout);
      }
    }

    res.json({
      ok: true,
      orderId,
      deliveryPin,
      statusToken,
      phone: normalizedPhone,
      subCity: {
        id: subCityZone.id,
        nameEn: subCityZone.nameEn,
        nameTi: subCityZone.nameTi,
        feeEtb: deliveryFeeEtb,
      },
      gps,
      promoCode: promo.code,
      subtotalEtb,
      discountEtb,
      deliveryFeeEtb,
      totalEtb,
      items: verifiedItems,
      verifiedTelegramUserId,
      syncedToWebhook,
      createdAt: new Date().toISOString(),
    });
  });

  app.get('/api/orders/:orderId/status', async (req, res) => {
    const orderId = sanitizeString(req.params.orderId, 32);
    const token = sanitizeString(req.query.token, 64);

    if (!verifyOrderToken(orderId, token)) {
      res.status(403).json({ok: false, error: 'Invalid or missing order verification token'});
      return;
    }

    const webhookUrl =
      process.env.GAS_WEBHOOK_URL?.trim() || process.env.VITE_GAS_WEBHOOK_URL?.trim() || '';
    if (!webhookUrl || !isAllowedWebhookUrl(webhookUrl)) {
      res.json({ok: true, stage: null});
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const sep = webhookUrl.includes('?') ? '&' : '?';
      const upstream = await fetch(
        `${webhookUrl}${sep}action=orderStatus&orderId=${encodeURIComponent(orderId)}`,
        {signal: controller.signal},
      );
      if (!upstream.ok) {
        res.json({ok: false, stage: null});
        return;
      }
      const data = (await upstream.json()) as {status?: unknown; stage?: unknown};
      res.json({ok: true, status: data.status ?? null, stage: data.stage ?? null});
    } catch {
      res.json({ok: false, stage: null});
    } finally {
      clearTimeout(timeout);
    }
  });

  if (!IS_PROD) {
    // Provide a WebSocket-free Vite client shim since HMR is disabled in the preview iframe
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript; charset=utf-8').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
  }
  sheetsMap.delete(id);
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const parsed = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (parsed.search ? '&' + parsed.search.slice(1) : '') + (parsed.hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false, ws: false},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Addi Mart server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
