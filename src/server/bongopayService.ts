import crypto from 'node:crypto';

export const DEFAULT_BONGOPAY_BASE_URL = 'https://bongopay-nu.vercel.app';

export function getBongoPayConfig(): {
  configured: boolean;
  baseUrl: string;
  apiKey: string;
  webhookSecret: string;
} {
  const apiKey = (process.env.BONGOPAY_API_KEY || '').trim();
  const webhookSecret = (process.env.BONGOPAY_WEBHOOK_SECRET || '').trim();
  const rawBase = (process.env.BONGOPAY_BASE_URL || DEFAULT_BONGOPAY_BASE_URL).trim();
  const baseUrl = /^https:\/\//i.test(rawBase)
    ? rawBase.replace(/\/+$/, '')
    : DEFAULT_BONGOPAY_BASE_URL;
  return {
    configured: apiKey.length > 0,
    baseUrl,
    apiKey,
    webhookSecret,
  };
}

export function isBongoPayConfigured(): boolean {
  return getBongoPayConfig().configured;
}

export interface CreateBongoPayInput {
  amount: number;
  currency?: 'BDT' | 'INR';
  orderId: string;
  customerName: string;
  description: string;
  baseOrigin: string;
  methodHint?: string;
}

export interface CreateBongoPayResult {
  ok: boolean;
  httpStatus: number;
  checkoutUrl?: string;
  invoiceId?: string;
  orderId: string;
  error?: string;
  errorCode?: string;
}

export async function createBongoPayPayment(
  input: CreateBongoPayInput
): Promise<CreateBongoPayResult> {
  const cfg = getBongoPayConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      orderId: input.orderId,
      errorCode: 'BONGOPAY_NOT_CONFIGURED',
      error:
        'BongoPay API key is not configured yet. Add BONGOPAY_API_KEY in Vercel Environment Variables to enable instant auto checkout.',
    };
  }

  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      httpStatus: 400,
      orderId: input.orderId,
      errorCode: 'INVALID_AMOUNT',
      error: 'Payment amount must be greater than zero.',
    };
  }

  const safeOrigin = input.baseOrigin.replace(/\/+$/, '');
  const payload = {
    amount: Math.round(amount * 100) / 100,
    currency: input.currency === 'INR' ? 'INR' : 'BDT',
    order_id: input.orderId,
    customer_name: (input.customerName || 'Customer').slice(0, 80),
    description: (input.description || 'FF YT SHOP Panel Order').slice(0, 140),
    payment_method: input.methodHint || undefined,
    success_url: `${safeOrigin}/?bongopay_status=success&order_id=${encodeURIComponent(input.orderId)}`,
    cancel_url: `${safeOrigin}/?bongopay_status=cancel&order_id=${encodeURIComponent(input.orderId)}`,
    webhook_url: `${safeOrigin}/api/bongopay-webhook`,
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(`${cfg.baseUrl}/api/v1/payment/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      checkout_url?: string;
      payment_url?: string;
      url?: string;
      invoice_id?: string;
      id?: string;
      message?: string;
      error?: string;
    };

    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status >= 400 && res.status < 600 ? res.status : 502,
        orderId: input.orderId,
        errorCode: 'BONGOPAY_API_ERROR',
        error: data.message || data.error || `Payment gateway returned error (${res.status}).`,
      };
    }

    const rawUrl = data.checkout_url || data.payment_url || data.url || '';
    let validCheckoutUrl = '';
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          validCheckoutUrl = parsed.toString();
        }
      } catch {
        validCheckoutUrl = '';
      }
    }

    if (!validCheckoutUrl) {
      return {
        ok: false,
        httpStatus: 502,
        orderId: input.orderId,
        errorCode: 'MISSING_CHECKOUT_URL',
        error: 'Payment gateway did not return a valid checkout URL.',
      };
    }

    return {
      ok: true,
      httpStatus: 200,
      checkoutUrl: validCheckoutUrl,
      invoiceId: data.invoice_id || data.id,
      orderId: input.orderId,
    };
  } catch {
    return {
      ok: false,
      httpStatus: 502,
      orderId: input.orderId,
      errorCode: 'BONGOPAY_NETWORK_ERROR',
      error: 'Could not reach the payment gateway. Please try again in a moment.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface VerifyBongoPayResult {
  ok: boolean;
  httpStatus: number;
  verified: boolean;
  status?: string;
  invoiceId?: string;
  orderId?: string;
  amount?: number;
  error?: string;
}

export async function verifyBongoPayPayment(params: {
  invoiceId?: string;
  orderId?: string;
}): Promise<VerifyBongoPayResult> {
  const cfg = getBongoPayConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      httpStatus: 503,
      verified: false,
      error: 'BONGOPAY_API_KEY is not configured on the server.',
    };
  }

  const invoiceId = (params.invoiceId || '').trim();
  const orderId = (params.orderId || '').trim();
  if (!invoiceId && !orderId) {
    return {
      ok: false,
      httpStatus: 400,
      verified: false,
      error: 'Either invoice_id or order_id is required to verify payment.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(`${cfg.baseUrl}/api/v1/payment/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
      },
      body: JSON.stringify({
        invoice_id: invoiceId || undefined,
        order_id: orderId || undefined,
      }),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      verified?: boolean;
      status?: string;
      invoice_id?: string;
      order_id?: string;
      amount?: number;
      message?: string;
      error?: string;
    };

    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status >= 400 && res.status < 600 ? res.status : 502,
        verified: false,
        error: data.message || data.error || 'Could not verify payment status.',
      };
    }

    const statusNorm = String(data.status || '').toUpperCase();
    const isVerified = Boolean(data.verified === true || statusNorm === 'COMPLETED' || statusNorm === 'PAID');

    return {
      ok: true,
      httpStatus: 200,
      verified: isVerified,
      status: statusNorm || (isVerified ? 'COMPLETED' : 'PENDING'),
      invoiceId: data.invoice_id || invoiceId || undefined,
      orderId: data.order_id || orderId || undefined,
      amount: typeof data.amount === 'number' ? data.amount : undefined,
    };
  } catch {
    return {
      ok: false,
      httpStatus: 502,
      verified: false,
      error: 'Network timeout verifying payment with gateway.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function verifyBongoPayWebhookSignature(
  rawBody: string,
  timestamp: string,
  signature: string
): boolean {
  const cfg = getBongoPayConfig();
  if (!cfg.webhookSecret || !timestamp || !signature) return false;
  const expected = crypto
    .createHmac('sha256', cfg.webhookSecret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
