import {
  ExpenseRecord,
  Game,
  KeyStockItem,
  Order,
  PaymentMethodConfig,
  TopUpPackage
} from '../types';

export interface PackagePriceResult {
  basePrice: number;
  discountPercent: number;
  sellingPrice: number;
  originalPrice: number;
}

/**
 * Computes exact selling price from a base price and an explicit admin-configured discount (%).
 * Guarantees zero unintended/auto discounts when discountPercent is 0 or unset.
 */
export const calculatePackageSellingPrice = (
  rawBasePrice: number,
  rawDiscountPercent?: number
): PackagePriceResult => {
  const basePrice = Number.isFinite(rawBasePrice) ? Math.max(1, Math.round(rawBasePrice)) : 1;
  const parsedDiscount =
    typeof rawDiscountPercent === 'number' && Number.isFinite(rawDiscountPercent)
      ? Math.max(0, Math.min(90, Math.round(rawDiscountPercent)))
      : 0;

  if (parsedDiscount <= 0) {
    return {
      basePrice,
      discountPercent: 0,
      sellingPrice: basePrice,
      originalPrice: basePrice
    };
  }

  const sellingPrice = Math.max(1, Math.round(basePrice * (1 - parsedDiscount / 100)));
  return {
    basePrice,
    discountPercent: parsedDiscount,
    sellingPrice,
    originalPrice: basePrice
  };
};

/**
 * Normalizes duration labels (e.g. "2 Hours" -> "2 hour", "30 Days" -> "30 day")
 * so slight singular/plural spacing variations still match the exact same tier.
 */
export const normalizeDurationStr = (val?: string): string => {
  if (!val) return '';
  return val
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/hours\b/g, 'hour')
    .replace(/days\b/g, 'day')
    .replace(/hrs?\b/g, 'hour')
    .replace(/\s+key$/i, '')
    .trim();
};

/**
 * Strictly finds the next AVAILABLE pre-stocked license key matching the exact product (gameId)
 * and package/duration. NEVER falls back to an unrelated duration on the same product, and NEVER
 * synthesizes random fake keys.
 */
export const matchAvailableKey = (
  keyStock: KeyStockItem[],
  gameId: string,
  packageId: string,
  duration?: string
): KeyStockItem | null => {
  if (!Array.isArray(keyStock) || keyStock.length === 0) return null;

  const exactMatch = keyStock.find(
    (k) => k.status === 'AVAILABLE' && k.gameId === gameId && k.packageId === packageId
  );
  if (exactMatch) return exactMatch;

  const targetNormDuration = normalizeDurationStr(duration);
  if (targetNormDuration) {
    const durationMatch = keyStock.find(
      (k) =>
        k.status === 'AVAILABLE' &&
        k.gameId === gameId &&
        (!k.packageId || k.packageId === packageId) &&
        normalizeDurationStr(k.duration) === targetNormDuration
    );
    if (durationMatch) return durationMatch;
  }

  return null;
};

export const countAvailableKeysForPackage = (
  keyStock: KeyStockItem[],
  gameId: string,
  packageId: string,
  duration?: string
): number => {
  if (!Array.isArray(keyStock) || keyStock.length === 0) return 0;
  const targetNormDuration = normalizeDurationStr(duration);

  return keyStock.filter((k) => {
    if (k.status !== 'AVAILABLE' || k.gameId !== gameId) return false;
    if (k.packageId === packageId) return true;
    if (
      targetNormDuration &&
      !k.packageId &&
      normalizeDurationStr(k.duration) === targetNormDuration
    ) {
      return true;
    }
    return false;
  }).length;
};

export const checkPackagePurchaseEligibility = (
  pkg: TopUpPackage | undefined,
  quantity: number,
  productType?: Game['productType']
): { eligible: boolean; reason?: string } => {
  if (!pkg) {
    return { eligible: false, reason: 'Selected package not found.' };
  }
  if (!pkg.inStock) {
    return {
      eligible: false,
      reason: 'Stock Out — This duration package is currently marked out of stock by Admin.'
    };
  }
  if (!Number.isFinite(quantity) || quantity < 1) {
    return { eligible: false, reason: 'Quantity must be at least 1.' };
  }

  const isSupplierApi = pkg.fulfillmentMode === 'supplier_api' && Boolean(pkg.supplierApiId?.trim());

  if (
    !isSupplierApi &&
    (productType === 'game_key' || productType === 'voucher') &&
    typeof pkg.availableKeysCount === 'number'
  ) {
    if (pkg.availableKeysCount <= 0) {
      return {
        eligible: false,
        reason: 'Stock Out — No pre-stocked unused license keys left for this duration.'
      };
    }
    if (quantity > pkg.availableKeysCount) {
      return {
        eligible: false,
        reason: `Only ${pkg.availableKeysCount} unused key(s) remaining in stock for ${pkg.name}.`
      };
    }
  }

  return { eligible: true };
};

/**
 * Masks customer PII so public homepage Live Feed never leaks full names, emails, phones, or UIDs.
 */
export const maskCustomerName = (name?: string, email?: string): string => {
  const raw = (name || '').trim();
  if (raw && raw.toLowerCase() !== 'customer' && raw.toLowerCase() !== 'gamer') {
    const parts = raw.split(/\s+/).filter(Boolean);
    return parts
      .map((part) => {
        if (part.length <= 2) return `${part[0]}*`;
        return `${part.slice(0, 2)}${'*'.repeat(Math.min(4, part.length - 2))}`;
      })
      .join(' ');
  }

  const cleanEmail = (email || '').trim();
  if (cleanEmail.includes('@')) {
    const local = cleanEmail.split('@')[0];
    if (local.length <= 2) return `${local[0] || 'U'}***`;
    return `${local.slice(0, 2)}***`;
  }

  return 'Gamer ***';
};

export interface FinanceSummary {
  grossRevenue: number;
  completedOrdersCount: number;
  estimatedCogs: number;
  gatewayFees: number;
  operatingExpenses: number;
  netProfit: number;
  profitMarginPct: number;
}

export const computeFinanceSummary = (
  orders: Order[],
  products: Game[],
  expenses: ExpenseRecord[],
  paymentMethods: PaymentMethodConfig[]
): FinanceSummary => {
  const completed = orders.filter(
    (o) =>
      o.orderStatus === 'Completed' ||
      o.orderStatus === 'Approved' ||
      o.orderStatus === 'Delivered'
  );

  const feeMap = new Map<string, number>();
  paymentMethods.forEach((m) => feeMap.set(m.id, m.feePercent || 0));

  let grossRevenue = 0;
  let estimatedCogs = 0;
  let gatewayFees = 0;

  completed.forEach((ord) => {
    const rev = Number(ord.totalPrice) || 0;
    grossRevenue += rev;

    const feePct = feeMap.get(ord.paymentMethod) || 0;
    if (feePct > 0) {
      gatewayFees += Math.round((rev * feePct) / 100);
    }

    const prod = products.find((p) => p.id === ord.gameId || p.name === ord.gameName);
    const pkg = prod?.packages?.find((pk) => pk.id === ord.packageId || pk.name === ord.packageName);
    if (pkg && typeof pkg.costPrice === 'number' && pkg.costPrice > 0) {
      estimatedCogs += pkg.costPrice * Math.max(1, ord.quantity || 1);
    }
  });

  const operatingExpenses = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const netProfit = grossRevenue - estimatedCogs - gatewayFees - operatingExpenses;
  const profitMarginPct = grossRevenue > 0 ? Math.round((netProfit / grossRevenue) * 100) : 0;

  return {
    grossRevenue,
    completedOrdersCount: completed.length,
    estimatedCogs,
    gatewayFees,
    operatingExpenses,
    netProfit,
    profitMarginPct
  };
};
