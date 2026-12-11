// server.ts
import "dotenv/config";
import express from "express";
import path2 from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";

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
var certCache = null;
var GOOGLE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var DEFAULT_PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || "xeshop-622db";
var ADMIN_EMAIL = "sohan647644@gmail.com";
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
    throw new Error("Firebase token project audience mismatch.");
  }
  if (payload.iss !== `https://securetoken.google.com/${expectedProjectId}`) {
    throw new Error("Firebase token issuer mismatch.");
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
function parseServiceAccount() {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (!raw) return null;
  try {
    const decoded = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const parsed = JSON.parse(decoded);
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
      return null;
    }
    return {
      project_id: parsed.project_id,
      client_email: parsed.client_email,
      private_key: parsed.private_key.replace(/\\n/g, "\n")
    };
  } catch {
    return null;
  }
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
  const fullName = `projects/${creds.project_id}/databases/(default)/documents/${docPath}`;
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
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/(default)/documents:runQuery`;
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
  const url = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/(default)/documents:commit`;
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
    amountInr: params.amountInr,
    currency: "INR",
    paymentMethod: "payhub",
    method: "payhub",
    transactionReference: params.payhubOrderId,
    payhubOrderId: params.payhubOrderId,
    payhubTxnStatus: "SUCCESS",
    status: "COMPLETED",
    approved: true,
    credited: true,
    bonusAmount,
    creditedAmount: totalCredit,
    verifiedAt: now,
    verifiedBy: "PAYHUB_AUTO_VERIFIED",
    updatedAt: now,
    createdAt: depDoc.data?.createdAt || now
  };
  const userPatchFields = {
    balance: nextBal,
    walletBalance: nextBal,
    updatedAt: now
  };
  const writes = [
    {
      update: {
        name: `projects/${creds.project_id}/databases/(default)/documents/users/${params.uid}`,
        fields: encodeFirestoreFields(userPatchFields)
      },
      updateMask: { fieldPaths: Object.keys(userPatchFields) },
      currentDocument: userDoc.updateTime ? { updateTime: userDoc.updateTime } : { exists: false }
    },
    {
      update: {
        name: `projects/${creds.project_id}/databases/(default)/documents/deposits/${params.depositId}`,
        fields: encodeFirestoreFields(depFields)
      },
      updateMask: { fieldPaths: Object.keys(depFields) },
      currentDocument: depDoc.updateTime ? { updateTime: depDoc.updateTime } : { exists: false }
    },
    {
      update: {
        name: `projects/${creds.project_id}/databases/(default)/documents/users/${params.uid}/deposits/${params.depositId}`,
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
  const accessToken = await getAdminAccessToken(creds);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const orderDoc = await firestoreGetDoc(creds, accessToken, `orders/${params.orderDocId}`);
  if (!orderDoc.exists) {
    return { fulfilled: false };
  }
  if (orderDoc.data.paymentStatus === "PAID" && orderDoc.data.deliveryStatus === "DELIVERED") {
    const existingKeys = Array.isArray(orderDoc.data.digitalCodes) ? orderDoc.data.digitalCodes : orderDoc.data.digitalCode ? [String(orderDoc.data.digitalCode)] : [];
    return { fulfilled: true, deliveredKeys: existingKeys };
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
    paymentMethod: "payhub",
    paymentStatus: "PAID",
    orderStatus: "Completed",
    deliveryStatus: "DELIVERED",
    payhubOrderId: params.payhubOrderId,
    payhubTxnStatus: "SUCCESS",
    amountInr: params.amountInr,
    currency: "INR",
    approvedAt: now,
    approvedBy: "PAYHUB_AUTO_VERIFIED",
    updatedAt: now,
    notes: deliveredCodes.length > 0 ? "UPI / Paytm (PayHub) payment verified & key delivered automatically." : "UPI / Paytm (PayHub) payment verified."
  };
  if (deliveredCodes.length > 0) {
    orderPatch.digitalCode = joinedCode;
    orderPatch.digitalCodes = deliveredCodes;
  }
  const writes = [
    {
      update: {
        name: `projects/${creds.project_id}/databases/(default)/documents/orders/${params.orderDocId}`,
        fields: encodeFirestoreFields(orderPatch)
      },
      updateMask: { fieldPaths: Object.keys(orderPatch) },
      currentDocument: orderDoc.updateTime ? { updateTime: orderDoc.updateTime } : { exists: true }
    },
    {
      update: {
        name: `projects/${creds.project_id}/databases/(default)/documents/users/${params.uid}/orders/${params.orderDocId}`,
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
        name: `projects/${creds.project_id}/databases/(default)/documents/keys/${k.id}`,
        fields: encodeFirestoreFields(keyPatch)
      },
      updateMask: { fieldPaths: Object.keys(keyPatch) },
      currentDocument: k.updateTime ? { updateTime: k.updateTime } : { exists: true }
    });
    writes.push({
      update: {
        name: `projects/${creds.project_id}/databases/(default)/documents/keySlots/${k.id}`,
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
        name: `projects/${creds.project_id}/databases/(default)/documents/users/${params.uid}/keys/${ukId}`,
        fields: encodeFirestoreFields(userKeyFields)
      },
      updateMask: { fieldPaths: Object.keys(userKeyFields) }
    });
  });
  await firestoreCommitWrites(creds, accessToken, writes);
  return { fulfilled: true, deliveredKeys: deliveredCodes };
}

// src/server/geminiService.ts
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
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
function getGeminiClient() {
  if (!isGeminiKeyConfigured()) {
    return null;
  }
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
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
      message: "Gemini API key could not be verified (403/400). Please check GEMINI_API_KEY in Settings > Secrets."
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
  const { ai, model, contents, systemInstruction, useWebResearch } = params;
  const invoke = async (withSearch) => {
    const config = {
      systemInstruction,
      thinkingConfig: {
        thinkingLevel: withSearch ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW
      }
    };
    if (withSearch) {
      config.tools = [{ googleSearch: {} }];
    }
    const timeoutMs = 25e3;
    const response = await Promise.race([
      ai.models.generateContent({
        model,
        contents,
        config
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
    '- bKash & Nagad Manual QR Payments: Customer pays via bKash/Nagad Send Money or QR, enters exact Transaction ID (TrxID) and sender phone, and submits. Status starts as "Payment Verification" (`VERIFICATION_PENDING`). Admin verifies TrxID and approves -> key delivers or wallet credits automatically. Common issues: wrong/typo TrxID, duplicate TrxID rejection, or pending >15 mins -> tell them to verify TrxID spelling in "My Orders" and open Live Admin Chat / Support Ticket with TrxID + screenshot if delayed.',
    '- UPI / Paytm (INR) via PayHub: Customer enters an INR amount (supports decimals like 100 or 100.50), completes payment on the PayHub page, and returns to 2XESHOP with `payhub_order_id` for automatic verification and wallet credit / key delivery. If stuck in PENDING, advise clicking "Check Status" and waiting 1\u20132 minutes; if FAILED or EXPIRED, no balance is added and they can retry safely or contact Support with the PayHub Order ID / UTR.',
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
  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      httpStatus: 503,
      source: "error",
      errorCode: "GEMINI_KEY_MISSING",
      error: "AI Support Specialist is waiting for GEMINI_API_KEY in Settings > Secrets. You can still message Admin directly in Live Admin Chat."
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
      ai,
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
  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      httpStatus: 503,
      source: "error",
      errorCode: "GEMINI_KEY_MISSING",
      error: "GEMINI_API_KEY is not configured yet. Add your Gemini API key in Settings > Secrets to activate live AI insights."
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
      ai,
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
import fs from "node:fs";
import path from "node:path";
var LEDGER_DIR = path.resolve(process.cwd(), "data");
var LEDGER_FILE = path.join(LEDGER_DIR, "payhub-ledger.json");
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
    if (!fs.existsSync(LEDGER_FILE)) return {};
    const raw = fs.readFileSync(LEDGER_FILE, "utf8");
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function writeLedger(ledger) {
  try {
    fs.mkdirSync(LEDGER_DIR, { recursive: true });
    const tmp = `${LEDGER_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2), "utf8");
    fs.renameSync(tmp, LEDGER_FILE);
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
    const existing = ledger[orderId];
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
    const record = ledger[orderId];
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

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path2.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production";
function resolveRequestOrigin(req) {
  const configuredAppUrl = (process.env.APP_URL || "").trim();
  const rawOrigin = req.get("origin");
  const forwardedProto = (req.get("x-forwarded-proto") || req.protocol || "http").split(",")[0].trim();
  const rawHost = (req.get("x-forwarded-host") || req.get("host") || `localhost:${PORT}`).split(",")[0].trim();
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
  return `http://localhost:${PORT}`;
}
async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "2xeshop-server",
      geminiConfigured: isGeminiKeyConfigured(),
      payhubConfigured: isPayhubConfigured(),
      firebaseAdminConfigured: hasServiceAccountConfigured(),
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.get("/api/payhub/config", (_req, res) => {
    res.json({
      enabled: isPayhubConfigured(),
      firebaseAdminConfigured: hasServiceAccountConfigured(),
      defaultInrToBdtRate: DEFAULT_INR_TO_BDT_RATE
    });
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
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path2.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path2.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[2XESHOP] Server running on http://0.0.0.0:${PORT} (${IS_PROD ? "production" : "development"})`);
  });
}
startServer().catch((err) => {
  console.error("[2XESHOP] Failed to start server:", err);
  process.exit(1);
});
