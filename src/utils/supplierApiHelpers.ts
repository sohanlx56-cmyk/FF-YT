/**
 * Pure helpers for Supplier / Reseller Panel API integrations.
 * Shared across server-side fulfillment, Admin UI validation, and unit tests.
 */

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  error?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  'ip6-localhost',
  'ip6-loopback',
]);

function isPrivateOrReservedIpv4(host: string): boolean {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const [a, b, c, d] = match.slice(1).map((n) => Number(n));
  if ([a, b, c, d].some((oct) => oct < 0 || oct > 255)) return true;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIpv6(host: string): boolean {
  const clean = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean.includes(':')) return false;
  if (clean === '::' || clean === '::1') return true;
  if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // Unique local fc00::/7
  if (clean.startsWith('fe8') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
    return true; // Link-local fe80::/10
  }
  if (clean.startsWith('::ffff:')) {
    const mappedV4 = clean.slice('::ffff:'.length);
    return isPrivateOrReservedIpv4(mappedV4);
  }
  return false;
}

/**
 * Validates an outbound supplier API endpoint URL.
 * Enforces HTTPS and rejects loopback, link-local, metadata, and private-network targets.
 */
export function validateSupplierUrl(rawUrl?: string): UrlValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Supplier API URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format. Example: https://panel-supplier.com/api/order' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only secure HTTPS supplier API URLs are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'URLs with embedded credentials are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase().trim();
  if (!host) {
    return { valid: false, error: 'Supplier API hostname is missing.' };
  }

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return { valid: false, error: 'Local, internal, or metadata hostnames are blocked for security.' };
  }

  if (isPrivateOrReservedIpv4(host) || isPrivateOrReservedIpv6(host)) {
    return { valid: false, error: 'Private or reserved IP addresses are blocked for security.' };
  }

  if (!host.includes('.')) {
    return { valid: false, error: 'Please use a valid public domain name (e.g. https://api.supplier.com).' };
  }

  return { valid: true, normalizedUrl: parsed.toString(), hostname: host };
}

/**
 * Masks an API key for safe display in Admin UI and logs.
 */
export function maskApiKey(rawKey?: string): string {
  const trimmed = (rawKey || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 6) return '••••••';
  if (trimmed.length <= 10) return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

/**
 * Safely reads a nested property using dot/array-index notation (e.g. "data.keys.0" or "result.key").
 * Blocks prototype-pollution segment names.
 */
export function extractValueByPath(payload: unknown, path?: string): unknown {
  if (payload === null || payload === undefined) return undefined;
  const cleanPath = (path || '').trim();
  if (!cleanPath) return payload;

  const segments = cleanPath
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .map((s) => s.trim())
    .filter(Boolean);

  let current: any = payload;
  for (const seg of segments) {
    if (seg === '__proto__' || seg === 'constructor' || seg === 'prototype') {
      return undefined;
    }
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    if (!(seg in current)) {
      return undefined;
    }
    current = current[seg];
  }
  return current;
}

const COMMON_KEY_PATHS = [
  'key',
  'license',
  'license_key',
  'licenseKey',
  'code',
  'keys',
  'data.key',
  'data.license',
  'data.license_key',
  'data.code',
  'data.keys',
  'result.key',
  'result.keys',
  'order.key',
  'order.keys',
];

function normalizeKeyList(raw: unknown): string[] {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    // Split multi-line keys if API returns newline-separated keys
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 3);
    return lines;
  }
  if (Array.isArray(raw)) {
    const out: string[] = [];
    for (const item of raw) {
      if (typeof item === 'string' && item.trim().length >= 3) {
        out.push(item.trim());
      } else if (item && typeof item === 'object') {
        const inner = (item as any).key || (item as any).code || (item as any).license_key || (item as any).license;
        if (typeof inner === 'string' && inner.trim().length >= 3) {
          out.push(inner.trim());
        }
      }
    }
    return out;
  }
  return [];
}

/**
 * Extracts one or more license keys from a supplier API JSON response.
 * Checks the configured responseKeyPath first, then common reseller response fields.
 */
export function extractLicenseKeysFromResponse(
  data: unknown,
  responseKeyPath?: string,
  maxKeys = 20
): string[] {
  const candidates: string[] = [];

  if (responseKeyPath && responseKeyPath.trim()) {
    const extracted = extractValueByPath(data, responseKeyPath);
    const list = normalizeKeyList(extracted);
    if (list.length > 0) {
      candidates.push(...list);
    }
  }

  if (candidates.length === 0) {
    for (const fallbackPath of COMMON_KEY_PATHS) {
      const extracted = extractValueByPath(data, fallbackPath);
      const list = normalizeKeyList(extracted);
      if (list.length > 0) {
        candidates.push(...list);
        break;
      }
    }
  }

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const key of candidates) {
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(key);
    }
    if (unique.length >= Math.max(1, maxKeys)) break;
  }
  return unique;
}

/**
 * Substitutes placeholders like {api_key}, {product_code}, {duration}, {quantity}, {order_id}, {customer_email}
 * inside a JSON request template while safely escaping string values for JSON syntax.
 */
export function renderSupplierTemplate(
  template: string,
  variables: Record<string, string | number | undefined>
): string {
  const safeEscaped = (val: string | number | undefined): string => {
    const str = val === undefined || val === null ? '' : String(val);
    // JSON.stringify escapes quotes, backslashes, newlines, control chars; slice off outer quotes
    return JSON.stringify(str).slice(1, -1);
  };

  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(variables, key)) {
      const value = variables[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        return String(value);
      }
      return safeEscaped(value);
    }
    return '';
  });
}

/**
 * Validates that an env variable name strictly follows SUPPLIER_* uppercase naming.
 */
export function isValidSupplierEnvVarName(name?: string): boolean {
  const clean = (name || '').trim();
  if (!clean) return false;
  return /^[A-Z][A-Z0-9_]{2,60}$/.test(clean) && clean.startsWith('SUPPLIER_');
}

/**
 * Redacts any occurrence of a secret key string inside logs or error messages.
 */
export function redactSecretFromText(text: string, secret?: string): string {
  if (!text) return '';
  if (!secret || secret.trim().length < 4) return text;
  const escaped = secret.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(escaped, 'g'), '[REDACTED]');
}
