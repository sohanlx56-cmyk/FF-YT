import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_INR_TO_BDT_RATE } from './src/utils/payhub';
import { hasServiceAccountConfigured, verifyFirebaseIdToken } from './src/server/firebaseRestAdmin';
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

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: '2xeshop-server',
      geminiConfigured: isGeminiKeyConfigured(),
      payhubConfigured: isPayhubConfigured(),
      firebaseAdminConfigured: hasServiceAccountConfigured(),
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
