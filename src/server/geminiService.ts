import type { GoogleGenAI } from '@google/genai';

const VALID_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
]);

export interface AiChatTurn {
  role: 'user' | 'assistant' | 'admin';
  text: string;
}

export interface GroundedSource {
  title: string;
  uri: string;
}

export interface SafeCatalogItem {
  id?: string;
  name?: string;
  categoryLabel?: string;
  version?: string;
  status?: string;
  safetyBadge?: string;
  deliveryType?: string;
  platforms?: string[];
  features?: string[];
  description?: string;
  packages?: Array<{
    name?: string;
    duration?: string;
    price?: number;
    availableCount?: number;
    inStock?: boolean;
  }>;
}

export interface SafeCustomerContext {
  authenticated?: boolean;
  displayName?: string;
  role?: string;
  walletBalance?: number;
  language?: 'en' | 'bn';
  recentOrders?: Array<{
    orderId?: string;
    gameName?: string;
    packageName?: string;
    duration?: string;
    totalPrice?: number;
    paymentMethod?: string;
    paymentStatus?: string;
    deliveryStatus?: string;
    orderStatus?: string;
    rejectionReason?: string;
    hasKeyDelivered?: boolean;
    createdAt?: string;
  }>;
  recentDeposits?: Array<{
    id?: string;
    amount?: number;
    paymentMethod?: string;
    status?: string;
    payhubStatus?: string;
    amountInr?: number;
    createdAt?: string;
  }>;
  keysSummary?: Array<{
    gameName?: string;
    duration?: string;
    hwidStatus?: string;
    expiresAt?: string;
    isExpired?: boolean;
  }>;
}

export interface GeminiExecutionResult {
  ok: boolean;
  httpStatus: number;
  reply?: string;
  source: 'gemini' | 'error';
  model?: string;
  groundedSources?: GroundedSource[];
  usedWebResearch?: boolean;
  errorCode?: string;
  error?: string;
}

export function isGeminiKeyConfigured(): boolean {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY' && !apiKey.startsWith('YOUR_'));
}

async function getGeminiClient(): Promise<{ ai: GoogleGenAI; ThinkingLevel: any } | null> {
  if (!isGeminiKeyConfigured()) {
    return null;
  }
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const sdk = await import('@google/genai');
  const ai = new sdk.GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return { ai, ThinkingLevel: sdk.ThinkingLevel };
}

function resolveModelName(): string {
  const envModel = (process.env.GEMINI_MODEL || '').trim();
  if (envModel && VALID_GEMINI_MODELS.has(envModel)) {
    return envModel;
  }
  return 'gemini-4-hydrogen';
}

function sanitizeCatalogSummary(items: unknown): SafeCatalogItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 24).map((item: any) => ({
    id: typeof item?.id === 'string' ? item.id.slice(0, 60) : undefined,
    name: typeof item?.name === 'string' ? item.name.slice(0, 80) : undefined,
    categoryLabel: typeof item?.categoryLabel === 'string' ? item.categoryLabel.slice(0, 50) : undefined,
    version: typeof item?.version === 'string' ? item.version.slice(0, 30) : undefined,
    status: typeof item?.status === 'string' ? item.status.slice(0, 24) : undefined,
    safetyBadge: typeof item?.safetyBadge === 'string' ? item.safetyBadge.slice(0, 40) : undefined,
    deliveryType: typeof item?.deliveryType === 'string' ? item.deliveryType.slice(0, 24) : undefined,
    platforms: Array.isArray(item?.platforms) ? item.platforms.slice(0, 5).map((p: any) => String(p).slice(0, 30)) : undefined,
    features: Array.isArray(item?.features) ? item.features.slice(0, 6).map((f: any) => String(f).slice(0, 60)) : undefined,
    description: typeof item?.description === 'string' ? item.description.slice(0, 180) : undefined,
    packages: Array.isArray(item?.packages)
      ? item.packages.slice(0, 6).map((pkg: any) => ({
          name: typeof pkg?.name === 'string' ? pkg.name.slice(0, 50) : undefined,
          duration: typeof pkg?.duration === 'string' ? pkg.duration.slice(0, 30) : undefined,
          price: typeof pkg?.price === 'number' ? pkg.price : undefined,
          availableCount: typeof pkg?.availableCount === 'number' ? pkg.availableCount : undefined,
          inStock: typeof pkg?.inStock === 'boolean' ? pkg.inStock : undefined,
        }))
      : undefined,
  }));
}

function sanitizeCustomerContext(ctx: unknown): SafeCustomerContext {
  if (!ctx || typeof ctx !== 'object') return { authenticated: false };
  const c = ctx as Record<string, any>;
  return {
    authenticated: Boolean(c.authenticated),
    displayName: typeof c.displayName === 'string' ? c.displayName.slice(0, 60) : undefined,
    role: typeof c.role === 'string' ? c.role.slice(0, 24) : undefined,
    walletBalance: typeof c.walletBalance === 'number' ? c.walletBalance : undefined,
    language: c.language === 'bn' ? 'bn' : 'en',
    recentOrders: Array.isArray(c.recentOrders)
      ? c.recentOrders.slice(0, 6).map((o: any) => ({
          orderId: typeof o?.orderId === 'string' ? o.orderId.slice(0, 40) : undefined,
          gameName: typeof o?.gameName === 'string' ? o.gameName.slice(0, 60) : undefined,
          packageName: typeof o?.packageName === 'string' ? o.packageName.slice(0, 50) : undefined,
          duration: typeof o?.duration === 'string' ? o.duration.slice(0, 30) : undefined,
          totalPrice: typeof o?.totalPrice === 'number' ? o.totalPrice : undefined,
          paymentMethod: typeof o?.paymentMethod === 'string' ? o.paymentMethod.slice(0, 24) : undefined,
          paymentStatus: typeof o?.paymentStatus === 'string' ? o.paymentStatus.slice(0, 30) : undefined,
          deliveryStatus: typeof o?.deliveryStatus === 'string' ? o.deliveryStatus.slice(0, 30) : undefined,
          orderStatus: typeof o?.orderStatus === 'string' ? o.orderStatus.slice(0, 30) : undefined,
          rejectionReason: typeof o?.rejectionReason === 'string' ? o.rejectionReason.slice(0, 120) : undefined,
          hasKeyDelivered: Boolean(o?.hasKeyDelivered),
          createdAt: typeof o?.createdAt === 'string' ? o.createdAt.slice(0, 35) : undefined,
        }))
      : undefined,
    recentDeposits: Array.isArray(c.recentDeposits)
      ? c.recentDeposits.slice(0, 5).map((d: any) => ({
          id: typeof d?.id === 'string' ? d.id.slice(0, 40) : undefined,
          amount: typeof d?.amount === 'number' ? d.amount : undefined,
          paymentMethod: typeof d?.paymentMethod === 'string' ? d.paymentMethod.slice(0, 24) : undefined,
          status: typeof d?.status === 'string' ? d.status.slice(0, 30) : undefined,
          payhubStatus: typeof d?.payhubStatus === 'string' ? d.payhubStatus.slice(0, 24) : undefined,
          amountInr: typeof d?.amountInr === 'number' ? d.amountInr : undefined,
          createdAt: typeof d?.createdAt === 'string' ? d.createdAt.slice(0, 35) : undefined,
        }))
      : undefined,
    keysSummary: Array.isArray(c.keysSummary)
      ? c.keysSummary.slice(0, 6).map((k: any) => ({
          gameName: typeof k?.gameName === 'string' ? k.gameName.slice(0, 60) : undefined,
          duration: typeof k?.duration === 'string' ? k.duration.slice(0, 30) : undefined,
          hwidStatus: typeof k?.hwidStatus === 'string' ? k.hwidStatus.slice(0, 24) : undefined,
          expiresAt: typeof k?.expiresAt === 'string' ? k.expiresAt.slice(0, 35) : undefined,
          isExpired: Boolean(k?.isExpired),
        }))
      : undefined,
  };
}

function buildConversationContents(history: AiChatTurn[], currentPrompt: string) {
  const sanitizedHistory = history
    .slice(-10)
    .filter((m) => m && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({
      role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: m.text.trim().slice(0, 1200) }],
    }));

  // Ensure valid alternating turns starting with user when possible
  const contents = [...sanitizedHistory, { role: 'user' as const, parts: [{ text: currentPrompt.slice(0, 2000) }] }];
  while (contents.length > 1 && contents[0].role === 'model') {
    contents.shift();
  }
  return contents;
}

function extractGroundedSources(response: any): GroundedSource[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];
  for (const chunk of chunks) {
    const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : '';
    const title = typeof chunk?.web?.title === 'string' ? chunk.web.title.trim() : '';
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({
      uri,
      title: title || new URL(uri).hostname,
    });
    if (sources.length >= 5) break;
  }
  return sources;
}

function classifyGeminiError(err: any): { httpStatus: number; errorCode: string; message: string } {
  const rawMsg = String(err?.message || err || '');
  const status = Number(err?.status || err?.code || 0);

  if (
    status === 403 ||
    status === 400 ||
    rawMsg.includes('PERMISSION_DENIED') ||
    rawMsg.includes('API_KEY_INVALID') ||
    rawMsg.toLowerCase().includes('api key')
  ) {
    return {
      httpStatus: 502,
      errorCode: 'GEMINI_KEY_INVALID',
      message:
        'Gemini API key could not be verified (403/400). Please check GEMINI_API_KEY in Vercel Environment Variables.',
    };
  }

  if (
    status === 429 ||
    rawMsg.includes('RESOURCE_EXHAUSTED') ||
    rawMsg.includes('"code":429') ||
    rawMsg.toLowerCase().includes('quota')
  ) {
    return {
      httpStatus: 429,
      errorCode: 'GEMINI_RATE_LIMIT',
      message: 'Gemini AI is busy or rate-limited right now. Please wait a moment and try again.',
    };
  }

  if (rawMsg.toLowerCase().includes('timed out')) {
    return {
      httpStatus: 504,
      errorCode: 'GEMINI_TIMEOUT',
      message: 'Gemini AI took too long to respond. Please try a shorter question or retry now.',
    };
  }

  return {
    httpStatus: 502,
    errorCode: 'GEMINI_UPSTREAM_ERROR',
    message: 'Unable to reach Gemini AI right now. Please retry or use Live Admin Desk Chat.',
  };
}

async function runGenerateWithRetry(params: {
  ai: GoogleGenAI;
  ThinkingLevel?: any;
  model: string;
  contents: any;
  systemInstruction: string;
  useWebResearch?: boolean;
}): Promise<{ text: string; sources: GroundedSource[]; usedWebResearch: boolean }> {
  const { ai, ThinkingLevel, model, contents, systemInstruction, useWebResearch } = params;

  const invoke = async (withSearch: boolean) => {
    const config: Record<string, any> = {
      systemInstruction,
      thinkingConfig: {
        thinkingLevel: withSearch
          ? (ThinkingLevel?.MEDIUM ?? 'MEDIUM')
          : (ThinkingLevel?.LOW ?? 'LOW'),
      },
    };
    if (withSearch) {
      config.tools = [{ googleSearch: {} }];
    }

    const timeoutMs = 25000;
    const response = await Promise.race([
      ai.models.generateContent({
        model,
        contents,
        config,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini request timed out after 25s')), timeoutMs)
      ),
    ]);

    const text = (response.text || '').trim();
    const sources = withSearch ? extractGroundedSources(response) : [];
    return { text, sources, usedWebResearch: withSearch };
  };

  try {
    return await invoke(Boolean(useWebResearch));
  } catch (firstErr: any) {
    // If googleSearch tool failed (e.g. search quota/restriction), pause briefly and retry standard model reasoning
    if (useWebResearch) {
      await new Promise((r) => setTimeout(r, 350));
      try {
        return await invoke(false);
      } catch (retryErr: any) {
        throw retryErr;
      }
    }

    // One transient backoff retry for network / 5xx hiccups
    const status = Number(firstErr?.status || 0);
    const msg = String(firstErr?.message || '');
    const isTransient = status >= 500 || msg.toLowerCase().includes('fetch') || msg.toLowerCase().includes('network');
    if (isTransient) {
      await new Promise((r) => setTimeout(r, 600));
      return await invoke(false);
    }
    throw firstErr;
  }
}

export function buildCustomerSpecialistInstruction(params: {
  topic?: string;
  language?: 'en' | 'bn';
  catalog: SafeCatalogItem[];
  customerContext: SafeCustomerContext;
  useWebResearch?: boolean;
}): string {
  const { topic = 'general', language = 'en', catalog, customerContext, useWebResearch } = params;

  return [
    'You are the "2XESHOP AI Support & Panel Specialist" — a smart, warm, sharp, human-like gaming software & digital panel advisor for 2XESHOP (currency: BDT / ৳, plus INR for PayHub UPI/Paytm deposits).',
    '',
    'CORE PERSONALITY & TONE:',
    '- Sound genuinely human, approachable, respectful, and confident — like an experienced senior support & gaming panel specialist.',
    '- Match the user\'s language naturally: reply in clear English when they write English, or natural Bengali / Banglish when they write Bengali or Banglish (preferred store UI language: ' + (language === 'bn' ? 'Bengali' : 'English') + ').',
    '- Structure every answer cleanly using short headings, bullet points, numbered troubleshooting steps, or concise pros/cons. NEVER dump confusing walls of text.',
    '- Keep responses practical, scannable, and around 120–320 words unless the user asks for a deep tutorial.',
    '',
    '1. BUYING, PAYMENTS & KEY TROUBLESHOOTING EXPERTISE:',
    '- Wallet Balance: New customer accounts start with ৳0 balance. Wallet checkout is instant and atomic — if stock is available for the exact selected duration, the key is delivered immediately in "My Keys / My Codes" and "My Orders". If balance is short, direct them to "Add Funds" with the shortfall.',
    '- bKash, Nagad & Direct UPI (TrxID Verification): Customer copies the store payment number, transfers the exact amount via Send Money / UPI, enters their exact Transaction ID (TrxID / UTR) and optional sender phone, and submits — no screenshot upload is required. Status starts as "Payment Verification" (`VERIFICATION_PENDING`). Admin verifies TrxID and approves -> key delivers or wallet credits automatically. Common issues: wrong/typo TrxID, duplicate TrxID rejection, or pending >15 mins -> tell them to verify TrxID spelling in "My Orders" and open Live Admin Chat / Support Ticket with their TrxID and Order ID if delayed.',
    '- Hosted Gateway Redirect (UPI / Paytm INR & PayHub): Clicking Pay creates an order via `/api/payhub/create-order` and redirects the customer to the hosted `payment_url` to choose bKash, Nagad, or UPI and pay; on return via `redirect_url` with `payhub_order_id`, 2XESHOP verifies status automatically via `/api/payhub/check-status` and credits their wallet or delivers their key. If stuck in PENDING, advise clicking "Check Status" and waiting 1–2 minutes; if FAILED or EXPIRED, no balance is added and they can retry safely or contact Support with the PayHub Order ID / UTR.',
    '- License Keys & HWID Activation: Keys appear in "My Keys" with one-tap Copy and HWID binding. Duration validity (`1 Hour`, `1 Day`, `7 Days`, `30 Days`) counts down cleanly. Common errors: (a) "HWID Mismatch / Device Locked" (changing PC/emulator instance or Windows reinstall) -> guide them to request an Admin HWID reset in Live Admin Desk Chat; (b) "Expired Key" -> advise checking expiry in My Keys and renewing; (c) "Out of Stock" for one duration -> suggest checking an adjacent duration that shows stock > 0.',
    '',
    '2. DEEP DIGITAL & GAMING PANEL KNOWLEDGE:',
    '- Explain clearly how panels work for both beginners and experienced buyers:',
    '  * PC / Emulator Panels (BlueStacks 4/5, MSI App Player, LDPlayer): Typically run as external overlay or memory-helper loader matching specific emulator builds; require Windows Defender / antivirus real-time exclusion for the panel folder, Run as Administrator, VC++ Redistributables & DirectX runtime, and Hyper-V / virtualization alignment.',
    '  * Android Root vs Non-Root Panels/Injectors: Rooted panels use Magisk/KernelSU module hooks; Non-Root panels use virtual space, clone APK, or overlay permissions + Shizuku/ADB depending on the product.',
    '  * iOS / iPhone Panels: Use IPA signing (Sideloadly, ESign, TrollStore, or certificate) + UDID/key activation.',
    '  * Bypass, Streamer-Safe & Optimizer Utilities: Explain safe vs testing vs maintenance status badges transparently, why Main-ID vs Alt-ID caution matters, and practical setup hygiene.',
    '',
    '3. RESEARCH-STYLE INSIGHTS & TRANSPARENCY:',
    '- Share practical ideas, setup checklists, feature comparisons, and troubleshooting tips informed by common YouTube tutorials, community walkthroughs, and software setup best practices.',
    '- ' + (useWebResearch
        ? 'Web Research grounding is ENABLED on this request: synthesize up-to-date setup patterns or comparisons accurately, and never fabricate URLs or unverified facts.'
        : 'You are using general model knowledge + live 2XESHOP catalog/status data provided below. Whenever something depends on a live third-party external update, private YouTube link, or external Discord/Telegram post you cannot directly read, clearly note that limitation rather than guessing.'),
    '',
    '4. STRICT SAFETY & PRIVACY RULES (NON-NEGOTIABLE):',
    '- NEVER invent, guess, or reveal secret license keys, internal API keys (`GEMINI_API_KEY`, `PAYHUB_KEY`), Admin passwords, service accounts, or other customers\' data.',
    '- NEVER pretend you just credited a wallet, approved an order, or reset an HWID yourself — clearly explain the exact tab/button for the user or advise them to message Admin in the "Live Admin Chat" tab.',
    `Active Focus Mode: ${topic}`,
    `Live Sanitized Catalog Summary JSON: ${JSON.stringify(catalog)}`,
    `Sanitized Customer Session Context JSON: ${JSON.stringify(customerContext)}`,
  ].join('\n');
}

export function buildAdminSpecialistInstruction(params: {
  mode: 'operations' | 'support_draft' | 'panel_research';
  metrics: Record<string, any>;
  catalog: SafeCatalogItem[];
  customerThreadContext?: Record<string, any>;
  useWebResearch?: boolean;
}): string {
  const { mode, metrics, catalog, customerThreadContext, useWebResearch } = params;

  return [
    'You are the "2XESHOP Admin Operations & Panel Specialist" assisting the store Admin (LX Sohan) on a Bangladeshi gaming panel & digital key marketplace (BDT / ৳ + PayHub INR UPI/Paytm).',
    '',
    'CAPABILITIES & BEHAVIOR:',
    '- Sound like a sharp, trustworthy senior operations & technical advisor.',
    '- Use clear headings, crisp bullets, and actionable checklists.',
    '- Strictly rely ONLY on the provided store telemetry JSON, catalog JSON, and thread context for store numbers — NEVER fabricate revenue, orders, stock counts, or secret keys.',
    '- Mode guidance:',
    mode === 'support_draft'
      ? '  * MODE = SUPPORT DRAFT REPLY: Write a polite, clear, ready-to-send reply to the customer shown in `customerThreadContext`. Address their key, HWID, bKash/Nagad TrxID, PayHub UPI, or panel setup issue step-by-step. Keep it human, empathetic, and concise (do NOT promise unauthorized refunds/credits without Admin check).'
      : mode === 'panel_research'
      ? '  * MODE = PANEL RESEARCH & STORE IDEAS: Offer actionable product positioning, bundle duration pricing tips, panel setup FAQ ideas, tutorial/video documentation ideas, and troubleshooting playbook tips grounded in industry best practices.'
      : '  * MODE = OPERATIONS & PROFIT AUDIT: Diagnose margins, urgent 0-key/low-stock packages, pending bKash/Nagad/PayHub verification queues, and concrete next steps inside Admin tabs (Key Stock Manager, Orders & Verification, Customers & Deposits).',
    useWebResearch
      ? '- Web Research grounding is enabled: include grounded web insights where helpful without fabricating URLs.'
      : '- Note transparently if an external live link/update is outside provided store context.',
    '- SAFETY: Keep all money, wallet balance credits, order approvals, and key assignments gated behind Admin confirmation inside the UI.',
    `Live Store Telemetry JSON: ${JSON.stringify(metrics)}`,
    `Sanitized Catalog Summary JSON: ${JSON.stringify(catalog.slice(0, 15))}`,
    customerThreadContext ? `Customer Live Thread Context JSON: ${JSON.stringify(customerThreadContext)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function generateCustomerSupportReply(params: {
  prompt: string;
  history?: AiChatTurn[];
  topic?: string;
  language?: 'en' | 'bn';
  catalogSummary?: unknown;
  customerContext?: unknown;
  useWebResearch?: boolean;
}): Promise<GeminiExecutionResult> {
  const cleanPrompt = params.prompt.trim();
  if (!cleanPrompt) {
    return {
      ok: false,
      httpStatus: 400,
      source: 'error',
      errorCode: 'EMPTY_PROMPT',
      error: 'Please enter a question or issue description.',
    };
  }

  const client = await getGeminiClient();
  if (!client) {
    return {
      ok: false,
      httpStatus: 503,
      source: 'error',
      errorCode: 'GEMINI_KEY_MISSING',
      error:
        'AI Support Specialist is waiting for GEMINI_API_KEY in Vercel Environment Variables. You can still message Admin directly in Live Admin Chat.',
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
    useWebResearch: params.useWebResearch,
  });

  const contents = buildConversationContents(params.history || [], cleanPrompt);

  try {
    const result = await runGenerateWithRetry({
      ai: client.ai,
      ThinkingLevel: client.ThinkingLevel,
      model,
      contents,
      systemInstruction,
      useWebResearch: Boolean(params.useWebResearch),
    });

    if (!result.text) {
      return {
        ok: false,
        httpStatus: 502,
        source: 'error',
        errorCode: 'EMPTY_RESPONSE',
        error: 'Gemini AI returned an empty response. Please rephrase your question and retry.',
      };
    }

    return {
      ok: true,
      httpStatus: 200,
      reply: result.text,
      source: 'gemini',
      model,
      groundedSources: result.sources,
      usedWebResearch: result.usedWebResearch,
    };
  } catch (err: any) {
    const classified = classifyGeminiError(err);
    console.warn('[Gemini Customer Support Error]:', err?.message || err);
    return {
      ok: false,
      httpStatus: classified.httpStatus,
      source: 'error',
      errorCode: classified.errorCode,
      error: classified.message,
    };
  }
}

export async function generateAdminAssistantReply(params: {
  prompt: string;
  history?: AiChatTurn[];
  mode?: 'operations' | 'support_draft' | 'panel_research';
  metrics?: Record<string, any>;
  catalogSummary?: unknown;
  customerThreadContext?: Record<string, any>;
  useWebResearch?: boolean;
}): Promise<GeminiExecutionResult> {
  const cleanPrompt = params.prompt.trim();
  if (!cleanPrompt) {
    return {
      ok: false,
      httpStatus: 400,
      source: 'error',
      errorCode: 'EMPTY_PROMPT',
      error: 'Prompt is required.',
    };
  }

  const client = await getGeminiClient();
  if (!client) {
    return {
      ok: false,
      httpStatus: 503,
      source: 'error',
      errorCode: 'GEMINI_KEY_MISSING',
      error:
        'GEMINI_API_KEY is not configured yet. Add your Gemini API key in Vercel Environment Variables to activate live AI insights.',
    };
  }

  const model = resolveModelName();
  const mode =
    params.mode === 'support_draft' || params.mode === 'panel_research' ? params.mode : 'operations';
  const safeCatalog = sanitizeCatalogSummary(params.catalogSummary);
  const systemInstruction = buildAdminSpecialistInstruction({
    mode,
    metrics: params.metrics && typeof params.metrics === 'object' ? params.metrics : {},
    catalog: safeCatalog,
    customerThreadContext: params.customerThreadContext,
    useWebResearch: params.useWebResearch,
  });

  const contents = buildConversationContents(params.history || [], cleanPrompt);

  try {
    const result = await runGenerateWithRetry({
      ai: client.ai,
      ThinkingLevel: client.ThinkingLevel,
      model,
      contents,
      systemInstruction,
      useWebResearch: Boolean(params.useWebResearch),
    });

    if (!result.text) {
      return {
        ok: false,
        httpStatus: 502,
        source: 'error',
        errorCode: 'EMPTY_RESPONSE',
        error: 'Gemini AI returned an empty response. Please try again.',
      };
    }

    return {
      ok: true,
      httpStatus: 200,
      reply: result.text,
      source: 'gemini',
      model,
      groundedSources: result.sources,
      usedWebResearch: result.usedWebResearch,
    };
  } catch (err: any) {
    const classified = classifyGeminiError(err);
    console.warn('[Gemini Admin Assistant Error]:', err?.message || err);
    return {
      ok: false,
      httpStatus: classified.httpStatus,
      source: 'error',
      errorCode: classified.errorCode,
      error: classified.message,
    };
  }
}
