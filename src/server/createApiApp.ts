import express from 'express';
import { DEFAULT_INR_TO_BDT_RATE } from '../utils/payhub';
import {
  fulfillDepositViaFirestoreAdmin,
  fulfillOrderViaFirestoreAdmin,
  getActiveFirebaseServerInfo,
  getFirestoreDocAdmin,
  hasServiceAccountConfigured,
  patchFirestoreDocAdmin,
  verifyFirebaseIdToken,
} from './firebaseRestAdmin';
import {
  generateAdminAssistantReply,
  generateCustomerSupportReply,
  isGeminiKeyConfigured,
} from './geminiService';
import {
  checkPayhubOrderStatus,
  createPayhubOrder,
  isPayhubConfigured,
} from './payhubService';
import {
  buyKeyFromSupplier,
  listConfiguredSupplierEnvVars,
  testSupplierConnection,
} from './supplierService';
import {
  getTelegramOtpConfig,
  sendAdminTelegramOtp,
  sendDirectAdminTelegramOtp,
  verifyAdminTelegramOtp,
  verifyDirectAdminTelegramOtp,
} from './adminOtpService';
import {
  createBongoPayPayment,
  getBongoPayConfig,
  isBongoPayConfigured,
  verifyBongoPayPayment,
  verifyBongoPayWebhookSignature,
} from './bongopayService';

export function resolveRequestOrigin(req: express.Request, fallbackPort = Number(process.env.PORT) || 3000): string {
  const configuredAppUrl = (process.env.APP_URL || '').trim();
  const rawOrigin = req.get('origin');
  const forwardedProto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  const rawHost = (req.get('x-forwarded-host') || req.get('host') || `localhost:${fallbackPort}`).split(',')[0].trim();

  if (rawOrigin) {
    try {
      return new URL(rawOrigin).origin;
    } catch {
      // fall through
    }
  }
  if (rawHost) {
    const proto = forwardedProto === 'https' || !rawHost.includes('localhost') ? 'https' : 'http';
    try {
      return new URL(`${proto}://${rawHost}`).origin;
    } catch {
      // fall through
    }
  }
  if (configuredAppUrl && configuredAppUrl !== 'MY_APP_URL') {
    try {
      return new URL(configuredAppUrl).origin;
    } catch {
      // fall through
    }
  }
  return `http://localhost:${fallbackPort}`;
}

/**
 * Shared Express API app containing all 21 `/api/*` backend routes.
 * Has zero Vite or dotenv imports so it runs identically on:
 * - Node / AI Studio / Render / Railway / VPS (`server.ts`)
 * - Vercel Serverless Functions (`api/index.ts`)
 */
export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Clean CORS, preflight, and security headers for /api/* on both Node and Vercel Serverless
  app.use('/api', (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    const origin = (req.get('origin') || '').trim();
    if (origin) {
      const normalized = origin.replace(/\/+$/, '');
      const allowedList = [
        (process.env.APP_URL || '').trim(),
        ...(process.env.ALLOWED_ADMIN_ORIGIN || '').split(','),
        'https://penelbd.vercel.app',
        'https://ffyt-bd.vercel.app',
        'https://ais-dev-lrjti3vudrksfzmstg2ct5-661221241716.asia-northeast1.run.app',
        'https://ais-pre-lrjti3vudrksfzmstg2ct5-661221241716.asia-northeast1.run.app',
      ]
        .map((u) => u.trim().replace(/\/+$/, ''))
        .filter((u) => u && u !== 'MY_APP_URL');
      const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
      const sameHost = host && (normalized === `https://${host}` || normalized === `http://${host}`);
      const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized);
      if (sameHost || isLocal || allowedList.includes(normalized)) {
        res.setHeader('Access-Control-Allow-Origin', normalized);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
        res.setHeader('Access-Control-Max-Age', '86400');
      }
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  app.get('/api/health', (_req, res) => {
    try {
      const firebaseInfo = getActiveFirebaseServerInfo();
      const otpCfg = getTelegramOtpConfig();
      res.status(200).json({
        ok: true,
        service: 'ff-yt-shop-server',
        runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-express',
        geminiConfigured: isGeminiKeyConfigured(),
        payhubConfigured: isPayhubConfigured(),
        bongopayConfigured: isBongoPayConfigured(),
        firebaseAdminConfigured: hasServiceAccountConfigured(),
        firebaseProjectId: firebaseInfo.projectId,
        usingCustomFirebaseEnv: firebaseInfo.usingCustomFirebaseEnv,
        firebaseEnvPartialMismatch: firebaseInfo.firebaseEnvPartialMismatch,
        telegramOtpConfigured: otpCfg.configured,
        adminOriginLocked: otpCfg.originLocked,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(200).json({
        ok: true,
        service: 'ff-yt-shop-server',
        runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-express',
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.get('/api/payhub/config', (_req, res) => {
    res.json({
      enabled: isPayhubConfigured(),
      firebaseAdminConfigured: hasServiceAccountConfigured(),
      defaultInrToBdtRate: DEFAULT_INR_TO_BDT_RATE,
    });
  });

  app.get('/api/payments/admin-status', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
        return res.status(401).json({ ok: false, message: 'Admin authentication required.' });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice(7).trim());
      if (!verified.isAdmin) {
        return res.status(403).json({ ok: false, message: 'Admin privileges required.' });
      }

      const configuredPaymentEnvVars = Object.keys(process.env)
        .filter((k) => /^(PAYHUB_|PAYMENT_)/.test(k) && Boolean((process.env[k] || '').trim()))
        .sort();

      return res.json({
        ok: true,
        enabled: isPayhubConfigured(),
        payhubRedirectConfigured: Boolean((process.env.PAYHUB_REDIRECT_URL || '').trim()),
        firebaseAdminConfigured: hasServiceAccountConfigured(),
        defaultInrToBdtRate: DEFAULT_INR_TO_BDT_RATE,
        configuredPaymentEnvVars,
        callbackBaseUrl: resolveRequestOrigin(req),
      });
    } catch (err: any) {
      return res.status(401).json({ ok: false, message: err?.message || 'Invalid session token.' });
    }
  });

  // =========================================================================
  // Admin Login Mandatory 1-Min Telegram Bot 2FA OTP Routes
  // =========================================================================
  app.get('/api/admin-otp/status', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
        return res.status(401).json({ ok: false, message: 'Sign-in required first.' });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length).trim());
      const cfg = getTelegramOtpConfig();
      const requestOrigin = resolveRequestOrigin(req);
      return res.json({
        ok: true,
        configured: cfg.configured,
        originLocked: cfg.originLocked,
        currentOrigin: requestOrigin,
        isFirestoreOwner: verified.isAdmin,
        maskedChatId: cfg.maskedChatId || undefined,
      });
    } catch (err: any) {
      return res.status(401).json({ ok: false, message: err?.message || 'Invalid session token.' });
    }
  });

  app.post('/api/admin-otp/send', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
        return res.status(401).json({ ok: false, configured: false, message: 'Please sign in with Google or Email first.' });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length).trim());
      const result = await sendAdminTelegramOtp({
        uid: verified.uid,
        email: verified.email || 'user',
        requestOrigin: resolveRequestOrigin(req),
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
        message: result.message,
      });
    } catch (err: any) {
      return res.status(401).json({
        ok: false,
        configured: false,
        message: err?.message || 'Unable to verify sign-in session for OTP.',
      });
    }
  });

  app.post('/api/admin-otp/verify', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
        return res.status(401).json({ ok: false, verified: false, message: 'Please sign in with Google or Email first.' });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length).trim());
      const body = req.body || {};
      const result = verifyAdminTelegramOtp({
        uid: verified.uid,
        email: verified.email || 'user',
        challengeId: typeof body.challengeId === 'string' ? body.challengeId : '',
        otp: typeof body.otp === 'string' ? body.otp : '',
        requestOrigin: resolveRequestOrigin(req),
      });
      return res.status(result.httpStatus).json({
        ok: result.ok,
        verified: result.verified,
        otpSessionToken: result.otpSessionToken,
        isFirestoreOwner: verified.isAdmin,
        attemptsLeft: result.attemptsLeft,
        errorCode: result.errorCode,
        message: result.message,
      });
    } catch (err: any) {
      return res.status(401).json({
        ok: false,
        verified: false,
        message: err?.message || 'Unable to verify Telegram OTP.',
      });
    }
  });

  // Direct 1-Min Telegram Bot OTP login
  app.post('/api/admin-otp/direct-send', async (req, res) => {
    try {
      const clientIp = (req.headers['x-forwarded-for']?.toString().split(',')[0] || req.ip || 'local').trim();
      const result = await sendDirectAdminTelegramOtp({
        clientIp,
        requestOrigin: resolveRequestOrigin(req),
      });
      return res.status(result.httpStatus).json({
        ok: result.ok,
        configured: result.configured,
        challengeId: result.challengeId,
        expiresInMs: result.expiresInMs,
        resendCooldownMs: result.resendCooldownMs,
        maskedChatId: result.maskedChatId,
        errorCode: result.errorCode,
        message: result.message,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        configured: false,
        message: err?.message || 'Unable to send Telegram OTP right now.',
      });
    }
  });

  app.post('/api/admin-otp/direct-verify', (req, res) => {
    try {
      const clientIp = (req.headers['x-forwarded-for']?.toString().split(',')[0] || req.ip || 'local').trim();
      const body = req.body || {};
      const result = verifyDirectAdminTelegramOtp({
        clientIp,
        challengeId: typeof body.challengeId === 'string' ? body.challengeId : '',
        otp: typeof body.otp === 'string' ? body.otp : '',
        requestOrigin: resolveRequestOrigin(req),
      });
      return res.status(result.httpStatus).json({
        ok: result.ok,
        verified: result.verified,
        otpSessionToken: result.otpSessionToken,
        email: 'sohan647644@gmail.com',
        attemptsLeft: result.attemptsLeft,
        errorCode: result.errorCode,
        message: result.message,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        verified: false,
        message: err?.message || 'Unable to verify Telegram OTP.',
      });
    }
  });

  // =========================================================================
  // FF YT / BongoPay Auto-Checkout Payment Gateway Routes (Server-Side Only)
  // =========================================================================
  app.get('/api/bongopay/config', (_req, res) => {
    const cfg = getBongoPayConfig();
    res.json({
      enabled: cfg.configured,
      baseUrl: cfg.baseUrl,
    });
  });

  const fulfillBongoPaySessionIdempotent = async (orderId: string): Promise<{
    serverFulfilled: boolean;
    alreadyFulfilled: boolean;
    kind?: 'deposit' | 'order';
    newWalletBalance?: number;
    creditedAmount?: number;
    deliveredKeys?: string[];
  }> => {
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
        kind: sess.kind === 'order' ? 'order' : 'deposit',
      };
    }

    if (sess.kind === 'deposit' && sess.uid && sess.depositId) {
      const depRes = await fulfillDepositViaFirestoreAdmin({
        uid: String(sess.uid),
        depositId: String(sess.depositId),
        amountInr: Number(sess.amount || 0),
        amountBdt: Number(sess.amount || 0),
        payhubOrderId: orderId,
        provider: 'bongopay',
        currency: sess.currency === 'INR' ? 'INR' : 'BDT',
      });
      if (depRes.fulfilled) {
        await patchFirestoreDocAdmin(`bongopayOrders/${orderId}`, {
          fulfilled: true,
          status: 'COMPLETED',
          fulfilledAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
      return {
        serverFulfilled: depRes.fulfilled,
        alreadyFulfilled: Boolean(depRes.alreadyCredited),
        kind: 'deposit',
        newWalletBalance: depRes.newBalance,
        creditedAmount: depRes.creditedAmount,
      };
    }

    if (sess.kind === 'order' && sess.uid && sess.orderDocId) {
      const ordRes = await fulfillOrderViaFirestoreAdmin({
        uid: String(sess.uid),
        orderDocId: String(sess.orderDocId),
        gameId: sess.gameId ? String(sess.gameId) : undefined,
        packageId: sess.packageId ? String(sess.packageId) : undefined,
        duration: sess.duration ? String(sess.duration) : undefined,
        quantity: typeof sess.quantity === 'number' ? sess.quantity : 1,
        amountInr: Number(sess.amount || 0),
        amountBdt: Number(sess.amount || 0),
        payhubOrderId: orderId,
        provider: 'bongopay',
        currency: sess.currency === 'INR' ? 'INR' : 'BDT',
      });
      if (ordRes.fulfilled) {
        await patchFirestoreDocAdmin(`bongopayOrders/${orderId}`, {
          fulfilled: true,
          status: 'COMPLETED',
          fulfilledAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
      return {
        serverFulfilled: ordRes.fulfilled,
        alreadyFulfilled: Boolean(ordRes.alreadyFulfilled),
        kind: 'order',
        deliveredKeys: ordRes.deliveredKeys,
      };
    }

    return { serverFulfilled: false, alreadyFulfilled: false };
  };

  app.post('/api/bongopay/create-payment', async (req, res) => {
    try {
      const body = req.body || {};
      const amount = Number(body.amount);
      const orderId =
        typeof body.order_id === 'string' && body.order_id.trim()
          ? body.order_id.trim().slice(0, 64)
          : `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

      let verifiedUid = '';
      const authHeader = req.headers.authorization || '';
      if (authHeader.startsWith('Bearer ') && authHeader.length >= 20) {
        try {
          const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length).trim());
          verifiedUid = verified.uid;
        } catch {
          verifiedUid = '';
        }
      }

      const result = await createBongoPayPayment({
        amount,
        currency: body.currency === 'INR' ? 'INR' : 'BDT',
        orderId,
        customerName: typeof body.customerName === 'string' ? body.customerName : 'Customer',
        description: typeof body.description === 'string' ? body.description : 'FF YT SHOP Panel Order',
        baseOrigin: resolveRequestOrigin(req),
        methodHint: typeof body.paymentMethod === 'string' ? body.paymentMethod : undefined,
      });

      if (result.ok && verifiedUid && hasServiceAccountConfigured()) {
        const now = new Date().toISOString();
        const kind = body.kind === 'order' ? 'order' : 'deposit';
        const depositId =
          kind === 'deposit'
            ? (typeof body.depositId === 'string' && body.depositId.trim() ? body.depositId.trim() : `dep-bp-${orderId}`)
            : undefined;
        await patchFirestoreDocAdmin(`bongopayOrders/${orderId}`, {
          order_id: orderId,
          invoice_id: result.invoiceId || '',
          uid: verifiedUid,
          kind,
          amount,
          currency: body.currency === 'INR' ? 'INR' : 'BDT',
          depositId,
          orderDocId: typeof body.orderDocId === 'string' ? body.orderDocId : undefined,
          gameId: typeof body.gameId === 'string' ? body.gameId : undefined,
          packageId: typeof body.packageId === 'string' ? body.packageId : undefined,
          duration: typeof body.duration === 'string' ? body.duration : undefined,
          quantity: typeof body.quantity === 'number' ? body.quantity : 1,
          status: 'PENDING',
          fulfilled: false,
          createdAt: now,
          updatedAt: now,
        }).catch(() => {});
      }

      return res.status(result.httpStatus).json({
        ok: result.ok,
        checkout_url: result.checkoutUrl,
        invoice_id: result.invoiceId,
        order_id: result.orderId,
        errorCode: result.errorCode,
        message: result.error,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        message: err?.message || 'Unable to initiate BongoPay checkout.',
      });
    }
  });

  app.post('/api/bongopay/verify-payment', async (req, res) => {
    try {
      const body = req.body || {};
      const orderId = typeof body.order_id === 'string' ? body.order_id.trim() : undefined;
      const result = await verifyBongoPayPayment({
        invoiceId: typeof body.invoice_id === 'string' ? body.invoice_id : undefined,
        orderId,
      });

      if (result.ok && result.verified && (result.orderId || orderId)) {
        const targetOrderId = (result.orderId || orderId)!;
        const fulfill = await fulfillBongoPaySessionIdempotent(targetOrderId).catch((err) => {
          console.error('[BongoPay Verify Fulfillment Error]:', err?.message || err);
          return { serverFulfilled: false, alreadyFulfilled: false };
        });
        return res.status(result.httpStatus).json({ ...result, ...fulfill });
      }

      return res.status(result.httpStatus).json(result);
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        verified: false,
        error: err?.message || 'Unable to verify BongoPay payment.',
      });
    }
  });

  app.post('/api/bongopay-webhook', async (req, res) => {
    try {
      const rawBody = JSON.stringify(req.body || {});
      const timestamp = req.get('x-bongopay-timestamp') || '';
      const signature = req.get('x-bongopay-signature') || '';
      const cfg = getBongoPayConfig();
      if (cfg.webhookSecret && !verifyBongoPayWebhookSignature(rawBody, timestamp, signature)) {
        return res.status(401).json({ received: false, error: 'Invalid webhook signature.' });
      }

      const payload = req.body || {};
      const orderId = typeof payload.order_id === 'string' ? payload.order_id.trim() : '';
      const invoiceId = typeof payload.invoice_id === 'string' ? payload.invoice_id.trim() : '';
      if (orderId) {
        // Re-verify server-to-server with BongoPay before crediting wallet (idempotent!)
        const verifyRes = await verifyBongoPayPayment({
          invoiceId: invoiceId || undefined,
          orderId,
        }).catch(() => null);
        if (verifyRes?.ok && verifyRes.verified) {
          const fulfill = await fulfillBongoPaySessionIdempotent(verifyRes.orderId || orderId).catch((err) => {
            console.error('[BongoPay Webhook Fulfillment Error]:', err?.message || err);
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

  app.post('/api/payhub/create-order', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ') || authHeader.length < 30) {
        return res.status(401).json({ status: false, message: 'Sign in required before initiating UPI / Paytm checkout.' });
      }

      const idToken = authHeader.slice('Bearer '.length).trim();
      let verifiedUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch (authErr: any) {
        return res.status(401).json({ status: false, message: authErr?.message || 'Invalid or expired login session.' });
      }

      const body = req.body || {};
      const kind = body.kind === 'order' ? 'order' : 'deposit';
      const result = await createPayhubOrder({
        uid: verifiedUser.uid,
        customerEmail: verifiedUser.email,
        kind,
        amountInr: body.amount ?? body.amountInr,
        amountBdt: typeof body.amountBdt === 'number' ? body.amountBdt : undefined,
        inrToBdtRate: typeof body.inrToBdtRate === 'number' ? body.inrToBdtRate : undefined,
        order_id: typeof body.order_id === 'string' ? body.order_id : undefined,
        depositId: typeof body.depositId === 'string' ? body.depositId : undefined,
        orderDocId: typeof body.orderDocId === 'string' ? body.orderDocId : undefined,
        orderNumber: typeof body.orderNumber === 'string' ? body.orderNumber : undefined,
        gameId: typeof body.gameId === 'string' ? body.gameId : undefined,
        gameName: typeof body.gameName === 'string' ? body.gameName : undefined,
        packageId: typeof body.packageId === 'string' ? body.packageId : undefined,
        packageName: typeof body.packageName === 'string' ? body.packageName : undefined,
        duration: typeof body.duration === 'string' ? body.duration : undefined,
        quantity: typeof body.quantity === 'number' ? body.quantity : undefined,
        baseOrigin: resolveRequestOrigin(req),
        customRedirectUrl: typeof body.redirect_url === 'string' ? body.redirect_url : undefined,
      });

      return res.status(result.httpStatus).json({
        status: result.status,
        order_id: result.order_id,
        amount: result.amountInrFormatted,
        amountInr: result.amountInr,
        amountBdt: result.amountBdt,
        redirect_url: result.redirect_url,
        payment_url: result.payment_url,
        message: result.message,
      });
    } catch (err: any) {
      console.error('[PayHub Create Order Route Error]:', err);
      return res.status(500).json({ status: false, message: err?.message || 'Internal PayHub order error.' });
    }
  });

  app.post('/api/payhub/check-status', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ') || authHeader.length < 30) {
        return res.status(401).json({ status: false, message: 'Sign in required to verify payment status.' });
      }

      const idToken = authHeader.slice('Bearer '.length).trim();
      let verifiedUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch (authErr: any) {
        return res.status(401).json({ status: false, message: authErr?.message || 'Invalid or expired login session.' });
      }

      const orderId = typeof req.body?.order_id === 'string' ? req.body.order_id : '';
      const result = await checkPayhubOrderStatus({
        order_id: orderId,
        uid: verifiedUser.uid,
        isAdmin: verifiedUser.isAdmin,
      });

      return res.status(result.httpStatus).json(result);
    } catch (err: any) {
      console.error('[PayHub Check Status Route Error]:', err);
      return res.status(500).json({ status: false, message: err?.message || 'Internal PayHub verification error.' });
    }
  });

  // Customer & Storefront AI Support & Panel Specialist
  app.post('/api/ai-support', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      let isSignedIn = false;
      if (authHeader.startsWith('Bearer ') && authHeader.length >= 30) {
        try {
          await verifyFirebaseIdToken(authHeader.slice('Bearer '.length).trim());
          isSignedIn = true;
        } catch {
          isSignedIn = false;
        }
      }

      const body = req.body || {};
      const customerContext =
        body.customerContext && typeof body.customerContext === 'object'
          ? { ...body.customerContext, authenticated: isSignedIn || Boolean(body.customerContext.authenticated) }
          : { authenticated: isSignedIn };

      const result = await generateCustomerSupportReply({
        prompt: typeof body.prompt === 'string' ? body.prompt : '',
        history: Array.isArray(body.history) ? body.history : [],
        topic: typeof body.topic === 'string' ? body.topic : 'general',
        language: body.language === 'bn' ? 'bn' : 'en',
        catalogSummary: body.catalogSummary,
        customerContext,
        useWebResearch: Boolean(body.useWebResearch),
      });

      return res.status(result.httpStatus).json({
        ok: result.ok,
        reply: result.reply,
        source: result.source,
        model: result.model,
        groundedSources: result.groundedSources,
        usedWebResearch: result.usedWebResearch,
        errorCode: result.errorCode,
        error: result.error,
      });
    } catch (err: any) {
      console.error('[AI Support Route Error]:', err);
      return res.status(500).json({
        ok: false,
        source: 'error',
        errorCode: 'SERVER_ERROR',
        error: err?.message || 'Unable to process AI support request.',
      });
    }
  });

  // Admin Operations, Troubleshooting & Support Reply Drafting Specialist
  app.post('/api/ai-assistant', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (authHeader.startsWith('Bearer ') && authHeader.length >= 30) {
        try {
          const verified = await verifyFirebaseIdToken(authHeader.slice('Bearer '.length).trim());
          if (!verified.isAdmin) {
            return res.status(403).json({
              ok: false,
              source: 'error',
              errorCode: 'ADMIN_FORBIDDEN',
              error: 'Admin privileges required for Admin Operations AI.',
            });
          }
        } catch (authErr: any) {
          return res.status(401).json({
            ok: false,
            source: 'error',
            errorCode: 'AUTH_INVALID',
            error: authErr?.message || 'Invalid Firebase session token.',
          });
        }
      }

      const body = req.body || {};
      const result = await generateAdminAssistantReply({
        prompt: typeof body.prompt === 'string' ? body.prompt : '',
        history: Array.isArray(body.history) ? body.history : [],
        mode:
          body.mode === 'support_draft' || body.mode === 'panel_research'
            ? body.mode
            : 'operations',
        metrics: body.metrics && typeof body.metrics === 'object' ? body.metrics : {},
        catalogSummary: body.catalogSummary,
        customerThreadContext:
          body.customerThreadContext && typeof body.customerThreadContext === 'object'
            ? body.customerThreadContext
            : undefined,
        useWebResearch: Boolean(body.useWebResearch),
      });

      return res.status(result.httpStatus).json({
        ok: result.ok,
        reply: result.reply,
        source: result.source,
        model: result.model,
        groundedSources: result.groundedSources,
        usedWebResearch: result.usedWebResearch,
        errorCode: result.errorCode,
        error: result.error,
      });
    } catch (err: any) {
      console.error('[AI Assistant Route Error]:', err);
      return res.status(500).json({
        ok: false,
        source: 'error',
        errorCode: 'SERVER_ERROR',
        error: err?.message || 'Unable to process AI assistant request.',
      });
    }
  });

  // Trusted Order & Stock API Routes
  app.post('/api/orders/wallet-purchase', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
      return res.status(401).json({ error: 'Authentication Bearer token is required.' });
    }
    const body = req.body || {};
    if (!body.gameId || !body.packageId || !body.clientRequestId) {
      return res.status(400).json({ error: 'Missing required order parameters.' });
    }
    return res.json({
      ok: true,
      mode: 'client_tx',
      fallbackToClientTx: true,
    });
  });

  app.post('/api/orders/manual-validate', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
      return res.status(401).json({ error: 'Authentication Bearer token is required.' });
    }
    const trxId = typeof req.body?.transactionReference === 'string' ? req.body.transactionReference.trim() : '';
    const paymentMethod = typeof req.body?.paymentMethod === 'string' ? req.body.paymentMethod : '';
    if (paymentMethod !== 'wallet' && paymentMethod !== 'payhub' && trxId.length < 4) {
      return res.status(400).json({ error: 'Please enter a valid Transaction ID (at least 4 characters).' });
    }
    return res.json({ ok: true, normalizedTrxId: trxId.toUpperCase() });
  });

  // =========================================================================
  // Supplier / Reseller Panel API Auto-Fulfillment Routes (Server-Side Only)
  // =========================================================================
  app.get('/api/supplier/env-status', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
        return res.status(401).json({ ok: false, error: 'Authentication required.' });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice(7));
      if (!verified.isAdmin) {
        return res.status(403).json({ ok: false, error: 'Admin privileges required.' });
      }
      return res.json({
        ok: true,
        configuredEnvVars: listConfiguredSupplierEnvVars(),
        hasFirebaseServiceAccount: hasServiceAccountConfigured(),
      });
    } catch (err: any) {
      return res.status(401).json({ ok: false, error: err?.message || 'Unauthorized request.' });
    }
  });

  app.post('/api/supplier/test', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
        return res.status(401).json({ ok: false, error: 'Admin authentication required.' });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice(7));
      if (!verified.isAdmin) {
        return res.status(403).json({ ok: false, error: 'Admin privileges required.' });
      }

      const body = req.body || {};
      const provider = body.provider && typeof body.provider === 'object' ? body.provider : {};
      const overrideApiKey = typeof body.apiKey === 'string' ? body.apiKey : undefined;
      const checkBalance = Boolean(body.checkBalance);

      const result = await testSupplierConnection({
        provider,
        overrideApiKey,
        checkBalance,
      });

      return res.status(result.ok ? 200 : 400).json(result);
    } catch (err: any) {
      console.error('[Supplier Test Route Error]:', err);
      return res.status(500).json({
        ok: false,
        latencyMs: 0,
        keys: [],
        error: err?.message || 'Unable to test supplier API connection.',
      });
    }
  });

  app.post('/api/supplier/buy-key', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
        return res.status(401).json({ ok: false, error: 'Authentication required.' });
      }
      const verified = await verifyFirebaseIdToken(authHeader.slice(7));
      const body = req.body || {};

      const orderDocId = typeof body.orderDocId === 'string' ? body.orderDocId.trim() : '';
      const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : orderDocId;
      const gameId = typeof body.gameId === 'string' ? body.gameId.trim() : '';
      const packageId = typeof body.packageId === 'string' ? body.packageId.trim() : '';
      const supplierApiId = typeof body.supplierApiId === 'string' ? body.supplierApiId.trim() : '';
      const quantity = Number(body.quantity) || 1;

      if (!orderDocId || !gameId || !packageId || !supplierApiId) {
        return res.status(400).json({
          ok: false,
          latencyMs: 0,
          keys: [],
          error: 'Missing required order or supplier API mapping fields.',
        });
      }

      const result = await buyKeyFromSupplier({
        orderDocId,
        orderId,
        userId: verified.uid,
        customerEmail: verified.email,
        gameId,
        gameName: typeof body.gameName === 'string' ? body.gameName : undefined,
        packageId,
        packageName: typeof body.packageName === 'string' ? body.packageName : undefined,
        duration: typeof body.duration === 'string' ? body.duration : undefined,
        quantity,
        supplierApiId,
        supplierProductCode: typeof body.supplierProductCode === 'string' ? body.supplierProductCode : undefined,
        supplierDurationCode: typeof body.supplierDurationCode === 'string' ? body.supplierDurationCode : undefined,
        isAdminCaller: verified.isAdmin,
        // Never allow non-admin callers to inject arbitrary endpoints/API keys
        adminProviderOverride:
          verified.isAdmin && body.providerOverride && typeof body.providerOverride === 'object'
            ? body.providerOverride
            : undefined,
      });

      return res.status(result.ok ? 200 : 400).json(result);
    } catch (err: any) {
      console.error('[Supplier Buy-Key Route Error]:', err);
      return res.status(500).json({
        ok: false,
        latencyMs: 0,
        keys: [],
        error: err?.message || 'Unable to purchase key from supplier API.',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  // Always return JSON for body-parse or unexpected errors on /api/*
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    if (req.path.startsWith('/api')) {
      const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      return res.status(status).json({
        ok: false,
        error: status === 400 ? 'Invalid JSON request body.' : (err?.message || 'Unexpected server error.'),
      });
    }
    return next(err);
  });

  return app;
}
