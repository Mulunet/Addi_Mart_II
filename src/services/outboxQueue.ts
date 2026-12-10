import {GasOrderPostBody} from '../types';

export const OUTBOX_STORAGE_KEY = 'addi_mart_outbox';
const LEGACY_OUTBOX_STORAGE_KEY = 'addimart_offline_outbox_v1';

export interface OutboxEntry {
  orderId: string;
  idempotencyKey: string;
  body: GasOrderPostBody;
  createdAt: string;
}

export function loadOutboxQueue(): OutboxEntry[] {
  try {
    const raw = localStorage.getItem(OUTBOX_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OutboxEntry[];
      if (Array.isArray(parsed)) return parsed;
    }

    const legacyRaw = localStorage.getItem(LEGACY_OUTBOX_STORAGE_KEY);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw) as OutboxEntry[];
      if (Array.isArray(legacyParsed) && legacyParsed.length > 0) {
        localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(legacyParsed));
        localStorage.removeItem(LEGACY_OUTBOX_STORAGE_KEY);
        return legacyParsed;
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function saveOutboxQueue(entries: OutboxEntry[]): void {
  try {
    localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueueOutboxEntry(entry: OutboxEntry): OutboxEntry[] {
  const existing = loadOutboxQueue();
  if (existing.some((item) => item.idempotencyKey === entry.idempotencyKey)) {
    return existing;
  }
  const updated = [...existing, entry];
  saveOutboxQueue(updated);
  return updated;
}

export async function flushOutboxQueue(
  postOrder: (body: GasOrderPostBody) => Promise<boolean>,
  hasWebhook: boolean,
): Promise<{flushedOrderIds: string[]; remainingCount: number}> {
  const queue = loadOutboxQueue();
  if (queue.length === 0) {
    return {flushedOrderIds: [], remainingCount: 0};
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {flushedOrderIds: [], remainingCount: queue.length};
  }
  if (!hasWebhook) {
    const flushedIds = queue.map((e) => e.orderId);
    saveOutboxQueue([]);
    return {flushedOrderIds: flushedIds, remainingCount: 0};
  }

  const remaining: OutboxEntry[] = [];
  const flushedOrderIds: string[] = [];

  for (const entry of queue) {
    const ok = await postOrder(entry.body);
    if (ok) {
      flushedOrderIds.push(entry.orderId);
    } else {
      remaining.push(entry);
    }
  }

  saveOutboxQueue(remaining);
  return {flushedOrderIds, remainingCount: remaining.length};
}
