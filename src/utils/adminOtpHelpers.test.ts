import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  ADMIN_OTP_TTL_MS,
  formatOtpCountdown,
  isOriginAllowedForAdmin,
  isValidOtpCode,
  maskTelegramChatId,
  parseAllowedOrigins,
  sanitizeOtpInput,
} from './adminOtpHelpers';
import {
  getTelegramOtpConfig,
  issueAdminOtpSessionToken,
  sendAdminTelegramOtp,
  verifyAdminOtpSessionToken,
  verifyAdminTelegramOtp,
} from '../server/adminOtpService';

test('ADMIN_OTP_TTL_MS is strictly 60 seconds (1 minute)', () => {
  assert.equal(ADMIN_OTP_TTL_MS, 60 * 1000);
});

test('sanitizeOtpInput keeps only up to 6 numeric digits', () => {
  assert.equal(sanitizeOtpInput('12a3-4b5678'), '123456');
  assert.equal(sanitizeOtpInput('  98 76 '), '9876');
  assert.equal(sanitizeOtpInput('abcdef'), '');
});

test('isValidOtpCode accepts strictly 6 digits', () => {
  assert.equal(isValidOtpCode('123456'), true);
  assert.equal(isValidOtpCode('000001'), true);
  assert.equal(isValidOtpCode('12345'), false);
  assert.equal(isValidOtpCode('1234567'), false);
  assert.equal(isValidOtpCode('12a456'), false);
});

test('formatOtpCountdown formats mm:ss accurately', () => {
  assert.equal(formatOtpCountdown(60 * 1000), '01:00');
  assert.equal(formatOtpCountdown(14 * 1000), '00:14');
  assert.equal(formatOtpCountdown(0), '00:00');
  assert.equal(formatOtpCountdown(-5000), '00:00');
});

test('maskTelegramChatId obscures leading characters', () => {
  assert.equal(maskTelegramChatId('123456789'), '•••••6789');
  assert.equal(maskTelegramChatId('-1001234567'), '•••••••4567');
  assert.equal(maskTelegramChatId('1234'), '••••');
});

test('parseAllowedOrigins and isOriginAllowedForAdmin enforce official URL lock', () => {
  const list = parseAllowedOrigins('https://ffytshop.app/path, https://admin.ffytshop.app ');
  assert.deepEqual(list, ['https://ffytshop.app', 'https://admin.ffytshop.app']);

  assert.equal(isOriginAllowedForAdmin('https://old-link.app', ''), true);
  assert.equal(isOriginAllowedForAdmin('https://ffytshop.app', 'https://ffytshop.app'), true);
  assert.equal(isOriginAllowedForAdmin('https://old-link.app', 'https://ffytshop.app'), false);
  assert.equal(isOriginAllowedForAdmin('', 'https://ffytshop.app'), false);
});

test('getTelegramOtpConfig detects missing vs configured secrets', () => {
  const prevToken = process.env.TELEGRAM_BOT_TOKEN;
  const prevChat = process.env.TELEGRAM_CHAT_ID;
  const prevOrigin = process.env.ALLOWED_ADMIN_ORIGIN;
  try {
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
    delete process.env.ALLOWED_ADMIN_ORIGIN;
    assert.equal(getTelegramOtpConfig().configured, false);
    assert.equal(getTelegramOtpConfig().originLocked, false);

    process.env.TELEGRAM_BOT_TOKEN = '123456789:test_bot_token_value';
    process.env.TELEGRAM_CHAT_ID = '987654321';
    process.env.ALLOWED_ADMIN_ORIGIN = 'https://ffytshop.app';
    const cfg = getTelegramOtpConfig();
    assert.equal(cfg.configured, true);
    assert.equal(cfg.originLocked, true);
    assert.equal(cfg.maskedChatId, '•••••4321');
  } finally {
    if (prevToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = prevToken;
    if (prevChat === undefined) delete process.env.TELEGRAM_CHAT_ID;
    else process.env.TELEGRAM_CHAT_ID = prevChat;
    if (prevOrigin === undefined) delete process.env.ALLOWED_ADMIN_ORIGIN;
    else process.env.ALLOWED_ADMIN_ORIGIN = prevOrigin;
  }
});

test('issueAdminOtpSessionToken & verifyAdminOtpSessionToken bind strictly to UID and origin', () => {
  const token = issueAdminOtpSessionToken('admin-uid-1', 'owner@example.com', 'https://ffytshop.app');
  assert.equal(verifyAdminOtpSessionToken(token, 'admin-uid-1', 'https://ffytshop.app'), true);
  assert.equal(verifyAdminOtpSessionToken(token, 'other-uid-2', 'https://ffytshop.app'), false);
  assert.equal(verifyAdminOtpSessionToken(token, 'admin-uid-1', 'https://old-link.app'), false);
  assert.equal(verifyAdminOtpSessionToken(`${token}x`, 'admin-uid-1', 'https://ffytshop.app'), false);
});

test('sendAdminTelegramOtp blocks disallowed origins and fails closed when secrets are absent', async () => {
  const prevToken = process.env.TELEGRAM_BOT_TOKEN;
  const prevChat = process.env.TELEGRAM_CHAT_ID;
  const prevOrigin = process.env.ALLOWED_ADMIN_ORIGIN;
  try {
    process.env.ALLOWED_ADMIN_ORIGIN = 'https://ffytshop.app';
    const blocked = await sendAdminTelegramOtp({
      uid: 'uid-blocked',
      email: 'someone@gmail.com',
      requestOrigin: 'https://old-link.app',
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.httpStatus, 403);
    assert.equal(blocked.errorCode, 'ORIGIN_LOCKED');

    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
    const missing = await sendAdminTelegramOtp({
      uid: 'uid-missing-secrets',
      email: 'owner@gmail.com',
      requestOrigin: 'https://ffytshop.app',
    });
    assert.equal(missing.ok, false);
    assert.equal(missing.configured, false);
    assert.equal(missing.httpStatus, 503);
    assert.equal(missing.errorCode, 'TELEGRAM_NOT_CONFIGURED');
  } finally {
    if (prevToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = prevToken;
    if (prevChat === undefined) delete process.env.TELEGRAM_CHAT_ID;
    else process.env.TELEGRAM_CHAT_ID = prevChat;
    if (prevOrigin === undefined) delete process.env.ALLOWED_ADMIN_ORIGIN;
    else process.env.ALLOWED_ADMIN_ORIGIN = prevOrigin;
  }
});

test('verifyAdminTelegramOtp rejects malformed, locked-origin, or expired challenges', () => {
  const prevOrigin = process.env.ALLOWED_ADMIN_ORIGIN;
  try {
    process.env.ALLOWED_ADMIN_ORIGIN = 'https://ffytshop.app';
    const locked = verifyAdminTelegramOtp({
      uid: 'admin-uid',
      email: 'owner@gmail.com',
      challengeId: 'abc',
      otp: '123456',
      requestOrigin: 'https://old-link.app',
    });
    assert.equal(locked.verified, false);
    assert.equal(locked.errorCode, 'ORIGIN_LOCKED');

    const badInput = verifyAdminTelegramOtp({
      uid: 'admin-uid',
      email: 'owner@gmail.com',
      challengeId: 'abc',
      otp: '12',
      requestOrigin: 'https://ffytshop.app',
    });
    assert.equal(badInput.verified, false);
    assert.equal(badInput.errorCode, 'INVALID_INPUT');

    const missing = verifyAdminTelegramOtp({
      uid: 'admin-uid',
      email: 'owner@gmail.com',
      challengeId: 'non-existent-challenge',
      otp: '123456',
      requestOrigin: 'https://ffytshop.app',
    });
    assert.equal(missing.verified, false);
    assert.equal(missing.errorCode, 'CHALLENGE_EXPIRED');
  } finally {
    if (prevOrigin === undefined) delete process.env.ALLOWED_ADMIN_ORIGIN;
    else process.env.ALLOWED_ADMIN_ORIGIN = prevOrigin;
  }
});

function buildSignedV2Challenge(params: {
  tgToken: string;
  id: string;
  uid: string;
  origin: string;
  otp: string;
  exp: number;
}): string {
  const secret = crypto.createHash('sha256').update(`ffyt_otp_hmac_v2:${params.tgToken}`).digest();
  const salt = '0123456789abcdef0123456789abcdef';
  const otpHash = crypto.createHash('sha256').update(`${salt}:${params.otp}`).digest('hex');
  const body = Buffer.from(
    JSON.stringify({
      id: params.id,
      uid: params.uid,
      origin: params.origin,
      salt,
      otpHash,
      exp: params.exp,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`v2.${body}`).digest('base64url');
  return `v2.${body}.${sig}`;
}

test('verifyAdminTelegramOtp verifies stateless v2 signed challenge tokens across serverless instances', () => {
  const prevToken = process.env.TELEGRAM_BOT_TOKEN;
  const prevSession = process.env.SESSION_SECRET;
  const prevOrigin = process.env.ALLOWED_ADMIN_ORIGIN;
  const testBotToken = '999888777:serverless_test_bot_token_12345';
  try {
    delete process.env.SESSION_SECRET;
    process.env.TELEGRAM_BOT_TOKEN = testBotToken;
    process.env.ALLOWED_ADMIN_ORIGIN = 'https://ffyt-bd.vercel.app';

    const validToken = buildSignedV2Challenge({
      tgToken: testBotToken,
      id: 'stateless-id-1',
      uid: 'owner-uid-1',
      origin: 'https://ffyt-bd.vercel.app',
      otp: '482910',
      exp: Date.now() + 50_000,
    });

    // Wrong UID rejected
    const wrongUid = verifyAdminTelegramOtp({
      uid: 'other-uid',
      email: 'owner@gmail.com',
      challengeId: validToken,
      otp: '482910',
      requestOrigin: 'https://ffyt-bd.vercel.app',
    });
    assert.equal(wrongUid.verified, false);
    assert.equal(wrongUid.errorCode, 'CHALLENGE_EXPIRED');

    // Origin mismatch rejected
    const wrongOrigin = verifyAdminTelegramOtp({
      uid: 'owner-uid-1',
      email: 'owner@gmail.com',
      challengeId: validToken,
      otp: '482910',
      requestOrigin: 'https://ffytshop.app',
    });
    assert.equal(wrongOrigin.verified, false);
    assert.equal(wrongOrigin.errorCode, 'ORIGIN_LOCKED');

    // Tampered signature rejected
    const tampered = verifyAdminTelegramOtp({
      uid: 'owner-uid-1',
      email: 'owner@gmail.com',
      challengeId: `${validToken}z`,
      otp: '482910',
      requestOrigin: 'https://ffyt-bd.vercel.app',
    });
    assert.equal(tampered.verified, false);
    assert.equal(tampered.errorCode, 'CHALLENGE_EXPIRED');

    // Wrong OTP decrements remaining attempts
    const wrongOtp = verifyAdminTelegramOtp({
      uid: 'owner-uid-1',
      email: 'owner@gmail.com',
      challengeId: validToken,
      otp: '000000',
      requestOrigin: 'https://ffyt-bd.vercel.app',
    });
    assert.equal(wrongOtp.verified, false);
    assert.equal(wrongOtp.errorCode, 'INVALID_OTP');
    assert.equal(wrongOtp.attemptsLeft, 4);

    // Valid OTP succeeds without any in-memory entry
    const ok = verifyAdminTelegramOtp({
      uid: 'owner-uid-1',
      email: 'owner@gmail.com',
      challengeId: validToken,
      otp: '482910',
      requestOrigin: 'https://ffyt-bd.vercel.app',
    });
    assert.equal(ok.verified, true);
    assert.equal(typeof ok.otpSessionToken, 'string');
    assert.equal(verifyAdminOtpSessionToken(ok.otpSessionToken!, 'owner-uid-1', 'https://ffyt-bd.vercel.app'), true);

    // Replaying same token fails
    const replay = verifyAdminTelegramOtp({
      uid: 'owner-uid-1',
      email: 'owner@gmail.com',
      challengeId: validToken,
      otp: '482910',
      requestOrigin: 'https://ffyt-bd.vercel.app',
    });
    assert.equal(replay.verified, false);
    assert.equal(replay.errorCode, 'CHALLENGE_EXPIRED');

    // Expired token rejected
    const expiredToken = buildSignedV2Challenge({
      tgToken: testBotToken,
      id: 'stateless-id-expired',
      uid: 'owner-uid-1',
      origin: 'https://ffyt-bd.vercel.app',
      otp: '112233',
      exp: Date.now() - 1000,
    });
    const expired = verifyAdminTelegramOtp({
      uid: 'owner-uid-1',
      email: 'owner@gmail.com',
      challengeId: expiredToken,
      otp: '112233',
      requestOrigin: 'https://ffyt-bd.vercel.app',
    });
    assert.equal(expired.verified, false);
    assert.equal(expired.errorCode, 'CHALLENGE_EXPIRED');
  } finally {
    if (prevToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = prevToken;
    if (prevSession === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSession;
    if (prevOrigin === undefined) delete process.env.ALLOWED_ADMIN_ORIGIN;
    else process.env.ALLOWED_ADMIN_ORIGIN = prevOrigin;
  }
});

