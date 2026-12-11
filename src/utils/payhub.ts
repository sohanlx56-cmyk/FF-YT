export const PAYHUB_BASE_URL = 'https://bkashnagad.site';
export const PAYHUB_CREATE_ORDER_URL = `${PAYHUB_BASE_URL}/paytm/merchant/create-order.php`;
export const PAYHUB_CHECK_STATUS_URL = `${PAYHUB_BASE_URL}/paytm/merchant/check-order-status.php`;

export const DEFAULT_INR_TO_BDT_RATE = 1.4;
export const PAYHUB_MIN_INR = 1;
export const PAYHUB_MAX_INR = 100000;

export type PayhubTxnStatus = 'SUCCESS' | 'PENDING' | 'FAILED' | 'EXPIRED' | 'UNKNOWN';

export interface PayhubLedgerRecord {
  order_id: string;
  uid: string;
  customerEmail?: string;
  kind: 'deposit' | 'order';
  amountInr: number;
  amountInrFormatted: string;
  amountBdt: number;
  inrToBdtRate: number;
  depositId?: string;
  orderDocId?: string;
  orderNumber?: string;
  gameId?: string;
  gameName?: string;
  packageId?: string;
  packageName?: string;
  duration?: string;
  quantity?: number;
  txnStatus: PayhubTxnStatus;
  fulfilled: boolean;
  serverFulfilled: boolean;
  deliveredKeys?: string[];
  paymentUrl?: string;
  redirectUrl?: string;
  createdAt: string;
  updatedAt: string;
  fulfilledAt?: string;
}

const ORDER_ID_REGEX = /^[A-Za-z0-9_-]{4,64}$/;

export function isValidPayhubOrderId(orderId: unknown): orderId is string {
  return typeof orderId === 'string' && ORDER_ID_REGEX.test(orderId.trim());
}

export function generatePayhubOrderId(prefix = '2XE'): string {
  const cleanPrefix = (prefix || '2XE').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12) || '2XE';
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const candidate = `${cleanPrefix}_${ts}_${rand}`;
  return candidate.slice(0, 64);
}

export function parseAndFormatInrAmount(
  raw: string | number
): { ok: true; numeric: number; formatted: string } | { ok: false; error: string } {
  const str = typeof raw === 'number' ? String(raw) : String(raw ?? '').trim();
  if (!str || !/^\d+(\.\d{1,2})?$/.test(str)) {
    return {
      ok: false,
      error: 'Enter a valid INR amount with up to 2 decimals (e.g. 100 or 100.50).'
    };
  }

  const numeric = Math.round(Number(str) * 100) / 100;
  if (!Number.isFinite(numeric) || numeric < PAYHUB_MIN_INR || numeric > PAYHUB_MAX_INR) {
    return {
      ok: false,
      error: `INR amount must be between ₹${PAYHUB_MIN_INR} and ₹${PAYHUB_MAX_INR.toLocaleString()}.`
    };
  }

  const formatted = Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(2);
  return { ok: true, numeric, formatted };
}

export function convertInrToBdt(amountInr: number, rate = DEFAULT_INR_TO_BDT_RATE): number {
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_INR_TO_BDT_RATE;
  if (!Number.isFinite(amountInr) || amountInr <= 0) return 0;
  return Math.round(amountInr * safeRate * 100) / 100;
}

export function convertBdtToInr(
  amountBdt: number,
  rate = DEFAULT_INR_TO_BDT_RATE
): { numeric: number; formatted: string } {
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_INR_TO_BDT_RATE;
  if (!Number.isFinite(amountBdt) || amountBdt <= 0) {
    return { numeric: 1, formatted: '1' };
  }
  const numeric = Math.max(1, Math.round((amountBdt / safeRate) * 100) / 100);
  const formatted = Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(2);
  return { numeric, formatted };
}

export function buildSafeRedirectUrl(
  baseOrigin: string,
  orderId: string,
  customRedirectBase?: string
): string {
  if (!isValidPayhubOrderId(orderId)) {
    throw new Error('Invalid PayHub order_id for redirect_url.');
  }

  const originUrl = new URL(baseOrigin);
  const isLocal =
    originUrl.hostname === 'localhost' ||
    originUrl.hostname === '127.0.0.1' ||
    originUrl.hostname === '0.0.0.0';
  if (originUrl.protocol !== 'https:' && !(isLocal && originUrl.protocol === 'http:')) {
    throw new Error('Base origin must use HTTPS (except localhost development).');
  }

  let targetUrl: URL;
  if (customRedirectBase && customRedirectBase.trim()) {
    targetUrl = new URL(customRedirectBase.trim(), originUrl.origin);
    if (targetUrl.origin !== originUrl.origin) {
      throw new Error('redirect_url must belong to the registered website domain.');
    }
  } else {
    targetUrl = new URL('/', originUrl.origin);
  }

  targetUrl.searchParams.set('payhub_order_id', orderId.trim());
  return targetUrl.toString();
}

export function validatePayhubPaymentUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizePayhubTxnStatus(rawStatus: unknown): PayhubTxnStatus {
  const upper = String(rawStatus ?? '').trim().toUpperCase();
  if (upper === 'SUCCESS' || upper === 'COMPLETED' || upper === 'PAID') return 'SUCCESS';
  if (upper === 'PENDING' || upper === 'PROCESSING' || upper === 'INITIATED') return 'PENDING';
  if (upper === 'FAILED' || upper === 'FAILURE' || upper === 'CANCELLED' || upper === 'REJECTED') return 'FAILED';
  if (upper === 'EXPIRED' || upper === 'TIMEOUT') return 'EXPIRED';
  return 'UNKNOWN';
}

export function canCreateOrReopenPayhubOrder(
  existing: Pick<PayhubLedgerRecord, 'uid' | 'amountInrFormatted' | 'fulfilled' | 'txnStatus'> | undefined,
  callerUid: string,
  requestedAmountFormatted: string
): { allowed: true; mode: 'create' | 'reopen' } | { allowed: false; code: string; error: string } {
  if (!existing) {
    return { allowed: true, mode: 'create' };
  }
  if (existing.uid && existing.uid !== callerUid) {
    return {
      allowed: false,
      code: 'ORDER_OWNERSHIP_MISMATCH',
      error: 'This order_id belongs to a different account.'
    };
  }
  if (existing.fulfilled || existing.txnStatus === 'SUCCESS') {
    return {
      allowed: false,
      code: 'ALREADY_FULFILLED',
      error: 'This payment order has already been completed and fulfilled.'
    };
  }
  if (existing.amountInrFormatted !== requestedAmountFormatted) {
    return {
      allowed: false,
      code: 'AMOUNT_MISMATCH',
      error: `Cannot change INR amount on existing order_id (expected ₹${existing.amountInrFormatted}). Start a fresh payment or use the original amount.`
    };
  }
  return { allowed: true, mode: 'reopen' };
}
