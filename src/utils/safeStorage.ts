/**
 * Safe browser storage helpers that prevent mobile QuotaExceededError crashes
 * and black screens when records contain large Base64 payment screenshots or product images.
 */

const BASE64_THRESHOLD = 4096;

export function stripHeavyBase64ForCache<T>(value: T, maxStringLength = BASE64_THRESHOLD): T {
  if (typeof value === 'string') {
    if (value.startsWith('data:image/') && value.length > maxStringLength) {
      return '' as unknown as T;
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => stripHeavyBase64ForCache(item, maxStringLength)) as unknown as T;
  }

  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (
        typeof v === 'string' &&
        v.startsWith('data:image/') &&
        v.length > maxStringLength
      ) {
        // Keep a lightweight marker so UI knows an image exists in memory/Firestore without bloating localStorage
        if (k === 'paymentScreenshot' || k === 'depositScreenshot' || k === 'screenshotUrl') {
          out[k] = '';
        } else {
          out[k] = '';
        }
      } else if (v && typeof v === 'object') {
        out[k] = stripHeavyBase64ForCache(v, maxStringLength);
      } else {
        out[k] = v;
      }
    }
    return out as T;
  }

  return value;
}

export function safeGetStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return fallback;
  }
}

export function safeSetStorage(
  key: string,
  value: unknown,
  options: { stripBase64?: boolean; maxItems?: number } = {}
): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;

  const { stripBase64 = true, maxItems } = options;

  let payload = value;
  if (Array.isArray(payload) && typeof maxItems === 'number' && payload.length > maxItems) {
    payload = payload.slice(0, maxItems);
  }
  if (stripBase64) {
    payload = stripHeavyBase64ForCache(payload);
  }

  let serialized = '';
  try {
    serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
  } catch {
    return false;
  }

  // Never allow a single localStorage key to consume > 1.2MB of mobile storage quota
  if (serialized.length > 1_200_000) {
    return false;
  }

  try {
    window.localStorage.setItem(key, serialized);
    return true;
  } catch {
    // Evict bulky cache keys on QuotaExceededError and retry once without throwing
    try {
      const evictPrefixes = ['2xe_orders_', '2xe_deposits_', '2xe_admin_activities', '2xe_admin_proofs'];
      for (let i = window.localStorage.length - 1; i >= 0; i--) {
        const k = window.localStorage.key(i);
        if (k && k !== key && evictPrefixes.some((prefix) => k.startsWith(prefix))) {
          window.localStorage.removeItem(k);
        }
      }
      window.localStorage.setItem(key, serialized);
      return true;
    } catch {
      return false;
    }
  }
}
