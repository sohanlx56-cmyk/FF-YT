/**
 * Device Hardware ID (HWID) fingerprint & License Expiry Countdown utilities.
 */

export const getOrGenerateDeviceHwid = (): string => {
  try {
    const existing = localStorage.getItem('2xe_device_hwid');
    if (existing && existing.length >= 10) return existing;
    const raw = [
      navigator.platform || 'WEB',
      screen?.width || 1080,
      screen?.height || 1920,
      navigator.language || 'en',
      Math.random().toString(36).substring(2, 8).toUpperCase()
    ].join('|');
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash << 5) - hash + raw.charCodeAt(i);
      hash |= 0;
    }
    const hwid = `HWID-${Math.abs(hash).toString(16).toUpperCase().padStart(6, '0')}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;
    localStorage.setItem('2xe_device_hwid', hwid);
    return hwid;
  } catch {
    return `HWID-DEV-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  }
};

export const parseDurationToMs = (durationStr?: string): number => {
  if (!durationStr) return 24 * 60 * 60 * 1000;
  const clean = durationStr.trim().toLowerCase();
  const numMatch = clean.match(/(\d+)/);
  const num = numMatch ? parseInt(numMatch[1], 10) : 1;

  if (clean.includes('month') || /\b\d+\s*mo\b/.test(clean)) return num * 30 * 24 * 60 * 60 * 1000;
  if (clean.includes('week') || /\b\d+\s*w\b/.test(clean)) return num * 7 * 24 * 60 * 60 * 1000;
  if (clean.includes('day') || /\b\d+\s*d\b/.test(clean)) return num * 24 * 60 * 60 * 1000;
  if (clean.includes('hour') || clean.includes('hr') || /\b\d+\s*h\b/.test(clean)) return num * 60 * 60 * 1000;
  if (clean.includes('min') || /\b\d+\s*m\b/.test(clean)) return num * 60 * 1000;
  return 24 * 60 * 60 * 1000;
};

export const computeExpiresAtFromDuration = (durationStr?: string, fromDate = new Date()): string => {
  const ms = parseDurationToMs(durationStr);
  return new Date(fromDate.getTime() + ms).toISOString();
};

export const formatRemainingValidity = (expiresAt?: string): { text: string; expired: boolean; urgent: boolean } => {
  if (!expiresAt) return { text: 'Not Activated Yet', expired: false, urgent: false };
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (isNaN(diff)) return { text: 'Active License', expired: false, urgent: false };
  if (diff <= 0) return { text: 'Expired', expired: true, urgent: true };

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

  if (days > 0) {
    return { text: `${days}d ${hours}h left`, expired: false, urgent: days < 1 };
  }
  if (hours > 0) {
    return { text: `${hours}h ${mins}m left`, expired: false, urgent: hours < 2 };
  }
  return { text: `${Math.max(1, mins)}m left`, expired: false, urgent: true };
};
