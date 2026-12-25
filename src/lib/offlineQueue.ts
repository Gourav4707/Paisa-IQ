import type { PaymentMethod, RecurrenceRule, TransactionType } from '../types/finance.ts';

export interface PendingOfflineTransaction {
  clientRequestId: string;
  type: TransactionType;
  amount: number;
  category: string;
  merchant: string;
  note: string;
  paymentMethod: PaymentMethod;
  accountId: number | null;
  toAccountId: number | null;
  date: string;
  isRecurring?: boolean;
  recurrenceRule?: RecurrenceRule;
  queuedAt: string;
}

const PREFIX = 'paisaiq_offline_queue_v1:';

function storageKey(uid: string): string {
  return `${PREFIX}${uid}`;
}

export function generateClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function readOfflineQueue(uid: string | null | undefined): PendingOfflineTransaction[] {
  if (!uid || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOfflineQueue(uid: string, items: PendingOfflineTransaction[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(storageKey(uid));
    } else {
      window.localStorage.setItem(storageKey(uid), JSON.stringify(items));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function enqueueOfflineTransaction(
  uid: string,
  tx: Omit<PendingOfflineTransaction, 'clientRequestId' | 'queuedAt'> & {
    clientRequestId?: string;
  },
): PendingOfflineTransaction[] {
  const existing = readOfflineQueue(uid);
  const id = tx.clientRequestId || generateClientRequestId();
  if (existing.some((item) => item.clientRequestId === id)) {
    return existing;
  }
  const entry: PendingOfflineTransaction = {
    ...tx,
    clientRequestId: id,
    queuedAt: new Date().toISOString(),
  };
  const next = [entry, ...existing];
  writeOfflineQueue(uid, next);
  return next;
}

export function removeOfflineTransaction(uid: string, clientRequestId: string): PendingOfflineTransaction[] {
  const next = readOfflineQueue(uid).filter((item) => item.clientRequestId !== clientRequestId);
  writeOfflineQueue(uid, next);
  return next;
}

/**
 * Clears all private offline financial queue records on sign-out so shared devices never leak data.
 */
export function clearOfflineQueueForUser(uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (uid) {
      window.localStorage.removeItem(storageKey(uid));
      return;
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(PREFIX)) keysToRemove.push(k);
    }
    for (const k of keysToRemove) window.localStorage.removeItem(k);
  } catch {
    // ignore
  }
}

export async function flushOfflineQueue(
  uid: string,
  postTransaction: (payload: PendingOfflineTransaction) => Promise<{ ok: boolean; status: number }>,
): Promise<{ synced: number; remaining: PendingOfflineTransaction[] }> {
  const queue = readOfflineQueue(uid);
  if (queue.length === 0) return { synced: 0, remaining: [] };

  let synced = 0;
  const remaining: PendingOfflineTransaction[] = [];

  for (const item of queue) {
    try {
      const res = await postTransaction(item);
      // 200 (duplicate already stored), 201 (created), 409 (duplicate) all safely dequeue
      if (res.ok || res.status === 409) {
        synced++;
      } else if (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429) {
        // Hard validation error — retain? Drop only? Keep for user review if needed, here drop to avoid infinite loop.
        synced++;
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  writeOfflineQueue(uid, remaining);
  return { synced, remaining };
}
