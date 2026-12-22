import { CategoryConfig, Game, TopUpPackage } from '../types';
import { normalizeCategoryKey } from './catalogGrouping';
import { checkPackagePurchaseEligibility } from './pricingAndStock';

export interface ProductPriceSummary {
  minPrice: number;
  maxPrice: number;
  hasRange: boolean;
}

export interface ProductStockSummary {
  isOutOfStock: boolean;
  totalAvailableKeys: number | null;
  inStockPackageCount: number;
  totalPackageCount: number;
  stockLabel: string;
}

export function getProductPriceSummary(game: Game): ProductPriceSummary {
  const packages: TopUpPackage[] = Array.isArray(game.packages) ? game.packages : [];
  if (packages.length === 0) {
    return { minPrice: 0, maxPrice: 0, hasRange: false };
  }
  const prices = packages
    .map((p) => Number(p.price))
    .filter((n) => Number.isFinite(n) && n >= 0);

  if (prices.length === 0) {
    return { minPrice: 0, maxPrice: 0, hasRange: false };
  }

  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  return {
    minPrice,
    maxPrice,
    hasRange: maxPrice > minPrice,
  };
}

export function getProductStockSummary(game: Game): ProductStockSummary {
  const packages: TopUpPackage[] = Array.isArray(game.packages) ? game.packages : [];
  if (packages.length === 0) {
    return {
      isOutOfStock: true,
      totalAvailableKeys: 0,
      inStockPackageCount: 0,
      totalPackageCount: 0,
      stockLabel: 'Out of Stock',
    };
  }

  let inStockPackageCount = 0;
  let keyTrackedCount = 0;
  let keySum = 0;
  let hasActiveSupplierApi = false;

  for (const pkg of packages) {
    const eligibility = checkPackagePurchaseEligibility(pkg, 1, game.productType);
    const isApiPkg = pkg.fulfillmentMode === 'supplier_api' && Boolean(pkg.supplierApiId?.trim());
    if (eligibility.eligible) {
      inStockPackageCount += 1;
      if (isApiPkg) {
        hasActiveSupplierApi = true;
      }
    }
    if (!isApiPkg && typeof pkg.availableKeysCount === 'number' && Number.isFinite(pkg.availableKeysCount)) {
      keyTrackedCount += 1;
      keySum += Math.max(0, pkg.availableKeysCount);
    }
  }

  const isOutOfStock = inStockPackageCount === 0;
  const totalAvailableKeys = keyTrackedCount > 0 ? keySum : null;

  let stockLabel = 'Instant Delivery';
  if (isOutOfStock) {
    stockLabel = 'Paused';
  } else if (hasActiveSupplierApi) {
    stockLabel = 'Instant Auto API';
  } else {
    stockLabel = `Live Delivery · ${inStockPackageCount} ${inStockPackageCount === 1 ? 'Plan' : 'Plans'}`;
  }

  return {
    isOutOfStock,
    totalAvailableKeys,
    inStockPackageCount,
    totalPackageCount: packages.length,
    stockLabel,
  };
}

export function getCategoryCounts(
  products: Game[],
  categories: CategoryConfig[]
): Record<string, number> {
  const counts: Record<string, number> = {
    all: Array.isArray(products) ? products.length : 0,
  };

  for (const cat of categories) {
    const normId = normalizeCategoryKey(cat.id);
    if (normId === 'all') continue;
    counts[cat.id] = 0;
  }

  for (const prod of products || []) {
    const prodKey = normalizeCategoryKey(prod.category);
    for (const cat of categories) {
      const catKey = normalizeCategoryKey(cat.id);
      if (catKey !== 'all' && catKey === prodKey) {
        counts[cat.id] = (counts[cat.id] || 0) + 1;
      }
    }
  }

  return counts;
}

export function selectPopularProducts(products: Game[], limit = 3): Game[] {
  if (!Array.isArray(products) || products.length === 0) return [];
  const popular = products.filter((p) => p.isPopular || p.isFeatured || p.isHot);
  const rest = products.filter((p) => !popular.some((pop) => pop.id === p.id));
  return [...popular, ...rest].slice(0, limit);
}

export interface TickerDisplayItem {
  id: string;
  gameName: string;
  duration?: string;
  badgeText: string;
}

const COMPLETED_ORDER_STATUSES = new Set(['completed', 'approved', 'delivered']);

export function getProductSoldCount(
  game: Pick<Game, 'id' | 'soldCount'>,
  orders?: Array<{ gameId?: string; quantity?: number; orderStatus?: string; paymentStatus?: string }>
): number {
  const baseCount = typeof game.soldCount === 'number' && Number.isFinite(game.soldCount) && game.soldCount > 0
    ? Math.floor(game.soldCount)
    : 0;

  if (!Array.isArray(orders) || orders.length === 0) {
    return baseCount;
  }

  let liveCompletedUnits = 0;
  for (const ord of orders) {
    if (ord.gameId !== game.id) continue;
    const statusNorm = (ord.orderStatus || '').toLowerCase();
    const payNorm = (ord.paymentStatus || '').toLowerCase();
    if (COMPLETED_ORDER_STATUSES.has(statusNorm) || payNorm === 'paid' || payNorm === 'approved') {
      const qty = typeof ord.quantity === 'number' && Number.isFinite(ord.quantity) && ord.quantity > 0 ? Math.floor(ord.quantity) : 1;
      liveCompletedUnits += qty;
    }
  }

  return baseCount + liveCompletedUnits;
}

export function mergeLiveTickerItems(
  liveFeed: Array<{ id: string; gameName?: string; packageName?: string; duration?: string; amount?: number }>,
  liveTickerConfig?: {
    enabled?: boolean;
    includeLiveOrders?: boolean;
    customItems?: Array<{ id: string; gameName: string; duration?: string; badgeText: string }>;
  }
): TickerDisplayItem[] {
  if (liveTickerConfig?.enabled === false) {
    return [];
  }

  const customList: TickerDisplayItem[] = Array.isArray(liveTickerConfig?.customItems)
    ? liveTickerConfig.customItems
        .filter((item) => item && item.gameName?.trim())
        .map((item) => ({
          id: `custom-${item.id}`,
          gameName: item.gameName.trim(),
          duration: item.duration?.trim() || undefined,
          badgeText: item.badgeText?.trim() || 'LIVE',
        }))
    : [];

  const includeOrders = liveTickerConfig?.includeLiveOrders !== false;
  const liveList: TickerDisplayItem[] =
    includeOrders && Array.isArray(liveFeed)
      ? liveFeed.slice(0, 8).map((item, idx) => ({
          id: item.id || `lf-${idx}`,
          gameName: item.gameName || item.packageName || 'Panel Key',
          duration: item.duration || undefined,
          badgeText: `ORD-${String(item.id || idx).slice(-4).toUpperCase()} · ৳${item.amount ?? 0}`,
        }))
      : [];

  return [...customList, ...liveList];
}
