import {
  DeliveryStatus,
  Game,
  KeyStockItem,
  Order,
  OrderStatus,
  PaymentMethodType,
  PaymentStatus
} from '../types';
import { normalizeDurationStr } from './pricingAndStock';

export interface PackageStockBreakdown {
  gameId: string;
  gameName: string;
  packageId: string;
  packageName: string;
  duration: string;
  total: number;
  available: number;
  delivered: number;
  stockHealth: 'OUT_OF_STOCK' | 'LOW_STOCK' | 'HEALTHY';
}

export interface GlobalKeyStockStats {
  totalKeys: number;
  availableKeys: number;
  soldKeys: number;
  outOfStockPackagesCount: number;
  lowStockPackagesCount: number;
  packageBreakdowns: PackageStockBreakdown[];
}

export const LOW_STOCK_THRESHOLD = 3;

export const keyMatchesTargetPackage = (
  item: KeyStockItem,
  gameId: string,
  packageId: string,
  duration?: string
): boolean => {
  if (item.gameId !== gameId) return false;
  if (item.packageId === packageId) return true;
  const targetNorm = normalizeDurationStr(duration);
  if (
    targetNorm &&
    (!item.packageId || item.packageId === packageId) &&
    normalizeDurationStr(item.duration) === targetNorm
  ) {
    return true;
  }
  return false;
};

/**
 * Selects up to `quantity` DISTINCT AVAILABLE keys for the exact product & package/duration.
 * Never reuses a delivered key, never repeats the same key ID, never creates fake keys.
 */
export const selectDistinctAvailableKeys = (
  keyStock: KeyStockItem[],
  gameId: string,
  packageId: string,
  quantity: number,
  duration?: string
): { ok: boolean; keys: KeyStockItem[]; availableCount: number; error?: string } => {
  const qty = Math.max(1, Math.floor(quantity || 1));
  const pool = keyStock.filter(
    (k) =>
      k.status === 'AVAILABLE' &&
      Boolean(k.keyCode && k.keyCode.trim()) &&
      keyMatchesTargetPackage(k, gameId, packageId, duration)
  );

  // Also guard against duplicate keyCode strings inside inventory
  const uniqueByCode: KeyStockItem[] = [];
  const seenCodes = new Set<string>();
  const seenIds = new Set<string>();

  for (const item of pool) {
    const cleanCode = item.keyCode.trim();
    if (!seenIds.has(item.id) && !seenCodes.has(cleanCode)) {
      seenIds.add(item.id);
      seenCodes.add(cleanCode);
      uniqueByCode.push(item);
    }
  }

  if (uniqueByCode.length === 0) {
    return {
      ok: false,
      keys: [],
      availableCount: 0,
      error: 'OUT OF STOCK — No pre-stocked unused keys available for this duration.'
    };
  }

  if (uniqueByCode.length < qty) {
    return {
      ok: false,
      keys: [],
      availableCount: uniqueByCode.length,
      error: `Insufficient key stock: requested ${qty}, only ${uniqueByCode.length} available.`
    };
  }

  return {
    ok: true,
    keys: uniqueByCode.slice(0, qty),
    availableCount: uniqueByCode.length
  };
};

/**
 * Cleans and deduplicates batch-pasted secret keys against already existing keys in stock.
 */
export const parseAndDeduplicateBatchKeys = (
  rawInput: string,
  existingKeys: KeyStockItem[]
): { newCodes: string[]; skippedDuplicates: number } => {
  const existingSet = new Set(existingKeys.map((k) => k.keyCode.trim()));
  const batchSeen = new Set<string>();
  const newCodes: string[] = [];
  let skippedDuplicates = 0;

  const tokens = rawInput
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const code of tokens) {
    if (existingSet.has(code) || batchSeen.has(code)) {
      skippedDuplicates++;
      continue;
    }
    batchSeen.add(code);
    newCodes.push(code);
  }

  return { newCodes, skippedDuplicates };
};

/**
 * Returns ONLY AVAILABLE (unsold) keys belonging strictly to the selected product + duration.
 * Delivered/sold keys are automatically excluded so they disappear from the duration's stock box.
 */
export const getAvailableKeysForDuration = (
  keyStock: KeyStockItem[],
  gameId: string,
  packageId: string,
  duration?: string
): KeyStockItem[] => {
  if (!Array.isArray(keyStock) || !gameId || !packageId) return [];
  return keyStock.filter(
    (k) =>
      k.status === 'AVAILABLE' &&
      Boolean(k.keyCode && k.keyCode.trim()) &&
      keyMatchesTargetPackage(k, gameId, packageId, duration)
  );
};

export interface DurationKeyBoxDiff {
  cleanEditorLines: string[];
  toAddCodes: string[];
  toRemoveItems: KeyStockItem[];
  skippedDeliveredDuplicates: string[];
}

/**
 * Computes exact additions and removals when the Admin edits the multi-line Key Stock Box
 * for a single product duration. Never re-adds keys that were already delivered/sold.
 */
export const computeDurationKeyBoxDiff = (
  allKeyStock: KeyStockItem[],
  scopedAvailableKeys: KeyStockItem[],
  editorText: string
): DurationKeyBoxDiff => {
  const deliveredSet = new Set(
    allKeyStock
      .filter((k) => k.status === 'DELIVERED')
      .map((k) => k.keyCode.trim())
  );

  const existingAvailMap = new Map<string, KeyStockItem>();
  scopedAvailableKeys.forEach((k) => {
    const code = k.keyCode.trim();
    if (code && !existingAvailMap.has(code)) {
      existingAvailMap.set(code, k);
    }
  });

  const cleanEditorLines: string[] = [];
  const editorSeen = new Set<string>();
  const skippedDeliveredDuplicates: string[] = [];

  const tokens = editorText
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const token of tokens) {
    if (editorSeen.has(token)) continue;
    if (deliveredSet.has(token)) {
      skippedDeliveredDuplicates.push(token);
      continue;
    }
    editorSeen.add(token);
    cleanEditorLines.push(token);
  }

  const toAddCodes = cleanEditorLines.filter((code) => !existingAvailMap.has(code));
  const toRemoveItems = scopedAvailableKeys.filter(
    (k) => !editorSeen.has(k.keyCode.trim())
  );

  return {
    cleanEditorLines,
    toAddCodes,
    toRemoveItems,
    skippedDeliveredDuplicates
  };
};

/**
 * Checks whether a submitted Transaction ID is already used on a non-rejected order or deposit.
 */
export const isDuplicateTransactionReference = (
  trxId: string | undefined,
  existingOrders: Pick<Order, 'transactionReference' | 'orderStatus' | 'paymentStatus'>[],
  existingDeposits: Array<{ transactionReference?: string; status?: string }> = []
): boolean => {
  const clean = (trxId || '').trim().toUpperCase();
  if (!clean || clean.startsWith('WALLET-') || clean.startsWith('PROOF-')) return false;

  const usedInOrder = existingOrders.some((o) => {
    const ref = (o.transactionReference || '').trim().toUpperCase();
    const isRejected = o.orderStatus === 'Rejected' || o.orderStatus === 'Cancelled' || o.paymentStatus === 'REJECTED';
    return Boolean(ref && ref === clean && !isRejected);
  });

  if (usedInOrder) return true;

  return existingDeposits.some((d) => {
    const ref = (d.transactionReference || '').trim().toUpperCase();
    return Boolean(ref && ref === clean && d.status !== 'REJECTED');
  });
};

/**
 * Computes global & product-package breakdown KPIs for Admin Key Stock Manager.
 */
export const computeKeyStockStats = (
  keyStock: KeyStockItem[],
  products: Game[],
  lowStockThreshold = LOW_STOCK_THRESHOLD
): GlobalKeyStockStats => {
  const totalKeys = keyStock.length;
  const availableKeys = keyStock.filter((k) => k.status === 'AVAILABLE').length;
  const soldKeys = keyStock.filter((k) => k.status === 'DELIVERED').length;

  const packageBreakdowns: PackageStockBreakdown[] = [];

  for (const game of products) {
    if (game.productType !== 'game_key' && game.productType !== 'voucher') continue;
    for (const pkg of game.packages || []) {
      const matching = keyStock.filter((k) =>
        keyMatchesTargetPackage(k, game.id, pkg.id, pkg.duration || pkg.name)
      );
      const available = matching.filter((k) => k.status === 'AVAILABLE').length;
      const delivered = matching.filter((k) => k.status === 'DELIVERED').length;
      const stockHealth: PackageStockBreakdown['stockHealth'] =
        available === 0
          ? 'OUT_OF_STOCK'
          : available <= lowStockThreshold
          ? 'LOW_STOCK'
          : 'HEALTHY';

      packageBreakdowns.push({
        gameId: game.id,
        gameName: game.name,
        packageId: pkg.id,
        packageName: pkg.name,
        duration: pkg.duration || pkg.name,
        total: matching.length,
        available,
        delivered,
        stockHealth
      });
    }
  }

  return {
    totalKeys,
    availableKeys,
    soldKeys,
    outOfStockPackagesCount: packageBreakdowns.filter((b) => b.stockHealth === 'OUT_OF_STOCK').length,
    lowStockPackagesCount: packageBreakdowns.filter((b) => b.stockHealth === 'LOW_STOCK').length,
    packageBreakdowns
  };
};

/**
 * Resolves separated Payment Status & Delivery Status consistently for both new and legacy orders.
 */
export const resolveOrderDualStatus = (
  order: Partial<Order>
): { paymentBadge: PaymentStatus; deliveryBadge: DeliveryStatus } => {
  const rawOrder = (order.orderStatus || '').toLowerCase();
  const rawPay = (order.paymentStatus || '').toUpperCase();

  let paymentBadge: PaymentStatus = 'VERIFICATION_PENDING';
  if (rawPay === 'PAID' || rawPay === 'APPROVED' || order.paymentMethod === 'wallet') {
    paymentBadge = 'PAID';
  } else if (rawPay === 'REJECTED') {
    paymentBadge = 'REJECTED';
  } else if (rawPay === 'REFUNDED') {
    paymentBadge = 'REFUNDED';
  } else if (rawPay === 'UNPAID') {
    paymentBadge = 'UNPAID';
  }

  if (rawOrder === 'rejected') paymentBadge = 'REJECTED';

  let deliveryBadge: DeliveryStatus = order.deliveryStatus || 'PENDING';
  if (!order.deliveryStatus) {
    if (rawOrder === 'completed' || rawOrder === 'approved' || rawOrder === 'delivered') {
      deliveryBadge = 'DELIVERED';
    } else if (rawOrder === 'rejected') {
      deliveryBadge = 'REJECTED';
    } else if (rawOrder === 'cancelled') {
      deliveryBadge = 'CANCELLED';
    } else {
      deliveryBadge = 'PENDING';
    }
  }

  return { paymentBadge, deliveryBadge };
};

/**
 * Parses single or multi-line delivered digital codes from an Order safely.
 */
export const extractOrderKeys = (order: Partial<Order>): string[] => {
  if (Array.isArray(order.digitalCodes) && order.digitalCodes.length > 0) {
    return order.digitalCodes.map((k) => k.trim()).filter(Boolean);
  }
  if (typeof order.digitalCode === 'string' && order.digitalCode.trim()) {
    return order.digitalCode
      .split(/\n+/)
      .map((k) => k.trim())
      .filter(Boolean);
  }
  return [];
};

/**
 * Builds deterministic state updates for an atomic Wallet purchase in pure memory (for unit tests
 * and offline fallback validation). Mirrors exact Firestore transaction preconditions.
 */
export interface WalletPurchaseSimulationInput {
  userId: string;
  userBalance: number;
  gameId: string;
  gameName: string;
  packageId: string;
  packageName: string;
  duration?: string;
  productType: Game['productType'];
  quantity: number;
  totalPrice: number;
  clientRequestId: string;
  existingOrders: Order[];
  keyStock: KeyStockItem[];
}

export interface WalletPurchaseSimulationResult {
  success: boolean;
  error?: string;
  order?: Order;
  nextBalance?: number;
  nextKeyStock?: KeyStockItem[];
  assignedKeys?: string[];
  idempotentReplay?: boolean;
}

export const executeWalletPurchasePure = (
  input: WalletPurchaseSimulationInput
): WalletPurchaseSimulationResult => {
  if (!input.userId) {
    return { success: false, error: 'Authentication required.' };
  }
  if (input.totalPrice <= 0 || !Number.isFinite(input.totalPrice)) {
    return { success: false, error: 'Invalid order total.' };
  }

  // Idempotency protection: prevent duplicate execution on double click / retry
  const dupOrder = input.existingOrders.find(
    (o) => o.clientRequestId && o.clientRequestId === input.clientRequestId
  );
  if (dupOrder) {
    return {
      success: true,
      order: dupOrder,
      nextBalance: input.userBalance,
      nextKeyStock: input.keyStock,
      assignedKeys: extractOrderKeys(dupOrder),
      idempotentReplay: true
    };
  }

  // Balance precondition
  if (input.userBalance < input.totalPrice) {
    return {
      success: false,
      error: `Insufficient wallet balance! Available: ৳${input.userBalance}, Required: ৳${input.totalPrice}.`
    };
  }

  const needsKey = input.productType === 'game_key' || input.productType === 'voucher';
  let assignedItems: KeyStockItem[] = [];

  if (needsKey) {
    const selection = selectDistinctAvailableKeys(
      input.keyStock,
      input.gameId,
      input.packageId,
      input.quantity,
      input.duration || input.packageName
    );
    if (!selection.ok) {
      return { success: false, error: selection.error || 'Out of stock.' };
    }
    assignedItems = selection.keys;
  }

  const now = new Date().toISOString();
  const orderId = `#${Math.floor(1000 + Math.random() * 9000)}`;
  const assignedIds = new Set(assignedItems.map((k) => k.id));
  const assignedCodes = assignedItems.map((k) => k.keyCode);

  const nextKeyStock = input.keyStock.map((k) => {
    if (!assignedIds.has(k.id)) return k;
    return {
      ...k,
      status: 'DELIVERED' as const,
      orderId,
      customerUid: input.userId,
      deliveredAt: now,
      hwidStatus: k.hwidStatus || ('UNBOUND' as const)
    };
  });

  const order: Order = {
    id: `ord-${input.clientRequestId}`,
    orderId,
    clientRequestId: input.clientRequestId,
    userId: input.userId,
    customerName: 'Customer',
    customerEmail: '',
    gameId: input.gameId,
    gameName: input.gameName,
    packageId: input.packageId,
    packageName: input.packageName,
    duration: input.duration,
    quantity: input.quantity,
    unitPrice: Math.round(input.totalPrice / Math.max(1, input.quantity)),
    totalPrice: input.totalPrice,
    paymentMethod: 'wallet' as PaymentMethodType,
    transactionReference: `WALLET-${input.clientRequestId.slice(-6).toUpperCase()}`,
    paymentStatus: 'PAID',
    deliveryStatus: 'DELIVERED',
    orderStatus: 'Completed' as OrderStatus,
    digitalCode: assignedCodes.length > 0 ? assignedCodes.join('\n') : undefined,
    digitalCodes: assignedCodes.length > 0 ? assignedCodes : undefined,
    approvedAt: now,
    approvedBy: 'SYSTEM_WALLET_AUTO',
    createdAt: now,
    updatedAt: now
  };

  return {
    success: true,
    order,
    nextBalance: input.userBalance - input.totalPrice,
    nextKeyStock,
    assignedKeys: assignedCodes
  };
};
