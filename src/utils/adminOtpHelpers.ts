/**
 * Pure validation & formatting helpers for Admin Telegram OTP 2FA.
 */

export const ADMIN_OTP_LENGTH = 6;
export const ADMIN_OTP_TTL_MS = 60 * 1000; // Strictly 1 minute (60 seconds)
export const ADMIN_OTP_RESEND_COOLDOWN_MS = 30 * 1000;

export function sanitizeOtpInput(raw: string): string {
  return String(raw || '').replace(/\D/g, '').slice(0, ADMIN_OTP_LENGTH);
}

export function isValidOtpCode(raw: string): boolean {
  return /^\d{6}$/.test(String(raw || '').trim());
}

export function formatOtpCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function maskTelegramChatId(chatId: string): string {
  const clean = String(chatId || '').trim();
  if (clean.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(2, clean.length - 4))}${clean.slice(-4)}`;
}

export function normalizeOrigin(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  try {
    return new URL(clean).origin.toLowerCase();
  } catch {
    return '';
  }
}

export function parseAllowedOrigins(rawEnv?: string): string[] {
  if (!rawEnv) return [];
  return rawEnv
    .split(',')
    .map((entry) => normalizeOrigin(entry))
    .filter(Boolean);
}

export function isOriginAllowedForAdmin(
  requestOrigin: string,
  allowedOriginsRaw?: string
): boolean {
  const allowed = parseAllowedOrigins(allowedOriginsRaw);
  if (allowed.length === 0) return true;
  const normReq = normalizeOrigin(requestOrigin);
  if (!normReq) return false;
  return allowed.includes(normReq);
}
