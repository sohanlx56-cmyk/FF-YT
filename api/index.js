// src/server/createApiApp.ts
import express from "express";

// src/utils/payhub.ts
var PAYHUB_BASE_URL = "https://bkashnagad.site";
var PAYHUB_CREATE_ORDER_URL = `${PAYHUB_BASE_URL}/paytm/merchant/create-order.php`;
var PAYHUB_CHECK_STATUS_URL = `${PAYHUB_BASE_URL}/paytm/merchant/check-order-status.php`;
var DEFAULT_INR_TO_BDT_RATE = 1.4;
var PAYHUB_MIN_INR = 1;
var PAYHUB_MAX_INR = 1e5;
var ORDER_ID_REGEX = /^[A-Za-z0-9_-]{4,64}$/;
function isValidPayhubOrderId(orderId) {
  return typeof orderId === "string" && ORDER_ID_REGEX.test(orderId.trim());
}
function generatePayhubOrderId(prefix = "2XE") {
  const cleanPrefix = (prefix || "2XE").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 12) || "2XE";
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const candidate = `${cleanPrefix}_${ts}_${rand}`;
  return candidate.slice(0, 64);
}
function parseAndFormatInrAmount(raw) {
  const str = typeof raw === "number" ? String(raw) : String(raw ?? "").trim();
  if (!str || !/^\d+(\.\d{1,2})?$/.test(str)) {
    return {
      ok: false,
      error: "Enter a valid INR amount with up to 2 decimals (e.g. 100 or 100.50)."
    };
  }
  const numeric = Math.round(Number(str) * 100) / 100;
  if (!Number.isFinite(numeric) || numeric < PAYHUB_MIN_INR || numeric > PAYHUB_MAX_INR) {
    return {
      ok: false,
      error: `INR amount must be between \u20B9${PAYHUB_MIN_INR} and \u20B9${PAYHUB_MAX_INR.toLocaleString()}.`
    };
  }
  const formatted = Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(2);
  return { ok: true, numeric, formatted };
}
function convertInrToBdt(amountInr, rate = DEFAULT_INR_TO_BDT_RATE) {
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_INR_TO_BDT_RATE;
  if (!Number.isFinite(amountInr) || amountInr <= 0) return 0;
  return Math.round(amountInr * safeRate * 100) / 100;
}
function buildSafeRedirectUrl(baseOrigin, orderId, customRedirectBase) {
  if (!isValidPayhubOrderId(orderId)) {
    throw new Error("Invalid PayHub order_id for redirect_url.");
  }
  const originUrl = new URL(baseOrigin);
  const isLocal = originUrl.hostname === "localhost" || originUrl.hostname === "127.0.0.1" || originUrl.hostname === "0.0.0.0";
  if (originUrl.protocol !== "https:" && !(isLocal && originUrl.protocol === "http:")) {
    throw new Error("Base origin must use HTTPS (except localhost development).");
  }
  let targetUrl;
  if (customRedirectBase && customRedirectBase.trim()) {
    targetUrl = new URL(customRedirectBase.trim(), originUrl.origin);
    if (targetUrl.origin !== originUrl.origin) {
      throw new Error("redirect_url must belong to the registered website domain.");
    }
  } else {
    targetUrl = new URL("/", originUrl.origin);
  }
  targetUrl.searchParams.set("payhub_order_id", orderId.trim());
  return targetUrl.toString();
}
function validatePayhubPaymentUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
function normalizePayhubTxnStatus(rawStatus) {
  const upper = String(rawStatus ?? "").trim().toUpperCase();
  if (upper === "SUCCESS" || upper === "COMPLETED" || upper === "PAID") return "SUCCESS";
  if (upper === "PENDING" || upper === "PROCESSING" || upper === "INITIATED") return "PENDING";
  if (upper === "FAILED" || upper === "FAILURE" || upper === "CANCELLED" || upper === "REJECTED") return "FAILED";
  if (upper === "EXPIRED" || upper === "TIMEOUT") return "EXPIRED";
  return "UNKNOWN";
}
function canCreateOrReopenPayhubOrder(existing, callerUid, requestedAmountFormatted) {
  if (!existing) {
    return { allowed: true, mode: "create" };
  }
  if (existing.uid && existing.uid !== callerUid) {
    return {
      allowed: false,
      code: "ORDER_OWNERSHIP_MISMATCH",
      error: "This order_id belongs to a different account."
    };
  }
  if (existing.fulfilled || existing.txnStatus === "SUCCESS") {
    return {
      allowed: false,
      code: "ALREADY_FULFILLED",
      error: "This payment order has already been completed and fulfilled."
    };
  }
  if (existing.amountInrFormatted !== requestedAmountFormatted) {
    return {
      allowed: false,
      code: "AMOUNT_MISMATCH",
      error: `Cannot change INR amount on existing order_id (expected \u20B9${existing.amountInrFormatted}). Start a fresh payment or use the original amount.`
    };
  }
  return { allowed: true, mode: "reopen" };
}

// src/server/firebaseRestAdmin.ts
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// src/utils/syncHelpers.ts
var resolveWalletBalance = (data) => {
  if (!data) return 0;
  if (typeof data.walletBalance === "number" && Number.isFinite(data.walletBalance)) {
    return Math.max(0, data.walletBalance);
  }
  if (typeof data.balance === "number" && Number.isFinite(data.balance)) {
    return Math.max(0, data.balance);
  }
  return 0;
};
var isDepositApprovedStatus = (status) => {
  const normalized = String(status || "").trim().toUpperCase();
  return normalized === "COMPLETED" || normalized === "APPROVED";
};
var isDepositAlreadyCredited = (deposit) => {
  if (!deposit) return false;
  if (deposit.credited === true || deposit.approved === true) return true;
  return isDepositApprovedStatus(deposit.status);
};
var calculateDepositCredit = (amount, bonusCfg) => {
  const baseAmount = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
  if (baseAmount <= 0) {
    return { baseAmount: 0, bonusAmount: 0, totalCredit: 0 };
  }
  let bonusAmount = 0;
  if (bonusCfg && bonusCfg.enabled && bonusCfg.bonusPercent > 0 && baseAmount >= (bonusCfg.minAmount || 0)) {
    bonusAmount = Math.floor(baseAmount * bonusCfg.bonusPercent / 100);
  }
  return {
    baseAmount,
    bonusAmount,
    totalCredit: baseAmount + bonusAmount
  };
};

// src/utils/hwidHelper.ts
var parseDurationToMs = (durationStr) => {
  if (!durationStr) return 24 * 60 * 60 * 1e3;
  const clean = durationStr.trim().toLowerCase();
  const numMatch = clean.match(/(\d+)/);
  const num = numMatch ? parseInt(numMatch[1], 10) : 1;
  if (clean.includes("month") || /\b\d+\s*mo\b/.test(clean)) return num * 30 * 24 * 60 * 60 * 1e3;
  if (clean.includes("week") || /\b\d+\s*w\b/.test(clean)) return num * 7 * 24 * 60 * 60 * 1e3;
  if (clean.includes("day") || /\b\d+\s*d\b/.test(clean)) return num * 24 * 60 * 60 * 1e3;
  if (clean.includes("hour") || clean.includes("hr") || /\b\d+\s*h\b/.test(clean)) return num * 60 * 60 * 1e3;
  if (clean.includes("min") || /\b\d+\s*m\b/.test(clean)) return num * 60 * 1e3;
  return 24 * 60 * 60 * 1e3;
};
var computeExpiresAtFromDuration = (durationStr, fromDate = /* @__PURE__ */ new Date()) => {
  const ms = parseDurationToMs(durationStr);
  return new Date(fromDate.getTime() + ms).toISOString();
};

// src/utils/pricingAndStock.ts
var normalizeDurationStr = (val) => {
  if (!val) return "";
  return val.trim().toLowerCase().replace(/\s+/g, " ").replace(/hours\b/g, "hour").replace(/days\b/g, "day").replace(/hrs?\b/g, "hour").replace(/\s+key$/i, "").trim();
};

// src/server/firebaseRestAdmin.ts
function loadAppletFirebaseConfig() {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), "firebase-applet-config.json"), "utf8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}
var appletCfg = loadAppletFirebaseConfig();
var certCache = null;
var GOOGLE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var FF_YT_PROJECT_ID = "ff-yt-d61b7";
var FF_YT_DEFAULT_DB_ID = "(default)";
var envProjectId = (process.env.VITE_FIREBASE_PROJECT_ID || "").trim();
var hasMatchingEnv = envProjectId === FF_YT_PROJECT_ID;
var hasOldProjectEnv = Boolean(envProjectId && envProjectId !== FF_YT_PROJECT_ID);
function normalizeFirestoreDatabaseId(raw, fallback) {
  const val = (raw || "").trim();
  if (!val) return fallback;
  if (/^https?:\/\//i.test(val) || val.includes("/") || val.includes("firebaseio.com") || val.includes("firebasedatabase.app")) {
    return fallback;
  }
  return val;
}
var DEFAULT_PROJECT_ID = FF_YT_PROJECT_ID;
var DEFAULT_DATABASE_ID = normalizeFirestoreDatabaseId(
  process.env.VITE_FIREBASE_DATABASE_ID || process.env.FIRESTORE_DATABASE_ID,
  FF_YT_DEFAULT_DB_ID
);
var ADMIN_EMAIL = "sohan647644@gmail.com";
function getActiveFirebaseServerInfo() {
  return {
    projectId: DEFAULT_PROJECT_ID,
    usingCustomFirebaseEnv: hasMatchingEnv,
    firebaseEnvPartialMismatch: hasOldProjectEnv
  };
}
function base64UrlToBuffer(segment) {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Buffer.from(padded, "base64");
}
function bufferToBase64Url(buf) {
  return Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function getGooglePublicCerts() {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase auth certificates (${res.status}).`);
  }
  const certs = await res.json();
  const cacheControl = res.headers.get("cache-control") || "";
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  certCache = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSec) * 1e3
  };
  return certs;
}
async function verifyFirebaseIdToken(idToken, expectedProjectId = DEFAULT_PROJECT_ID) {
  const parts = idToken.trim().split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed Firebase ID token.");
  }
  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerSeg).toString("utf8"));
  const payload = JSON.parse(base64UrlToBuffer(payloadSeg).toString("utf8"));
  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw new Error("Unsupported Firebase token algorithm or missing key ID.");
  }
  const nowSec = Math.floor(Date.now() / 1e3);
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new Error("Firebase session expired. Please sign in again.");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) {
    throw new Error("Invalid Firebase token issued-at timestamp.");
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
  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Firebase token subject (uid) missing.");
  }
  const certs = await getGooglePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    certCache = null;
    const freshCerts = await getGooglePublicCerts();
    certPem = freshCerts[header.kid];
  }
  if (!certPem) {
    throw new Error("Firebase token signing certificate not found.");
  }
  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerSeg}.${payloadSeg}`);
  verifier.end();
  const signatureValid = verifier.verify(certPem, base64UrlToBuffer(sigSeg));
  if (!signatureValid) {
    throw new Error("Invalid Firebase ID token signature.");
  }
  const email = typeof payload.email === "string" ? payload.email : void 0;
  return {
    uid: payload.sub,
    email,
    emailVerified: Boolean(payload.email_verified),
    isAdmin: Boolean(email && email.toLowerCase() === ADMIN_EMAIL)
  };
}
function parseFirebaseServiceAccountJson(rawInput) {
  if (!rawInput || typeof rawInput !== "string") return null;
  let cleaned = rawInput.replace(/^\uFEFF/, "").trim();
  if (!cleaned) return null;
  if (cleaned.startsWith('"') && cleaned.endsWith('"') || cleaned.startsWith("'") && cleaned.endsWith("'")) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  const normalizeCreds = (obj) => {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
    const rec = obj;
    const projectId = typeof rec.project_id === "string" ? rec.project_id.trim() : "";
    const clientEmail = typeof rec.client_email === "string" ? rec.client_email.trim() : "";
    let privateKey = typeof rec.private_key === "string" ? rec.private_key : "";
    if (!projectId || !clientEmail || !privateKey) return null;
    privateKey = privateKey.replace(/\\\\n/g, "\n").replace(/\\n/g, "\n").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    if (!privateKey.includes("BEGIN") || !privateKey.includes("PRIVATE KEY")) {
      return null;
    }
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey
    };
  };
  const tryParseJson = (text) => {
    if (!text) return null;
    try {
      const first = JSON.parse(text);
      if (typeof first === "string") {
        return normalizeCreds(JSON.parse(first));
      }
      return normalizeCreds(first);
    } catch {
      return null;
    }
  };
  const direct = tryParseJson(cleaned);
  if (direct) return direct;
  if (cleaned.includes('\\"')) {
    const unescaped = cleaned.replace(/\\"/g, '"');
    const fromUnescaped = tryParseJson(unescaped);
    if (fromUnescaped) return fromUnescaped;
  }
  if (cleaned.includes("\n") || cleaned.includes("\r")) {
    const escapedNewlines = cleaned.replace(/\r\n/g, "\\n").replace(/\r/g, "\\n").replace(/\n/g, "\\n");
    const fromEscapedNl = tryParseJson(escapedNewlines);
    if (fromEscapedNl) return fromEscapedNl;
  }
  if (!cleaned.startsWith("{")) {
    try {
      const b64Decoded = Buffer.from(cleaned, "base64").toString("utf8").replace(/^\uFEFF/, "").trim();
      if (b64Decoded.startsWith("{")) {
        const fromB64 = tryParseJson(b64Decoded);
        if (fromB64) return fromB64;
      }
    } catch {
    }
  }
  return null;
}
function parseServiceAccount() {
  return parseFirebaseServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
}
function hasServiceAccountConfigured() {
  return parseServiceAccount() !== null;
}
var oauthTokenCache = null;
async function getAdminAccessToken(creds) {
  const now = Date.now();
  if (oauthTokenCache && oauthTokenCache.expiresAt > now + 3e4) {
    return oauthTokenCache.token;
  }
  const iat = Math.floor(now / 1e3);
  const exp = iat + 3600;
  const header = bufferToBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = bufferToBase64Url(
    JSON.stringify({
      iss: creds.client_email,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      exp,
      iat
    })
  );
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  signer.end();
  const signature = bufferToBase64Url(signer.sign(creds.private_key));
  const assertion = `${header}.${claim}.${signature}`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    }).toString()
  });
  if (!tokenRes.ok) {
    const text = await tokenRes.text().catch(() => "");
    throw new Error(`Google OAuth token error: ${tokenRes.status} ${text}`);
  }
  const tokenJson = await tokenRes.json();
  oauthTokenCache = {
    token: tokenJson.access_token,
    expiresAt: now + (tokenJson.expires_in || 3600) * 1e3
  };
  return tokenJson.access_token;
}
function encodeFirestoreValue(val) {
  if (val === null || val === void 0) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === "string") return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeFirestoreValue(item)) } };
  }
  if (typeof val === "object") {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== void 0) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}
function encodeFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== void 0) {
      fields[k] = encodeFirestoreValue(v);
    }
  }
  return fields;
}
function decodeFirestoreValue(val) {
  if (!val || typeof val !== "object") return void 0;
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("stringValue" in val) return String(val.stringValue);
  if ("timestampValue" in val) return String(val.timestampValue);
  if ("arrayValue" in val) {
    return Array.isArray(val.arrayValue?.values) ? val.arrayValue.values.map((v) => decodeFirestoreValue(v)) : [];
  }
  if ("mapValue" in val) {
    return decodeFirestoreFields(val.mapValue?.fields || {});
  }
  return void 0;
}
function decodeFirestoreFields(fields = {}) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}
async function firestoreGetDoc(creds, accessToken, docPath) {
  const fullName = `projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents/${docPath}`;
  const url = `https://firestore.googleapis.com/v1/${fullName}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (res.status === 404) {
    return { exists: false, data: {}, name: fullName };
  }
  if (!res.ok) {
    const errTxt = await res.text().catch(() => "");
    throw new Error(`Firestore read failed (${docPath}): ${res.status} ${errTxt}`);
  }
  const json = await res.json();
  return {
    exists: true,
    data: decodeFirestoreFields(json.fields || {}),
    updateTime: json.updateTime,
    name: json.name || fullName
  };
}
async function firestoreRunQuery(creds, accessToken, collectionId, filters) {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents:runQuery`;
  const whereClause = filters.length === 1 ? {
    fieldFilter: {
      field: { fieldPath: filters[0].field },
      op: "EQUAL",
      value: encodeFirestoreValue(filters[0].value)
    }
  } : {
    compositeFilter: {
      op: "AND",
      filters: filters.map((f) => ({
        fieldFilter: {
          field: { fieldPath: f.field },
          op: "EQUAL",
          value: encodeFirestoreValue(f.value)
        }
      }))
    }
  };
  const res = await fetch(baseUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: whereClause
      }
    })
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Firestore query failed (${collectionId}): ${res.status} ${text}`);
  }
  const rows = await res.json();
  const docs = [];
  for (const row of rows) {
    if (row.document?.name) {
      const id = String(row.document.name).split("/").pop() || "";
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
async function firestoreCommitWrites(creds, accessToken, writes) {
  const url = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/${DEFAULT_DATABASE_ID}/documents:commit`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ writes })
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Firestore commit failed: ${res.status} ${text}`);
  }
}
async function fulfillDepositViaFirestoreAdmin(params) {
  const creds = parseServiceAccount();
  if (!creds || !params.depositId) {
    return { fulfilled: false };
  }
  const provider = params.provider || "payhub";
  const currency = params.currency || (provider === "bongopay" ? "BDT" : "INR");
  const verifiedBy = provider === "bongopay" ? "BONGOPAY_AUTO_VERIFIED" : "PAYHUB_AUTO_VERIFIED";
  const accessToken = await getAdminAccessToken(creds);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const emptyDoc = {
    exists: false,
    data: {},
    name: ""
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
      newBalance: userDoc.exists ? resolveWalletBalance(userDoc.data) : void 0,
      creditedAmount: Number(depDoc.data.creditedAmount || params.amountBdt)
    };
  }
  const bonusCfg = settingsDoc.exists ? settingsDoc.data.depositBonus : void 0;
  const baseBdt = Number.isFinite(params.amountBdt) && params.amountBdt > 0 ? params.amountBdt : params.amountInr;
  const { bonusAmount, totalCredit } = calculateDepositCredit(baseBdt, bonusCfg);
  const currentBal = userDoc.exists ? resolveWalletBalance(userDoc.data) : 0;
  const nextBal = Math.round((currentBal + totalCredit) * 100) / 100;
  const depFields = {
    id: params.depositId,
    depositRef: depDoc.data?.depositRef || `#DEP-${params.payhubOrderId.slice(-6)}`,
    userId: params.uid,
    amount: baseBdt,
    currency,
    paymentMethod: provider,
    method: provider,
    transactionReference: params.payhubOrderId,
    status: "COMPLETED",
    approved: true,
    credited: true,
    bonusAmount,
    creditedAmount: totalCredit,
    verifiedAt: now,
    verifiedBy,
    updatedAt: now,
    createdAt: depDoc.data?.createdAt || now
  };
  if (provider === "payhub") {
    depFields.amountInr = params.amountInr;
    depFields.payhubOrderId = params.payhubOrderId;
    depFields.payhubTxnStatus = "SUCCESS";
  } else {
    depFields.bongopayOrderId = params.payhubOrderId;
    depFields.bongopayStatus = "COMPLETED";
  }
  const userPatchFields = {
    balance: nextBal,
    walletBalance: nextBal,
    updatedAt: now
  };
  const writes = [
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
async function fulfillOrderViaFirestoreAdmin(params) {
  const creds = parseServiceAccount();
  if (!creds || !params.orderDocId) {
    return { fulfilled: false };
  }
  const provider = params.provider || "payhub";
  const currency = params.currency || (provider === "bongopay" ? "BDT" : "INR");
  const approvedBy = provider === "bongopay" ? "BONGOPAY_AUTO_VERIFIED" : "PAYHUB_AUTO_VERIFIED";
  const gatewayLabel = provider === "bongopay" ? "BongoPay" : "UPI / Paytm (PayHub)";
  const accessToken = await getAdminAccessToken(creds);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const orderDoc = await firestoreGetDoc(creds, accessToken, `orders/${params.orderDocId}`);
  if (!orderDoc.exists) {
    return { fulfilled: false };
  }
  if (orderDoc.data.paymentStatus === "PAID" && orderDoc.data.deliveryStatus === "DELIVERED") {
    const existingKeys = Array.isArray(orderDoc.data.digitalCodes) ? orderDoc.data.digitalCodes : orderDoc.data.digitalCode ? [String(orderDoc.data.digitalCode)] : [];
    return { fulfilled: true, alreadyFulfilled: true, deliveredKeys: existingKeys };
  }
  const gameId = params.gameId || orderDoc.data.gameId;
  const packageId = params.packageId || orderDoc.data.packageId;
  const duration = params.duration || orderDoc.data.duration || orderDoc.data.packageName;
  const qty = Math.max(1, Number(params.quantity || orderDoc.data.quantity || 1));
  const emptyProdDoc = {
    exists: false,
    data: {},
    name: ""
  };
  const prodDoc = gameId ? await firestoreGetDoc(creds, accessToken, `products/${gameId}`).catch(() => emptyProdDoc) : emptyProdDoc;
  const productType = prodDoc.data?.productType || "game_key";
  const needsKey = productType === "game_key" || productType === "voucher";
  let pickedKeys = [];
  if (needsKey && gameId) {
    const availableKeys = await firestoreRunQuery(creds, accessToken, "keys", [
      { field: "gameId", value: gameId },
      { field: "status", value: "AVAILABLE" }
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
  const deliveredCodes = pickedKeys.map((k) => String(k.data.keyCode || "").trim()).filter(Boolean);
  const joinedCode = deliveredCodes.join("\n");
  const expiresAt = computeExpiresAtFromDuration(duration || "");
  const pkgInfo = Array.isArray(prodDoc.data?.packages) ? prodDoc.data.packages.find((p) => p.id === packageId) : void 0;
  const orderPatch = {
    paymentMethod: orderDoc.data.paymentMethod || provider,
    paymentStatus: "PAID",
    orderStatus: "Completed",
    deliveryStatus: deliveredCodes.length > 0 || !needsKey ? "DELIVERED" : "PENDING",
    currency,
    approvedAt: now,
    approvedBy,
    updatedAt: now,
    notes: deliveredCodes.length > 0 ? `${gatewayLabel} payment verified & key delivered automatically.` : `${gatewayLabel} payment verified.`
  };
  if (provider === "payhub") {
    orderPatch.payhubOrderId = params.payhubOrderId;
    orderPatch.payhubTxnStatus = "SUCCESS";
    orderPatch.amountInr = params.amountInr;
  } else {
    orderPatch.bongopayOrderId = params.payhubOrderId;
    orderPatch.bongopayStatus = "COMPLETED";
  }
  if (deliveredCodes.length > 0) {
    orderPatch.digitalCode = joinedCode;
    orderPatch.digitalCodes = deliveredCodes;
  }
  const writes = [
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
      status: "DELIVERED",
      customerUid: params.uid,
      customerEmail: orderDoc.data.customerEmail || "",
      orderId: orderDoc.data.orderId || params.orderDocId,
      orderDocId: params.orderDocId,
      deliveredAt: now,
      expiresAt: expiresAt || "",
      hwidStatus: k.data.hwidStatus || "UNBOUND",
      hwidLocked: Boolean(k.data.hwidLocked)
    };
    const slotPatch = {
      status: "DELIVERED",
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
      gameId: gameId || "",
      packageId: packageId || "",
      orderRef: orderDoc.data.orderId || params.orderDocId,
      gameName: orderDoc.data.gameName || "Panel License",
      packageName: orderDoc.data.packageName || duration || "Standard",
      duration: duration || "",
      price: qty > 1 ? Math.round((params.amountBdt || orderDoc.data.totalPrice || 0) / qty) : params.amountBdt || orderDoc.data.totalPrice || 0,
      date: (/* @__PURE__ */ new Date()).toLocaleString("en-GB"),
      code: String(k.data.keyCode || "").trim(),
      status: "COMPLETED",
      hwidStatus: "UNBOUND",
      hwidLocked: false,
      expiresAt: expiresAt || "",
      downloadUrl: pkgInfo?.downloadUrl || prodDoc.data?.downloadUrl || "",
      setupGuide: pkgInfo?.setupGuide || prodDoc.data?.setupGuide || ""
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
async function refundFailedSupplierOrderViaFirestoreAdmin(params) {
  const creds = parseServiceAccount();
  if (!creds || !params.orderDocId || !params.userId) {
    return { refunded: false };
  }
  const accessToken = await getAdminAccessToken(creds);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const [orderDoc, userDoc] = await Promise.all([
    firestoreGetDoc(creds, accessToken, `orders/${params.orderDocId}`),
    firestoreGetDoc(creds, accessToken, `users/${params.userId}`)
  ]);
  if (!orderDoc.exists || !userDoc.exists) {
    return { refunded: false };
  }
  if (orderDoc.data.paymentStatus === "REFUNDED" || orderDoc.data.refundedAt) {
    return {
      refunded: true,
      alreadyRefunded: true,
      refundedAmount: Number(orderDoc.data.refundedAmount || orderDoc.data.totalPrice || 0),
      newBalance: resolveWalletBalance(userDoc.data)
    };
  }
  if (orderDoc.data.paymentMethod !== "wallet" || String(orderDoc.data.digitalCode || "").trim()) {
    return { refunded: false };
  }
  const refundAmount = Number(orderDoc.data.totalPrice || 0);
  if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
    return { refunded: false };
  }
  const currentBal = resolveWalletBalance(userDoc.data);
  const nextBal = Math.round((currentBal + refundAmount) * 100) / 100;
  const prevSpent = typeof userDoc.data.totalSpent === "number" && Number.isFinite(userDoc.data.totalSpent) ? userDoc.data.totalSpent : 0;
  const nextSpent = Math.max(0, Math.round((prevSpent - refundAmount) * 100) / 100);
  const userPatch = {
    balance: nextBal,
    walletBalance: nextBal,
    totalSpent: nextSpent,
    updatedAt: now
  };
  const orderPatch = {
    paymentStatus: "REFUNDED",
    orderStatus: "Cancelled",
    deliveryStatus: "PENDING",
    supplierStatus: "FAILED",
    supplierError: params.reason.slice(0, 240),
    refundedAmount: refundAmount,
    refundedAt: now,
    notes: `Auto-refunded \u09F3${refundAmount} to wallet because Supplier API failed: ${params.reason.slice(0, 160)}`,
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
async function getFirestoreDocAdmin(docPath) {
  const creds = parseServiceAccount();
  if (!creds) return null;
  const accessToken = await getAdminAccessToken(creds);
  const res = await firestoreGetDoc(creds, accessToken, docPath);
  return { exists: res.exists, data: res.data };
}
async function patchFirestoreDocAdmin(docPath, fields) {
  const creds = parseServiceAccount();
  if (!creds) return false;
  const accessToken = await getAdminAccessToken(creds);
  const cleanFields = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v !== void 0) cleanFields[k] = v;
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

// src/server/geminiService.ts
var VALID_GEMINI_MODELS = /* @__PURE__ */ new Set([
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-4-argon"
]);
function isGeminiKeyConfigured() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  return Boolean(apiKey && apiKey !== "MY_GEMINI_API_KEY" && !apiKey.startsWith("YOUR_"));
}
async function getGeminiClient() {
  if (!isGeminiKeyConfigured()) {
    return null;
  }
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const sdk = await import("@google/genai");
  const ai = new sdk.GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
  return { ai, ThinkingLevel: sdk.ThinkingLevel };
}
function resolveModelName() {
  const envModel = (process.env.GEMINI_MODEL || "").trim();
  if (envModel && VALID_GEMINI_MODELS.has(envModel)) {
    return envModel;
  }
  return "gemini-4-hydrogen";
}
function sanitizeCatalogSummary(items) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 24).map((item) => ({
    id: typeof item?.id === "string" ? item.id.slice(0, 60) : void 0,
    name: typeof item?.name === "string" ? item.name.slice(0, 80) : void 0,
    categoryLabel: typeof item?.categoryLabel === "string" ? item.categoryLabel.slice(0, 50) : void 0,
    version: typeof item?.version === "string" ? item.version.slice(0, 30) : void 0,
    status: typeof item?.status === "string" ? item.status.slice(0, 24) : void 0,
    safetyBadge: typeof item?.safetyBadge === "string" ? item.safetyBadge.slice(0, 40) : void 0,
    deliveryType: typeof item?.deliveryType === "string" ? item.deliveryType.slice(0, 24) : void 0,
    platforms: Array.isArray(item?.platforms) ? item.platforms.slice(0, 5).map((p) => String(p).slice(0, 30)) : void 0,
    features: Array.isArray(item?.features) ? item.features.slice(0, 6).map((f) => String(f).slice(0, 60)) : void 0,
    description: typeof item?.description === "string" ? item.description.slice(0, 180) : void 0,
    packages: Array.isArray(item?.packages) ? item.packages.slice(0, 6).map((pkg) => ({
      name: typeof pkg?.name === "string" ? pkg.name.slice(0, 50) : void 0,
      duration: typeof pkg?.duration === "string" ? pkg.duration.slice(0, 30) : void 0,
      price: typeof pkg?.price === "number" ? pkg.price : void 0,
      availableCount: typeof pkg?.availableCount === "number" ? pkg.availableCount : void 0,
      inStock: typeof pkg?.inStock === "boolean" ? pkg.inStock : void 0
    })) : void 0
  }));
}
function sanitizeCustomerContext(ctx) {
  if (!ctx || typeof ctx !== "object") return { authenticated: false };
  const c = ctx;
  return {
    authenticated: Boolean(c.authenticated),
    displayName: typeof c.displayName === "string" ? c.displayName.slice(0, 60) : void 0,
    role: typeof c.role === "string" ? c.role.slice(0, 24) : void 0,
    walletBalance: typeof c.walletBalance === "number" ? c.walletBalance : void 0,
    language: c.language === "bn" ? "bn" : "en",
    recentOrders: Array.isArray(c.recentOrders) ? c.recentOrders.slice(0, 6).map((o) => ({
      orderId: typeof o?.orderId === "string" ? o.orderId.slice(0, 40) : void 0,
      gameName: typeof o?.gameName === "string" ? o.gameName.slice(0, 60) : void 0,
      packageName: typeof o?.packageName === "string" ? o.packageName.slice(0, 50) : void 0,
      duration: typeof o?.duration === "string" ? o.duration.slice(0, 30) : void 0,
      totalPrice: typeof o?.totalPrice === "number" ? o.totalPrice : void 0,
      paymentMethod: typeof o?.paymentMethod === "string" ? o.paymentMethod.slice(0, 24) : void 0,
      paymentStatus: typeof o?.paymentStatus === "string" ? o.paymentStatus.slice(0, 30) : void 0,
      deliveryStatus: typeof o?.deliveryStatus === "string" ? o.deliveryStatus.slice(0, 30) : void 0,
      orderStatus: typeof o?.orderStatus === "string" ? o.orderStatus.slice(0, 30) : void 0,
      rejectionReason: typeof o?.rejectionReason === "string" ? o.rejectionReason.slice(0, 120) : void 0,
      hasKeyDelivered: Boolean(o?.hasKeyDelivered),
      createdAt: typeof o?.createdAt === "string" ? o.createdAt.slice(0, 35) : void 0
    })) : void 0,
    recentDeposits: Array.isArray(c.recentDeposits) ? c.recentDeposits.slice(0, 5).map((d) => ({
      id: typeof d?.id === "string" ? d.id.slice(0, 40) : void 0,
      amount: typeof d?.amount === "number" ? d.amount : void 0,
      paymentMethod: typeof d?.paymentMethod === "string" ? d.paymentMethod.slice(0, 24) : void 0,
      status: typeof d?.status === "string" ? d.status.slice(0, 30) : void 0,
      payhubStatus: typeof d?.payhubStatus === "string" ? d.payhubStatus.slice(0, 24) : void 0,
      amountInr: typeof d?.amountInr === "number" ? d.amountInr : void 0,
      createdAt: typeof d?.createdAt === "string" ? d.createdAt.slice(0, 35) : void 0
    })) : void 0,
    keysSummary: Array.isArray(c.keysSummary) ? c.keysSummary.slice(0, 6).map((k) => ({
      gameName: typeof k?.gameName === "string" ? k.gameName.slice(0, 60) : void 0,
      duration: typeof k?.duration === "string" ? k.duration.slice(0, 30) : void 0,
      hwidStatus: typeof k?.hwidStatus === "string" ? k.hwidStatus.slice(0, 24) : void 0,
      expiresAt: typeof k?.expiresAt === "string" ? k.expiresAt.slice(0, 35) : void 0,
      isExpired: Boolean(k?.isExpired)
    })) : void 0
  };
}
function buildConversationContents(history, currentPrompt) {
  const sanitizedHistory = history.slice(-10).filter((m) => m && typeof m.text === "string" && m.text.trim()).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.text.trim().slice(0, 1200) }]
  }));
  const contents = [...sanitizedHistory, { role: "user", parts: [{ text: currentPrompt.slice(0, 2e3) }] }];
  while (contents.length > 1 && contents[0].role === "model") {
    contents.shift();
  }
  return contents;
}
function extractGroundedSources(response) {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = /* @__PURE__ */ new Set();
  const sources = [];
  for (const chunk of chunks) {
    const uri = typeof chunk?.web?.uri === "string" ? chunk.web.uri.trim() : "";
    const title = typeof chunk?.web?.title === "string" ? chunk.web.title.trim() : "";
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({
      uri,
      title: title || new URL(uri).hostname
    });
    if (sources.length >= 5) break;
  }
  return sources;
}
function classifyGeminiError(err) {
  const rawMsg = String(err?.message || err || "");
  const status = Number(err?.status || err?.code || 0);
  if (status === 403 || status === 400 || rawMsg.includes("PERMISSION_DENIED") || rawMsg.includes("API_KEY_INVALID") || rawMsg.toLowerCase().includes("api key")) {
    return {
      httpStatus: 502,
      errorCode: "GEMINI_KEY_INVALID",
      message: "Gemini API key could not be verified (403/400). Please check GEMINI_API_KEY in Vercel Environment Variables."
    };
  }
  if (status === 429 || rawMsg.includes("RESOURCE_EXHAUSTED") || rawMsg.includes('"code":429') || rawMsg.toLowerCase().includes("quota")) {
    return {
      httpStatus: 429,
      errorCode: "GEMINI_RATE_LIMIT",
      message: "Gemini AI is busy or rate-limited right now. Please wait a moment and try again."
    };
  }
  if (rawMsg.toLowerCase().includes("timed out")) {
    return {
      httpStatus: 504,
      errorCode: "GEMINI_TIMEOUT",
      message: "Gemini AI took too long to respond. Please try a shorter question or retry now."
    };
  }
  return {
    httpStatus: 502,
    errorCode: "GEMINI_UPSTREAM_ERROR",
    message: "Unable to reach Gemini AI right now. Please retry or use Live Admin Desk Chat."
  };
}
async function runGenerateWithRetry(params) {
  const { ai, ThinkingLevel, model, contents, systemInstruction, useWebResearch } = params;
  const invoke = async (withSearch) => {
    const config2 = {
      systemInstruction,
      thinkingConfig: {
        thinkingLevel: withSearch ? ThinkingLevel?.MEDIUM ?? "MEDIUM" : ThinkingLevel?.LOW ?? "LOW"
      }
    };
    if (withSearch) {
      config2.tools = [{ googleSearch: {} }];
    }
    const timeoutMs = 25e3;
    const response = await Promise.race([
      ai.models.generateContent({
        model,
        contents,
        config: config2
      }),
      new Promise(
        (_, reject) => setTimeout(() => reject(new Error("Gemini request timed out after 25s")), timeoutMs)
      )
    ]);
    const text = (response.text || "").trim();
    const sources = withSearch ? extractGroundedSources(response) : [];
    return { text, sources, usedWebResearch: withSearch };
  };
  try {
    return await invoke(Boolean(useWebResearch));
  } catch (firstErr) {
    if (useWebResearch) {
      await new Promise((r) => setTimeout(r, 350));
      try {
        return await invoke(false);
      } catch (retryErr) {
        throw retryErr;
      }
    }
    const status = Number(firstErr?.status || 0);
    const msg = String(firstErr?.message || "");
    const isTransient = status >= 500 || msg.toLowerCase().includes("fetch") || msg.toLowerCase().includes("network");
    if (isTransient) {
      await new Promise((r) => setTimeout(r, 600));
      return await invoke(false);
    }
    throw firstErr;
  }
}
function buildCustomerSpecialistInstruction(params) {
  const { topic = "general", language = "en", catalog, customerContext, useWebResearch } = params;
  return [
    'You are the "2XESHOP AI Support & Panel Specialist" \u2014 a smart, warm, sharp, human-like gaming software & digital panel advisor for 2XESHOP (currency: BDT / \u09F3, plus INR for PayHub UPI/Paytm deposits).',
    "",
    "CORE PERSONALITY & TONE:",
    "- Sound genuinely human, approachable, respectful, and confident \u2014 like an experienced senior support & gaming panel specialist.",
    "- Match the user's language naturally: reply in clear English when they write English, or natural Bengali / Banglish when they write Bengali or Banglish (preferred store UI language: " + (language === "bn" ? "Bengali" : "English") + ").",
    "- Structure every answer cleanly using short headings, bullet points, numbered troubleshooting steps, or concise pros/cons. NEVER dump confusing walls of text.",
    "- Keep responses practical, scannable, and around 120\u2013320 words unless the user asks for a deep tutorial.",
    "",
    "1. BUYING, PAYMENTS & KEY TROUBLESHOOTING EXPERTISE:",
    '- Wallet Balance: New customer accounts start with \u09F30 balance. Wallet checkout is instant and atomic \u2014 if stock is available for the exact selected duration, the key is delivered immediately in "My Keys / My Codes" and "My Orders". If balance is short, direct them to "Add Funds" with the shortfall.',
    '- bKash, Nagad & Direct UPI (TrxID Verification): Customer copies the store payment number, transfers the exact amount via Send Money / UPI, enters their exact Transaction ID (TrxID / UTR) and optional sender phone, and submits \u2014 no screenshot upload is required. Status starts as "Payment Verification" (`VERIFICATION_PENDING`). Admin verifies TrxID and approves -> key delivers or wallet credits automatically. Common issues: wrong/typo TrxID, duplicate TrxID rejection, or pending >15 mins -> tell them to verify TrxID spelling in "My Orders" and open Live Admin Chat / Support Ticket with their TrxID and Order ID if delayed.',
    '- Hosted Gateway Redirect (UPI / Paytm INR & PayHub): Clicking Pay creates an order via `/api/payhub/create-order` and redirects the customer to the hosted `payment_url` to choose bKash, Nagad, or UPI and pay; on return via `redirect_url` with `payhub_order_id`, 2XESHOP verifies status automatically via `/api/payhub/check-status` and credits their wallet or delivers their key. If stuck in PENDING, advise clicking "Check Status" and waiting 1\u20132 minutes; if FAILED or EXPIRED, no balance is added and they can retry safely or contact Support with the PayHub Order ID / UTR.',
    '- License Keys & HWID Activation: Keys appear in "My Keys" with one-tap Copy and HWID binding. Duration validity (`1 Hour`, `1 Day`, `7 Days`, `30 Days`) counts down cleanly. Common errors: (a) "HWID Mismatch / Device Locked" (changing PC/emulator instance or Windows reinstall) -> guide them to request an Admin HWID reset in Live Admin Desk Chat; (b) "Expired Key" -> advise checking expiry in My Keys and renewing; (c) "Out of Stock" for one duration -> suggest checking an adjacent duration that shows stock > 0.',
    "",
    "2. DEEP DIGITAL & GAMING PANEL KNOWLEDGE:",
    "- Explain clearly how panels work for both beginners and experienced buyers:",
    "  * PC / Emulator Panels (BlueStacks 4/5, MSI App Player, LDPlayer): Typically run as external overlay or memory-helper loader matching specific emulator builds; require Windows Defender / antivirus real-time exclusion for the panel folder, Run as Administrator, VC++ Redistributables & DirectX runtime, and Hyper-V / virtualization alignment.",
    "  * Android Root vs Non-Root Panels/Injectors: Rooted panels use Magisk/KernelSU module hooks; Non-Root panels use virtual space, clone APK, or overlay permissions + Shizuku/ADB depending on the product.",
    "  * iOS / iPhone Panels: Use IPA signing (Sideloadly, ESign, TrollStore, or certificate) + UDID/key activation.",
    "  * Bypass, Streamer-Safe & Optimizer Utilities: Explain safe vs testing vs maintenance status badges transparently, why Main-ID vs Alt-ID caution matters, and practical setup hygiene.",
    "",
    "3. RESEARCH-STYLE INSIGHTS & TRANSPARENCY:",
    "- Share practical ideas, setup checklists, feature comparisons, and troubleshooting tips informed by common YouTube tutorials, community walkthroughs, and software setup best practices.",
    "- " + (useWebResearch ? "Web Research grounding is ENABLED on this request: synthesize up-to-date setup patterns or comparisons accurately, and never fabricate URLs or unverified facts." : "You are using general model knowledge + live 2XESHOP catalog/status data provided below. Whenever something depends on a live third-party external update, private YouTube link, or external Discord/Telegram post you cannot directly read, clearly note that limitation rather than guessing."),
    "",
    "4. STRICT SAFETY & PRIVACY RULES (NON-NEGOTIABLE):",
    "- NEVER invent, guess, or reveal secret license keys, internal API keys (`GEMINI_API_KEY`, `PAYHUB_KEY`), Admin passwords, service accounts, or other customers' data.",
    '- NEVER pretend you just credited a wallet, approved an order, or reset an HWID yourself \u2014 clearly explain the exact tab/button for the user or advise them to message Admin in the "Live Admin Chat" tab.',
    `Active Focus Mode: ${topic}`,
    `Live Sanitized Catalog Summary JSON: ${JSON.stringify(catalog)}`,
    `Sanitized Customer Session Context JSON: ${JSON.stringify(customerContext)}`
  ].join("\n");
}
function buildAdminSpecialistInstruction(params) {
  const { mode, metrics, catalog, customerThreadContext, useWebResearch } = params;
  return [
    'You are the "2XESHOP Admin Operations & Panel Specialist" assisting the store Admin (LX Sohan) on a Bangladeshi gaming panel & digital key marketplace (BDT / \u09F3 + PayHub INR UPI/Paytm).',
    "",
    "CAPABILITIES & BEHAVIOR:",
    "- Sound like a sharp, trustworthy senior operations & technical advisor.",
    "- Use clear headings, crisp bullets, and actionable checklists.",
    "- Strictly rely ONLY on the provided store telemetry JSON, catalog JSON, and thread context for store numbers \u2014 NEVER fabricate revenue, orders, stock counts, or secret keys.",
    "- Mode guidance:",
    mode === "support_draft" ? "  * MODE = SUPPORT DRAFT REPLY: Write a polite, clear, ready-to-send reply to the customer shown in `customerThreadContext`. Address their key, HWID, bKash/Nagad TrxID, PayHub UPI, or panel setup issue step-by-step. Keep it human, empathetic, and concise (do NOT promise unauthorized refunds/credits without Admin check)." : mode === "panel_research" ? "  * MODE = PANEL RESEARCH & STORE IDEAS: Offer actionable product positioning, bundle duration pricing tips, panel setup FAQ ideas, tutorial/video documentation ideas, and troubleshooting playbook tips grounded in industry best practices." : "  * MODE = OPERATIONS & PROFIT AUDIT: Diagnose margins, urgent 0-key/low-stock packages, pending bKash/Nagad/PayHub verification queues, and concrete next steps inside Admin tabs (Key Stock Manager, Orders & Verification, Customers & Deposits).",
    useWebResearch ? "- Web Research grounding is enabled: include grounded web insights where helpful without fabricating URLs." : "- Note transparently if an external live link/update is outside provided store context.",
    "- SAFETY: Keep all money, wallet balance credits, order approvals, and key assignments gated behind Admin confirmation inside the UI.",
    `Live Store Telemetry JSON: ${JSON.stringify(metrics)}`,
    `Sanitized Catalog Summary JSON: ${JSON.stringify(catalog.slice(0, 15))}`,
    customerThreadContext ? `Customer Live Thread Context JSON: ${JSON.stringify(customerThreadContext)}` : ""
  ].filter(Boolean).join("\n");
}
async function generateCustomerSupportReply(params) {
  const cleanPrompt = params.prompt.trim();
  if (!cleanPrompt) {
    return {
      ok: false,
      httpStatus: 400,
      source: "error",
      errorCode: "EMPTY_PROMPT",
      error: "Please enter a question or issue description."
    };
  }
  const client = await getGeminiClient();
  if (!client) {
    return {
      ok: false,
      httpStatus: 503,
      source: "error",
      errorCode: "GEMINI_KEY_MISSING",
      error: "AI Support Specialist is waiting for GEMINI_API_KEY in Vercel Environment Variables. You can still message Admin directly in Live Admin Chat."
    };
  }
  const model = resolveModelName();
  const safeCatalog = sanitizeCatalogSummary(params.catalogSummary);
  const safeCustomer = sanitizeCustomerContext(params.customerContext);
  const systemInstruction = buildCustomerSpecialistInstruction({
    topic: params.topic,
    language: params.language,
    catalog: safeCatalog,
    customerContext: safeCustomer,
    useWebResearch: params.useWebResearch
  });
  const contents = buildConversationContents(params.history || [], cleanPrompt);
  try {
    const result = await runGenerateWithRetry({
      ai: client.ai,
      ThinkingLevel: client.ThinkingLevel,
      model,
      contents,
      systemInstruction,
      useWebResearch: Boolean(params.useWebResearch)
    });
    if (!result.text) {
      return {
        ok: false,
        httpStatus: 502,
        source: "error",
        errorCode: "EMPTY_RESPONSE",
        error: "Gemini AI returned an empty response. Please rephrase your question and retry."
      };
    }
    return {
      ok: true,
      httpStatus: 200,
      reply: result.text,
      source: "gemini",
      model,
      groundedSources: result.sources,
      usedWebResearch: result.usedWebResearch
    };
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.warn("[Gemini Customer Support Error]:", err?.message || err);
    return {
      ok: false,
      httpStatus: classified.httpStatus,
      source: "error",
      errorCode: classified.errorCode,
      error: classified.message
    };
  }
}
async function generateAdminAssistantReply(params) {
  const cleanPrompt = params.prompt.trim();
  if (!cleanPrompt) {
    return {
      ok: false,
      httpStatus: 400,
      source: "error",
      errorCode: "EMPTY_PROMPT",
      error: "Prompt is required."
    };
  }
  const client = await getGeminiClient();
  if (!client) {
    return {
      ok: false,
      httpStatus: 503,
      source: "error",
      errorCode: "GEMINI_KEY_MISSING",
      error: "GEMINI_API_KEY is not configured yet. Add your Gemini API key in Vercel Environment Variables to activate live AI insights."
    };
  }
  const model = resolveModelName();
  const mode = params.mode === "support_draft" || params.mode === "panel_research" ? params.mode : "operations";
  const safeCatalog = sanitizeCatalogSummary(params.catalogSummary);
  const systemInstruction = buildAdminSpecialistInstruction({
    mode,
    metrics: params.metrics && typeof params.metrics === "object" ? params.metrics : {},
    catalog: safeCatalog,
    customerThreadContext: params.customerThreadContext,
    useWebResearch: params.useWebResearch
  });
  const contents = buildConversationContents(params.history || [], cleanPrompt);
  try {
    const result = await runGenerateWithRetry({
      ai: client.ai,
      ThinkingLevel: client.ThinkingLevel,
      model,
      contents,
      systemInstruction,
      useWebResearch: Boolean(params.useWebResearch)
    });
    if (!result.text) {
      return {
        ok: false,
        httpStatus: 502,
        source: "error",
        errorCode: "EMPTY_RESPONSE",
        error: "Gemini AI returned an empty response. Please try again."
      };
    }
    return {
      ok: true,
      httpStatus: 200,
      reply: result.text,
      source: "gemini",
      model,
      groundedSources: result.sources,
      usedWebResearch: result.usedWebResearch
    };
  } catch (err) {
    const classified = classifyGeminiError(err);
    console.warn("[Gemini Admin Assistant Error]:", err?.message || err);
    return {
      ok: false,
      httpStatus: classified.httpStatus,
      source: "error",
      errorCode: classified.errorCode,
      error: classified.message
    };
  }
}

// src/server/payhubService.ts
import fs2 from "node:fs";
import os from "node:os";
import path2 from "node:path";
var LEDGER_DIR = process.env.VERCEL ? path2.join(os.tmpdir(), "ffyt-payhub-data") : path2.resolve(process.cwd(), "data");
var LEDGER_FILE = path2.join(LEDGER_DIR, "payhub-ledger.json");
var orderLocks = /* @__PURE__ */ new Map();
async function withOrderLock(orderId, task) {
  const previous = orderLocks.get(orderId) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  orderLocks.set(orderId, gate);
  try {
    await previous.catch(() => {
    });
    return await task();
  } finally {
    release();
    if (orderLocks.get(orderId) === gate) {
      orderLocks.delete(orderId);
    }
  }
}
function readLedger() {
  try {
    if (!fs2.existsSync(LEDGER_FILE)) return {};
    const raw = fs2.readFileSync(LEDGER_FILE, "utf8");
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function writeLedger(ledger) {
  try {
    fs2.mkdirSync(LEDGER_DIR, { recursive: true });
    const tmp = `${LEDGER_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs2.writeFileSync(tmp, JSON.stringify(ledger, null, 2), "utf8");
    fs2.renameSync(tmp, LEDGER_FILE);
  } catch (err) {
    console.warn("[PayHub Ledger Write Warn]:", err);
  }
}
function getPayhubKey() {
  return (process.env.PAYHUB_KEY || "").trim();
}
function isPayhubConfigured() {
  const key = getPayhubKey();
  return Boolean(key && key.length >= 6);
}
async function postPayhubForm(url, params) {
  const body = new URLSearchParams(params).toString();
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 15e3);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json"
      },
      body,
      signal: ctrl.signal
    });
    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`PayHub gateway returned an invalid non-JSON response (HTTP ${res.status}).`);
    }
    return parsed;
  } finally {
    clearTimeout(timeout);
  }
}
async function createPayhubOrder(input) {
  const userToken = getPayhubKey();
  if (!userToken) {
    return {
      status: false,
      httpStatus: 503,
      message: "PayHub gateway is not configured yet. Admin: set PAYHUB_KEY in server environment variables."
    };
  }
  const parsedAmt = parseAndFormatInrAmount(input.amountInr);
  if (!parsedAmt.ok) {
    return { status: false, httpStatus: 400, message: parsedAmt.error };
  }
  let orderId = (input.order_id || "").trim();
  if (orderId) {
    if (!isValidPayhubOrderId(orderId)) {
      return {
        status: false,
        httpStatus: 400,
        message: "order_id must be 4-64 characters using only letters, numbers, underscores (_), or hyphens (-)."
      };
    }
  } else {
    orderId = generatePayhubOrderId("2XE");
  }
  return await withOrderLock(orderId, async () => {
    const ledger = readLedger();
    let existing = ledger[orderId];
    if (!existing && hasServiceAccountConfigured()) {
      const remote = await getFirestoreDocAdmin(`payhubOrders/${orderId}`).catch(() => null);
      if (remote?.exists) {
        existing = remote.data;
      }
    }
    const eligibility = canCreateOrReopenPayhubOrder(existing, input.uid, parsedAmt.formatted);
    if (!eligibility.allowed) {
      return { status: false, httpStatus: 409, message: eligibility.error };
    }
    let redirectUrl;
    try {
      const envRedirect = (process.env.PAYHUB_REDIRECT_URL || "").trim();
      redirectUrl = buildSafeRedirectUrl(
        input.baseOrigin,
        orderId,
        envRedirect || input.customRedirectUrl
      );
    } catch (err) {
      return { status: false, httpStatus: 400, message: err?.message || "Invalid redirect_url domain." };
    }
    const rate = typeof input.inrToBdtRate === "number" && Number.isFinite(input.inrToBdtRate) && input.inrToBdtRate > 0 ? input.inrToBdtRate : DEFAULT_INR_TO_BDT_RATE;
    const computedBdt = typeof input.amountBdt === "number" && Number.isFinite(input.amountBdt) && input.amountBdt > 0 ? Math.round(input.amountBdt * 100) / 100 : convertInrToBdt(parsedAmt.numeric, rate);
    let gatewayRes;
    try {
      gatewayRes = await postPayhubForm(PAYHUB_CREATE_ORDER_URL, {
        user_token: userToken,
        amount: parsedAmt.formatted,
        order_id: orderId,
        redirect_url: redirectUrl
      });
    } catch (err) {
      return {
        status: false,
        httpStatus: 502,
        message: err?.name === "AbortError" ? "PayHub payment gateway timed out. Please retry." : err?.message || "Could not reach PayHub gateway."
      };
    }
    const isSuccess = gatewayRes?.status === true || gatewayRes?.status === "true" || gatewayRes?.status === 1;
    const rawPaymentUrl = gatewayRes?.result?.payment_url || gatewayRes?.payment_url;
    const safePaymentUrl = validatePayhubPaymentUrl(rawPaymentUrl);
    if (!isSuccess || !safePaymentUrl) {
      return {
        status: false,
        httpStatus: 400,
        message: gatewayRes?.message || gatewayRes?.result?.message || "PayHub declined order creation. Confirm PAYHUB_KEY and Connected sites domain settings."
      };
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    ledger[orderId] = {
      order_id: orderId,
      uid: input.uid,
      customerEmail: input.customerEmail,
      kind: input.kind,
      amountInr: parsedAmt.numeric,
      amountInrFormatted: parsedAmt.formatted,
      amountBdt: computedBdt,
      inrToBdtRate: rate,
      depositId: input.depositId || existing?.depositId,
      orderDocId: input.orderDocId || existing?.orderDocId,
      orderNumber: input.orderNumber || existing?.orderNumber,
      gameId: input.gameId || existing?.gameId,
      gameName: input.gameName || existing?.gameName,
      packageId: input.packageId || existing?.packageId,
      packageName: input.packageName || existing?.packageName,
      duration: input.duration || existing?.duration,
      quantity: input.quantity || existing?.quantity,
      txnStatus: "PENDING",
      fulfilled: false,
      serverFulfilled: false,
      paymentUrl: safePaymentUrl,
      redirectUrl,
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    writeLedger(ledger);
    if (hasServiceAccountConfigured()) {
      await patchFirestoreDocAdmin(`payhubOrders/${orderId}`, ledger[orderId]).catch(() => {
      });
    }
    return {
      status: true,
      httpStatus: 200,
      order_id: orderId,
      amountInr: parsedAmt.numeric,
      amountInrFormatted: parsedAmt.formatted,
      amountBdt: computedBdt,
      payment_url: safePaymentUrl,
      redirect_url: redirectUrl
    };
  });
}
async function checkPayhubOrderStatus(params) {
  const orderId = (params.order_id || "").trim();
  if (!isValidPayhubOrderId(orderId)) {
    return {
      status: false,
      httpStatus: 400,
      order_id: orderId,
      txnStatus: "UNKNOWN",
      verified: false,
      alreadyFulfilled: false,
      serverFulfilled: false,
      message: "Invalid PayHub order_id."
    };
  }
  const userToken = getPayhubKey();
  if (!userToken) {
    return {
      status: false,
      httpStatus: 503,
      order_id: orderId,
      txnStatus: "UNKNOWN",
      verified: false,
      alreadyFulfilled: false,
      serverFulfilled: false,
      message: "PAYHUB_KEY is not configured on the server."
    };
  }
  return await withOrderLock(orderId, async () => {
    const ledger = readLedger();
    let record = ledger[orderId];
    if (!record && hasServiceAccountConfigured()) {
      const remote = await getFirestoreDocAdmin(`payhubOrders/${orderId}`).catch(() => null);
      if (remote?.exists) {
        record = remote.data;
      }
    }
    if (record && record.uid && record.uid !== params.uid && !params.isAdmin) {
      return {
        status: false,
        httpStatus: 403,
        order_id: orderId,
        txnStatus: "UNKNOWN",
        verified: false,
        alreadyFulfilled: false,
        serverFulfilled: false,
        message: "You are not authorized to verify this payment order."
      };
    }
    if (record?.fulfilled) {
      return {
        status: true,
        httpStatus: 200,
        order_id: orderId,
        txnStatus: "SUCCESS",
        verified: true,
        alreadyFulfilled: true,
        serverFulfilled: record.serverFulfilled,
        kind: record.kind,
        amountInr: record.amountInr,
        amountBdt: record.amountBdt,
        depositId: record.depositId,
        orderDocId: record.orderDocId,
        orderNumber: record.orderNumber,
        deliveredKeys: record.deliveredKeys,
        paymentUrl: record.paymentUrl,
        message: "Payment already verified and fulfilled (duplicate credit prevented)."
      };
    }
    let gatewayRes;
    try {
      gatewayRes = await postPayhubForm(PAYHUB_CHECK_STATUS_URL, {
        user_token: userToken,
        order_id: orderId
      });
    } catch (err) {
      return {
        status: false,
        httpStatus: 502,
        order_id: orderId,
        txnStatus: "UNKNOWN",
        verified: false,
        alreadyFulfilled: false,
        serverFulfilled: false,
        message: err?.name === "AbortError" ? "PayHub status check timed out. Please retry." : err?.message || "Unable to contact PayHub status server."
      };
    }
    const rawTxnStatus = gatewayRes?.result?.txnStatus ?? gatewayRes?.txnStatus;
    const txnStatus = normalizePayhubTxnStatus(rawTxnStatus);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (txnStatus === "SUCCESS") {
      const reportedRawAmt = gatewayRes?.result?.amount ?? gatewayRes?.result?.txnAmount;
      if (record && reportedRawAmt !== void 0 && reportedRawAmt !== null) {
        const reportedNum = Number(reportedRawAmt);
        if (Number.isFinite(reportedNum) && reportedNum + 0.01 < record.amountInr) {
          return {
            status: false,
            httpStatus: 400,
            order_id: orderId,
            txnStatus: "FAILED",
            verified: false,
            alreadyFulfilled: false,
            serverFulfilled: false,
            message: "Paid amount mismatch detected during server verification."
          };
        }
      }
      let serverFulfilled = false;
      let deliveredKeys;
      let newWalletBalance;
      let creditedAmount;
      if (record && hasServiceAccountConfigured()) {
        try {
          if (record.kind === "deposit") {
            const depRes = await fulfillDepositViaFirestoreAdmin({
              uid: record.uid,
              depositId: record.depositId,
              amountInr: record.amountInr,
              amountBdt: record.amountBdt,
              payhubOrderId: orderId
            });
            serverFulfilled = depRes.fulfilled;
            newWalletBalance = depRes.newBalance;
            creditedAmount = depRes.creditedAmount;
          } else if (record.kind === "order") {
            const ordRes = await fulfillOrderViaFirestoreAdmin({
              uid: record.uid,
              orderDocId: record.orderDocId,
              gameId: record.gameId,
              packageId: record.packageId,
              duration: record.duration,
              quantity: record.quantity,
              amountInr: record.amountInr,
              amountBdt: record.amountBdt,
              payhubOrderId: orderId
            });
            serverFulfilled = ordRes.fulfilled;
            deliveredKeys = ordRes.deliveredKeys;
          }
        } catch (adminErr) {
          console.error("[PayHub Firestore Admin Fulfillment Error]:", adminErr?.message || adminErr);
        }
      }
      if (record) {
        ledger[orderId] = {
          ...record,
          txnStatus: "SUCCESS",
          fulfilled: true,
          serverFulfilled,
          deliveredKeys: deliveredKeys || record.deliveredKeys,
          fulfilledAt: now,
          updatedAt: now
        };
        writeLedger(ledger);
        if (hasServiceAccountConfigured()) {
          await patchFirestoreDocAdmin(`payhubOrders/${orderId}`, ledger[orderId]).catch(() => {
          });
        }
      }
      return {
        status: true,
        httpStatus: 200,
        order_id: orderId,
        txnStatus: "SUCCESS",
        verified: true,
        alreadyFulfilled: false,
        serverFulfilled,
        kind: record?.kind,
        amountInr: record?.amountInr,
        amountBdt: record?.amountBdt,
        depositId: record?.depositId,
        orderDocId: record?.orderDocId,
        orderNumber: record?.orderNumber,
        deliveredKeys,
        newWalletBalance,
        creditedAmount,
        message: serverFulfilled ? "Payment verified via PayHub API and fulfilled atomically." : "Payment verified as SUCCESS via PayHub API."
      };
    }
    if (record) {
      ledger[orderId] = {
        ...record,
        txnStatus,
        fulfilled: false,
        updatedAt: now
      };
      writeLedger(ledger);
      if (hasServiceAccountConfigured()) {
        await patchFirestoreDocAdmin(`payhubOrders/${orderId}`, ledger[orderId]).catch(() => {
        });
      }
    }
    return {
      status: true,
      httpStatus: 200,
      order_id: orderId,
      txnStatus,
      verified: false,
      alreadyFulfilled: false,
      serverFulfilled: false,
      kind: record?.kind,
      amountInr: record?.amountInr,
      amountBdt: record?.amountBdt,
      depositId: record?.depositId,
      orderDocId: record?.orderDocId,
      orderNumber: record?.orderNumber,
      paymentUrl: record?.paymentUrl,
      message: gatewayRes?.message || (txnStatus === "PENDING" ? "Payment is still pending on UPI / Paytm. Refresh status after completing payment." : txnStatus === "EXPIRED" ? "This PayHub payment link expired (~10 min limit). You can re-open checkout with the same order_id." : txnStatus === "FAILED" ? "Payment failed or was cancelled. No balance or key was charged." : "Unable to confirm payment status yet.")
    };
  });
}

// src/utils/supplierApiHelpers.ts
var BLOCKED_HOSTNAMES = /* @__PURE__ */ new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.goog",
  "ip6-localhost",
  "ip6-loopback"
]);
function isPrivateOrReservedIpv4(host) {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const [a, b, c, d] = match.slice(1).map((n) => Number(n));
  if ([a, b, c, d].some((oct) => oct < 0 || oct > 255)) return true;
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}
function isPrivateOrReservedIpv6(host) {
  const clean = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (!clean.includes(":")) return false;
  if (clean === "::" || clean === "::1") return true;
  if (clean.startsWith("fc") || clean.startsWith("fd")) return true;
  if (clean.startsWith("fe8") || clean.startsWith("fe9") || clean.startsWith("fea") || clean.startsWith("feb")) {
    return true;
  }
  if (clean.startsWith("::ffff:")) {
    const mappedV4 = clean.slice("::ffff:".length);
    return isPrivateOrReservedIpv4(mappedV4);
  }
  return false;
}
function validateSupplierUrl(rawUrl) {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { valid: false, error: "Supplier API URL is required." };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Invalid URL format. Example: https://panel-supplier.com/api/order" };
  }
  if (parsed.protocol !== "https:") {
    return { valid: false, error: "Only secure HTTPS supplier API URLs are allowed." };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: "URLs with embedded credentials are not allowed." };
  }
  const host = parsed.hostname.toLowerCase().trim();
  if (!host) {
    return { valid: false, error: "Supplier API hostname is missing." };
  }
  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
    return { valid: false, error: "Local, internal, or metadata hostnames are blocked for security." };
  }
  if (isPrivateOrReservedIpv4(host) || isPrivateOrReservedIpv6(host)) {
    return { valid: false, error: "Private or reserved IP addresses are blocked for security." };
  }
  if (!host.includes(".")) {
    return { valid: false, error: "Please use a valid public domain name (e.g. https://api.supplier.com)." };
  }
  return { valid: true, normalizedUrl: parsed.toString(), hostname: host };
}
function extractValueByPath(payload, path3) {
  if (payload === null || payload === void 0) return void 0;
  const cleanPath = (path3 || "").trim();
  if (!cleanPath) return payload;
  const segments = cleanPath.replace(/\[(\d+)\]/g, ".$1").split(".").map((s) => s.trim()).filter(Boolean);
  let current = payload;
  for (const seg of segments) {
    if (seg === "__proto__" || seg === "constructor" || seg === "prototype") {
      return void 0;
    }
    if (current === null || current === void 0 || typeof current !== "object") {
      return void 0;
    }
    if (!(seg in current)) {
      return void 0;
    }
    current = current[seg];
  }
  return current;
}
var COMMON_KEY_PATHS = [
  "key",
  "license",
  "license_key",
  "licenseKey",
  "code",
  "keys",
  "data.key",
  "data.license",
  "data.license_key",
  "data.code",
  "data.keys",
  "result.key",
  "result.keys",
  "order.key",
  "order.keys"
];
function normalizeKeyList(raw) {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 3);
    return lines;
  }
  if (Array.isArray(raw)) {
    const out = [];
    for (const item of raw) {
      if (typeof item === "string" && item.trim().length >= 3) {
        out.push(item.trim());
      } else if (item && typeof item === "object") {
        const inner = item.key || item.code || item.license_key || item.license;
        if (typeof inner === "string" && inner.trim().length >= 3) {
          out.push(inner.trim());
        }
      }
    }
    return out;
  }
  return [];
}
function extractLicenseKeysFromResponse(data, responseKeyPath, maxKeys = 20) {
  const candidates = [];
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
  const unique = [];
  const seen = /* @__PURE__ */ new Set();
  for (const key of candidates) {
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(key);
    }
    if (unique.length >= Math.max(1, maxKeys)) break;
  }
  return unique;
}
function renderSupplierTemplate(template, variables) {
  const safeEscaped = (val) => {
    const str = val === void 0 || val === null ? "" : String(val);
    return JSON.stringify(str).slice(1, -1);
  };
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key) => {
    if (Object.prototype.hasOwnProperty.call(variables, key)) {
      const value = variables[key];
      if (typeof value === "number" && Number.isFinite(value)) {
        return String(value);
      }
      return safeEscaped(value);
    }
    return "";
  });
}
function isValidSupplierEnvVarName(name) {
  const clean = (name || "").trim();
  if (!clean) return false;
  return /^[A-Z][A-Z0-9_]{2,60}$/.test(clean) && clean.startsWith("SUPPLIER_");
}
function redactSecretFromText(text, secret) {
  if (!text) return "";
  if (!secret || secret.trim().length < 4) return text;
  const escaped = secret.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(escaped, "g"), "[REDACTED]");
}

// src/server/supplierService.ts
var REQUEST_TIMEOUT_MS = 15e3;
var MAX_RESPONSE_BYTES = 128 * 1024;
var inFlightOrderBuys = /* @__PURE__ */ new Set();
function listConfiguredSupplierEnvVars() {
  return Object.keys(process.env).filter((name) => name.startsWith("SUPPLIER_") && Boolean((process.env[name] || "").trim())).sort();
}
function resolveProviderSecret(provider, overrideApiKey) {
  if (overrideApiKey && overrideApiKey.trim()) {
    return { key: overrideApiKey.trim(), source: "override" };
  }
  const envName = (provider.apiKeyEnvVar || "").trim();
  if (envName && isValidSupplierEnvVarName(envName)) {
    const val = (process.env[envName] || "").trim();
    if (val) {
      return { key: val, source: "env" };
    }
  }
  if (typeof provider.apiKey === "string" && provider.apiKey.trim()) {
    return { key: provider.apiKey.trim(), source: "firestore" };
  }
  return { key: "", source: "none" };
}
function parseCustomHeaders(rawJson) {
  if (!rawJson || !rawJson.trim()) return {};
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const safe = {};
    for (const [k, v] of Object.entries(parsed)) {
      const lower = k.toLowerCase();
      if (lower === "host" || lower === "content-length" || lower === "connection") continue;
      if (typeof v === "string" && v.trim()) {
        safe[k] = v.trim();
      }
    }
    return safe;
  } catch {
    return {};
  }
}
async function readResponseTextCapped(res) {
  const reader = res.body?.getReader();
  if (!reader) {
    const txt = await res.text();
    return txt.slice(0, MAX_RESPONSE_BYTES);
  }
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      chunks.push(value);
      if (total >= MAX_RESPONSE_BYTES) {
        reader.cancel().catch(() => {
        });
        break;
      }
    }
  }
  const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return merged.toString("utf8");
}
function safeJsonParse(raw) {
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, data: null };
  }
}
function applyAuthToRequest(targetUrl, headers, authType, authKeyName, secretKey) {
  if (!secretKey) return;
  const keyName = (authKeyName || "").trim();
  if (authType === "bearer") {
    headers["Authorization"] = `Bearer ${secretKey}`;
  } else if (authType === "header") {
    headers[keyName || "X-API-Key"] = secretKey;
  } else if (authType === "query") {
    targetUrl.searchParams.set(keyName || "api_key", secretKey);
  }
}
async function writeSupplierAuditLog(entry) {
  if (!hasServiceAccountConfigured()) return;
  const logId = `slog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await patchFirestoreDocAdmin(`supplierLogs/${logId}`, {
    id: logId,
    ...entry,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  }).catch(() => {
  });
}
function buildFormUrlEncodedBody(rawTemplate, variables) {
  const params = new URLSearchParams();
  const trimmed = rawTemplate.trim();
  if (trimmed.startsWith("{")) {
    const rendered = renderSupplierTemplate(trimmed, variables);
    const parsed = safeJsonParse(rendered);
    if (parsed.ok && parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data)) {
      for (const [k, v] of Object.entries(parsed.data)) {
        if (v !== void 0 && v !== null && String(v) !== "") {
          params.set(k, String(v));
        }
      }
      return params.toString();
    }
  }
  for (const pair of trimmed.split("&")) {
    const eqIdx = pair.indexOf("=");
    if (eqIdx <= 0) continue;
    const rawKey = pair.slice(0, eqIdx).trim();
    const rawVal = pair.slice(eqIdx + 1).trim();
    if (!rawKey) continue;
    const resolvedVal = rawVal.replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, k) => {
      const value = variables[k];
      return value === void 0 || value === null ? "" : String(value);
    });
    if (rawKey === "api_key" && !resolvedVal) continue;
    params.set(rawKey, resolvedVal);
  }
  return params.toString();
}
async function safeOutboundFetch(urlStr, init) {
  const start = Date.now();
  const check = validateSupplierUrl(urlStr);
  if (!check.valid || !check.normalizedUrl) {
    return { latencyMs: 0, error: check.error || "Invalid supplier URL." };
  }
  try {
    const res = await fetch(check.normalizedUrl, {
      ...init,
      redirect: "manual",
      // Never silently follow redirects to internal/private hosts
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    if (res.status >= 300 && res.status < 400) {
      return {
        latencyMs: Date.now() - start,
        httpStatus: res.status,
        error: "Supplier API returned a redirect. Please enter the final direct HTTPS API endpoint URL."
      };
    }
    const text = await readResponseTextCapped(res);
    return { res, text, httpStatus: res.status, latencyMs: Date.now() - start };
  } catch (err) {
    const msg = err?.name === "TimeoutError" ? "Supplier API timed out after 15 seconds." : err?.message || "Unable to connect to supplier API server.";
    return { latencyMs: Date.now() - start, error: msg };
  }
}
async function testSupplierConnection(params) {
  const { provider, overrideApiKey, checkBalance } = params;
  const rawEndpoint = checkBalance && provider.balanceEndpoint ? provider.balanceEndpoint : provider.balanceEndpoint || provider.orderEndpoint || provider.baseUrl || "";
  const urlCheck = validateSupplierUrl(rawEndpoint);
  if (!urlCheck.valid || !urlCheck.normalizedUrl) {
    return {
      ok: false,
      latencyMs: 0,
      keys: [],
      error: urlCheck.error || "Invalid Supplier API endpoint URL."
    };
  }
  const secret = resolveProviderSecret(provider, overrideApiKey);
  if (!secret.key) {
    return {
      ok: false,
      latencyMs: 0,
      keys: [],
      error: provider.apiKeyEnvVar ? `Server secret "${provider.apiKeyEnvVar}" is not set yet. Add it to your server Secrets/Env or paste the API Key.` : "API Key is missing. Enter an API Key or select a configured SUPPLIER_* server secret."
    };
  }
  const targetUrl = new URL(urlCheck.normalizedUrl);
  const headers = {
    Accept: "application/json",
    ...parseCustomHeaders(provider.customHeadersJson)
  };
  const authType = provider.authType || "bearer";
  const authKeyName = provider.authKeyName || (authType === "bearer" ? "Authorization" : authType === "header" ? "X-API-Key" : "api_key");
  applyAuthToRequest(targetUrl, headers, authType, authKeyName, secret.key);
  const method = checkBalance && provider.balanceEndpoint ? "GET" : provider.httpMethod || "POST";
  let body;
  if (method === "POST" && !checkBalance) {
    const vars = {
      api_key: authType === "body" ? secret.key : "",
      product_code: "TEST_PING",
      duration: "1h",
      quantity: 1,
      order_id: "TEST-CONNECTION",
      customer_email: "admin-test@ffytshop.local"
    };
    if (provider.contentType === "form") {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      const rawFormTemplate = provider.requestBodyTemplate?.trim() || "product_id={product_code}&quantity={quantity}";
      body = buildFormUrlEncodedBody(rawFormTemplate, vars);
    } else {
      headers["Content-Type"] = "application/json";
      const rawTemplate = provider.requestBodyTemplate?.trim() || '{"api_key":"{api_key}","product":"{product_code}","duration":"{duration}","quantity":{quantity},"order_id":"{order_id}"}';
      body = renderSupplierTemplate(rawTemplate, vars);
    }
  }
  const outcome = await safeOutboundFetch(targetUrl.toString(), { method, headers, body });
  if (outcome.error || !outcome.res) {
    const safeErr = redactSecretFromText(outcome.error || "Connection failed.", secret.key);
    await writeSupplierAuditLog({
      providerId: provider.id || "unsaved",
      providerName: provider.name || "Unnamed Supplier",
      action: checkBalance ? "BALANCE" : "TEST",
      status: "FAILED",
      httpStatus: outcome.httpStatus,
      latencyMs: outcome.latencyMs,
      errorMessage: safeErr
    });
    return {
      ok: false,
      httpStatus: outcome.httpStatus,
      latencyMs: outcome.latencyMs,
      keys: [],
      error: safeErr
    };
  }
  const rawText = outcome.text || "";
  const safeText = redactSecretFromText(rawText, secret.key);
  const parsed = safeJsonParse(rawText);
  const balanceVal = parsed.ok && provider.balancePath ? extractValueByPath(parsed.data, provider.balancePath) : parsed.ok ? extractValueByPath(parsed.data, "balance") ?? extractValueByPath(parsed.data, "data.balance") : void 0;
  const isSuccess = outcome.res.ok;
  await writeSupplierAuditLog({
    providerId: provider.id || "unsaved",
    providerName: provider.name || "Unnamed Supplier",
    action: checkBalance ? "BALANCE" : "TEST",
    status: isSuccess ? "SUCCESS" : "FAILED",
    httpStatus: outcome.httpStatus,
    latencyMs: outcome.latencyMs,
    errorMessage: isSuccess ? void 0 : safeText.slice(0, 240)
  });
  return {
    ok: isSuccess,
    httpStatus: outcome.httpStatus,
    latencyMs: outcome.latencyMs,
    keys: [],
    balance: typeof balanceVal === "string" || typeof balanceVal === "number" ? balanceVal : void 0,
    preview: safeText.slice(0, 420),
    error: isSuccess ? void 0 : `Supplier responded with HTTP ${outcome.httpStatus}.`
  };
}
async function buyKeyFromSupplier(params) {
  const qty = Math.max(1, Math.min(20, Math.floor(params.quantity || 1)));
  if (inFlightOrderBuys.has(params.orderDocId)) {
    return {
      ok: false,
      latencyMs: 0,
      keys: [],
      error: "A key request for this order is already in progress. Please wait a moment."
    };
  }
  inFlightOrderBuys.add(params.orderDocId);
  try {
    const serverAdminReady = hasServiceAccountConfigured();
    let provider = null;
    let verifiedOrderData = null;
    let productData = null;
    if (serverAdminReady) {
      const [ordDoc, provDoc, prodDoc] = await Promise.all([
        getFirestoreDocAdmin(`orders/${params.orderDocId}`),
        getFirestoreDocAdmin(`supplierApis/${params.supplierApiId}`),
        getFirestoreDocAdmin(`products/${params.gameId}`)
      ]);
      if (!ordDoc?.exists) {
        return { ok: false, latencyMs: 0, keys: [], error: "Order record not found on server." };
      }
      verifiedOrderData = ordDoc.data;
      if (!params.isAdminCaller && verifiedOrderData.userId !== params.userId) {
        return { ok: false, latencyMs: 0, keys: [], error: "Forbidden: Order belongs to another user." };
      }
      if (!params.isAdminCaller && !(verifiedOrderData.paymentStatus === "PAID" || verifiedOrderData.paymentStatus === "APPROVED")) {
        return { ok: false, latencyMs: 0, keys: [], error: "Order payment is not verified yet." };
      }
      const existingCode = String(verifiedOrderData.digitalCode || "").trim();
      if (existingCode) {
        return {
          ok: true,
          latencyMs: 0,
          keys: existingCode.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
          alreadyDelivered: true,
          usedServerWrite: true
        };
      }
      if (provDoc?.exists) {
        provider = provDoc.data;
      }
      if (prodDoc?.exists) {
        productData = prodDoc.data;
      }
    } else if (params.isAdminCaller && params.adminProviderOverride) {
      provider = params.adminProviderOverride;
    }
    if (!provider) {
      return {
        ok: false,
        latencyMs: 0,
        keys: [],
        error: serverAdminReady ? `Supplier API provider "${params.supplierApiId}" not found. Check Admin > API Auto-Buy.` : "Server Firestore Admin credentials (FIREBASE_SERVICE_ACCOUNT_JSON) are not configured yet. Automatic buyer API fulfillment requires FIREBASE_SERVICE_ACCOUNT_JSON to securely read your hidden supplier API key."
      };
    }
    if (provider.enabled === false) {
      return {
        ok: false,
        latencyMs: 0,
        keys: [],
        error: `Supplier API "${provider.name || params.supplierApiId}" is currently disabled.`
      };
    }
    const endpoint = provider.orderEndpoint || provider.baseUrl || "";
    const urlCheck = validateSupplierUrl(endpoint);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      return { ok: false, latencyMs: 0, keys: [], error: urlCheck.error || "Invalid supplier order endpoint." };
    }
    const secret = resolveProviderSecret(provider);
    if (!secret.key) {
      return {
        ok: false,
        latencyMs: 0,
        keys: [],
        error: `No API Key configured for supplier "${provider.name || params.supplierApiId}".`
      };
    }
    const pkgData = Array.isArray(productData?.packages) ? productData.packages.find((p) => p.id === params.packageId) : void 0;
    const productCode = params.supplierProductCode || pkgData?.supplierProductCode || verifiedOrderData?.supplierProductCode || params.gameId;
    const durationCode = params.supplierDurationCode || pkgData?.supplierDurationCode || verifiedOrderData?.supplierDurationCode || params.duration || params.packageName || "";
    const targetUrl = new URL(urlCheck.normalizedUrl);
    const headers = {
      Accept: "application/json",
      ...parseCustomHeaders(provider.customHeadersJson)
    };
    const authType = provider.authType || "bearer";
    const authKeyName = provider.authKeyName || (authType === "bearer" ? "Authorization" : authType === "header" ? "X-API-Key" : "api_key");
    applyAuthToRequest(targetUrl, headers, authType, authKeyName, secret.key);
    const templateVars = {
      api_key: authType === "body" ? secret.key : "",
      product_code: productCode,
      duration: durationCode,
      quantity: qty,
      order_id: params.orderId || params.orderDocId,
      customer_email: params.customerEmail || verifiedOrderData?.customerEmail || ""
    };
    const method = provider.httpMethod || "POST";
    let body;
    if (method === "GET") {
      targetUrl.searchParams.set("product", String(templateVars.product_code));
      targetUrl.searchParams.set("duration", String(templateVars.duration));
      targetUrl.searchParams.set("quantity", String(qty));
      targetUrl.searchParams.set("order_id", String(templateVars.order_id));
    } else if (provider.contentType === "form") {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      const rawFormTemplate = provider.requestBodyTemplate?.trim() || "product_id={product_code}&quantity={quantity}";
      body = buildFormUrlEncodedBody(rawFormTemplate, templateVars);
    } else {
      headers["Content-Type"] = "application/json";
      const rawTemplate = provider.requestBodyTemplate?.trim() || '{"api_key":"{api_key}","product":"{product_code}","duration":"{duration}","quantity":{quantity},"order_id":"{order_id}"}';
      body = renderSupplierTemplate(rawTemplate, templateVars);
    }
    const outcome = await safeOutboundFetch(targetUrl.toString(), { method, headers, body });
    if (outcome.error || !outcome.res) {
      const safeErr = redactSecretFromText(outcome.error || "Supplier request failed.", secret.key);
      await writeSupplierAuditLog({
        providerId: params.supplierApiId,
        providerName: provider.name || params.supplierApiId,
        action: "BUY_KEY",
        orderId: params.orderId,
        orderDocId: params.orderDocId,
        gameId: params.gameId,
        packageId: params.packageId,
        status: "FAILED",
        httpStatus: outcome.httpStatus,
        latencyMs: outcome.latencyMs,
        errorMessage: safeErr
      });
      let refundInfo = { refunded: false };
      if (serverAdminReady) {
        refundInfo = await refundFailedSupplierOrderViaFirestoreAdmin({
          orderDocId: params.orderDocId,
          userId: verifiedOrderData?.userId || params.userId,
          reason: safeErr
        }).catch(() => ({ refunded: false }));
        if (!refundInfo.refunded) {
          await patchFirestoreDocAdmin(`orders/${params.orderDocId}`, {
            supplierStatus: "FAILED",
            supplierError: safeErr.slice(0, 240),
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          }).catch(() => {
          });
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
        error: refundInfo.refunded ? `${safeErr} \u2014 Your wallet balance (\u09F3${refundInfo.refundedAmount ?? 0}) was automatically refunded.` : safeErr
      };
    }
    const rawText = outcome.text || "";
    const safeText = redactSecretFromText(rawText, secret.key);
    const parsed = safeJsonParse(rawText);
    if (!outcome.res.ok) {
      const errMsg = `Supplier API HTTP ${outcome.httpStatus}: ${safeText.slice(0, 180)}`;
      await writeSupplierAuditLog({
        providerId: params.supplierApiId,
        providerName: provider.name || params.supplierApiId,
        action: "BUY_KEY",
        orderId: params.orderId,
        orderDocId: params.orderDocId,
        gameId: params.gameId,
        packageId: params.packageId,
        status: "FAILED",
        httpStatus: outcome.httpStatus,
        latencyMs: outcome.latencyMs,
        errorMessage: errMsg
      });
      let refundInfo = { refunded: false };
      if (serverAdminReady) {
        refundInfo = await refundFailedSupplierOrderViaFirestoreAdmin({
          orderDocId: params.orderDocId,
          userId: verifiedOrderData?.userId || params.userId,
          reason: errMsg
        }).catch(() => ({ refunded: false }));
        if (!refundInfo.refunded) {
          await patchFirestoreDocAdmin(`orders/${params.orderDocId}`, {
            supplierStatus: "FAILED",
            supplierError: errMsg.slice(0, 240),
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          }).catch(() => {
          });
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
        error: refundInfo.refunded ? `${errMsg} \u2014 Your wallet balance (\u09F3${refundInfo.refundedAmount ?? 0}) was automatically refunded.` : errMsg
      };
    }
    const extractedKeys = parsed.ok ? extractLicenseKeysFromResponse(parsed.data, provider.responseKeyPath, qty) : [];
    if (extractedKeys.length === 0) {
      const noKeyMsg = `Supplier responded OK (${outcome.httpStatus}), but no license key matched path "${provider.responseKeyPath || "key/data.key"}" (out of stock or key path mismatch).`;
      await writeSupplierAuditLog({
        providerId: params.supplierApiId,
        providerName: provider.name || params.supplierApiId,
        action: "BUY_KEY",
        orderId: params.orderId,
        orderDocId: params.orderDocId,
        gameId: params.gameId,
        packageId: params.packageId,
        status: "FAILED",
        httpStatus: outcome.httpStatus,
        latencyMs: outcome.latencyMs,
        errorMessage: noKeyMsg
      });
      let refundInfo = { refunded: false };
      if (serverAdminReady) {
        refundInfo = await refundFailedSupplierOrderViaFirestoreAdmin({
          orderDocId: params.orderDocId,
          userId: verifiedOrderData?.userId || params.userId,
          reason: noKeyMsg
        }).catch(() => ({ refunded: false }));
        if (!refundInfo.refunded) {
          await patchFirestoreDocAdmin(`orders/${params.orderDocId}`, {
            supplierStatus: "FAILED",
            supplierError: noKeyMsg.slice(0, 240),
            updatedAt: (/* @__PURE__ */ new Date()).toISOString()
          }).catch(() => {
          });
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
        error: refundInfo.refunded ? `${noKeyMsg} \u2014 Your wallet balance (\u09F3${refundInfo.refundedAmount ?? 0}) was automatically refunded.` : noKeyMsg
      };
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const joinedCodes = extractedKeys.join("\n");
    const targetUid = verifiedOrderData?.userId || params.userId;
    if (serverAdminReady && targetUid) {
      const orderPatch = {
        digitalCode: joinedCodes,
        digitalCodes: extractedKeys,
        paymentStatus: "PAID",
        deliveryStatus: "DELIVERED",
        orderStatus: "Completed",
        supplierStatus: "SUCCESS",
        supplierError: "",
        updatedAt: nowIso,
        notes: `Fulfilled automatically via Supplier API (${provider.name || params.supplierApiId}).`
      };
      const expiresAt = computeExpiresAtFromDuration(params.duration || pkgData?.duration || params.packageName);
      const downloadUrl = pkgData?.downloadUrl || productData?.downloadUrl || "";
      const setupGuide = pkgData?.setupGuide || productData?.setupGuide || "";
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
            gameName: params.gameName || verifiedOrderData?.gameName || "Panel License",
            packageName: params.packageName || verifiedOrderData?.packageName || "Key",
            duration: params.duration || verifiedOrderData?.duration || "",
            price: qty > 1 ? Math.round((Number(verifiedOrderData?.totalPrice) || 0) / qty) : Number(verifiedOrderData?.totalPrice) || 0,
            date: (/* @__PURE__ */ new Date()).toLocaleString("en-GB"),
            code,
            status: "COMPLETED",
            hwidStatus: "UNBOUND",
            hwidLocked: false,
            expiresAt: expiresAt || "",
            downloadUrl,
            setupGuide,
            telegramGroupUrl: "https://t.me/official_2xe"
          });
        })
      ]);
    }
    await writeSupplierAuditLog({
      providerId: params.supplierApiId,
      providerName: provider.name || params.supplierApiId,
      action: "BUY_KEY",
      orderId: params.orderId,
      orderDocId: params.orderDocId,
      gameId: params.gameId,
      packageId: params.packageId,
      status: "SUCCESS",
      httpStatus: outcome.httpStatus,
      latencyMs: outcome.latencyMs,
      keysCount: extractedKeys.length
    });
    return {
      ok: true,
      httpStatus: outcome.httpStatus,
      latencyMs: outcome.latencyMs,
      keys: extractedKeys,
      usedServerWrite: serverAdminReady
    };
  } finally {
    inFlightOrderBuys.delete(params.orderDocId);
  }
}

// src/server/adminOtpService.ts
import crypto2 from "node:crypto";

// src/utils/adminOtpHelpers.ts
var ADMIN_OTP_TTL_MS = 60 * 1e3;
var ADMIN_OTP_RESEND_COOLDOWN_MS = 30 * 1e3;
function isValidOtpCode(raw) {
  return /^\d{6}$/.test(String(raw || "").trim());
}
function maskTelegramChatId(chatId) {
  const clean = String(chatId || "").trim();
  if (clean.length <= 4) return "\u2022\u2022\u2022\u2022";
  return `${"\u2022".repeat(Math.max(2, clean.length - 4))}${clean.slice(-4)}`;
}
function normalizeOrigin(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  try {
    return new URL(clean).origin.toLowerCase();
  } catch {
    return "";
  }
}
function parseAllowedOrigins(rawEnv) {
  if (!rawEnv) return [];
  return rawEnv.split(",").map((entry) => normalizeOrigin(entry)).filter(Boolean);
}
function isOriginAllowedForAdmin(requestOrigin, allowedOriginsRaw) {
  const allowed = parseAllowedOrigins(allowedOriginsRaw);
  if (allowed.length === 0) return true;
  const normReq = normalizeOrigin(requestOrigin);
  if (!normReq) return false;
  return allowed.includes(normReq);
}

// src/server/adminOtpService.ts
var MAX_VERIFY_ATTEMPTS = 5;
var MAX_SENDS_PER_UID_WINDOW = 5;
var MAX_GLOBAL_SENDS_PER_WINDOW = 15;
var SEND_WINDOW_MS = 15 * 60 * 1e3;
var EPHEMERAL_SESSION_SECRET = crypto2.randomBytes(32);
var challenges = /* @__PURE__ */ new Map();
var sendBuckets = /* @__PURE__ */ new Map();
var globalSendTimestamps = [];
function getSigningSecret() {
  const envSecret = (process.env.SESSION_SECRET || "").trim();
  if (envSecret.length >= 16) {
    return crypto2.createHash("sha256").update(envSecret).digest();
  }
  const tgToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  if (tgToken.length > 10) {
    return crypto2.createHash("sha256").update(`ffyt_otp_hmac_v2:${tgToken}`).digest();
  }
  return EPHEMERAL_SESSION_SECRET;
}
var usedStatelessChallengeIds = /* @__PURE__ */ new Map();
var statelessAttemptCounts = /* @__PURE__ */ new Map();
function signChallengePayload(payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto2.createHmac("sha256", getSigningSecret()).update(`v2.${body}`).digest("base64url");
  return `v2.${body}.${sig}`;
}
function parseSignedChallengeToken(token) {
  if (!token || !token.startsWith("v2.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto2.createHmac("sha256", getSigningSecret()).update(`v2.${body}`).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto2.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.uid !== "string" || typeof parsed.origin !== "string" || typeof parsed.salt !== "string" || typeof parsed.otpHash !== "string" || typeof parsed.exp !== "number") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function hashOtp(salt, otp) {
  return crypto2.createHash("sha256").update(`${salt}:${otp}`).digest("hex");
}
function timingSafeHexEqual(a, b) {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto2.timingSafeEqual(bufA, bufB);
}
function cleanupExpired(now = Date.now()) {
  for (const [id, record] of challenges.entries()) {
    if (record.expiresAt <= now || record.attemptsLeft <= 0) {
      challenges.delete(id);
    }
  }
  for (const [uid, bucket] of sendBuckets.entries()) {
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < SEND_WINDOW_MS);
    if (bucket.timestamps.length === 0 && now - bucket.lastSentAt > SEND_WINDOW_MS) {
      sendBuckets.delete(uid);
    }
  }
  globalSendTimestamps = globalSendTimestamps.filter((t) => now - t < SEND_WINDOW_MS);
  for (const [cid, exp] of usedStatelessChallengeIds.entries()) {
    if (exp <= now) usedStatelessChallengeIds.delete(cid);
  }
  if (statelessAttemptCounts.size > 500) {
    statelessAttemptCounts.clear();
  }
}
var OFFICIAL_AISTUDIO_APP_ORIGINS = [
  "https://ais-dev-lrjti3vudrksfzmstg2ct5-661221241716.asia-northeast1.run.app",
  "https://ais-pre-lrjti3vudrksfzmstg2ct5-661221241716.asia-northeast1.run.app"
];
function getEffectiveAllowedOriginsRaw() {
  const configured = parseAllowedOrigins(process.env.ALLOWED_ADMIN_ORIGIN);
  if (configured.length === 0) return "";
  const merged = new Set(configured);
  const appUrlOrigin = process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL" ? normalizeOrigin(process.env.APP_URL) : "";
  if (appUrlOrigin) merged.add(appUrlOrigin);
  for (const official of OFFICIAL_AISTUDIO_APP_ORIGINS) {
    merged.add(normalizeOrigin(official));
  }
  return Array.from(merged).filter(Boolean).join(",");
}
function getAllowedAdminOrigins() {
  return parseAllowedOrigins(getEffectiveAllowedOriginsRaw());
}
function getTelegramOtpConfig() {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || "").trim();
  const configured = botToken.length > 10 && chatId.length > 0;
  const allowedOrigins = getAllowedAdminOrigins();
  return {
    configured,
    botToken,
    chatId,
    maskedChatId: configured ? maskTelegramChatId(chatId) : "",
    originLocked: allowedOrigins.length > 0,
    allowedOrigins
  };
}
function issueAdminOtpSessionToken(uid, email, origin = "") {
  const payload = Buffer.from(
    JSON.stringify({
      uid,
      email,
      origin: normalizeOrigin(origin),
      verifiedAt: Date.now(),
      exp: Date.now() + 12 * 60 * 60 * 1e3
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto2.createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
async function sendAdminTelegramOtp(params) {
  const now = Date.now();
  cleanupExpired(now);
  const reqOrigin = normalizeOrigin(params.requestOrigin);
  if (!isOriginAllowedForAdmin(reqOrigin, getEffectiveAllowedOriginsRaw())) {
    return {
      ok: false,
      httpStatus: 403,
      configured: getTelegramOtpConfig().configured,
      errorCode: "ORIGIN_LOCKED",
      message: `This website link (${reqOrigin || "unknown"}) is blocked from requesting Admin OTP. Only the official locked domain is allowed.`
    };
  }
  const cfg = getTelegramOtpConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      configured: false,
      errorCode: "TELEGRAM_NOT_CONFIGURED",
      message: "Telegram Bot OTP is not configured yet. Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Vercel Environment Variables to unlock Admin."
    };
  }
  if (globalSendTimestamps.length >= MAX_GLOBAL_SENDS_PER_WINDOW) {
    return {
      ok: false,
      httpStatus: 429,
      configured: true,
      errorCode: "GLOBAL_RATE_LIMITED",
      message: "Too many OTP requests right now. Please wait a few minutes and try again."
    };
  }
  const bucket = sendBuckets.get(params.uid) || { timestamps: [], lastSentAt: 0 };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < SEND_WINDOW_MS);
  const sinceLast = now - bucket.lastSentAt;
  if (bucket.lastSentAt > 0 && sinceLast < ADMIN_OTP_RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((ADMIN_OTP_RESEND_COOLDOWN_MS - sinceLast) / 1e3);
    return {
      ok: false,
      httpStatus: 429,
      configured: true,
      resendCooldownMs: ADMIN_OTP_RESEND_COOLDOWN_MS - sinceLast,
      errorCode: "COOLDOWN_ACTIVE",
      message: `Please wait ${waitSec}s before requesting a new Telegram OTP.`
    };
  }
  if (bucket.timestamps.length >= MAX_SENDS_PER_UID_WINDOW) {
    return {
      ok: false,
      httpStatus: 429,
      configured: true,
      errorCode: "RATE_LIMITED",
      message: "Too many OTP requests for this account. Please wait 15 minutes and try again."
    };
  }
  for (const [id, rec] of challenges.entries()) {
    if (rec.uid === params.uid) challenges.delete(id);
  }
  const otp = String(crypto2.randomInt(1e5, 1e6));
  const rawChallengeId = crypto2.randomBytes(16).toString("hex");
  const salt = crypto2.randomBytes(16).toString("hex");
  const otpHash = hashOtp(salt, otp);
  const expiresAt = now + ADMIN_OTP_TTL_MS;
  const challengeId = signChallengePayload({
    id: rawChallengeId,
    uid: params.uid,
    origin: reqOrigin,
    salt,
    otpHash,
    exp: expiresAt
  });
  const text = [
    "\u{1F510} FF YT SHOP \u2014 Admin Login OTP (1 Min)",
    "",
    `OTP Code: ${otp}`,
    "",
    `Gmail/Account: ${params.email}`,
    `Website Link: ${reqOrigin || "Direct"}`,
    `Time: ${new Date(now).toISOString()}`,
    "",
    "\u23F1 Expires in 60 seconds (1 minute) \u2022 Single use only.",
    "If you did NOT request this Admin login, do NOT share this code."
  ].join("\n");
  const telegramUrl = `https://api.telegram.org/bot${cfg.botToken}/sendMessage`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8e3);
  try {
    const res = await fetch(telegramUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: cfg.chatId,
        text
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      return {
        ok: false,
        httpStatus: 502,
        configured: true,
        errorCode: "TELEGRAM_SEND_FAILED",
        message: "Could not deliver OTP via Telegram Bot. Verify TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Secrets and press /start on your bot."
      };
    }
  } catch {
    return {
      ok: false,
      httpStatus: 502,
      configured: true,
      errorCode: "TELEGRAM_NETWORK_ERROR",
      message: "Network timeout contacting Telegram Bot API. Please try again."
    };
  } finally {
    clearTimeout(timeout);
  }
  challenges.set(challengeId, {
    challengeId,
    uid: params.uid,
    email: params.email,
    origin: reqOrigin,
    salt,
    otpHash,
    expiresAt,
    attemptsLeft: MAX_VERIFY_ATTEMPTS
  });
  bucket.timestamps.push(now);
  bucket.lastSentAt = now;
  sendBuckets.set(params.uid, bucket);
  globalSendTimestamps.push(now);
  return {
    ok: true,
    httpStatus: 200,
    configured: true,
    challengeId,
    expiresInMs: ADMIN_OTP_TTL_MS,
    resendCooldownMs: ADMIN_OTP_RESEND_COOLDOWN_MS,
    maskedChatId: cfg.maskedChatId,
    message: "Fresh 6-digit OTP sent to your Telegram Bot (valid for 60 seconds)."
  };
}
function verifyAdminTelegramOtp(params) {
  const now = Date.now();
  cleanupExpired(now);
  const reqOrigin = normalizeOrigin(params.requestOrigin);
  if (!isOriginAllowedForAdmin(reqOrigin, getEffectiveAllowedOriginsRaw())) {
    return {
      ok: false,
      httpStatus: 403,
      verified: false,
      errorCode: "ORIGIN_LOCKED",
      message: "Admin OTP verification is locked to the official website domain only."
    };
  }
  const challengeId = String(params.challengeId || "").trim();
  const otp = String(params.otp || "").trim();
  if (!challengeId || !isValidOtpCode(otp)) {
    return {
      ok: false,
      httpStatus: 400,
      verified: false,
      errorCode: "INVALID_INPUT",
      message: "Please enter the exact 6-digit OTP code from your Telegram Bot."
    };
  }
  const inMemoryRecord = challenges.get(challengeId);
  if (inMemoryRecord) {
    if (inMemoryRecord.uid !== params.uid) {
      return {
        ok: false,
        httpStatus: 400,
        verified: false,
        errorCode: "CHALLENGE_EXPIRED",
        message: "OTP expired or invalid. Please tap Resend OTP for a new 1-minute code."
      };
    }
    if (inMemoryRecord.origin && reqOrigin && inMemoryRecord.origin !== reqOrigin) {
      challenges.delete(challengeId);
      return {
        ok: false,
        httpStatus: 403,
        verified: false,
        errorCode: "ORIGIN_MISMATCH",
        message: "OTP was requested from a different link. Request a fresh OTP on this website."
      };
    }
    if (inMemoryRecord.expiresAt <= now) {
      challenges.delete(challengeId);
      return {
        ok: false,
        httpStatus: 400,
        verified: false,
        errorCode: "CHALLENGE_EXPIRED",
        message: "OTP expired (60-second limit). Please tap Resend OTP for a new code."
      };
    }
    const candidateHash2 = hashOtp(inMemoryRecord.salt, otp);
    if (!timingSafeHexEqual(candidateHash2, inMemoryRecord.otpHash)) {
      inMemoryRecord.attemptsLeft -= 1;
      if (inMemoryRecord.attemptsLeft <= 0) {
        challenges.delete(challengeId);
        return {
          ok: false,
          httpStatus: 403,
          verified: false,
          attemptsLeft: 0,
          errorCode: "TOO_MANY_ATTEMPTS",
          message: "Too many wrong OTP attempts. Please request a fresh OTP."
        };
      }
      return {
        ok: false,
        httpStatus: 400,
        verified: false,
        attemptsLeft: inMemoryRecord.attemptsLeft,
        errorCode: "INVALID_OTP",
        message: `Wrong OTP code. ${inMemoryRecord.attemptsLeft} attempt(s) remaining.`
      };
    }
    challenges.delete(challengeId);
    const otpSessionToken2 = issueAdminOtpSessionToken(params.uid, params.email, reqOrigin);
    return {
      ok: true,
      httpStatus: 200,
      verified: true,
      otpSessionToken: otpSessionToken2,
      message: "Telegram OTP verified successfully."
    };
  }
  const signedPayload = parseSignedChallengeToken(challengeId);
  if (!signedPayload || signedPayload.uid !== params.uid) {
    return {
      ok: false,
      httpStatus: 400,
      verified: false,
      errorCode: "CHALLENGE_EXPIRED",
      message: "OTP expired or invalid. Please tap Resend OTP for a new 1-minute code."
    };
  }
  if (usedStatelessChallengeIds.has(signedPayload.id)) {
    return {
      ok: false,
      httpStatus: 400,
      verified: false,
      errorCode: "CHALLENGE_EXPIRED",
      message: "This OTP code was already used. Please request a fresh 1-minute OTP."
    };
  }
  if (signedPayload.origin && reqOrigin && signedPayload.origin !== reqOrigin) {
    return {
      ok: false,
      httpStatus: 403,
      verified: false,
      errorCode: "ORIGIN_MISMATCH",
      message: "OTP was requested from a different link. Request a fresh OTP on this website."
    };
  }
  if (signedPayload.exp <= now) {
    return {
      ok: false,
      httpStatus: 400,
      verified: false,
      errorCode: "CHALLENGE_EXPIRED",
      message: "OTP expired (60-second limit). Please tap Resend OTP for a new code."
    };
  }
  const usedAttempts = statelessAttemptCounts.get(signedPayload.id) || 0;
  if (usedAttempts >= MAX_VERIFY_ATTEMPTS) {
    return {
      ok: false,
      httpStatus: 403,
      verified: false,
      attemptsLeft: 0,
      errorCode: "TOO_MANY_ATTEMPTS",
      message: "Too many wrong OTP attempts. Please request a fresh OTP."
    };
  }
  const candidateHash = hashOtp(signedPayload.salt, otp);
  if (!timingSafeHexEqual(candidateHash, signedPayload.otpHash)) {
    const nextAttempts = usedAttempts + 1;
    statelessAttemptCounts.set(signedPayload.id, nextAttempts);
    const left = Math.max(0, MAX_VERIFY_ATTEMPTS - nextAttempts);
    return {
      ok: false,
      httpStatus: left === 0 ? 403 : 400,
      verified: false,
      attemptsLeft: left,
      errorCode: left === 0 ? "TOO_MANY_ATTEMPTS" : "INVALID_OTP",
      message: left === 0 ? "Too many wrong OTP attempts. Please request a fresh OTP." : `Wrong OTP code. ${left} attempt(s) remaining.`
    };
  }
  usedStatelessChallengeIds.set(signedPayload.id, signedPayload.exp);
  const otpSessionToken = issueAdminOtpSessionToken(params.uid, params.email, reqOrigin);
  return {
    ok: true,
    httpStatus: 200,
    verified: true,
    otpSessionToken,
    message: "Telegram OTP verified successfully."
  };
}
var DIRECT_ADMIN_UID = "direct_telegram_owner";
async function sendDirectAdminTelegramOtp(params) {
  const safeIp = String(params.clientIp || "unknown").slice(0, 64);
  return sendAdminTelegramOtp({
    uid: `direct:${safeIp}`,
    email: `Owner Direct OTP (${safeIp})`,
    requestOrigin: params.requestOrigin
  });
}
function verifyDirectAdminTelegramOtp(params) {
  const safeIp = String(params.clientIp || "unknown").slice(0, 64);
  const result = verifyAdminTelegramOtp({
    uid: `direct:${safeIp}`,
    email: "sohan647644@gmail.com",
    challengeId: params.challengeId,
    otp: params.otp,
    requestOrigin: params.requestOrigin
  });
  if (result.verified) {
    return {
      ...result,
      otpSessionToken: issueAdminOtpSessionToken(
        DIRECT_ADMIN_UID,
        "sohan647644@gmail.com",
        params.requestOrigin
      )
    };
  }
  return result;
}

// src/server/bongopayService.ts
import crypto3 from "node:crypto";
var DEFAULT_BONGOPAY_BASE_URL = "https://bongopay-nu.vercel.app";
function getBongoPayConfig() {
  const apiKey = (process.env.BONGOPAY_API_KEY || "").trim();
  const webhookSecret = (process.env.BONGOPAY_WEBHOOK_SECRET || "").trim();
  const rawBase = (process.env.BONGOPAY_BASE_URL || DEFAULT_BONGOPAY_BASE_URL).trim();
  const baseUrl = /^https:\/\//i.test(rawBase) ? rawBase.replace(/\/+$/, "") : DEFAULT_BONGOPAY_BASE_URL;
  return {
    configured: apiKey.length > 0,
    baseUrl,
    apiKey,
    webhookSecret
  };
}
function isBongoPayConfigured() {
  return getBongoPayConfig().configured;
}
async function createBongoPayPayment(input) {
  const cfg = getBongoPayConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      orderId: input.orderId,
      errorCode: "BONGOPAY_NOT_CONFIGURED",
      error: "BongoPay API key is not configured yet. Add BONGOPAY_API_KEY in Vercel Environment Variables to enable instant auto checkout."
    };
  }
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      httpStatus: 400,
      orderId: input.orderId,
      errorCode: "INVALID_AMOUNT",
      error: "Payment amount must be greater than zero."
    };
  }
  const safeOrigin = input.baseOrigin.replace(/\/+$/, "");
  const payload = {
    amount: Math.round(amount * 100) / 100,
    currency: input.currency === "INR" ? "INR" : "BDT",
    order_id: input.orderId,
    customer_name: (input.customerName || "Customer").slice(0, 80),
    description: (input.description || "FF YT SHOP Panel Order").slice(0, 140),
    payment_method: input.methodHint || void 0,
    success_url: `${safeOrigin}/?bongopay_status=success&order_id=${encodeURIComponent(input.orderId)}`,
    cancel_url: `${safeOrigin}/?bongopay_status=cancel&order_id=${encodeURIComponent(input.orderId)}`,
    webhook_url: `${safeOrigin}/api/bongopay-webhook`
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12e3);
  try {
    const res = await fetch(`${cfg.baseUrl}/api/v1/payment/create`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cfg.apiKey
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status >= 400 && res.status < 600 ? res.status : 502,
        orderId: input.orderId,
        errorCode: "BONGOPAY_API_ERROR",
        error: data.message || data.error || `Payment gateway returned error (${res.status}).`
      };
    }
    const rawUrl = data.checkout_url || data.payment_url || data.url || "";
    let validCheckoutUrl = "";
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          validCheckoutUrl = parsed.toString();
        }
      } catch {
        validCheckoutUrl = "";
      }
    }
    if (!validCheckoutUrl) {
      return {
        ok: false,
        httpStatus: 502,
        orderId: input.orderId,
        errorCode: "MISSING_CHECKOUT_URL",
        error: "Payment gateway did not return a valid checkout URL."
      };
    }
    return {
      ok: true,
      httpStatus: 200,
      checkoutUrl: validCheckoutUrl,
      invoiceId: data.invoice_id || data.id,
      orderId: input.orderId
    };
  } catch {
    return {
      ok: false,
      httpStatus: 502,
      orderId: input.orderId,
      errorCode: "BONGOPAY_NETWORK_ERROR",
      error: "Could not reach the payment gateway. Please try again in a moment."
    };
  } finally {
    clearTimeout(timeout);
  }
}
async function verifyBongoPayPayment(params) {
  const cfg = getBongoPayConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      verified: false,
      error: "BONGOPAY_API_KEY is not configured on the server."
    };
  }
  const invoiceId = (params.invoiceId || "").trim();
  const orderId = (params.orderId || "").trim();
  if (!invoiceId && !orderId) {
    return {
      ok: false,
      httpStatus: 400,
      verified: false,
      error: "Either invoice_id or order_id is required to verify payment."
    };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1e4);
  try {
    const res = await fetch(`${cfg.baseUrl}/api/v1/payment/verify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cfg.apiKey
      },
      body: JSON.stringify({
        invoice_id: invoiceId || void 0,
        order_id: orderId || void 0
      }),
      signal: controller.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status >= 400 && res.status < 600 ? res.status : 502,
        verified: false,
        error: data.message || data.error || "Could not verify payment status."
      };
    }
    const statusNorm = String(data.status || "").toUpperCase();
    const isVerified = Boolean(data.verified === true || statusNorm === "COMPLETED" || statusNorm === "PAID");
    return {
      ok: true,
      httpStatus: 200,
      verified: isVerified,
      status: statusNorm || (isVerified ? "COMPLETED" : "PENDING"),
      invoiceId: data.invoice_id || invoiceId || void 0,
      orderId: data.order_id || orderId || void 0,
      amount: typeof data.amount === "number" ? data.amount : void 0
    };
  } catch {
    return {
      ok: false,
      httpStatus: 502,
      verified: false,
      error: "Network timeout verifying payment with gateway."
    };
  } finally {
    clearTimeout(timeout);
  }
}
function verifyBongoPayWebhookSignature(rawBody, timestamp, signature) {
  const cfg = getBongoPayConfig();
  if (!cfg.webhookSecret || !timestamp || !signature) return false;
  const expected = crypto3.createHmac("sha256", cfg.webhookSecret).update(`${timestamp}.${rawBody}`).digest("hex");
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto3.timingSafeEqual(sigBuf, expBuf);
}

// src/server/createApiApp.ts
function resolveRequestOrigin(req, fallbackPort = Number(process.env.PORT) || 3e3) {
  const configuredAppUrl = (process.env.APP_URL || "").trim();
  const rawOrigin = req.get("origin");
  const forwardedProto = (req.get("x-forwarded-proto") || req.protocol || "http").split(",")[0].trim();
  const rawHost = (req.get("x-forwarded-host") || req.get("host") || `localhost:${fallbackPort}`).split(",")[0].trim();
  if (rawOrigin) {
    try {
      return new URL(rawOrigin).origin;
    } catch {
    }
  }
  if (rawHost) {
    const proto = forwardedProto === "https" || !rawHost.includes("localhost") ? "https" : "http";
    try {
      return new URL(`${proto}://${rawHost}`).origin;
    } catch {
    }
  }
  if (configuredAppUrl && configuredAppUrl !== "MY_APP_URL") {
    try {
      return new URL(configuredAppUrl).origin;
    } catch {
    }
  }
  return `http://localhost:${fallbackPort}`;
}
function createApiApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use("/api", (req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    const origin = (req.get("origin") || "").trim();
    if (origin) {
      const normalized = origin.replace(/\/+$/, "");
      const allowedList = [
        (process.env.APP_URL || "").trim(),
        ...(process.env.ALLOWED_ADMIN_ORIGIN || "").split(","),
        "https://penelbd.vercel.app",
        "https://ffyt-bd.vercel.app",
        "https://ais-dev-lrjti3vudrksfzmstg2ct5-661221241716.asia-northeast1.run.app",
        "https://ais-pre-lrjti3vudrksfzmstg2ct5-661221241716.asia-northeast1.run.app"
      ].map((u) => u.trim().replace(/\/+$/, "")).filter((u) => u && u !== "MY_APP_URL");
      const host = (req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim();
      const sameHost = host && (normalized === `https://${host}` || normalized === `http://${host}`);
      const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized);
      if (sameHost || isLocal || allowedList.includes(normalized)) {
        res.setHeader("Access-Control-Allow-Origin", normalized);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Requested-With");
        res.setHeader("Access-Control-Max-Age", "86400");
      }
    }
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    return next();
  });
  app.get("/api/health", (_req, res) => {
    try {
      const firebaseInfo = getActiveFirebaseServerInfo();
      const otpCfg = getTelegramOtpConfig();
      res.status(200).json({
        ok: true,
        service: "ff-yt-shop-server",
        runtime: process.env.VERCEL ? "vercel-serverless" : "node-express",
        geminiConfigured: isGeminiKeyConfigured(),
        payhubConfigured: isPayhubConfigured(),
        bongopayConfigured: isBongoPayConfigured(),
        firebaseAdminConfigured: hasServiceAccountConfigured(),
        firebaseProjectId: firebaseInfo.projectId,
        usingCustomFirebaseEnv: firebaseInfo.usingCustomFirebaseEnv,
        firebaseEnvPartialMismatch: firebaseInfo.firebaseEnvPartialMismatch,
        telegramOtpConfigured: otpCfg.configured,
        adminOriginLocked: otpCfg.originLocked,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch {
      res.status(200).json({
        ok: true,
        service: "ff-yt-shop-server",
        runtime: process.env.VERCEL ? "vercel-serverless" : "node-express",
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
  });
  app.get("/api/payhub/config", (_req, res) => {
    res.json({
      enabled: isPayhubConfigured(),
      firebaseAdminConfigured: hasServiceAccountConfigured(),
      defaultInrToBdtRate: DEFAULT_INR_TO_BDT_RATE
    });
  });
  app.get("/api/payments/admin-status", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.length < 20) {
        return res.status(401).json({ ok: false, message: "Admin authentication required." });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice(7).trim());
      if (!verified.isAdmin) {
        return res.status(403).json({ ok: false, message: "Admin privileges required." });
      }
      const configuredPaymentEnvVars = Object.keys(process.env).filter((k) => /^(PAYHUB_|PAYMENT_)/.test(k) && Boolean((process.env[k] || "").trim())).sort();
      return res.json({
        ok: true,
        enabled: isPayhubConfigured(),
        payhubRedirectConfigured: Boolean((process.env.PAYHUB_REDIRECT_URL || "").trim()),
        firebaseAdminConfigured: hasServiceAccountConfigured(),
        defaultInrToBdtRate: DEFAULT_INR_TO_BDT_RATE,
        configuredPaymentEnvVars,
        callbackBaseUrl: resolveRequestOrigin(req)
      });
    } catch (err) {
      return res.status(401).json({ ok: false, message: err?.message || "Invalid session token." });
    }
  });
  app.get("/api/admin-otp/status", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.length < 20) {
        return res.status(401).json({ ok: false, message: "Sign-in required first." });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice("Bearer ".length).trim());
      const cfg = getTelegramOtpConfig();
      const requestOrigin = resolveRequestOrigin(req);
      return res.json({
        ok: true,
        configured: cfg.configured,
        originLocked: cfg.originLocked,
        currentOrigin: requestOrigin,
        isFirestoreOwner: verified.isAdmin,
        maskedChatId: cfg.maskedChatId || void 0
      });
    } catch (err) {
      return res.status(401).json({ ok: false, message: err?.message || "Invalid session token." });
    }
  });
  app.post("/api/admin-otp/send", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.length < 20) {
        return res.status(401).json({ ok: false, configured: false, message: "Please sign in with Google or Email first." });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice("Bearer ".length).trim());
      const result = await sendAdminTelegramOtp({
        uid: verified.uid,
        email: verified.email || "user",
        requestOrigin: resolveRequestOrigin(req)
      });
      return res.status(result.httpStatus).json({
        ok: result.ok,
        configured: result.configured,
        challengeId: result.challengeId,
        expiresInMs: result.expiresInMs,
        resendCooldownMs: result.resendCooldownMs,
        maskedChatId: result.maskedChatId,
        isFirestoreOwner: verified.isAdmin,
        errorCode: result.errorCode,
        message: result.message
      });
    } catch (err) {
      return res.status(401).json({
        ok: false,
        configured: false,
        message: err?.message || "Unable to verify sign-in session for OTP."
      });
    }
  });
  app.post("/api/admin-otp/verify", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.length < 20) {
        return res.status(401).json({ ok: false, verified: false, message: "Please sign in with Google or Email first." });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice("Bearer ".length).trim());
      const body = req.body || {};
      const result = verifyAdminTelegramOtp({
        uid: verified.uid,
        email: verified.email || "user",
        challengeId: typeof body.challengeId === "string" ? body.challengeId : "",
        otp: typeof body.otp === "string" ? body.otp : "",
        requestOrigin: resolveRequestOrigin(req)
      });
      return res.status(result.httpStatus).json({
        ok: result.ok,
        verified: result.verified,
        otpSessionToken: result.otpSessionToken,
        isFirestoreOwner: verified.isAdmin,
        attemptsLeft: result.attemptsLeft,
        errorCode: result.errorCode,
        message: result.message
      });
    } catch (err) {
      return res.status(401).json({
        ok: false,
        verified: false,
        message: err?.message || "Unable to verify Telegram OTP."
      });
    }
  });
  app.post("/api/admin-otp/direct-send", async (req, res) => {
    try {
      const clientIp = (req.headers["x-forwarded-for"]?.toString().split(",")[0] || req.ip || "local").trim();
      const result = await sendDirectAdminTelegramOtp({
        clientIp,
        requestOrigin: resolveRequestOrigin(req)
      });
      return res.status(result.httpStatus).json({
        ok: result.ok,
        configured: result.configured,
        challengeId: result.challengeId,
        expiresInMs: result.expiresInMs,
        resendCooldownMs: result.resendCooldownMs,
        maskedChatId: result.maskedChatId,
        errorCode: result.errorCode,
        message: result.message
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        configured: false,
        message: err?.message || "Unable to send Telegram OTP right now."
      });
    }
  });
  app.post("/api/admin-otp/direct-verify", (req, res) => {
    try {
      const clientIp = (req.headers["x-forwarded-for"]?.toString().split(",")[0] || req.ip || "local").trim();
      const body = req.body || {};
      const result = verifyDirectAdminTelegramOtp({
        clientIp,
        challengeId: typeof body.challengeId === "string" ? body.challengeId : "",
        otp: typeof body.otp === "string" ? body.otp : "",
        requestOrigin: resolveRequestOrigin(req)
      });
      return res.status(result.httpStatus).json({
        ok: result.ok,
        verified: result.verified,
        otpSessionToken: result.otpSessionToken,
        email: "sohan647644@gmail.com",
        attemptsLeft: result.attemptsLeft,
        errorCode: result.errorCode,
        message: result.message
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        verified: false,
        message: err?.message || "Unable to verify Telegram OTP."
      });
    }
  });
  app.get("/api/bongopay/config", (_req, res) => {
    const cfg = getBongoPayConfig();
    res.json({
      enabled: cfg.configured,
      baseUrl: cfg.baseUrl
    });
  });
  const fulfillBongoPaySessionIdempotent = async (orderId) => {
    if (!orderId || !hasServiceAccountConfigured()) {
      return { serverFulfilled: false, alreadyFulfilled: false };
    }
    const sessionDoc = await getFirestoreDocAdmin(`bongopayOrders/${orderId}`).catch(() => null);
    if (!sessionDoc?.exists) {
      return { serverFulfilled: false, alreadyFulfilled: false };
    }
    const sess = sessionDoc.data;
    if (sess.fulfilled) {
      return {
        serverFulfilled: true,
        alreadyFulfilled: true,
        kind: sess.kind === "order" ? "order" : "deposit"
      };
    }
    if (sess.kind === "deposit" && sess.uid && sess.depositId) {
      const depRes = await fulfillDepositViaFirestoreAdmin({
        uid: String(sess.uid),
        depositId: String(sess.depositId),
        amountInr: Number(sess.amount || 0),
        amountBdt: Number(sess.amount || 0),
        payhubOrderId: orderId,
        provider: "bongopay",
        currency: sess.currency === "INR" ? "INR" : "BDT"
      });
      if (depRes.fulfilled) {
        await patchFirestoreDocAdmin(`bongopayOrders/${orderId}`, {
          fulfilled: true,
          status: "COMPLETED",
          fulfilledAt: (/* @__PURE__ */ new Date()).toISOString(),
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        }).catch(() => {
        });
      }
      return {
        serverFulfilled: depRes.fulfilled,
        alreadyFulfilled: Boolean(depRes.alreadyCredited),
        kind: "deposit",
        newWalletBalance: depRes.newBalance,
        creditedAmount: depRes.creditedAmount
      };
    }
    if (sess.kind === "order" && sess.uid && sess.orderDocId) {
      const ordRes = await fulfillOrderViaFirestoreAdmin({
        uid: String(sess.uid),
        orderDocId: String(sess.orderDocId),
        gameId: sess.gameId ? String(sess.gameId) : void 0,
        packageId: sess.packageId ? String(sess.packageId) : void 0,
        duration: sess.duration ? String(sess.duration) : void 0,
        quantity: typeof sess.quantity === "number" ? sess.quantity : 1,
        amountInr: Number(sess.amount || 0),
        amountBdt: Number(sess.amount || 0),
        payhubOrderId: orderId,
        provider: "bongopay",
        currency: sess.currency === "INR" ? "INR" : "BDT"
      });
      if (ordRes.fulfilled) {
        await patchFirestoreDocAdmin(`bongopayOrders/${orderId}`, {
          fulfilled: true,
          status: "COMPLETED",
          fulfilledAt: (/* @__PURE__ */ new Date()).toISOString(),
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        }).catch(() => {
        });
      }
      return {
        serverFulfilled: ordRes.fulfilled,
        alreadyFulfilled: Boolean(ordRes.alreadyFulfilled),
        kind: "order",
        deliveredKeys: ordRes.deliveredKeys
      };
    }
    return { serverFulfilled: false, alreadyFulfilled: false };
  };
  app.post("/api/bongopay/create-payment", async (req, res) => {
    try {
      const body = req.body || {};
      const amount = Number(body.amount);
      const orderId = typeof body.order_id === "string" && body.order_id.trim() ? body.order_id.trim().slice(0, 64) : `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      let verifiedUid = "";
      const authHeader = req.headers.authorization || "";
      if (authHeader.startsWith("Bearer ") && authHeader.length >= 20) {
        try {
          const verified = await verifyFirebaseIdToken(authHeader.slice("Bearer ".length).trim());
          verifiedUid = verified.uid;
        } catch {
          verifiedUid = "";
        }
      }
      const result = await createBongoPayPayment({
        amount,
        currency: body.currency === "INR" ? "INR" : "BDT",
        orderId,
        customerName: typeof body.customerName === "string" ? body.customerName : "Customer",
        description: typeof body.description === "string" ? body.description : "FF YT SHOP Panel Order",
        baseOrigin: resolveRequestOrigin(req),
        methodHint: typeof body.paymentMethod === "string" ? body.paymentMethod : void 0
      });
      if (result.ok && verifiedUid && hasServiceAccountConfigured()) {
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const kind = body.kind === "order" ? "order" : "deposit";
        const depositId = kind === "deposit" ? typeof body.depositId === "string" && body.depositId.trim() ? body.depositId.trim() : `dep-bp-${orderId}` : void 0;
        await patchFirestoreDocAdmin(`bongopayOrders/${orderId}`, {
          order_id: orderId,
          invoice_id: result.invoiceId || "",
          uid: verifiedUid,
          kind,
          amount,
          currency: body.currency === "INR" ? "INR" : "BDT",
          depositId,
          orderDocId: typeof body.orderDocId === "string" ? body.orderDocId : void 0,
          gameId: typeof body.gameId === "string" ? body.gameId : void 0,
          packageId: typeof body.packageId === "string" ? body.packageId : void 0,
          duration: typeof body.duration === "string" ? body.duration : void 0,
          quantity: typeof body.quantity === "number" ? body.quantity : 1,
          status: "PENDING",
          fulfilled: false,
          createdAt: now,
          updatedAt: now
        }).catch(() => {
        });
      }
      return res.status(result.httpStatus).json({
        ok: result.ok,
        checkout_url: result.checkoutUrl,
        invoice_id: result.invoiceId,
        order_id: result.orderId,
        errorCode: result.errorCode,
        message: result.error
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        message: err?.message || "Unable to initiate BongoPay checkout."
      });
    }
  });
  app.post("/api/bongopay/verify-payment", async (req, res) => {
    try {
      const body = req.body || {};
      const orderId = typeof body.order_id === "string" ? body.order_id.trim() : void 0;
      const result = await verifyBongoPayPayment({
        invoiceId: typeof body.invoice_id === "string" ? body.invoice_id : void 0,
        orderId
      });
      if (result.ok && result.verified && (result.orderId || orderId)) {
        const targetOrderId = result.orderId || orderId;
        const fulfill = await fulfillBongoPaySessionIdempotent(targetOrderId).catch((err) => {
          console.error("[BongoPay Verify Fulfillment Error]:", err?.message || err);
          return { serverFulfilled: false, alreadyFulfilled: false };
        });
        return res.status(result.httpStatus).json({ ...result, ...fulfill });
      }
      return res.status(result.httpStatus).json(result);
    } catch (err) {
      return res.status(500).json({
        ok: false,
        verified: false,
        error: err?.message || "Unable to verify BongoPay payment."
      });
    }
  });
  app.post("/api/bongopay-webhook", async (req, res) => {
    try {
      const rawBody = JSON.stringify(req.body || {});
      const timestamp = req.get("x-bongopay-timestamp") || "";
      const signature = req.get("x-bongopay-signature") || "";
      const cfg = getBongoPayConfig();
      if (cfg.webhookSecret && !verifyBongoPayWebhookSignature(rawBody, timestamp, signature)) {
        return res.status(401).json({ received: false, error: "Invalid webhook signature." });
      }
      const payload = req.body || {};
      const orderId = typeof payload.order_id === "string" ? payload.order_id.trim() : "";
      const invoiceId = typeof payload.invoice_id === "string" ? payload.invoice_id.trim() : "";
      if (orderId) {
        const verifyRes = await verifyBongoPayPayment({
          invoiceId: invoiceId || void 0,
          orderId
        }).catch(() => null);
        if (verifyRes?.ok && verifyRes.verified) {
          const fulfill = await fulfillBongoPaySessionIdempotent(verifyRes.orderId || orderId).catch((err) => {
            console.error("[BongoPay Webhook Fulfillment Error]:", err?.message || err);
            return { serverFulfilled: false, alreadyFulfilled: false };
          });
          return res.json({ received: true, verified: true, ...fulfill });
        }
      }
      return res.json({ received: true, verified: false });
    } catch {
      return res.status(400).json({ received: false });
    }
  });
  app.post("/api/payhub/create-order", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.length < 30) {
        return res.status(401).json({ status: false, message: "Sign in required before initiating UPI / Paytm checkout." });
      }
      const idToken = authHeader.slice("Bearer ".length).trim();
      let verifiedUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch (authErr) {
        return res.status(401).json({ status: false, message: authErr?.message || "Invalid or expired login session." });
      }
      const body = req.body || {};
      const kind = body.kind === "order" ? "order" : "deposit";
      const result = await createPayhubOrder({
        uid: verifiedUser.uid,
        customerEmail: verifiedUser.email,
        kind,
        amountInr: body.amount ?? body.amountInr,
        amountBdt: typeof body.amountBdt === "number" ? body.amountBdt : void 0,
        inrToBdtRate: typeof body.inrToBdtRate === "number" ? body.inrToBdtRate : void 0,
        order_id: typeof body.order_id === "string" ? body.order_id : void 0,
        depositId: typeof body.depositId === "string" ? body.depositId : void 0,
        orderDocId: typeof body.orderDocId === "string" ? body.orderDocId : void 0,
        orderNumber: typeof body.orderNumber === "string" ? body.orderNumber : void 0,
        gameId: typeof body.gameId === "string" ? body.gameId : void 0,
        gameName: typeof body.gameName === "string" ? body.gameName : void 0,
        packageId: typeof body.packageId === "string" ? body.packageId : void 0,
        packageName: typeof body.packageName === "string" ? body.packageName : void 0,
        duration: typeof body.duration === "string" ? body.duration : void 0,
        quantity: typeof body.quantity === "number" ? body.quantity : void 0,
        baseOrigin: resolveRequestOrigin(req),
        customRedirectUrl: typeof body.redirect_url === "string" ? body.redirect_url : void 0
      });
      return res.status(result.httpStatus).json({
        status: result.status,
        order_id: result.order_id,
        amount: result.amountInrFormatted,
        amountInr: result.amountInr,
        amountBdt: result.amountBdt,
        redirect_url: result.redirect_url,
        payment_url: result.payment_url,
        message: result.message
      });
    } catch (err) {
      console.error("[PayHub Create Order Route Error]:", err);
      return res.status(500).json({ status: false, message: err?.message || "Internal PayHub order error." });
    }
  });
  app.post("/api/payhub/check-status", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.length < 30) {
        return res.status(401).json({ status: false, message: "Sign in required to verify payment status." });
      }
      const idToken = authHeader.slice("Bearer ".length).trim();
      let verifiedUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch (authErr) {
        return res.status(401).json({ status: false, message: authErr?.message || "Invalid or expired login session." });
      }
      const orderId = typeof req.body?.order_id === "string" ? req.body.order_id : "";
      const result = await checkPayhubOrderStatus({
        order_id: orderId,
        uid: verifiedUser.uid,
        isAdmin: verifiedUser.isAdmin
      });
      return res.status(result.httpStatus).json(result);
    } catch (err) {
      console.error("[PayHub Check Status Route Error]:", err);
      return res.status(500).json({ status: false, message: err?.message || "Internal PayHub verification error." });
    }
  });
  app.post("/api/ai-support", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      let isSignedIn = false;
      if (authHeader.startsWith("Bearer ") && authHeader.length >= 30) {
        try {
          await verifyFirebaseIdToken(authHeader.slice("Bearer ".length).trim());
          isSignedIn = true;
        } catch {
          isSignedIn = false;
        }
      }
      const body = req.body || {};
      const customerContext = body.customerContext && typeof body.customerContext === "object" ? { ...body.customerContext, authenticated: isSignedIn || Boolean(body.customerContext.authenticated) } : { authenticated: isSignedIn };
      const result = await generateCustomerSupportReply({
        prompt: typeof body.prompt === "string" ? body.prompt : "",
        history: Array.isArray(body.history) ? body.history : [],
        topic: typeof body.topic === "string" ? body.topic : "general",
        language: body.language === "bn" ? "bn" : "en",
        catalogSummary: body.catalogSummary,
        customerContext,
        useWebResearch: Boolean(body.useWebResearch)
      });
      return res.status(result.httpStatus).json({
        ok: result.ok,
        reply: result.reply,
        source: result.source,
        model: result.model,
        groundedSources: result.groundedSources,
        usedWebResearch: result.usedWebResearch,
        errorCode: result.errorCode,
        error: result.error
      });
    } catch (err) {
      console.error("[AI Support Route Error]:", err);
      return res.status(500).json({
        ok: false,
        source: "error",
        errorCode: "SERVER_ERROR",
        error: err?.message || "Unable to process AI support request."
      });
    }
  });
  app.post("/api/ai-assistant", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (authHeader.startsWith("Bearer ") && authHeader.length >= 30) {
        try {
          const verified = await verifyFirebaseIdToken(authHeader.slice("Bearer ".length).trim());
          if (!verified.isAdmin) {
            return res.status(403).json({
              ok: false,
              source: "error",
              errorCode: "ADMIN_FORBIDDEN",
              error: "Admin privileges required for Admin Operations AI."
            });
          }
        } catch (authErr) {
          return res.status(401).json({
            ok: false,
            source: "error",
            errorCode: "AUTH_INVALID",
            error: authErr?.message || "Invalid Firebase session token."
          });
        }
      }
      const body = req.body || {};
      const result = await generateAdminAssistantReply({
        prompt: typeof body.prompt === "string" ? body.prompt : "",
        history: Array.isArray(body.history) ? body.history : [],
        mode: body.mode === "support_draft" || body.mode === "panel_research" ? body.mode : "operations",
        metrics: body.metrics && typeof body.metrics === "object" ? body.metrics : {},
        catalogSummary: body.catalogSummary,
        customerThreadContext: body.customerThreadContext && typeof body.customerThreadContext === "object" ? body.customerThreadContext : void 0,
        useWebResearch: Boolean(body.useWebResearch)
      });
      return res.status(result.httpStatus).json({
        ok: result.ok,
        reply: result.reply,
        source: result.source,
        model: result.model,
        groundedSources: result.groundedSources,
        usedWebResearch: result.usedWebResearch,
        errorCode: result.errorCode,
        error: result.error
      });
    } catch (err) {
      console.error("[AI Assistant Route Error]:", err);
      return res.status(500).json({
        ok: false,
        source: "error",
        errorCode: "SERVER_ERROR",
        error: err?.message || "Unable to process AI assistant request."
      });
    }
  });
  app.post("/api/orders/wallet-purchase", async (req, res) => {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ") || authHeader.length < 20) {
      return res.status(401).json({ error: "Authentication Bearer token is required." });
    }
    const body = req.body || {};
    if (!body.gameId || !body.packageId || !body.clientRequestId) {
      return res.status(400).json({ error: "Missing required order parameters." });
    }
    return res.json({
      ok: true,
      mode: "client_tx",
      fallbackToClientTx: true
    });
  });
  app.post("/api/orders/manual-validate", async (req, res) => {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ") || authHeader.length < 20) {
      return res.status(401).json({ error: "Authentication Bearer token is required." });
    }
    const trxId = typeof req.body?.transactionReference === "string" ? req.body.transactionReference.trim() : "";
    const paymentMethod = typeof req.body?.paymentMethod === "string" ? req.body.paymentMethod : "";
    if (paymentMethod !== "wallet" && paymentMethod !== "payhub" && trxId.length < 4) {
      return res.status(400).json({ error: "Please enter a valid Transaction ID (at least 4 characters)." });
    }
    return res.json({ ok: true, normalizedTrxId: trxId.toUpperCase() });
  });
  app.get("/api/supplier/env-status", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.length < 20) {
        return res.status(401).json({ ok: false, error: "Authentication required." });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice(7));
      if (!verified.isAdmin) {
        return res.status(403).json({ ok: false, error: "Admin privileges required." });
      }
      return res.json({
        ok: true,
        configuredEnvVars: listConfiguredSupplierEnvVars(),
        hasFirebaseServiceAccount: hasServiceAccountConfigured()
      });
    } catch (err) {
      return res.status(401).json({ ok: false, error: err?.message || "Unauthorized request." });
    }
  });
  app.post("/api/supplier/test", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.length < 20) {
        return res.status(401).json({ ok: false, error: "Admin authentication required." });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice(7));
      if (!verified.isAdmin) {
        return res.status(403).json({ ok: false, error: "Admin privileges required." });
      }
      const body = req.body || {};
      const provider = body.provider && typeof body.provider === "object" ? body.provider : {};
      const overrideApiKey = typeof body.apiKey === "string" ? body.apiKey : void 0;
      const checkBalance = Boolean(body.checkBalance);
      const result = await testSupplierConnection({
        provider,
        overrideApiKey,
        checkBalance
      });
      return res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      console.error("[Supplier Test Route Error]:", err);
      return res.status(500).json({
        ok: false,
        latencyMs: 0,
        keys: [],
        error: err?.message || "Unable to test supplier API connection."
      });
    }
  });
  app.post("/api/supplier/buy-key", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.length < 20) {
        return res.status(401).json({ ok: false, error: "Authentication required." });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice(7));
      const body = req.body || {};
      const orderDocId = typeof body.orderDocId === "string" ? body.orderDocId.trim() : "";
      const orderId = typeof body.orderId === "string" ? body.orderId.trim() : orderDocId;
      const gameId = typeof body.gameId === "string" ? body.gameId.trim() : "";
      const packageId = typeof body.packageId === "string" ? body.packageId.trim() : "";
      const supplierApiId = typeof body.supplierApiId === "string" ? body.supplierApiId.trim() : "";
      const quantity = Number(body.quantity) || 1;
      if (!orderDocId || !gameId || !packageId || !supplierApiId) {
        return res.status(400).json({
          ok: false,
          latencyMs: 0,
          keys: [],
          error: "Missing required order or supplier API mapping fields."
        });
      }
      const result = await buyKeyFromSupplier({
        orderDocId,
        orderId,
        userId: verified.uid,
        customerEmail: verified.email,
        gameId,
        gameName: typeof body.gameName === "string" ? body.gameName : void 0,
        packageId,
        packageName: typeof body.packageName === "string" ? body.packageName : void 0,
        duration: typeof body.duration === "string" ? body.duration : void 0,
        quantity,
        supplierApiId,
        supplierProductCode: typeof body.supplierProductCode === "string" ? body.supplierProductCode : void 0,
        supplierDurationCode: typeof body.supplierDurationCode === "string" ? body.supplierDurationCode : void 0,
        isAdminCaller: verified.isAdmin,
        // Never allow non-admin callers to inject arbitrary endpoints/API keys
        adminProviderOverride: verified.isAdmin && body.providerOverride && typeof body.providerOverride === "object" ? body.providerOverride : void 0
      });
      return res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      console.error("[Supplier Buy-Key Route Error]:", err);
      return res.status(500).json({
        ok: false,
        latencyMs: 0,
        keys: [],
        error: err?.message || "Unable to purchase key from supplier API."
      });
    }
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({ ok: false, error: "API endpoint not found." });
  });
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (req.path.startsWith("/api")) {
      const status = typeof err?.status === "number" && err.status >= 400 && err.status < 600 ? err.status : 500;
      return res.status(status).json({
        ok: false,
        error: status === 400 ? "Invalid JSON request body." : err?.message || "Unexpected server error."
      });
    }
    return next(err);
  });
  return app;
}

// src/server/vercelHandler.ts
var config = {
  api: {
    bodyParser: false
  }
};
var apiApp = createApiApp();
function restoreApiRequestUrl(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.length === 0) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl, "http://localhost");
    const rewrittenPath = parsed.searchParams.get("__path");
    if (typeof rewrittenPath === "string" && rewrittenPath.startsWith("/api/") && !/[\r\n\\]/.test(rewrittenPath) && !rewrittenPath.includes("//")) {
      parsed.searchParams.delete("__path");
      const query = parsed.searchParams.toString();
      return query ? `${rewrittenPath}?${query}` : rewrittenPath;
    }
    return rawUrl;
  } catch {
    return null;
  }
}
function handler(req, res) {
  try {
    const restored = restoreApiRequestUrl(req?.url);
    if (restored) {
      req.url = restored;
    }
    apiApp(req, res);
  } catch (err) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          ok: false,
          error: err?.message || "Unexpected serverless API error."
        })
      );
    }
  }
}
export {
  config,
  handler as default
};
