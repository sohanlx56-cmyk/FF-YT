import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { calculateDepositCredit, isDepositAlreadyCredited, resolveWalletBalance } from '../utils/syncHelpers';
import { computeExpiresAtFromDuration } from '../utils/hwidHelper';
import { normalizeDurationStr } from '../utils/pricingAndStock';

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  isAdmin: boolean;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

interface AppletFirebaseConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadAppletFirebaseConfig(): AppletFirebaseConfigFile {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw) as AppletFirebaseConfigFile;
  } catch {
    return {};
  }
}

const appletCfg = loadAppletFirebaseConfig();
let certCache: CertCache | null = null;
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const FF_YT_PROJECT_ID = 'ff-yt-d61b7';
const FF_YT_DEFAULT_DB_ID = '(default)';

const envProjectId = (process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
const hasMatchingEnv = envProjectId === FF_YT_PROJECT_ID;
const hasOldProjectEnv = Boolean(envProjectId && envProjectId !== FF_YT_PROJECT_ID);

function normalizeFirestoreDatabaseId(raw: string | undefined, fallback: string): string {
  const val = (raw || '').trim();
  if (!val) return fallback;
  if (
    /^https?:\/\//i.test(val) ||
    val.includes('/') ||
    val.includes('firebaseio.com') ||
    val.includes('firebasedatabase.app')
  ) {
    return fallback;
  }
  return val;
}

const DEFAULT_PROJECT_ID = FF_YT_PROJECT_ID;
const DEFAULT_DATABASE_ID = normalizeFirestoreDatabaseId(
  process.env.VITE_FIREBASE_DATABASE_ID || process.env.FIRESTORE_DATABASE_ID,
  FF_YT_DEFAULT_DB_ID
);
const ADMIN_EMAIL = 'sohan647644@gmail.com';

export function getActiveFirebaseServerInfo() {
  return {
    projectId: DEFAULT_PROJECT_ID,
    usingCustomFirebaseEnv: hasMatchingEnv,
    firebaseEnvPartialMismatch: hasOldProjectEnv,
  };
}

function base64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

function bufferToBase64Url(buf: Buffer | string): string {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase auth certificates (${res.status}).`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  certCache = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSec) * 1000
  };
  return certs;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId = DEFAULT_PROJECT_ID
): Promise<VerifiedFirebaseUser> {
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerSeg).toString('utf8'));
  const payload = JSON.parse(base64UrlToBuffer(payloadSeg).toString('utf8'));

  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new Error('Unsupported Firebase token algorithm or missing key ID.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase session expired. Please sign in again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid Firebase token issued-at timestamp.');
  }
  if (payload.aud !== expectedProjectId) {
    throw new Error(
      `Firebase token project audience mismatch (got "${String(payload.aud)}", expected "${expectedProjectId}"). Please sign out and sign in again.`
    );
  }
  if (payload.iss !== `https://securetoken.google.com/${expectedProjectId}`) {
    throw new Error(
      `Firebase token issuer mismatch (expected "${expectedProjectId}"). Please sign out and sign in again.`
    );
  }
  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Firebase token subject (uid) missing.');
  }

  const certs = await getGooglePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    certCache = null;
    const freshCerts = await getGooglePublicCerts();
    certPem = freshCerts[header.kid];
  }
  if (!certPem) {
    throw new Error('Firebase token signing certificate not found.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerSeg}.${payloadSeg}`);
  verifier.end();

  const signatureValid = verifier.verify(certPem, base64UrlToBuffer(sigSeg));
  if (!signatureValid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const email = typeof payload.email === 'string' ? payload.email : undefined;
  return {
    uid: payload.sub,
    email,
    emailVerified: Boolean(payload.email_verified),
    isAdmin: Boolean(email && email.toLowerCase() === ADMIN_EMAIL)
  };
}

interface ServiceAccountCreds {
  project_id: string;
  client_email: string;
  private_key: string;
}

export function parseFirebaseServiceAccountJson(rawInput: string | undefined): ServiceAccountCreds | null {
  if (!rawInput || typeof rawInput !== 'string') return null;

  let cleaned = rawInput.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return null;

  // Strip matching outer quotes often added when pasting from mobile or dotenv exports
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  const normalizeCreds = (obj: unknown): ServiceAccountCreds | null => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    const rec = obj as Partial<ServiceAccountCreds>;
    const projectId = typeof rec.project_id === 'string' ? rec.project_id.trim() : '';
    const clientEmail = typeof rec.client_email === 'string' ? rec.client_email.trim() : '';
    let privateKey = typeof rec.private_key === 'string' ? rec.private_key : '';
    if (!projectId || !clientEmail || !privateKey) return null;

    // Normalize double-escaped \\n, escaped \n, and CRLF line endings into real PEM newlines
    privateKey = privateKey
      .replace(/\\\\n/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .trim();

    if (!privateKey.includes('BEGIN') || !privateKey.includes('PRIVATE KEY')) {
      return null;
    }

    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey
    };
  };

  const tryParseJson = (text: string): ServiceAccountCreds | null => {
    if (!text) return null;
    try {
      const first = JSON.parse(text);
      if (typeof first === 'string') {
        return normalizeCreds(JSON.parse(first));
      }
      return normalizeCreds(first);
    } catch {
      return null;
    }
  };

  // 1. Direct JSON parse (handles standard single-line and multi-line valid JSON)
  const direct = tryParseJson(cleaned);
  if (direct) return direct;

  // 2. Unescape escaped quotes (e.g. {\"type\":\"service_account\",...})
  if (cleaned.includes('\\"')) {
    const unescaped = cleaned.replace(/\\"/g, '"');
    const fromUnescaped = tryParseJson(unescaped);
    if (fromUnescaped) return fromUnescaped;
  }

  // 3. Escape raw control newlines pasted inside JSON strings (common on mobile)
  if (cleaned.includes('\n') || cleaned.includes('\r')) {
    const escapedNewlines = cleaned.replace(/\r\n/g, '\\n').replace(/\r/g, '\\n').replace(/\n/g, '\\n');
    const fromEscapedNl = tryParseJson(escapedNewlines);
    if (fromEscapedNl) return fromEscapedNl;
  }

  // 4. Base64-encoded service account JSON
  if (!cleaned.startsWith('{')) {
    try {
      const b64Decoded = Buffer.from(cleaned, 'base64').toString('utf8').replace(/^\uFEFF/, '').trim();
      if (b64Decoded.startsWith('{')) {
        const fromB64 = tryParseJson(b64Decoded);
        if (fromB64) return fromB64;
      }
    } catch {
      // ignore invalid base64
    }
  }

  return null;
}

function parseServiceAccount(): ServiceAccountCreds | null {
  return parseFirebaseServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
}

export function hasServiceAccountConfigured(): boolean {
  return parseServiceAccount() !== null;
}

let oauthTokenCache: { token: string; expiresAt: number } | null = null;

async function getAdminAccessToken(creds: ServiceAccountCreds): Promise<string> {
  const now = Date.now();
  if (oauthTokenCache && oauthTokenCache.expiresAt > now + 30_000) {
    return oauthTokenCache.token;
  }

  const iat = Math.floor(now / 1000);
  const exp = iat + 3600;
  const header = bufferToBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = bufferToBase64Url(
    JSON.stringify({
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      exp,
      iat
    })
  );

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  signer.end();
  const signature = bufferToBase64Url(signer.sign(creds.private_key));
  const assertion = `${header}.${claim}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    }).toString()
  });

  if (!tokenRes.ok) {
    const text = await tokenRes.text().catch(() => '');
    throw new Error(`Google OAuth token error: ${tokenRes.status} ${text}`);
  }

  const tokenJson = (await tokenRes.json()) as { access_token: string; expires_in?: number };
  oauthTokenCache = {
    token: tokenJson.access_token,
    expiresAt: now + (tokenJson.expires_in || 3600) * 1000
  };
  return tokenJson.access_token;
}

function encodeFirestoreValue(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function encodeFirestoreFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreValue(v);
    }
  }
  return fields;
}

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map((v: any) => decodeFirestoreValue(v))
      : [];
  }
  if ('mapValue' in val) {
    return decodeFirestoreFields(val.mapValue?.fields || {});
  }
  return undefined;
}

function decodeFirestoreFields(fields: Record<string, any> = {}): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

async function firestoreGetDoc(
  creds: ServiceAccountCreds,
  accessToken: string,
  docPath: string
): Promise<{ exists: boolean; data: Record<string, any>; updateTime?: string; name: string }> {
  const fullName = `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/${docPath}`;
  const url = `https://firestore.googleapis.com/v1/${fullName}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (res.status === 404) {
    return { exists: false, data: {}, name: fullName };
  }
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw new Error(`Firestore read failed (${docPath}): ${res.status} ${errTxt}`);
  }
  const json = (await res.json()) as any;
  return {
    exists: true,
    data: decodeFirestoreFields(json.fields || {}),
    updateTime: json.updateTime,
    name: json.name || fullName
  };
}

async function firestoreRunQuery(
  creds: ServiceAccountCreds,
  accessToken: string,
  collectionId: string,
  filters: Array<{ field: string; value: any }>
): Promise<Array<{ id: string; name: string; data: Record<string, any>; updateTime?: string }>> {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents:runQuery`;
  const whereClause =
    filters.length === 1
      ? {
          fieldFilter: {
            field: { fieldPath: filters[0].field },
            op: 'EQUAL',
            value: encodeFirestoreValue(filters[0].value)
          }
        }
      : {
          compositeFilter: {
            op: 'AND',
            filters: filters.map((f) => ({
              fieldFilter: {
                field: { fieldPath: f.field },
                op: 'EQUAL',
                value: encodeFirestoreValue(f.value)
              }
            }))
          }
        };

  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: whereClause
      }
    })
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Firestore query failed (${collectionId}): ${res.status} ${text}`);
  }

  const rows = (await res.json()) as any[];
  const docs: Array<{ id: string; name: string; data: Record<string, any>; updateTime?: string }> = [];
  for (const row of rows) {
    if (row.document?.name) {
      const id = String(row.document.name).split('/').pop() || '';
      docs.push({
        id,
        name: row.document.name,
        data: decodeFirestoreFields(row.document.fields || {}),
        updateTime: row.document.updateTime
      });
    }
  }
  return docs;
}

async function firestoreCommitWrites(
  creds: ServiceAccountCreds,
  accessToken: string,
  writes: any[]
): Promise<void> {
  const url = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents:commit`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ writes })
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Firestore commit failed: ${res.status} ${text}`);
  }
}

export async function fulfillDepositViaFirestoreAdmin(params: {
  uid: string;
  depositId?: string;
  amountInr: number;
  amountBdt: number;
  payhubOrderId: string;
  provider?: 'payhub' | 'bongopay';
  currency?: 'INR' | 'BDT';
}): Promise<{ fulfilled: boolean; alreadyCredited?: boolean; newBalance?: number; creditedAmount?: number }> {
  const creds = parseServiceAccount();
  if (!creds || !params.depositId) {
    return { fulfilled: false };
  }

  const provider = params.provider || 'payhub';
  const currency = params.currency || (provider === 'bongopay' ? 'BDT' : 'INR');
  const verifiedBy = provider === 'bongopay' ? 'BONGOPAY_AUTO_VERIFIED' : 'PAYHUB_AUTO_VERIFIED';

  const accessToken = await getAdminAccessToken(creds);
  const now = new Date().toISOString();

  const emptyDoc: { exists: boolean; data: Record<string, any>; name: string; updateTime?: string } = {
    exists: false,
    data: {},
    name: ''
  };
  const [depDoc, userDoc, settingsDoc] = await Promise.all([
    firestoreGetDoc(creds, accessToken, `deposits/${params.depositId}`),
    firestoreGetDoc(creds, accessToken, `users/${params.uid}`),
    firestoreGetDoc(creds, accessToken, `site_settings/global`).catch(() => emptyDoc)
  ]);

  if (depDoc.exists && isDepositAlreadyCredited(depDoc.data)) {
    return {
      fulfilled: true,
      alreadyCredited: true,
      newBalance: userDoc.exists ? resolveWalletBalance(userDoc.data) : undefined,
      creditedAmount: Number(depDoc.data.creditedAmount || params.amountBdt)
    };
  }

  const bonusCfg = settingsDoc.exists ? settingsDoc.data.depositBonus : undefined;
  const baseBdt = Number.isFinite(params.amountBdt) && params.amountBdt > 0 ? params.amountBdt : params.amountInr;
  const { bonusAmount, totalCredit } = calculateDepositCredit(baseBdt, bonusCfg);
  const currentBal = userDoc.exists ? resolveWalletBalance(userDoc.data) : 0;
  const nextBal = Math.round((currentBal + totalCredit) * 100) / 100;

  const depFields: Record<string, any> = {
    id: params.depositId,
    depositRef: depDoc.data?.depositRef || `#DEP-${params.payhubOrderId.slice(-6)}`,
    userId: params.uid,
    amount: baseBdt,
    currency,
    paymentMethod: provider,
    method: provider,
    transactionReference: params.payhubOrderId,
    status: 'COMPLETED',
    approved: true,
    credited: true,
    bonusAmount,
    creditedAmount: totalCredit,
    verifiedAt: now,
    verifiedBy,
    updatedAt: now,
    createdAt: depDoc.data?.createdAt || now
  };
  if (provider === 'payhub') {
    depFields.amountInr = params.amountInr;
    depFields.payhubOrderId = params.payhubOrderId;
    depFields.payhubTxnStatus = 'SUCCESS';
  } else {
    depFields.bongopayOrderId = params.payhubOrderId;
    depFields.bongopayStatus = 'COMPLETED';
  }

  const userPatchFields = {
    balance: nextBal,
    walletBalance: nextBal,
    updatedAt: now
  };

  const writes: any[] = [
    {
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/users/${params.uid}`,
        fields: encodeFirestoreFields(userPatchFields)
      },
      updateMask: { fieldPaths: Object.keys(userPatchFields) },
      currentDocument: userDoc.updateTime ? { updateTime: userDoc.updateTime } : { exists: false }
    },
    {
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/deposits/${params.depositId}`,
        fields: encodeFirestoreFields(depFields)
      },
      updateMask: { fieldPaths: Object.keys(depFields) },
      currentDocument: depDoc.updateTime ? { updateTime: depDoc.updateTime } : { exists: false }
    },
    {
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/users/${params.uid}/deposits/${params.depositId}`,
        fields: encodeFirestoreFields(depFields)
      },
      updateMask: { fieldPaths: Object.keys(depFields) }
    }
  ];

  await firestoreCommitWrites(creds, accessToken, writes);
  return { fulfilled: true, newBalance: nextBal, creditedAmount: totalCredit };
}

export async function fulfillOrderViaFirestoreAdmin(params: {
  uid: string;
  orderDocId?: string;
  gameId?: string;
  packageId?: string;
  duration?: string;
  quantity?: number;
  amountInr: number;
  amountBdt: number;
  payhubOrderId: string;
  provider?: 'payhub' | 'bongopay';
  currency?: 'INR' | 'BDT';
}): Promise<{ fulfilled: boolean; alreadyFulfilled?: boolean; deliveredKeys?: string[] }> {
  const creds = parseServiceAccount();
  if (!creds || !params.orderDocId) {
    return { fulfilled: false };
  }

  const provider = params.provider || 'payhub';
  const currency = params.currency || (provider === 'bongopay' ? 'BDT' : 'INR');
  const approvedBy = provider === 'bongopay' ? 'BONGOPAY_AUTO_VERIFIED' : 'PAYHUB_AUTO_VERIFIED';
  const gatewayLabel = provider === 'bongopay' ? 'BongoPay' : 'UPI / Paytm (PayHub)';

  const accessToken = await getAdminAccessToken(creds);
  const now = new Date().toISOString();

  const orderDoc = await firestoreGetDoc(creds, accessToken, `orders/${params.orderDocId}`);
  if (!orderDoc.exists) {
    return { fulfilled: false };
  }

  if (orderDoc.data.paymentStatus === 'PAID' && orderDoc.data.deliveryStatus === 'DELIVERED') {
    const existingKeys = Array.isArray(orderDoc.data.digitalCodes)
      ? orderDoc.data.digitalCodes
      : orderDoc.data.digitalCode
      ? [String(orderDoc.data.digitalCode)]
      : [];
    return { fulfilled: true, alreadyFulfilled: true, deliveredKeys: existingKeys };
  }

  const gameId = params.gameId || orderDoc.data.gameId;
  const packageId = params.packageId || orderDoc.data.packageId;
  const duration = params.duration || orderDoc.data.duration || orderDoc.data.packageName;
  const qty = Math.max(1, Number(params.quantity || orderDoc.data.quantity || 1));

  const emptyProdDoc: { exists: boolean; data: Record<string, any>; name: string; updateTime?: string } = {
    exists: false,
    data: {},
    name: ''
  };
  const prodDoc = gameId
    ? await firestoreGetDoc(creds, accessToken, `products/${gameId}`).catch(() => emptyProdDoc)
    : emptyProdDoc;

  const productType = prodDoc.data?.productType || 'game_key';
  const needsKey = productType === 'game_key' || productType === 'voucher';

  let pickedKeys: Array<{ id: string; data: Record<string, any>; updateTime?: string }> = [];
  if (needsKey && gameId) {
    const availableKeys = await firestoreRunQuery(creds, accessToken, 'keys', [
      { field: 'gameId', value: gameId },
      { field: 'status', value: 'AVAILABLE' }
    ]);

    const normDur = normalizeDurationStr(duration);
    const matching = availableKeys.filter((k) => {
      if (k.data.packageId === packageId) return true;
      if (!k.data.packageId && normDur && normalizeDurationStr(k.data.duration) === normDur) return true;
      return false;
    });

    if (matching.length >= qty) {
      pickedKeys = matching.slice(0, qty);
    }
  }

  const deliveredCodes = pickedKeys.map((k) => String(k.data.keyCode || '').trim()).filter(Boolean);
  const joinedCode = deliveredCodes.join('\n');
  const expiresAt = computeExpiresAtFromDuration(duration || '');
  const pkgInfo = Array.isArray(prodDoc.data?.packages)
    ? prodDoc.data.packages.find((p: any) => p.id === packageId)
    : undefined;

  const orderPatch: Record<string, any> = {
    paymentMethod: orderDoc.data.paymentMethod || provider,
    paymentStatus: 'PAID',
    orderStatus: 'Completed',
    deliveryStatus: deliveredCodes.length > 0 || !needsKey ? 'DELIVERED' : 'PENDING',
    currency,
    approvedAt: now,
    approvedBy,
    updatedAt: now,
    notes:
      deliveredCodes.length > 0
        ? `${gatewayLabel} payment verified & key delivered automatically.`
        : `${gatewayLabel} payment verified.`
  };
  if (provider === 'payhub') {
    orderPatch.payhubOrderId = params.payhubOrderId;
    orderPatch.payhubTxnStatus = 'SUCCESS';
    orderPatch.amountInr = params.amountInr;
  } else {
    orderPatch.bongopayOrderId = params.payhubOrderId;
    orderPatch.bongopayStatus = 'COMPLETED';
  }

  if (deliveredCodes.length > 0) {
    orderPatch.digitalCode = joinedCode;
    orderPatch.digitalCodes = deliveredCodes;
  }

  const writes: any[] = [
    {
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/orders/${params.orderDocId}`,
        fields: encodeFirestoreFields(orderPatch)
      },
      updateMask: { fieldPaths: Object.keys(orderPatch) },
      currentDocument: orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : { exists: true }
    },
    {
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/users/${params.uid}/orders/${params.orderDocId}`,
        fields: encodeFirestoreFields(orderPatch)
      },
      updateMask: { fieldPaths: Object.keys(orderPatch) }
    }
  ];

  pickedKeys.forEach((k, idx) => {
    const keyPatch = {
      status: 'DELIVERED',
      customerUid: params.uid,
      customerEmail: orderDoc.data.customerEmail || '',
      orderId: orderDoc.data.orderId || params.orderDocId,
      orderDocId: params.orderDocId,
      deliveredAt: now,
      expiresAt: expiresAt || '',
      hwidStatus: k.data.hwidStatus || 'UNBOUND',
      hwidLocked: Boolean(k.data.hwidLocked)
    };
    const slotPatch = {
      status: 'DELIVERED',
      claimedByUid: params.uid,
      orderId: orderDoc.data.orderId || params.orderDocId,
      orderDocId: params.orderDocId,
      deliveredAt: now
    };
    writes.push({
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/keys/${k.id}`,
        fields: encodeFirestoreFields(keyPatch)
      },
      updateMask: { fieldPaths: Object.keys(keyPatch) },
      currentDocument: k.updateTime ? { updateTime: k.updateTime } : { exists: true }
    });
    writes.push({
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/keySlots/${k.id}`,
        fields: encodeFirestoreFields(slotPatch)
      },
      updateMask: { fieldPaths: Object.keys(slotPatch) }
    });

    const ukId = `key-${params.orderDocId}-${idx}`;
    const userKeyFields = {
      id: ukId,
      userId: params.uid,
      gameId: gameId || '',
      packageId: packageId || '',
      orderRef: orderDoc.data.orderId || params.orderDocId,
      gameName: orderDoc.data.gameName || 'Panel License',
      packageName: orderDoc.data.packageName || duration || 'Standard',
      duration: duration || '',
      price: qty > 1 ? Math.round((params.amountBdt || orderDoc.data.totalPrice || 0) / qty) : params.amountBdt || orderDoc.data.totalPrice || 0,
      date: new Date().toLocaleString('en-GB'),
      code: String(k.data.keyCode || '').trim(),
      status: 'COMPLETED',
      hwidStatus: 'UNBOUND',
      hwidLocked: false,
      expiresAt: expiresAt || '',
      downloadUrl: pkgInfo?.downloadUrl || prodDoc.data?.downloadUrl || '',
      setupGuide: pkgInfo?.setupGuide || prodDoc.data?.setupGuide || ''
    };
    writes.push({
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/users/${params.uid}/keys/${ukId}`,
        fields: encodeFirestoreFields(userKeyFields)
      },
      updateMask: { fieldPaths: Object.keys(userKeyFields) }
    });
  });

  await firestoreCommitWrites(creds, accessToken, writes);
  return { fulfilled: true, deliveredKeys: deliveredCodes };
}

export async function refundFailedSupplierOrderViaFirestoreAdmin(params: {
  orderDocId: string;
  userId: string;
  reason: string;
}): Promise<{ refunded: boolean; alreadyRefunded?: boolean; refundedAmount?: number; newBalance?: number }> {
  const creds = parseServiceAccount();
  if (!creds || !params.orderDocId || !params.userId) {
    return { refunded: false };
  }

  const accessToken = await getAdminAccessToken(creds);
  const now = new Date().toISOString();

  const [orderDoc, userDoc] = await Promise.all([
    firestoreGetDoc(creds, accessToken, `orders/${params.orderDocId}`),
    firestoreGetDoc(creds, accessToken, `users/${params.userId}`)
  ]);

  if (!orderDoc.exists || !userDoc.exists) {
    return { refunded: false };
  }

  if (orderDoc.data.paymentStatus === 'REFUNDED' || orderDoc.data.refundedAt) {
    return {
      refunded: true,
      alreadyRefunded: true,
      refundedAmount: Number(orderDoc.data.refundedAmount || orderDoc.data.totalPrice || 0),
      newBalance: resolveWalletBalance(userDoc.data)
    };
  }

  // Only auto-refund unpaid-delivery wallet orders with no delivered key
  if (orderDoc.data.paymentMethod !== 'wallet' || String(orderDoc.data.digitalCode || '').trim()) {
    return { refunded: false };
  }

  const refundAmount = Number(orderDoc.data.totalPrice || 0);
  if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
    return { refunded: false };
  }

  const currentBal = resolveWalletBalance(userDoc.data);
  const nextBal = Math.round((currentBal + refundAmount) * 100) / 100;
  const prevSpent = typeof userDoc.data.totalSpent === 'number' && Number.isFinite(userDoc.data.totalSpent)
    ? userDoc.data.totalSpent
    : 0;
  const nextSpent = Math.max(0, Math.round((prevSpent - refundAmount) * 100) / 100);

  const userPatch = {
    balance: nextBal,
    walletBalance: nextBal,
    totalSpent: nextSpent,
    updatedAt: now
  };
  const orderPatch = {
    paymentStatus: 'REFUNDED',
    orderStatus: 'Cancelled',
    deliveryStatus: 'PENDING',
    supplierStatus: 'FAILED',
    supplierError: params.reason.slice(0, 240),
    refundedAmount: refundAmount,
    refundedAt: now,
    notes: `Auto-refunded ৳${refundAmount} to wallet because Supplier API failed: ${params.reason.slice(0, 160)}`,
    updatedAt: now
  };

  await firestoreCommitWrites(creds, accessToken, [
    {
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/users/${params.userId}`,
        fields: encodeFirestoreFields(userPatch)
      },
      updateMask: { fieldPaths: Object.keys(userPatch) },
      currentDocument: userDoc.updateTime ? { updateTime: userDoc.updateTime } : { exists: true }
    },
    {
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/orders/${params.orderDocId}`,
        fields: encodeFirestoreFields(orderPatch)
      },
      updateMask: { fieldPaths: Object.keys(orderPatch) },
      currentDocument: orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : { exists: true }
    },
    {
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/users/${params.userId}/orders/${params.orderDocId}`,
        fields: encodeFirestoreFields(orderPatch)
      },
      updateMask: { fieldPaths: Object.keys(orderPatch) }
    }
  ]);

  return { refunded: true, refundedAmount: refundAmount, newBalance: nextBal };
}

export async function getFirestoreDocAdmin(
  docPath: string
): Promise<{ exists: boolean; data: Record<string, any> } | null> {
  const creds = parseServiceAccount();
  if (!creds) return null;
  const accessToken = await getAdminAccessToken(creds);
  const res = await firestoreGetDoc(creds, accessToken, docPath);
  return { exists: res.exists, data: res.data };
}

export async function patchFirestoreDocAdmin(
  docPath: string,
  fields: Record<string, any>
): Promise<boolean> {
  const creds = parseServiceAccount();
  if (!creds) return false;
  const accessToken = await getAdminAccessToken(creds);
  const cleanFields: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) cleanFields[k] = v;
  }
  const fieldPaths = Object.keys(cleanFields);
  if (fieldPaths.length === 0) return true;
  await firestoreCommitWrites(creds, accessToken, [
    {
      update: {
        name: `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/${docPath}`,
        fields: encodeFirestoreFields(cleanFields)
      },
      updateMask: { fieldPaths }
    }
  ]);
  return true;
}


