import test from 'node:test';
import assert from 'node:assert/strict';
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
