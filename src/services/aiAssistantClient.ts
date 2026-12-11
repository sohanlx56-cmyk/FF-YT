import { auth } from '../config/firebase';
import { Deposit, DigitalCodeItem, Game, KeyStockItem, Order, UserProfile } from '../types';
import { formatRemainingValidity } from '../utils/hwidHelper';
import { countAvailableKeysForPackage } from '../utils/pricingAndStock';

export type AiSupportTopic = 'general' | 'buying-keys' | 'panel-guide' | 'research-tips';

export interface AiGroundedSource {
  title: string;
  uri: string;
}

export interface AiTurnItem {
  role: 'user' | 'assistant' | 'admin';
  text: string;
}

export interface AiResponsePayload {
  ok: boolean;
  reply?: string;
  source?: string;
  model?: string;
  groundedSources?: AiGroundedSource[];
  usedWebResearch?: boolean;
  errorCode?: string;
  error?: string;
}

export interface OpenAiSpecialistDetail {
  prompt?: string;
  topic?: AiSupportTopic;
  autoSend?: boolean;
  useWebResearch?: boolean;
}

export const OPEN_AI_SPECIALIST_EVENT = '2xeshop:open-ai-specialist';

export function openAiSpecialist(detail: OpenAiSpecialistDetail = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OpenAiSpecialistDetail>(OPEN_AI_SPECIALIST_EVENT, { detail }));
}

export function buildSafeCatalogSummary(products: Game[], keyStock: KeyStockItem[]) {
  return (products || []).slice(0, 20).map((prod) => ({
    id: prod.id,
    name: prod.name,
    categoryLabel: prod.categoryLabel,
    status: prod.panelStatus || 'safe',
    safetyBadge: prod.panelStatusNote || (prod.verified ? 'Verified' : undefined),
    deliveryType: prod.deliveryTime,
    platforms: [prod.category],
    features: prod.instructions ? prod.instructions.slice(0, 4) : undefined,
    description: prod.description,
    packages: (prod.packages || []).slice(0, 6).map((pkg) => ({
      name: pkg.name,
      duration: pkg.duration || pkg.name,
      price: pkg.price,
      inStock: pkg.inStock !== false,
      availableCount: countAvailableKeysForPackage(keyStock || [], prod.id, pkg.id, pkg.duration || pkg.name),
    })),
  }));
}

export function buildSafeCustomerContext(params: {
  isAuthenticated: boolean;
  user: UserProfile | null;
  orders: Order[];
  deposits: Deposit[];
  digitalKeys: DigitalCodeItem[];
  language: 'en' | 'bn';
}) {
  const { isAuthenticated, user, orders, deposits, digitalKeys, language } = params;
  if (!isAuthenticated || !user) {
    return {
      authenticated: false,
      language,
    };
  }

  const uid = user.uid;
  const emailLower = (user.email || '').toLowerCase();

  const myOrders = (orders || [])
    .filter((o) => o.userId === uid || (!o.userId && emailLower && (o.customerEmail || '').toLowerCase() === emailLower))
    .slice(0, 5)
    .map((o) => ({
      orderId: o.orderId,
      gameName: o.gameName,
      packageName: o.packageName,
      duration: o.duration,
      totalPrice: o.totalPrice,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      deliveryStatus: o.deliveryStatus,
      orderStatus: o.orderStatus,
      rejectionReason: o.rejectionReason,
      hasKeyDelivered: Boolean(o.digitalCode || (o.digitalCodes && o.digitalCodes.length > 0)),
      createdAt: o.createdAt,
    }));

  const myDeposits = (deposits || [])
    .filter((d) => d.userId === uid)
    .slice(0, 5)
    .map((d) => ({
      id: d.id,
      amount: d.amount,
      paymentMethod: d.paymentMethod,
      status: d.status,
      payhubStatus: d.payhubTxnStatus,
      amountInr: d.amountInr,
      createdAt: d.createdAt,
    }));

  // Never include keyCode values in AI prompt context
  const myKeysSummary = (digitalKeys || [])
    .filter((k) => !k.userId || k.userId === uid)
    .slice(0, 5)
    .map((k) => {
      const validity = formatRemainingValidity(k.expiresAt);
      return {
        gameName: k.gameName,
        duration: k.duration,
        hwidStatus: k.hwidStatus || (k.hwid ? 'BOUND' : 'UNBOUND'),
        expiresAt: k.expiresAt,
        isExpired: validity.expired,
      };
    });

  return {
    authenticated: true,
    displayName: user.displayName || user.name,
    role: user.role,
    walletBalance: Number(user.balance || 0),
    language,
    recentOrders: myOrders,
    recentDeposits: myDeposits,
    keysSummary: myKeysSummary,
  };
}

async function getOptionalAuthHeader(): Promise<Record<string, string>> {
  try {
    const token = await auth?.currentUser?.getIdToken().catch(() => '');
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // guest or local session
  }
  return {};
}

export async function requestCustomerAiSupport(params: {
  prompt: string;
  history: AiTurnItem[];
  topic: AiSupportTopic;
  language: 'en' | 'bn';
  catalogSummary: unknown;
  customerContext: unknown;
  useWebResearch?: boolean;
}): Promise<AiResponsePayload> {
  const authHeaders = await getOptionalAuthHeader();
  const res = await fetch('/api/ai-support', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(params),
  });

  const data = (await res.json().catch(() => ({}))) as AiResponsePayload;
  if (!res.ok || data.ok === false) {
    return {
      ok: false,
      source: 'error',
      errorCode: data.errorCode || `HTTP_${res.status}`,
      error: data.error || 'Gemini AI Support could not process your request right now.',
    };
  }
  return data;
}

export async function requestAdminAiAssistant(params: {
  prompt: string;
  history: AiTurnItem[];
  mode: 'operations' | 'support_draft' | 'panel_research';
  metrics?: Record<string, any>;
  catalogSummary?: unknown;
  customerThreadContext?: Record<string, any>;
  useWebResearch?: boolean;
}): Promise<AiResponsePayload> {
  const authHeaders = await getOptionalAuthHeader();
  const res = await fetch('/api/ai-assistant', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(params),
  });

  const data = (await res.json().catch(() => ({}))) as AiResponsePayload;
  if (!res.ok || data.ok === false) {
    return {
      ok: false,
      source: 'error',
      errorCode: data.errorCode || `HTTP_${res.status}`,
      error: data.error || 'Admin Gemini AI request failed.',
    };
  }
  return data;
}
