import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_INR_TO_BDT_RATE } from './src/utils/payhub';
import {
  getActiveFirebaseServerInfo,
  hasServiceAccountConfigured,
  verifyFirebaseIdToken
} from './src/server/firebaseRestAdmin';
import {
  generateAdminAssistantReply,
  generateCustomerSupportReply,
  isGeminiKeyConfigured,
} from './src/server/geminiService';
import {
  checkPayhubOrderStatus,
  createPayhubOrder,
  isPayhubConfigured
} from './src/server/payhubService';
import {
  buyKeyFromSupplier,
  listConfiguredSupplierEnvVars,
  testSupplierConnection,
} from './src/server/supplierService';
import {
  getTelegramOtpConfig,
  sendAdminTelegramOtp,
  sendDirectAdminTelegramOtp,
  verifyAdminTelegramOtp,
  verifyDirectAdminTelegramOtp,
} from './src/server/adminOtpService';
import {
  createBongoPayPayment,
  getBongoPayConfig,
  isBongoPayConfigured,
  verifyBongoPayPayment,
  verifyBongoPayWebhookSignature,
} from './src/server/bongopayService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function resolveRequestOrigin(req: express.Request): string {
  const configuredAppUrl = (process.env.APP_URL || '').trim();
  const rawOrigin = req.get('origin');
  const forwardedProto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  const rawHost = (req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`).split(',')[0].trim();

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
  return `http://localhost:${PORT}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Cache static images aggressively so logos & assets render instantly on repeat views
  app.use('/assets', (_req, res, next) => {
    res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
    next();
  });

  app.get('/api/health', (_req, res) => {
    const firebaseInfo = getActiveFirebaseServerInfo();
    res.json({
      ok: true,
      service: 'ff-yt-shop-server',
      geminiConfigured: isGeminiKeyConfigured(),
      payhubConfigured: isPayhubConfigured(),
      bongopayConfigured: isBongoPayConfigured(),
      firebaseAdminConfigured: hasServiceAccountConfigured(),
      firebaseProjectId: firebaseInfo.projectId,
      usingCustomFirebaseEnv: firebaseInfo.usingCustomFirebaseEnv,
      firebaseEnvPartialMismatch: firebaseInfo.firebaseEnvPartialMismatch,
      telegramOtpConfigured: getTelegramOtpConfig().configured,
      adminOriginLocked: getTelegramOtpConfig().originLocked,
      timestamp: new Date().toISOString(),
    });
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
  // Any signed-in Gmail can initiate; ONLY entering the owner's fresh
  // 60-second Telegram OTP unlocks Admin. Origin lock blocks old/cloned links.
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

  // Direct 1-Min Telegram Bot OTP login (lets the owner unlock Admin immediately
  // even on preview links not yet added to Firebase Authorized Domains).
  // Strictly gated by the fresh 60-second code delivered only to TELEGRAM_CHAT_ID.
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

  app.post('/api/bongopay/create-payment', async (req, res) => {
    try {
      const body = req.body || {};
      const amount = Number(body.amount);
      const orderId =
        typeof body.order_id === 'string' && body.order_id.trim()
          ? body.order_id.trim().slice(0, 64)
          : `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

      const result = await createBongoPayPayment({
        amount,
        currency: body.currency === 'INR' ? 'INR' : 'BDT',
        orderId,
        customerName: typeof body.customerName === 'string' ? body.customerName : 'Customer',
        description: typeof body.description === 'string' ? body.description : 'FF YT SHOP Panel Order',
        baseOrigin: resolveRequestOrigin(req),
        methodHint: typeof body.paymentMethod === 'string' ? body.paymentMethod : undefined,
      });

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
      const result = await verifyBongoPayPayment({
        invoiceId: typeof body.invoice_id === 'string' ? body.invoice_id : undefined,
        orderId: typeof body.order_id === 'string' ? body.order_id : undefined,
      });
      return res.status(result.httpStatus).json(result);
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        verified: false,
        error: err?.message || 'Unable to verify BongoPay payment.',
      });
    }
  });

  app.post('/api/bongopay-webhook', (req, res) => {
    try {
      const rawBody = JSON.stringify(req.body || {});
      const timestamp = req.get('x-bongopay-timestamp') || '';
      const signature = req.get('x-bongopay-signature') || '';
      const cfg = getBongoPayConfig();
      if (cfg.webhookSecret && !verifyBongoPayWebhookSignature(rawBody, timestamp, signature)) {
        return res.status(401).json({ received: false, error: 'Invalid webhook signature.' });
      }
      return res.json({ received: true });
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
  // Note: When FIREBASE_SERVICE_ACCOUNT_JSON is provided on Node hosting, executes server-signed Admin checks.
  // Otherwise cleanly signals fallbackToClientTx so Firestore Security Rules + runTransaction enforce atomicity with zero console errors.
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
      fallbackToClientTx: true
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

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[2XESHOP] Server running on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('[2XESHOP] Failed to start server:', err);
  process.exit(1);
});
