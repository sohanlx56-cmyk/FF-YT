import {
  extractLicenseKeysFromResponse,
  extractValueByPath,
  isValidSupplierEnvVarName,
  redactSecretFromText,
  renderSupplierTemplate,
  validateSupplierUrl,
} from '../utils/supplierApiHelpers';
import {
  getFirestoreDocAdmin,
  hasServiceAccountConfigured,
  patchFirestoreDocAdmin,
  refundFailedSupplierOrderViaFirestoreAdmin,
} from './firebaseRestAdmin';
import type { SupplierApiAuthType, SupplierApiProvider } from '../types';
import { computeExpiresAtFromDuration } from '../utils/hwidHelper';

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 128 * 1024; // 128KB cap to prevent memory abuse

// In-flight guard so concurrent double-clicks never trigger duplicate external key purchases
const inFlightOrderBuys = new Set<string>();

export interface SupplierCallResult {
  ok: boolean;
  httpStatus?: number;
  latencyMs: number;
  keys: string[];
  balance?: string | number;
  preview?: string;
  error?: string;
  alreadyDelivered?: boolean;
  usedServerWrite?: boolean;
  refunded?: boolean;
  refundedAmount?: number;
  newWalletBalance?: number;
}

/**
 * Lists configured SUPPLIER_* environment variable names ONLY (never secret values!).
 */
export function listConfiguredSupplierEnvVars(): string[] {
  return Object.keys(process.env)
    .filter((name) => name.startsWith('SUPPLIER_') && Boolean((process.env[name] || '').trim()))
    .sort();
}

/**
 * Resolves the API key strictly on the server:
 * 1. Explicit testKey (only allowed on admin-authenticated /api/supplier/test)
 * 2. Named server environment variable (SUPPLIER_*)
 * 3. Admin-only Firestore doc field (provider.apiKey) when FIREBASE_SERVICE_ACCOUNT_JSON is configured
 */
function resolveProviderSecret(
  provider: Partial<SupplierApiProvider>,
  overrideApiKey?: string
): { key: string; source: 'override' | 'env' | 'firestore' | 'none' } {
  if (overrideApiKey && overrideApiKey.trim()) {
    return { key: overrideApiKey.trim(), source: 'override' };
  }

  const envName = (provider.apiKeyEnvVar || '').trim();
  if (envName && isValidSupplierEnvVarName(envName)) {
    const val = (process.env[envName] || '').trim();
    if (val) {
      return { key: val, source: 'env' };
    }
  }

  if (typeof provider.apiKey === 'string' && provider.apiKey.trim()) {
    return { key: provider.apiKey.trim(), source: 'firestore' };
  }

  return { key: '', source: 'none' };
}

function parseCustomHeaders(rawJson?: string): Record<string, string> {
  if (!rawJson || !rawJson.trim()) return {};
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const safe: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const lower = k.toLowerCase();
      // Block hop-by-hop / host spoofing headers
      if (lower === 'host' || lower === 'content-length' || lower === 'connection') continue;
      if (typeof v === 'string' && v.trim()) {
        safe[k] = v.trim();
      }
    }
    return safe;
  } catch {
    return {};
  }
}

async function readResponseTextCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) {
    const txt = await res.text();
    return txt.slice(0, MAX_RESPONSE_BYTES);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      chunks.push(value);
      if (total >= MAX_RESPONSE_BYTES) {
        reader.cancel().catch(() => {});
        break;
      }
    }
  }
  const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return merged.toString('utf8');
}

function safeJsonParse(raw: string): { ok: boolean; data: any } {
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, data: null };
  }
}

function applyAuthToRequest(
  targetUrl: URL,
  headers: Record<string, string>,
  authType: SupplierApiAuthType,
  authKeyName: string,
  secretKey: string
): void {
  if (!secretKey) return;
  const keyName = (authKeyName || '').trim();
  if (authType === 'bearer') {
    headers['Authorization'] = `Bearer ${secretKey}`;
  } else if (authType === 'header') {
    headers[keyName || 'X-API-Key'] = secretKey;
  } else if (authType === 'query') {
    targetUrl.searchParams.set(keyName || 'api_key', secretKey);
  }
  // 'body' auth is injected inside the JSON request body template
}

async function writeSupplierAuditLog(entry: {
  providerId: string;
  providerName: string;
  action: 'TEST' | 'BUY_KEY' | 'BALANCE';
  orderId?: string;
  orderDocId?: string;
  gameId?: string;
  packageId?: string;
  status: 'SUCCESS' | 'FAILED';
  httpStatus?: number;
  latencyMs?: number;
  keysCount?: number;
  errorMessage?: string;
}): Promise<void> {
  if (!hasServiceAccountConfigured()) return;
  const logId = `slog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await patchFirestoreDocAdmin(`supplierLogs/${logId}`, {
    id: logId,
    ...entry,
    createdAt: new Date().toISOString(),
  }).catch(() => {});
}

function buildFormUrlEncodedBody(
  rawTemplate: string,
  variables: Record<string, string | number | undefined>
): string {
  const params = new URLSearchParams();
  const trimmed = rawTemplate.trim();

  if (trimmed.startsWith('{')) {
    const rendered = renderSupplierTemplate(trimmed, variables);
    const parsed = safeJsonParse(rendered);
    if (parsed.ok && parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)) {
      for (const [k, v] of Object.entries(parsed.data as Record<string, unknown>)) {
        if (v !== undefined && v !== null && String(v) !== '') {
          params.set(k, String(v));
        }
      }
      return params.toString();
    }
  }

  for (const pair of trimmed.split('&')) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) continue;
    const rawKey = pair.slice(0, eqIdx).trim();
    const rawVal = pair.slice(eqIdx + 1).trim();
    if (!rawKey) continue;
    const resolvedVal = rawVal.replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, k: string) => {
      const value = variables[k];
      return value === undefined || value === null ? '' : String(value);
    });
    if (rawKey === 'api_key' && !resolvedVal) continue;
    params.set(rawKey, resolvedVal);
  }
  return params.toString();
}

async function safeOutboundFetch(
  urlStr: string,
  init: RequestInit
): Promise<{ res?: Response; text?: string; error?: string; httpStatus?: number; latencyMs: number }> {
  const start = Date.now();
  const check = validateSupplierUrl(urlStr);
  if (!check.valid || !check.normalizedUrl) {
    return { latencyMs: 0, error: check.error || 'Invalid supplier URL.' };
  }

  try {
    const res = await fetch(check.normalizedUrl, {
      ...init,
      redirect: 'manual', // Never silently follow redirects to internal/private hosts
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (res.status >= 300 && res.status < 400) {
      return {
        latencyMs: Date.now() - start,
        httpStatus: res.status,
        error: 'Supplier API returned a redirect. Please enter the final direct HTTPS API endpoint URL.',
      };
    }

    const text = await readResponseTextCapped(res);
    return { res, text, httpStatus: res.status, latencyMs: Date.now() - start };
  } catch (err: any) {
    const msg =
      err?.name === 'TimeoutError'
        ? 'Supplier API timed out after 15 seconds.'
        : err?.message || 'Unable to connect to supplier API server.';
    return { latencyMs: Date.now() - start, error: msg };
  }
}

export async function testSupplierConnection(params: {
  provider: Partial<SupplierApiProvider>;
  overrideApiKey?: string;
  checkBalance?: boolean;
}): Promise<SupplierCallResult> {
  const { provider, overrideApiKey, checkBalance } = params;
  const rawEndpoint = checkBalance && provider.balanceEndpoint
    ? provider.balanceEndpoint
    : (provider.balanceEndpoint || provider.orderEndpoint || provider.baseUrl || '');

  const urlCheck = validateSupplierUrl(rawEndpoint);
  if (!urlCheck.valid || !urlCheck.normalizedUrl) {
    return {
      ok: false,
      latencyMs: 0,
      keys: [],
      error: urlCheck.error || 'Invalid Supplier API endpoint URL.',
    };
  }

  const secret = resolveProviderSecret(provider, overrideApiKey);
  if (!secret.key) {
    return {
      ok: false,
      latencyMs: 0,
      keys: [],
      error: provider.apiKeyEnvVar
        ? `Server secret "${provider.apiKeyEnvVar}" is not set yet. Add it to your server Secrets/Env or paste the API Key.`
        : 'API Key is missing. Enter an API Key or select a configured SUPPLIER_* server secret.',
    };
  }

  const targetUrl = new URL(urlCheck.normalizedUrl);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...parseCustomHeaders(provider.customHeadersJson),
  };

  const authType: SupplierApiAuthType = provider.authType || 'bearer';
  const authKeyName = provider.authKeyName || (authType === 'bearer' ? 'Authorization' : authType === 'header' ? 'X-API-Key' : 'api_key');
  applyAuthToRequest(targetUrl, headers, authType, authKeyName, secret.key);

  const method = checkBalance && provider.balanceEndpoint ? 'GET' : (provider.httpMethod || 'POST');
  let body: string | undefined;

  if (method === 'POST' && !checkBalance) {
    const vars = {
      api_key: authType === 'body' ? secret.key : '',
      product_code: 'TEST_PING',
      duration: '1h',
      quantity: 1,
      order_id: 'TEST-CONNECTION',
      customer_email: 'admin-test@ffytshop.local',
    };
    if (provider.contentType === 'form') {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      const rawFormTemplate =
        provider.requestBodyTemplate?.trim() || 'product_id={product_code}&quantity={quantity}';
      body = buildFormUrlEncodedBody(rawFormTemplate, vars);
    } else {
      headers['Content-Type'] = 'application/json';
      const rawTemplate =
        provider.requestBodyTemplate?.trim() ||
        '{"api_key":"{api_key}","product":"{product_code}","duration":"{duration}","quantity":{quantity},"order_id":"{order_id}"}';
      body = renderSupplierTemplate(rawTemplate, vars);
    }
  }

  const outcome = await safeOutboundFetch(targetUrl.toString(), { method, headers, body });
  if (outcome.error || !outcome.res) {
    const safeErr = redactSecretFromText(outcome.error || 'Connection failed.', secret.key);
    await writeSupplierAuditLog({
      providerId: provider.id || 'unsaved',
      providerName: provider.name || 'Unnamed Supplier',
      action: checkBalance ? 'BALANCE' : 'TEST',
      status: 'FAILED',
      httpStatus: outcome.httpStatus,
      latencyMs: outcome.latencyMs,
      errorMessage: safeErr,
    });
    return {
      ok: false,
      httpStatus: outcome.httpStatus,
      latencyMs: outcome.latencyMs,
      keys: [],
      error: safeErr,
    };
  }

  const rawText = outcome.text || '';
  const safeText = redactSecretFromText(rawText, secret.key);
  const parsed = safeJsonParse(rawText);
  const balanceVal =
    parsed.ok && provider.balancePath
      ? extractValueByPath(parsed.data, provider.balancePath)
      : parsed.ok
      ? extractValueByPath(parsed.data, 'balance') ?? extractValueByPath(parsed.data, 'data.balance')
      : undefined;

  const isSuccess = outcome.res.ok;
  await writeSupplierAuditLog({
    providerId: provider.id || 'unsaved',
    providerName: provider.name || 'Unnamed Supplier',
    action: checkBalance ? 'BALANCE' : 'TEST',
    status: isSuccess ? 'SUCCESS' : 'FAILED',
    httpStatus: outcome.httpStatus,
    latencyMs: outcome.latencyMs,
    errorMessage: isSuccess ? undefined : safeText.slice(0, 240),
  });

  return {
    ok: isSuccess,
    httpStatus: outcome.httpStatus,
    latencyMs: outcome.latencyMs,
    keys: [],
    balance: typeof balanceVal === 'string' || typeof balanceVal === 'number' ? balanceVal : undefined,
    preview: safeText.slice(0, 420),
    error: isSuccess ? undefined : `Supplier responded with HTTP ${outcome.httpStatus}.`,
  };
}

export async function buyKeyFromSupplier(params: {
  orderDocId: string;
  orderId: string;
  userId: string;
  customerEmail?: string;
  gameId: string;
  gameName?: string;
  packageId: string;
  packageName?: string;
  duration?: string;
  quantity: number;
  supplierApiId: string;
  supplierProductCode?: string;
  supplierDurationCode?: string;
  isAdminCaller: boolean;
  adminProviderOverride?: Partial<SupplierApiProvider>;
}): Promise<SupplierCallResult> {
  const qty = Math.max(1, Math.min(20, Math.floor(params.quantity || 1)));
  if (inFlightOrderBuys.has(params.orderDocId)) {
    return {
      ok: false,
      latencyMs: 0,
      keys: [],
      error: 'A key request for this order is already in progress. Please wait a moment.',
    };
  }

  inFlightOrderBuys.add(params.orderDocId);
  try {
    const serverAdminReady = hasServiceAccountConfigured();
    let provider: Partial<SupplierApiProvider> | null = null;
    let verifiedOrderData: Record<string, any> | null = null;
    let productData: Record<string, any> | null = null;

    if (serverAdminReady) {
      const [ordDoc, provDoc, prodDoc] = await Promise.all([
        getFirestoreDocAdmin(`orders/${params.orderDocId}`),
        getFirestoreDocAdmin(`supplierApis/${params.supplierApiId}`),
        getFirestoreDocAdmin(`products/${params.gameId}`),
      ]);

      if (!ordDoc?.exists) {
        return { ok: false, latencyMs: 0, keys: [], error: 'Order record not found on server.' };
      }
      verifiedOrderData = ordDoc.data;

      // Verify ownership unless caller is Admin
      if (!params.isAdminCaller && verifiedOrderData.userId !== params.userId) {
        return { ok: false, latencyMs: 0, keys: [], error: 'Forbidden: Order belongs to another user.' };
      }

      // Require PAID wallet order OR Admin override
      if (
        !params.isAdminCaller &&
        !(verifiedOrderData.paymentStatus === 'PAID' || verifiedOrderData.paymentStatus === 'APPROVED')
      ) {
        return { ok: false, latencyMs: 0, keys: [], error: 'Order payment is not verified yet.' };
      }

      // Prevent duplicate key purchases for already fulfilled orders
      const existingCode = String(verifiedOrderData.digitalCode || '').trim();
      if (existingCode) {
        return {
          ok: true,
          latencyMs: 0,
          keys: existingCode.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
          alreadyDelivered: true,
          usedServerWrite: true,
        };
      }

      if (provDoc?.exists) {
        provider = provDoc.data as SupplierApiProvider;
      }
      if (prodDoc?.exists) {
        productData = prodDoc.data;
      }
    } else if (params.isAdminCaller && params.adminProviderOverride) {
      // Allows Admin to test/trigger fulfillment using env-var-backed provider even without FIREBASE_SERVICE_ACCOUNT_JSON
      provider = params.adminProviderOverride;
    }

    if (!provider) {
      return {
        ok: false,
        latencyMs: 0,
        keys: [],
        error: serverAdminReady
          ? `Supplier API provider "${params.supplierApiId}" not found. Check Admin > API Auto-Buy.`
          : 'Server Firestore Admin credentials (FIREBASE_SERVICE_ACCOUNT_JSON) are not configured yet. Automatic buyer API fulfillment requires FIREBASE_SERVICE_ACCOUNT_JSON to securely read your hidden supplier API key.',
      };
    }

    if (provider.enabled === false) {
      return {
        ok: false,
        latencyMs: 0,
        keys: [],
        error: `Supplier API "${provider.name || params.supplierApiId}" is currently disabled.`,
      };
    }

    const endpoint = provider.orderEndpoint || provider.baseUrl || '';
    const urlCheck = validateSupplierUrl(endpoint);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      return { ok: false, latencyMs: 0, keys: [], error: urlCheck.error || 'Invalid supplier order endpoint.' };
    }

    const secret = resolveProviderSecret(provider);
    if (!secret.key) {
      return {
        ok: false,
        latencyMs: 0,
        keys: [],
        error: `No API Key configured for supplier "${provider.name || params.supplierApiId}".`,
      };
    }

    const pkgData = Array.isArray(productData?.packages)
      ? productData.packages.find((p: any) => p.id === params.packageId)
      : undefined;

    const productCode =
      params.supplierProductCode ||
      pkgData?.supplierProductCode ||
      verifiedOrderData?.supplierProductCode ||
      params.gameId;
    const durationCode =
      params.supplierDurationCode ||
      pkgData?.supplierDurationCode ||
      verifiedOrderData?.supplierDurationCode ||
      params.duration ||
      params.packageName ||
      '';

    const targetUrl = new URL(urlCheck.normalizedUrl);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...parseCustomHeaders(provider.customHeadersJson),
    };
    const authType: SupplierApiAuthType = provider.authType || 'bearer';
    const authKeyName =
      provider.authKeyName ||
      (authType === 'bearer' ? 'Authorization' : authType === 'header' ? 'X-API-Key' : 'api_key');

    applyAuthToRequest(targetUrl, headers, authType, authKeyName, secret.key);

    const templateVars = {
      api_key: authType === 'body' ? secret.key : '',
      product_code: productCode,
      duration: durationCode,
      quantity: qty,
      order_id: params.orderId || params.orderDocId,
      customer_email: params.customerEmail || verifiedOrderData?.customerEmail || '',
    };

    const method = provider.httpMethod || 'POST';
    let body: string | undefined;

    if (method === 'GET') {
      targetUrl.searchParams.set('product', String(templateVars.product_code));
      targetUrl.searchParams.set('duration', String(templateVars.duration));
      targetUrl.searchParams.set('quantity', String(qty));
      targetUrl.searchParams.set('order_id', String(templateVars.order_id));
    } else if (provider.contentType === 'form') {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      const rawFormTemplate =
        provider.requestBodyTemplate?.trim() || 'product_id={product_code}&quantity={quantity}';
      body = buildFormUrlEncodedBody(rawFormTemplate, templateVars);
    } else {
      headers['Content-Type'] = 'application/json';
      const rawTemplate =
        provider.requestBodyTemplate?.trim() ||
        '{"api_key":"{api_key}","product":"{product_code}","duration":"{duration}","quantity":{quantity},"order_id":"{order_id}"}';
      body = renderSupplierTemplate(rawTemplate, templateVars);
    }

    const outcome = await safeOutboundFetch(targetUrl.toString(), { method, headers, body });
    if (outcome.error || !outcome.res) {
      const safeErr = redactSecretFromText(outcome.error || 'Supplier request failed.', secret.key);
      await writeSupplierAuditLog({
        providerId: params.supplierApiId,
        providerName: provider.name || params.supplierApiId,
        action: 'BUY_KEY',
        orderId: params.orderId,
        orderDocId: params.orderDocId,
        gameId: params.gameId,
        packageId: params.packageId,
        status: 'FAILED',
        httpStatus: outcome.httpStatus,
        latencyMs: outcome.latencyMs,
        errorMessage: safeErr,
      });
      let refundInfo: { refunded: boolean; refundedAmount?: number; newBalance?: number } = { refunded: false };
      if (serverAdminReady) {
        refundInfo = await refundFailedSupplierOrderViaFirestoreAdmin({
          orderDocId: params.orderDocId,
          userId: verifiedOrderData?.userId || params.userId,
          reason: safeErr,
        }).catch(() => ({ refunded: false }));
        if (!refundInfo.refunded) {
          await patchFirestoreDocAdmin(`orders/${params.orderDocId}`, {
            supplierStatus: 'FAILED',
            supplierError: safeErr.slice(0, 240),
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        }
      }
      return {
        ok: false,
        httpStatus: outcome.httpStatus,
        latencyMs: outcome.latencyMs,
        keys: [],
        refunded: refundInfo.refunded,
        refundedAmount: refundInfo.refundedAmount,
        newWalletBalance: refundInfo.newBalance,
        error: refundInfo.refunded
          ? `${safeErr} — Your wallet balance (৳${refundInfo.refundedAmount ?? 0}) was automatically refunded.`
          : safeErr,
      };
    }

    const rawText = outcome.text || '';
    const safeText = redactSecretFromText(rawText, secret.key);
    const parsed = safeJsonParse(rawText);

    if (!outcome.res.ok) {
      const errMsg = `Supplier API HTTP ${outcome.httpStatus}: ${safeText.slice(0, 180)}`;
      await writeSupplierAuditLog({
        providerId: params.supplierApiId,
        providerName: provider.name || params.supplierApiId,
        action: 'BUY_KEY',
        orderId: params.orderId,
        orderDocId: params.orderDocId,
        gameId: params.gameId,
        packageId: params.packageId,
        status: 'FAILED',
        httpStatus: outcome.httpStatus,
        latencyMs: outcome.latencyMs,
        errorMessage: errMsg,
      });
      let refundInfo: { refunded: boolean; refundedAmount?: number; newBalance?: number } = { refunded: false };
      if (serverAdminReady) {
        refundInfo = await refundFailedSupplierOrderViaFirestoreAdmin({
          orderDocId: params.orderDocId,
          userId: verifiedOrderData?.userId || params.userId,
          reason: errMsg,
        }).catch(() => ({ refunded: false }));
        if (!refundInfo.refunded) {
          await patchFirestoreDocAdmin(`orders/${params.orderDocId}`, {
            supplierStatus: 'FAILED',
            supplierError: errMsg.slice(0, 240),
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        }
      }
      return {
        ok: false,
        httpStatus: outcome.httpStatus,
        latencyMs: outcome.latencyMs,
        keys: [],
        refunded: refundInfo.refunded,
        refundedAmount: refundInfo.refundedAmount,
        newWalletBalance: refundInfo.newBalance,
        error: refundInfo.refunded
          ? `${errMsg} — Your wallet balance (৳${refundInfo.refundedAmount ?? 0}) was automatically refunded.`
          : errMsg,
      };
    }

    const extractedKeys = parsed.ok
      ? extractLicenseKeysFromResponse(parsed.data, provider.responseKeyPath, qty)
      : [];

    if (extractedKeys.length === 0) {
      const noKeyMsg = `Supplier responded OK (${outcome.httpStatus}), but no license key matched path "${provider.responseKeyPath || 'key/data.key'}" (out of stock or key path mismatch).`;
      await writeSupplierAuditLog({
        providerId: params.supplierApiId,
        providerName: provider.name || params.supplierApiId,
        action: 'BUY_KEY',
        orderId: params.orderId,
        orderDocId: params.orderDocId,
        gameId: params.gameId,
        packageId: params.packageId,
        status: 'FAILED',
        httpStatus: outcome.httpStatus,
        latencyMs: outcome.latencyMs,
        errorMessage: noKeyMsg,
      });
      let refundInfo: { refunded: boolean; refundedAmount?: number; newBalance?: number } = { refunded: false };
      if (serverAdminReady) {
        refundInfo = await refundFailedSupplierOrderViaFirestoreAdmin({
          orderDocId: params.orderDocId,
          userId: verifiedOrderData?.userId || params.userId,
          reason: noKeyMsg,
        }).catch(() => ({ refunded: false }));
        if (!refundInfo.refunded) {
          await patchFirestoreDocAdmin(`orders/${params.orderDocId}`, {
            supplierStatus: 'FAILED',
            supplierError: noKeyMsg.slice(0, 240),
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        }
      }
      return {
        ok: false,
        httpStatus: outcome.httpStatus,
        latencyMs: outcome.latencyMs,
        keys: [],
        preview: safeText.slice(0, 320),
        refunded: refundInfo.refunded,
        refundedAmount: refundInfo.refundedAmount,
        newWalletBalance: refundInfo.newBalance,
        error: refundInfo.refunded
          ? `${noKeyMsg} — Your wallet balance (৳${refundInfo.refundedAmount ?? 0}) was automatically refunded.`
          : noKeyMsg,
      };
    }

    const nowIso = new Date().toISOString();
    const joinedCodes = extractedKeys.join('\n');
    const targetUid = verifiedOrderData?.userId || params.userId;

    if (serverAdminReady && targetUid) {
      const orderPatch = {
        digitalCode: joinedCodes,
        digitalCodes: extractedKeys,
        paymentStatus: 'PAID',
        deliveryStatus: 'DELIVERED',
        orderStatus: 'Completed',
        supplierStatus: 'SUCCESS',
        supplierError: '',
        updatedAt: nowIso,
        notes: `Fulfilled automatically via Supplier API (${provider.name || params.supplierApiId}).`,
      };
      const expiresAt = computeExpiresAtFromDuration(params.duration || pkgData?.duration || params.packageName);
      const downloadUrl = pkgData?.downloadUrl || productData?.downloadUrl || '';
      const setupGuide = pkgData?.setupGuide || productData?.setupGuide || '';

      await Promise.all([
        patchFirestoreDocAdmin(`orders/${params.orderDocId}`, orderPatch),
        patchFirestoreDocAdmin(`users/${targetUid}/orders/${params.orderDocId}`, orderPatch),
        ...extractedKeys.map((code, idx) => {
          const ukId = `key-${params.orderDocId}-${idx}`;
          return patchFirestoreDocAdmin(`users/${targetUid}/keys/${ukId}`, {
            id: ukId,
            userId: targetUid,
            gameId: params.gameId,
            packageId: params.packageId,
            orderRef: params.orderId || params.orderDocId,
            gameName: params.gameName || verifiedOrderData?.gameName || 'Panel License',
            packageName: params.packageName || verifiedOrderData?.packageName || 'Key',
            duration: params.duration || verifiedOrderData?.duration || '',
            price:
              qty > 1
                ? Math.round((Number(verifiedOrderData?.totalPrice) || 0) / qty)
                : Number(verifiedOrderData?.totalPrice) || 0,
            date: new Date().toLocaleString('en-GB'),
            code,
            status: 'COMPLETED',
            hwidStatus: 'UNBOUND',
            hwidLocked: false,
            expiresAt: expiresAt || '',
            downloadUrl,
            setupGuide,
            telegramGroupUrl: 'https://t.me/official_2xe',
          });
        }),
      ]);
    }

    await writeSupplierAuditLog({
      providerId: params.supplierApiId,
      providerName: provider.name || params.supplierApiId,
      action: 'BUY_KEY',
      orderId: params.orderId,
      orderDocId: params.orderDocId,
      gameId: params.gameId,
      packageId: params.packageId,
      status: 'SUCCESS',
      httpStatus: outcome.httpStatus,
      latencyMs: outcome.latencyMs,
      keysCount: extractedKeys.length,
    });

    return {
      ok: true,
      httpStatus: outcome.httpStatus,
      latencyMs: outcome.latencyMs,
      keys: extractedKeys,
      usedServerWrite: serverAdminReady,
    };
  } finally {
    inFlightOrderBuys.delete(params.orderDocId);
  }
}
