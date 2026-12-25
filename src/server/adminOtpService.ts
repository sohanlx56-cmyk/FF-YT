import crypto from 'node:crypto';
import {
  ADMIN_OTP_RESEND_COOLDOWN_MS,
  ADMIN_OTP_TTL_MS,
  isOriginAllowedForAdmin,
  isValidOtpCode,
  maskTelegramChatId,
  normalizeOrigin,
  parseAllowedOrigins,
} from '../utils/adminOtpHelpers';

interface StoredOtpChallenge {
  challengeId: string;
  uid: string;
  email: string;
  origin: string;
  salt: string;
  otpHash: string;
  expiresAt: number;
  attemptsLeft: number;
}

interface RateBucket {
  timestamps: number[];
  lastSentAt: number;
}

const MAX_VERIFY_ATTEMPTS = 5;
const MAX_SENDS_PER_UID_WINDOW = 5;
const MAX_GLOBAL_SENDS_PER_WINDOW = 15;
const SEND_WINDOW_MS = 15 * 60 * 1000;
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32);

const challenges = new Map<string, StoredOtpChallenge>();
const sendBuckets = new Map<string, RateBucket>();
let globalSendTimestamps: number[] = [];

function getSigningSecret(): Buffer {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  const tgToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (tgToken.length > 10) {
    return crypto.createHash('sha256').update(`ffyt_otp_hmac_v2:${tgToken}`).digest();
  }
  return EPHEMERAL_SESSION_SECRET;
}

const usedStatelessChallengeIds = new Map<string, number>();
const statelessAttemptCounts = new Map<string, number>();

interface SignedChallengePayload {
  id: string;
  uid: string;
  origin: string;
  salt: string;
  otpHash: string;
  exp: number;
}

function signChallengePayload(payload: SignedChallengePayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`v2.${body}`)
    .digest('base64url');
  return `v2.${body}.${sig}`;
}

function parseSignedChallengeToken(token: string): SignedChallengePayload | null {
  if (!token || !token.startsWith('v2.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`v2.${body}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<SignedChallengePayload>;
    if (
      !parsed ||
      typeof parsed.id !== 'string' ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.origin !== 'string' ||
      typeof parsed.salt !== 'string' ||
      typeof parsed.otpHash !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    return parsed as SignedChallengePayload;
  } catch {
    return null;
  }
}

function hashOtp(salt: string, otp: string): string {
  return crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function cleanupExpired(now = Date.now()): void {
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

const OFFICIAL_AISTUDIO_APP_ORIGINS = [
  'https://ais-dev-lrjti3vudrksfzmstg2ct5-661221241716.asia-northeast1.run.app',
  'https://ais-pre-lrjti3vudrksfzmstg2ct5-661221241716.asia-northeast1.run.app',
];

function getEffectiveAllowedOriginsRaw(): string {
  const configured = parseAllowedOrigins(process.env.ALLOWED_ADMIN_ORIGIN);
  if (configured.length === 0) return '';
  const merged = new Set<string>(configured);
  const appUrlOrigin =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? normalizeOrigin(process.env.APP_URL)
      : '';
  if (appUrlOrigin) merged.add(appUrlOrigin);
  for (const official of OFFICIAL_AISTUDIO_APP_ORIGINS) {
    merged.add(normalizeOrigin(official));
  }
  return Array.from(merged).filter(Boolean).join(',');
}

export function getAllowedAdminOrigins(): string[] {
  return parseAllowedOrigins(getEffectiveAllowedOriginsRaw());
}

export function getTelegramOtpConfig(): {
  configured: boolean;
  botToken: string;
  chatId: string;
  maskedChatId: string;
  originLocked: boolean;
  allowedOrigins: string[];
} {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  const configured = botToken.length > 10 && chatId.length > 0;
  const allowedOrigins = getAllowedAdminOrigins();
  return {
    configured,
    botToken,
    chatId,
    maskedChatId: configured ? maskTelegramChatId(chatId) : '',
    originLocked: allowedOrigins.length > 0,
    allowedOrigins,
  };
}

export function issueAdminOtpSessionToken(
  uid: string,
  email: string,
  origin = ''
): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid,
      email,
      origin: normalizeOrigin(origin),
      verifiedAt: Date.now(),
      exp: Date.now() + 12 * 60 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminOtpSessionToken(
  token: string,
  expectedUid: string,
  expectedOrigin?: string
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      origin?: string;
      exp?: number;
    };
    if (parsed.uid !== expectedUid) return false;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return false;
    if (expectedOrigin) {
      const normExpected = normalizeOrigin(expectedOrigin);
      if (parsed.origin && normExpected && parsed.origin !== normExpected) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export interface SendOtpResult {
  ok: boolean;
  httpStatus: number;
  configured: boolean;
  challengeId?: string;
  expiresInMs?: number;
  resendCooldownMs?: number;
  maskedChatId?: string;
  errorCode?: string;
  message?: string;
}

export async function sendAdminTelegramOtp(params: {
  uid: string;
  email: string;
  requestOrigin?: string;
}): Promise<SendOtpResult> {
  const now = Date.now();
  cleanupExpired(now);

  const reqOrigin = normalizeOrigin(params.requestOrigin);
  if (!isOriginAllowedForAdmin(reqOrigin, getEffectiveAllowedOriginsRaw())) {
    return {
      ok: false,
      httpStatus: 403,
      configured: getTelegramOtpConfig().configured,
      errorCode: 'ORIGIN_LOCKED',
      message: `This website link (${reqOrigin || 'unknown'}) is blocked from requesting Admin OTP. Only the official locked domain is allowed.`,
    };
  }

  const cfg = getTelegramOtpConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      configured: false,
      errorCode: 'TELEGRAM_NOT_CONFIGURED',
      message:
        'Telegram Bot OTP is not configured yet. Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Vercel Environment Variables to unlock Admin.',
    };
  }

  if (globalSendTimestamps.length >= MAX_GLOBAL_SENDS_PER_WINDOW) {
    return {
      ok: false,
      httpStatus: 429,
      configured: true,
      errorCode: 'GLOBAL_RATE_LIMITED',
      message: 'Too many OTP requests right now. Please wait a few minutes and try again.',
    };
  }

  const bucket = sendBuckets.get(params.uid) || { timestamps: [], lastSentAt: 0 };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < SEND_WINDOW_MS);

  const sinceLast = now - bucket.lastSentAt;
  if (bucket.lastSentAt > 0 && sinceLast < ADMIN_OTP_RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((ADMIN_OTP_RESEND_COOLDOWN_MS - sinceLast) / 1000);
    return {
      ok: false,
      httpStatus: 429,
      configured: true,
      resendCooldownMs: ADMIN_OTP_RESEND_COOLDOWN_MS - sinceLast,
      errorCode: 'COOLDOWN_ACTIVE',
      message: `Please wait ${waitSec}s before requesting a new Telegram OTP.`,
    };
  }

  if (bucket.timestamps.length >= MAX_SENDS_PER_UID_WINDOW) {
    return {
      ok: false,
      httpStatus: 429,
      configured: true,
      errorCode: 'RATE_LIMITED',
      message: 'Too many OTP requests for this account. Please wait 15 minutes and try again.',
    };
  }

  // Only latest OTP per UID stays valid
  for (const [id, rec] of challenges.entries()) {
    if (rec.uid === params.uid) challenges.delete(id);
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const rawChallengeId = crypto.randomBytes(16).toString('hex');
  const salt = crypto.randomBytes(16).toString('hex');
  const otpHash = hashOtp(salt, otp);
  const expiresAt = now + ADMIN_OTP_TTL_MS;
  const challengeId = signChallengePayload({
    id: rawChallengeId,
    uid: params.uid,
    origin: reqOrigin,
    salt,
    otpHash,
    exp: expiresAt,
  });

  const text = [
    '🔐 FF YT SHOP — Admin Login OTP (1 Min)',
    '',
    `OTP Code: ${otp}`,
    '',
    `Gmail/Account: ${params.email}`,
    `Website Link: ${reqOrigin || 'Direct'}`,
    `Time: ${new Date(now).toISOString()}`,
    '',
    '⏱ Expires in 60 seconds (1 minute) • Single use only.',
    'If you did NOT request this Admin login, do NOT share this code.',
  ].join('\n');

  const telegramUrl = `https://api.telegram.org/bot${cfg.botToken}/sendMessage`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(telegramUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cfg.chatId,
        text,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        ok: false,
        httpStatus: 502,
        configured: true,
        errorCode: 'TELEGRAM_SEND_FAILED',
        message: 'Could not deliver OTP via Telegram Bot. Verify TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Secrets and press /start on your bot.',
      };
    }
  } catch {
    return {
      ok: false,
      httpStatus: 502,
      configured: true,
      errorCode: 'TELEGRAM_NETWORK_ERROR',
      message: 'Network timeout contacting Telegram Bot API. Please try again.',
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
    attemptsLeft: MAX_VERIFY_ATTEMPTS,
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
    message: 'Fresh 6-digit OTP sent to your Telegram Bot (valid for 60 seconds).',
  };
}

export interface VerifyOtpResult {
  ok: boolean;
  httpStatus: number;
  verified: boolean;
  otpSessionToken?: string;
  attemptsLeft?: number;
  errorCode?: string;
  message: string;
}

export function verifyAdminTelegramOtp(params: {
  uid: string;
  email: string;
  challengeId: string;
  otp: string;
  requestOrigin?: string;
}): VerifyOtpResult {
  const now = Date.now();
  cleanupExpired(now);

  const reqOrigin = normalizeOrigin(params.requestOrigin);
  if (!isOriginAllowedForAdmin(reqOrigin, getEffectiveAllowedOriginsRaw())) {
    return {
      ok: false,
      httpStatus: 403,
      verified: false,
      errorCode: 'ORIGIN_LOCKED',
      message: 'Admin OTP verification is locked to the official website domain only.',
    };
  }

  const challengeId = String(params.challengeId || '').trim();
  const otp = String(params.otp || '').trim();

  if (!challengeId || !isValidOtpCode(otp)) {
    return {
      ok: false,
      httpStatus: 400,
      verified: false,
      errorCode: 'INVALID_INPUT',
      message: 'Please enter the exact 6-digit OTP code from your Telegram Bot.',
    };
  }

  const inMemoryRecord = challenges.get(challengeId);
  if (inMemoryRecord) {
    if (inMemoryRecord.uid !== params.uid) {
      return {
        ok: false,
        httpStatus: 400,
        verified: false,
        errorCode: 'CHALLENGE_EXPIRED',
        message: 'OTP expired or invalid. Please tap Resend OTP for a new 1-minute code.',
      };
    }

    if (inMemoryRecord.origin && reqOrigin && inMemoryRecord.origin !== reqOrigin) {
      challenges.delete(challengeId);
      return {
        ok: false,
        httpStatus: 403,
        verified: false,
        errorCode: 'ORIGIN_MISMATCH',
        message: 'OTP was requested from a different link. Request a fresh OTP on this website.',
      };
    }

    if (inMemoryRecord.expiresAt <= now) {
      challenges.delete(challengeId);
      return {
        ok: false,
        httpStatus: 400,
        verified: false,
        errorCode: 'CHALLENGE_EXPIRED',
        message: 'OTP expired (60-second limit). Please tap Resend OTP for a new code.',
      };
    }

    const candidateHash = hashOtp(inMemoryRecord.salt, otp);
    if (!timingSafeHexEqual(candidateHash, inMemoryRecord.otpHash)) {
      inMemoryRecord.attemptsLeft -= 1;
      if (inMemoryRecord.attemptsLeft <= 0) {
        challenges.delete(challengeId);
        return {
          ok: false,
          httpStatus: 403,
          verified: false,
          attemptsLeft: 0,
          errorCode: 'TOO_MANY_ATTEMPTS',
          message: 'Too many wrong OTP attempts. Please request a fresh OTP.',
        };
      }
      return {
        ok: false,
        httpStatus: 400,
        verified: false,
        attemptsLeft: inMemoryRecord.attemptsLeft,
        errorCode: 'INVALID_OTP',
        message: `Wrong OTP code. ${inMemoryRecord.attemptsLeft} attempt(s) remaining.`,
      };
    }

    challenges.delete(challengeId);
    const otpSessionToken = issueAdminOtpSessionToken(params.uid, params.email, reqOrigin);
    return {
      ok: true,
      httpStatus: 200,
      verified: true,
      otpSessionToken,
      message: 'Telegram OTP verified successfully.',
    };
  }

  // Serverless cross-instance fallback: verify HMAC-signed v2 challenge token
  const signedPayload = parseSignedChallengeToken(challengeId);
  if (!signedPayload || signedPayload.uid !== params.uid) {
    return {
      ok: false,
      httpStatus: 400,
      verified: false,
      errorCode: 'CHALLENGE_EXPIRED',
      message: 'OTP expired or invalid. Please tap Resend OTP for a new 1-minute code.',
    };
  }

  if (usedStatelessChallengeIds.has(signedPayload.id)) {
    return {
      ok: false,
      httpStatus: 400,
      verified: false,
      errorCode: 'CHALLENGE_EXPIRED',
      message: 'This OTP code was already used. Please request a fresh 1-minute OTP.',
    };
  }

  if (signedPayload.origin && reqOrigin && signedPayload.origin !== reqOrigin) {
    return {
      ok: false,
      httpStatus: 403,
      verified: false,
      errorCode: 'ORIGIN_MISMATCH',
      message: 'OTP was requested from a different link. Request a fresh OTP on this website.',
    };
  }

  if (signedPayload.exp <= now) {
    return {
      ok: false,
      httpStatus: 400,
      verified: false,
      errorCode: 'CHALLENGE_EXPIRED',
      message: 'OTP expired (60-second limit). Please tap Resend OTP for a new code.',
    };
  }

  const usedAttempts = statelessAttemptCounts.get(signedPayload.id) || 0;
  if (usedAttempts >= MAX_VERIFY_ATTEMPTS) {
    return {
      ok: false,
      httpStatus: 403,
      verified: false,
      attemptsLeft: 0,
      errorCode: 'TOO_MANY_ATTEMPTS',
      message: 'Too many wrong OTP attempts. Please request a fresh OTP.',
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
      errorCode: left === 0 ? 'TOO_MANY_ATTEMPTS' : 'INVALID_OTP',
      message:
        left === 0
          ? 'Too many wrong OTP attempts. Please request a fresh OTP.'
          : `Wrong OTP code. ${left} attempt(s) remaining.`,
    };
  }

  usedStatelessChallengeIds.set(signedPayload.id, signedPayload.exp);
  const otpSessionToken = issueAdminOtpSessionToken(params.uid, params.email, reqOrigin);
  return {
    ok: true,
    httpStatus: 200,
    verified: true,
    otpSessionToken,
    message: 'Telegram OTP verified successfully.',
  };
}

const DIRECT_ADMIN_UID = 'direct_telegram_owner';

export async function sendDirectAdminTelegramOtp(params: {
  clientIp: string;
  requestOrigin?: string;
}): Promise<SendOtpResult> {
  const safeIp = String(params.clientIp || 'unknown').slice(0, 64);
  return sendAdminTelegramOtp({
    uid: `direct:${safeIp}`,
    email: `Owner Direct OTP (${safeIp})`,
    requestOrigin: params.requestOrigin,
  });
}

export function verifyDirectAdminTelegramOtp(params: {
  clientIp: string;
  challengeId: string;
  otp: string;
  requestOrigin?: string;
}): VerifyOtpResult {
  const safeIp = String(params.clientIp || 'unknown').slice(0, 64);
  const result = verifyAdminTelegramOtp({
    uid: `direct:${safeIp}`,
    email: 'sohan647644@gmail.com',
    challengeId: params.challengeId,
    otp: params.otp,
    requestOrigin: params.requestOrigin,
  });
  if (result.verified) {
    return {
      ...result,
      otpSessionToken: issueAdminOtpSessionToken(
        DIRECT_ADMIN_UID,
        'sohan647644@gmail.com',
        params.requestOrigin
      ),
    };
  }
  return result;
}

