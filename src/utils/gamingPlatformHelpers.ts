import {
  CouponItem,
  Deposit,
  DigitalCodeItem,
  Game,
  KeySlotItem,
  Order,
  PanelStatusType,
  ReviewItem,
  SiteSettings,
  TopUpPackage,
  UserProfile,
} from '../types';
import { normalizeCategoryKey } from './catalogGrouping';
import { checkPackagePurchaseEligibility } from './pricingAndStock';
import { getResellerUnitPrice } from './resellerPricing';
import { getProductPriceSummary, getProductSoldCount, getProductStockSummary } from './marketplaceHelpers';
import { parseDurationToMs } from './hwidHelper';
import { resolveOrderDualStatus } from './keyStockEngine';

export interface MarketplaceSnapshot {
  activePanelsCount: number;
  safePanelsCount: number;
  testingPanelsCount: number;
  maintenancePanelsCount: number;
  totalAvailableKeys: number;
  totalCompletedOrders: number;
  avgVerifiedRating: number | null;
  verifiedReviewCount: number;
}

export function computeRealMarketplaceSnapshot(
  products: Game[],
  keySlots: KeySlotItem[] = [],
  orders: Order[] = [],
  reviews: ReviewItem[] = []
): MarketplaceSnapshot {
  const safeList = Array.isArray(products) ? products : [];
  let safePanelsCount = 0;
  let testingPanelsCount = 0;
  let maintenancePanelsCount = 0;

  for (const p of safeList) {
    const status: PanelStatusType = p.panelStatus || 'safe';
    if (status === 'maintenance') maintenancePanelsCount += 1;
    else if (status === 'testing') testingPanelsCount += 1;
    else safePanelsCount += 1;
  }

  let totalAvailableKeys = 0;
  if (Array.isArray(keySlots) && keySlots.length > 0) {
    totalAvailableKeys = keySlots.filter((s) => s.status === 'AVAILABLE').length;
  } else {
    for (const p of safeList) {
      for (const pkg of p.packages || []) {
        if (typeof pkg.availableKeysCount === 'number' && Number.isFinite(pkg.availableKeysCount)) {
          totalAvailableKeys += Math.max(0, pkg.availableKeysCount);
        }
      }
    }
  }

  const totalCompletedOrders = (Array.isArray(orders) ? orders : []).filter((o) => {
    const st = (o.orderStatus || '').toLowerCase();
    const del = (o.deliveryStatus || '').toLowerCase();
    return st === 'completed' || st === 'delivered' || st === 'approved' || del === 'delivered';
  }).length;

  const approvedReviews = (Array.isArray(reviews) ? reviews : []).filter(
    (r) => (r.status || 'APPROVED') === 'APPROVED' && Number.isFinite(r.rating) && r.rating > 0
  );

  const avgVerifiedRating =
    approvedReviews.length > 0
      ? Math.round(
          (approvedReviews.reduce((acc, r) => acc + r.rating, 0) / approvedReviews.length) * 10
        ) / 10
      : null;

  return {
    activePanelsCount: safeList.length,
    safePanelsCount,
    testingPanelsCount,
    maintenancePanelsCount,
    totalAvailableKeys,
    totalCompletedOrders,
    avgVerifiedRating,
    verifiedReviewCount: approvedReviews.length,
  };
}

export type CatalogSortOption =
  | 'default'
  | 'popular'
  | 'price-asc'
  | 'price-desc'
  | 'most-stock'
  | 'most-sold'
  | 'name';

export interface CatalogFilterOptions {
  category?: string;
  query?: string;
  onlyInStock?: boolean;
  onlySafe?: boolean;
  favoritesOnly?: boolean;
  favoriteIds?: string[];
  sortBy?: CatalogSortOption;
  orders?: Order[];
}

export function filterAndSortCatalog(products: Game[], options: CatalogFilterOptions = {}): Game[] {
  const {
    category = 'all',
    query = '',
    onlyInStock = false,
    onlySafe = false,
    favoritesOnly = false,
    favoriteIds = [],
    sortBy = 'default',
    orders = [],
  } = options;

  const favSet = new Set(favoriteIds);
  const normCat = normalizeCategoryKey(category);
  const cleanQuery = query.trim().toLowerCase();

  const filtered = (Array.isArray(products) ? products : []).filter((game) => {
    if (normCat !== 'all' && normalizeCategoryKey(game.category) !== normCat) {
      return false;
    }
    if (favoritesOnly && !favSet.has(game.id)) {
      return false;
    }
    if (onlySafe && (game.panelStatus || 'safe') !== 'safe') {
      return false;
    }
    if (onlyInStock && getProductStockSummary(game).isOutOfStock) {
      return false;
    }
    if (cleanQuery) {
      const matchesName = (game.name || '').toLowerCase().includes(cleanQuery);
      const matchesBn = (game.banglaName || '').toLowerCase().includes(cleanQuery);
      const matchesCat = (game.categoryLabel || '').toLowerCase().includes(cleanQuery);
      const matchesPkg = (game.packages || []).some(
        (p) =>
          (p.name || '').toLowerCase().includes(cleanQuery) ||
          (p.duration || '').toLowerCase().includes(cleanQuery)
      );
      if (!matchesName && !matchesBn && !matchesCat && !matchesPkg) {
        return false;
      }
    }
    return true;
  });

  if (sortBy === 'default') return filtered;

  return [...filtered].sort((a, b) => {
    if (sortBy === 'price-asc') {
      return getProductPriceSummary(a).minPrice - getProductPriceSummary(b).minPrice;
    }
    if (sortBy === 'price-desc') {
      return getProductPriceSummary(b).minPrice - getProductPriceSummary(a).minPrice;
    }
    if (sortBy === 'most-stock') {
      const stockA = getProductStockSummary(a).totalAvailableKeys ?? (getProductStockSummary(a).isOutOfStock ? 0 : 1);
      const stockB = getProductStockSummary(b).totalAvailableKeys ?? (getProductStockSummary(b).isOutOfStock ? 0 : 1);
      return stockB - stockA;
    }
    if (sortBy === 'most-sold') {
      return getProductSoldCount(b, orders) - getProductSoldCount(a, orders);
    }
    if (sortBy === 'name') {
      return (a.name || '').localeCompare(b.name || '');
    }
    // 'popular'
    const popA = (a.isPopular ? 2 : 0) + (a.isHot ? 1 : 0);
    const popB = (b.isPopular ? 2 : 0) + (b.isHot ? 1 : 0);
    if (popB !== popA) return popB - popA;
    return getProductSoldCount(b, orders) - getProductSoldCount(a, orders);
  });
}

export interface PackageValueMetric {
  packageId: string;
  effectivePrice: number;
  durationHours: number;
  unitCostLabel: string;
  hourlyCost: number;
  isBestValue: boolean;
  isInStock: boolean;
}

export function computePackageValueMetrics(
  packages: TopUpPackage[],
  productType: Game['productType'],
  user: UserProfile | null
): Record<string, PackageValueMetric> {
  const result: Record<string, PackageValueMetric> = {};
  if (!Array.isArray(packages) || packages.length === 0) return result;

  let bestEligibleId: string | null = null;
  let lowestEligibleHourly = Infinity;
  let eligibleCount = 0;

  for (const pkg of packages) {
    const effectivePrice = getResellerUnitPrice(pkg, user, false);
    const stockCheck = checkPackagePurchaseEligibility(pkg, 1, productType);
    const ms = parseDurationToMs(pkg.duration || pkg.name);
    const durationHours = Math.max(1, ms / (1000 * 60 * 60));
    const hourlyCost = effectivePrice / durationHours;

    let unitCostLabel = `~৳${Math.max(1, Math.round(hourlyCost))}/hr`;
    if (durationHours >= 24) {
      const days = Math.max(1, Math.round(durationHours / 24));
      const perDay = effectivePrice / days;
      unitCostLabel = `~৳${Math.max(1, Math.round(perDay))}/day`;
    }

    if (stockCheck.eligible) {
      eligibleCount += 1;
      if (hourlyCost < lowestEligibleHourly) {
        lowestEligibleHourly = hourlyCost;
        bestEligibleId = pkg.id;
      }
    }

    result[pkg.id] = {
      packageId: pkg.id,
      effectivePrice,
      durationHours,
      unitCostLabel,
      hourlyCost,
      isBestValue: false,
      isInStock: stockCheck.eligible,
    };
  }

  if (eligibleCount >= 2 && bestEligibleId && result[bestEligibleId]) {
    result[bestEligibleId].isBestValue = true;
  }

  return result;
}

export interface ComparisonSpecRow {
  label: string;
  labelBn: string;
  values: string[];
}

export function buildComparisonSpecs(games: Game[]): ComparisonSpecRow[] {
  const list = (Array.isArray(games) ? games : []).slice(0, 3);
  if (list.length === 0) return [];

  return [
    {
      label: 'Platform & Type',
      labelBn: 'প্ল্যাটফর্ম',
      values: list.map((g) => g.categoryLabel || normalizeCategoryKey(g.category).toUpperCase()),
    },
    {
      label: 'Safety Status',
      labelBn: 'নিরাপত্তা স্ট্যাটাস',
      values: list.map((g) => {
        const st = g.panelStatus || 'safe';
        return st === 'safe' ? 'Safe & Undetected' : st === 'testing' ? 'Risk / Testing' : 'Maintenance';
      }),
    },
    {
      label: 'Root / Jailbreak',
      labelBn: 'রুট / জেলব্রেক',
      values: list.map((g) => {
        const cat = normalizeCategoryKey(g.category);
        if (cat === 'root') return 'Root Required (Magisk / KSU)';
        if (cat === 'ios') return 'No Jailbreak Needed (iOS IPA)';
        if (cat === 'pc') return 'Windows 10/11 PC';
        if (cat === 'services') return 'Service / Account Pass';
        return 'No Root Required (Android)';
      }),
    },
    {
      label: 'Starting Price',
      labelBn: 'সর্বনিম্ন মূল্য',
      values: list.map((g) => {
        const { minPrice, maxPrice, hasRange } = getProductPriceSummary(g);
        return hasRange ? `৳${minPrice} – ৳${maxPrice}` : `৳${minPrice}`;
      }),
    },
    {
      label: 'Available Keys',
      labelBn: 'উপলব্ধ কি স্টক',
      values: list.map((g) => getProductStockSummary(g).stockLabel),
    },
    {
      label: 'Delivery Speed',
      labelBn: 'ডেলিভারি সময়',
      values: list.map((g) => g.deliveryTime || 'Instant Key'),
    },
    {
      label: 'HWID Device Lock',
      labelBn: 'HWID নিরাপত্তা',
      values: list.map((g) =>
        g.productType === 'game_key' || g.productType === 'voucher' ? 'Hardware Protected' : 'Standard'
      ),
    },
  ];
}

export interface RealUserNotification {
  id: string;
  kind: 'broadcast' | 'order_pending' | 'order_ready' | 'key_unbound' | 'key_expiring' | 'deposit_pending';
  title: string;
  message: string;
  targetTab?: 'my-orders' | 'my-keys' | 'add-fund' | 'home';
  severity: 'info' | 'warning' | 'success';
  timestamp: string;
}

export function buildRealUserNotifications(params: {
  orders?: Order[];
  deposits?: Deposit[];
  digitalKeys?: DigitalCodeItem[];
  broadcast?: SiteSettings['broadcast'];
  nowMs?: number;
}): RealUserNotification[] {
  const { orders = [], deposits = [], digitalKeys = [], broadcast, nowMs = Date.now() } = params;
  const items: RealUserNotification[] = [];

  if (broadcast?.active && broadcast.message?.trim()) {
    items.push({
      id: `bc-${broadcast.id}`,
      kind: 'broadcast',
      title: broadcast.title?.trim() || 'Official Store Announcement',
      message: broadcast.message.trim(),
      targetTab: 'home',
      severity: broadcast.type === 'warning' ? 'warning' : 'info',
      timestamp: broadcast.updatedAt || new Date(nowMs).toISOString(),
    });
  }

  for (const ord of orders) {
    const { paymentBadge, deliveryBadge } = resolveOrderDualStatus(ord);
    if (ord.paymentMethod !== 'wallet' && paymentBadge === 'VERIFICATION_PENDING') {
      items.push({
        id: `ord-pend-${ord.id}`,
        kind: 'order_pending',
        title: `Order ${ord.orderId} Pending Review`,
        message: `${ord.gameName} (${ord.packageName}) verification is in queue.`,
        targetTab: 'my-orders',
        severity: 'warning',
        timestamp: ord.createdAt,
      });
    } else if (deliveryBadge === 'DELIVERED' && ord.digitalCode) {
      const ageMs = nowMs - new Date(ord.updatedAt || ord.createdAt).getTime();
      if (!isNaN(ageMs) && ageMs <= 72 * 60 * 60 * 1000) {
        items.push({
          id: `ord-ready-${ord.id}`,
          kind: 'order_ready',
          title: `Key Delivered · ${ord.orderId}`,
          message: `${ord.gameName} key is active in your Key Vault.`,
          targetTab: 'my-keys',
          severity: 'success',
          timestamp: ord.updatedAt || ord.createdAt,
        });
      }
    }
  }

  for (const dep of deposits) {
    if (dep.status === 'VERIFICATION_PENDING') {
      items.push({
        id: `dep-pend-${dep.id}`,
        kind: 'deposit_pending',
        title: `Wallet Deposit Under Review`,
        message: `৳${dep.amount} via ${dep.paymentMethod.toUpperCase()} (${dep.depositRef}) awaiting approval.`,
        targetTab: 'add-fund',
        severity: 'warning',
        timestamp: dep.createdAt,
      });
    }
  }

  for (const keyItem of digitalKeys) {
    const hwidStatus = keyItem.hwidStatus || (keyItem.hwid ? 'BOUND' : 'UNBOUND');
    if (hwidStatus === 'UNBOUND' && keyItem.status === 'COMPLETED') {
      items.push({
        id: `key-unbound-${keyItem.id}`,
        kind: 'key_unbound',
        title: `Bind Device for ${keyItem.gameName}`,
        message: `Key ${keyItem.code.slice(0, 8)}... is ready for 1-click HWID activation.`,
        targetTab: 'my-keys',
        severity: 'info',
        timestamp: keyItem.date || new Date(nowMs).toISOString(),
      });
    }
    if (keyItem.expiresAt) {
      const diff = new Date(keyItem.expiresAt).getTime() - nowMs;
      if (!isNaN(diff) && diff > 0 && diff <= 24 * 60 * 60 * 1000) {
        items.push({
          id: `key-exp-${keyItem.id}`,
          kind: 'key_expiring',
          title: `Key Expiring Soon · ${keyItem.gameName}`,
          message: `${keyItem.packageName} expires within 24 hours. Renew anytime.`,
          targetTab: 'my-keys',
          severity: 'warning',
          timestamp: keyItem.expiresAt,
        });
      }
    }
  }

  return items.slice(0, 10);
}

export interface OrderStepState {
  key: 'placed' | 'payment' | 'dispatch' | 'completed';
  label: string;
  labelBn: string;
  state: 'completed' | 'active' | 'pending' | 'error';
}

export function computeOrderProgressSteps(order: Order): OrderStepState[] {
  const { paymentBadge, deliveryBadge } = resolveOrderDualStatus(order);
  const isRejected =
    paymentBadge === 'REJECTED' ||
    deliveryBadge === 'REJECTED' ||
    deliveryBadge === 'CANCELLED' ||
    order.orderStatus === 'Rejected' ||
    order.orderStatus === 'Cancelled';

  if (isRejected) {
    return [
      { key: 'placed', label: 'Placed', labelBn: 'অর্ডার জমা', state: 'completed' },
      { key: 'payment', label: 'Payment', labelBn: 'পেমেন্ট', state: paymentBadge === 'PAID' ? 'completed' : 'error' },
      { key: 'dispatch', label: 'Key Stock', labelBn: 'কি স্টক', state: 'error' },
      { key: 'completed', label: 'Closed', labelBn: 'বাতিল', state: 'error' },
    ];
  }

  if (deliveryBadge === 'DELIVERED' || order.orderStatus === 'Completed' || order.orderStatus === 'Delivered') {
    return [
      { key: 'placed', label: 'Placed', labelBn: 'অর্ডার জমা', state: 'completed' },
      { key: 'payment', label: 'Paid', labelBn: 'পেমেন্ট সফল', state: 'completed' },
      { key: 'dispatch', label: 'Key Assigned', labelBn: 'কি ডিসপ্যাচ', state: 'completed' },
      { key: 'completed', label: 'Delivered', labelBn: 'সম্পন্ন', state: 'completed' },
    ];
  }

  if (paymentBadge === 'PAID' || order.orderStatus === 'Processing' || order.orderStatus === 'Approved') {
    return [
      { key: 'placed', label: 'Placed', labelBn: 'অর্ডার জমা', state: 'completed' },
      { key: 'payment', label: 'Paid', labelBn: 'পেমেন্ট সফল', state: 'completed' },
      { key: 'dispatch', label: 'Dispatching', labelBn: 'প্রসেসিং', state: 'active' },
      { key: 'completed', label: 'Delivery', labelBn: 'ডেলিভারি', state: 'pending' },
    ];
  }

  return [
    { key: 'placed', label: 'Placed', labelBn: 'অর্ডার জমা', state: 'completed' },
    { key: 'payment', label: 'Verifying', labelBn: 'যাচাই চলছে', state: 'active' },
    { key: 'dispatch', label: 'Key Stock', labelBn: 'কি স্টক', state: 'pending' },
    { key: 'completed', label: 'Delivery', labelBn: 'ডেলিভারি', state: 'pending' },
  ];
}

export interface DeviceCompatibilitySpec {
  osRequirement: string;
  privilegeRequirement: string;
  installationFlow: string[];
  installationFlowBn: string[];
}

export function getDeviceCompatibilitySpecs(game: Game): DeviceCompatibilitySpec {
  const cat = normalizeCategoryKey(game.category);
  if (cat === 'root') {
    return {
      osRequirement: 'Android 10 – 15 (ARM64-v8a)',
      privilegeRequirement: 'Magisk v26+ or KernelSU Root Access Required',
      installationFlow: [
        'Purchase license key (pre-stocked instant fulfillment).',
        'Open My Keys to unlock the Download Hub & Magisk/Kernel zip.',
        'Bind your Device HWID in My Keys and launch with root grant.',
      ],
      installationFlowBn: [
        'প্রি-স্টকড ইনভেন্টরি থেকে লাইসেন্স কি কিনুন।',
        'My Keys থেকে ডাউনলোড হাব ও রুট ফাইল সংগ্রহ করুন।',
        'ডিভাইস HWID বাইন্ড করে রুট পারমিশন দিয়ে চালু করুন।',
      ],
    };
  }
  if (cat === 'ios') {
    return {
      osRequirement: 'iPhone / iPad (iOS 15 – iOS 18+)',
      privilegeRequirement: 'No Jailbreak Required · ESign / GBox / Scarlet IPA',
      installationFlow: [
        'Complete checkout to unlock signed IPA & private key.',
        'Install IPA via certificate signer inside My Keys Download Hub.',
        'Activate your key once inside the app and play safely.',
      ],
      installationFlowBn: [
        'অর্ডার শেষে সরাসরি সাইন্ড IPA এবং লাইসেন্স কি পান।',
        'My Keys এর ডাউনলোড হাব থেকে নির্দেশনা অনুযায়ী ইন্সটল করুন।',
        'অ্যাপের ভেতর কি দিয়ে একটিভেট করুন।',
      ],
    };
  }
  if (cat === 'pc') {
    return {
      osRequirement: 'Windows 10 / Windows 11 (64-bit)',
      privilegeRequirement: 'BlueStacks 5 / MSI App Player / SmartGaGa Support',
      installationFlow: [
        'Unlock loader download & private HWID license key automatically.',
        'Temporarily pause Windows Defender real-time scan before extract.',
        'Run loader as Administrator and paste your purchased license key.',
      ],
      installationFlowBn: [
        'অর্ডার শেষে অটোমেটিক পিসি লোডার ও কি পেয়ে যাবেন।',
        'ফাইল এক্সট্র্যাক্টের আগে অ্যান্টিভাইরাস রিয়েল-টাইম পজ করুন।',
        'অ্যাডমিনিস্ট্রেটর মোডে লোডার রান করে কি পেস্ট করুন।',
      ],
    };
  }
  if (cat === 'services') {
    return {
      osRequirement: 'Any Smartphone or PC',
      privilegeRequirement: 'Instant Digital Pass / Service Fulfillment',
      installationFlow: [
        'Provide required player UID or WhatsApp contact cleanly.',
        'Complete Wallet or QR payment for instant order logging.',
        'Track status live inside My Orders or Order Tracker.',
      ],
      installationFlowBn: [
        'সঠিক UID বা হোয়াটসঅ্যাপ নম্বর দিয়ে অর্ডার করুন।',
        'ওয়ালেট বা কিউআর পেমেন্ট সম্পন্ন করুন।',
        'My Orders থেকে লাইভ আপডেট ট্র্যাক করুন।',
      ],
    };
  }

  return {
    osRequirement: 'Android 10 – 15 (Non-Root 64-bit)',
    privilegeRequirement: 'No Root Needed · Safe Main/Second ID Support',
    installationFlow: [
      'Complete purchase to claim the next unused pre-stocked key.',
      'Open My Keys to download the verified Non-Root APK build.',
      'Bind your Device HWID in 1 click and sign in with your license key.',
    ],
    installationFlowBn: [
      'কেনাকাটার সাথে সাথেই অরিজিনাল প্রি-স্টকড কি পেয়ে যাবেন।',
      'My Keys পেজ থেকে ভেরিফাইড নন-রুট APK ডাউনলোড করুন।',
      '১ ক্লিকে HWID বাইন্ড করে কি দিয়ে লগইন করুন।',
    ],
  };
}

export function formatKeyValidityProgress(
  activatedAt?: string,
  expiresAt?: string,
  duration?: string,
  nowMs = Date.now()
): { percentRemaining: number; state: 'unbound' | 'active' | 'urgent' | 'expired' } {
  if (!expiresAt) {
    return { percentRemaining: 100, state: 'unbound' };
  }
  const expMs = new Date(expiresAt).getTime();
  if (isNaN(expMs)) {
    return { percentRemaining: 100, state: 'active' };
  }
  const remaining = expMs - nowMs;
  if (remaining <= 0) {
    return { percentRemaining: 0, state: 'expired' };
  }
  const totalSpan = activatedAt && !isNaN(new Date(activatedAt).getTime())
    ? Math.max(1, expMs - new Date(activatedAt).getTime())
    : parseDurationToMs(duration);

  const pct = Math.max(2, Math.min(100, Math.round((remaining / totalSpan) * 100)));
  return {
    percentRemaining: pct,
    state: pct <= 20 || remaining <= 2 * 60 * 60 * 1000 ? 'urgent' : 'active',
  };
}

export function getEligibleCouponsForOrder(
  coupons: CouponItem[],
  orderTotal: number,
  nowMs = Date.now()
): CouponItem[] {
  return (Array.isArray(coupons) ? coupons : []).filter((c) => {
    if (!c.active) return false;
    if (c.expiresAt && new Date(c.expiresAt).getTime() < nowMs) return false;
    if (c.minOrderAmount && orderTotal < c.minOrderAmount) return false;
    return true;
  });
}

export function formatOrderReceiptText(order: Order, brandName = '2XESHOP'): string {
  const lines = [
    `====================================`,
    `${brandName} OFFICIAL ORDER RECEIPT`,
    `====================================`,
    `Order ID: ${order.orderId}`,
    `Date: ${new Date(order.createdAt).toLocaleString('en-GB')}`,
    `Product: ${order.gameName}`,
    `Package: ${order.packageName}${order.duration ? ` (${order.duration})` : ''} x${order.quantity || 1}`,
    `Payment Method: ${order.paymentMethod.toUpperCase()}`,
    `Payment Status: ${order.paymentStatus}`,
    `Order Status: ${order.orderStatus}`,
    `Total Paid: ৳${order.totalPrice}`,
  ];
  if (order.digitalCodes && order.digitalCodes.length > 0) {
    lines.push(`Delivered Key(s): ${order.digitalCodes.join(', ')}`);
  } else if (order.digitalCode) {
    lines.push(`Delivered Key: ${order.digitalCode}`);
  }
  if (order.transactionReference) {
    lines.push(`Transaction Ref: ${order.transactionReference}`);
  }
  lines.push(`====================================`);
  return lines.join('\n');
}
