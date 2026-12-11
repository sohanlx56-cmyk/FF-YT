import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRealMarketplaceSnapshot,
  filterAndSortCatalog,
  computePackageValueMetrics,
  buildComparisonSpecs,
  buildRealUserNotifications,
  computeOrderProgressSteps,
  getDeviceCompatibilitySpecs,
  formatKeyValidityProgress,
  getEligibleCouponsForOrder,
  formatOrderReceiptText,
} from './gamingPlatformHelpers';
import { Game, KeySlotItem, Order, ReviewItem, Deposit, DigitalCodeItem, CouponItem } from '../types';

const sampleProducts: Game[] = [
  {
    id: 'drip-wire',
    slug: 'drip-wire',
    name: 'DRIP WIRE - NON ROOT VIP',
    category: 'non_root',
    categoryLabel: 'Non Root Panel',
    image: '/assets/panels/nonroot.jpg',
    bannerImage: '/assets/panels/nonroot.jpg',
    description: 'Non root panel',
    deliveryTime: 'Instant License Key',
    productType: 'game_key',
    isPopular: true,
    soldCount: 40,
    panelStatus: 'safe',
    fields: [],
    packages: [
      { id: 'dw-1h', name: '1 Hour Key', duration: '1 Hour', originalPrice: 20, price: 20, inStock: true, availableKeysCount: 3 },
      { id: 'dw-1d', name: '1 Day Key', duration: '1 Day', originalPrice: 240, price: 240, inStock: true, availableKeysCount: 2 },
      { id: 'dw-30d', name: '30 Day Key', duration: '30 Day', originalPrice: 5700, price: 5700, inStock: false, availableKeysCount: 0 },
    ],
  },
  {
    id: 'bala-mods',
    slug: 'bala-mods',
    name: 'BALA MODS - ROOT',
    category: 'root',
    categoryLabel: 'Root Panel',
    image: '/assets/panels/root.jpg',
    bannerImage: '/assets/panels/root.jpg',
    description: 'Root panel',
    deliveryTime: 'Instant Secret Key',
    productType: 'game_key',
    isPopular: false,
    soldCount: 15,
    panelStatus: 'testing',
    fields: [],
    packages: [
      { id: 'bm-1h', name: '1 Hour', duration: '1 Hour', originalPrice: 15, price: 15, inStock: false, availableKeysCount: 0 },
    ],
  },
];

test('computeRealMarketplaceSnapshot counts purely real Firestore inputs without fabrication', () => {
  const slots: KeySlotItem[] = [
    { id: 's1', gameId: 'drip-wire', packageId: 'dw-1h', duration: '1 Hour', status: 'AVAILABLE', createdAt: '2026-11-01T00:00:00Z' },
    { id: 's2', gameId: 'drip-wire', packageId: 'dw-1h', duration: '1 Hour', status: 'AVAILABLE', createdAt: '2026-11-01T00:00:00Z' },
    { id: 's3', gameId: 'drip-wire', packageId: 'dw-1h', duration: '1 Hour', status: 'DELIVERED', createdAt: '2026-11-01T00:00:00Z' },
  ];
  const orders: Order[] = [
    {
      id: 'o1', orderId: '#1001', customerName: 'A', customerEmail: 'a@b.com',
      gameId: 'drip-wire', gameName: 'DRIP WIRE', packageId: 'dw-1h', packageName: '1 Hour Key',
      quantity: 1, unitPrice: 20, totalPrice: 20, paymentMethod: 'wallet',
      paymentStatus: 'PAID', deliveryStatus: 'DELIVERED', orderStatus: 'Completed',
      createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'o2', orderId: '#1002', customerName: 'B', customerEmail: 'b@b.com',
      gameId: 'drip-wire', gameName: 'DRIP WIRE', packageId: 'dw-1h', packageName: '1 Hour Key',
      quantity: 1, unitPrice: 20, totalPrice: 20, paymentMethod: 'bkash',
      paymentStatus: 'VERIFICATION_PENDING', deliveryStatus: 'PENDING', orderStatus: 'Payment Verification',
      createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z',
    },
  ];
  const reviews: ReviewItem[] = [
    { id: 'r1', author: 'S', avatarLetter: 'S', game: 'DRIP', rating: 5, date: 'now', comment: 'Good', verifiedPurchase: true, status: 'APPROVED' },
    { id: 'r2', author: 'T', avatarLetter: 'T', game: 'DRIP', rating: 4, date: 'now', comment: 'Nice', verifiedPurchase: true, status: 'APPROVED' },
    { id: 'r3', author: 'X', avatarLetter: 'X', game: 'DRIP', rating: 1, date: 'now', comment: 'Spam', verifiedPurchase: false, status: 'REJECTED' },
  ];

  const snap = computeRealMarketplaceSnapshot(sampleProducts, slots, orders, reviews);
  assert.equal(snap.activePanelsCount, 2);
  assert.equal(snap.safePanelsCount, 1);
  assert.equal(snap.testingPanelsCount, 1);
  assert.equal(snap.maintenancePanelsCount, 0);
  assert.equal(snap.totalAvailableKeys, 2);
  assert.equal(snap.totalCompletedOrders, 1);
  assert.equal(snap.verifiedReviewCount, 2);
  assert.equal(snap.avgVerifiedRating, 4.5);

  const emptySnap = computeRealMarketplaceSnapshot([], [], [], []);
  assert.equal(emptySnap.avgVerifiedRating, null);
  assert.equal(emptySnap.totalAvailableKeys, 0);
});

test('filterAndSortCatalog filters stock, safe status, favorites, query, and sorts properly', () => {
  const onlyStock = filterAndSortCatalog(sampleProducts, { onlyInStock: true });
  assert.deepEqual(onlyStock.map((g) => g.id), ['drip-wire']);

  const onlySafe = filterAndSortCatalog(sampleProducts, { onlySafe: true });
  assert.deepEqual(onlySafe.map((g) => g.id), ['drip-wire']);

  const favOnly = filterAndSortCatalog(sampleProducts, { favoritesOnly: true, favoriteIds: ['bala-mods'] });
  assert.deepEqual(favOnly.map((g) => g.id), ['bala-mods']);

  const byPriceAsc = filterAndSortCatalog(sampleProducts, { sortBy: 'price-asc' });
  assert.deepEqual(byPriceAsc.map((g) => g.id), ['bala-mods', 'drip-wire']);

  const queryRes = filterAndSortCatalog(sampleProducts, { query: '1 day' });
  assert.deepEqual(queryRes.map((g) => g.id), ['drip-wire']);
});

test('computePackageValueMetrics identifies best eligible value without inventing fake discounts', () => {
  const metrics = computePackageValueMetrics(sampleProducts[0].packages, 'game_key', null);
  assert.equal(metrics['dw-1h'].isBestValue, false);
  assert.equal(metrics['dw-1d'].isBestValue, true); // ৳10/hr vs ৳20/hr for 1h; 30d is out of stock
  assert.equal(metrics['dw-30d'].isBestValue, false);
  assert.equal(metrics['dw-1d'].unitCostLabel, '~৳240/day');
  assert.equal(metrics['dw-1h'].effectivePrice, 20);
});

test('buildComparisonSpecs compares up to 3 panels deterministically', () => {
  const rows = buildComparisonSpecs(sampleProducts);
  assert.ok(rows.length >= 6);
  const rootRow = rows.find((r) => r.label === 'Root / Jailbreak');
  assert.deepEqual(rootRow?.values, ['No Root Required (Android)', 'Root Required (Magisk / KSU)']);
});

test('buildRealUserNotifications surfaces only authentic broadcasts, pending orders, unbound & expiring keys', () => {
  const now = new Date('2026-11-27T12:00:00Z').getTime();
  const orders: Order[] = [
    {
      id: 'o1', orderId: '#2001', customerName: 'A', customerEmail: 'a@b.com',
      gameId: 'drip-wire', gameName: 'DRIP WIRE', packageId: 'dw-1h', packageName: '1 Hour Key',
      quantity: 1, unitPrice: 20, totalPrice: 20, paymentMethod: 'bkash',
      paymentStatus: 'VERIFICATION_PENDING', deliveryStatus: 'PENDING', orderStatus: 'Payment Verification',
      createdAt: '2026-11-27T11:30:00Z', updatedAt: '2026-11-27T11:30:00Z',
    },
  ];
  const deposits: Deposit[] = [
    {
      id: 'd1', depositRef: 'DEP-1', userId: 'u1', amount: 500, paymentMethod: 'nagad',
      status: 'VERIFICATION_PENDING', createdAt: '2026-11-27T11:00:00Z',
    },
  ];
  const digitalKeys: DigitalCodeItem[] = [
    {
      id: 'k1', orderRef: '#1999', gameName: 'DRIP WIRE', packageName: '1 Day Key',
      price: 240, date: '2026-11-27T08:00:00Z', code: 'DRIP-XXXX-YYYY',
      status: 'COMPLETED', hwidStatus: 'UNBOUND', expiresAt: '2026-11-27T20:00:00Z',
    },
  ];

  const notes = buildRealUserNotifications({
    orders,
    deposits,
    digitalKeys,
    broadcast: { id: 'bc1', title: 'Stock Live', message: 'New keys stocked!', type: 'promo', active: true, updatedAt: '2026-11-27T10:00:00Z' },
    nowMs: now,
  });

  const kinds = notes.map((n) => n.kind);
  assert.ok(kinds.includes('broadcast'));
  assert.ok(kinds.includes('order_pending'));
  assert.ok(kinds.includes('deposit_pending'));
  assert.ok(kinds.includes('key_unbound'));
  assert.ok(kinds.includes('key_expiring'));
});

test('computeOrderProgressSteps accurately tracks completed, verifying, and rejected orders', () => {
  const walletCompleted: Order = {
    id: 'o1', orderId: '#1', customerName: 'A', customerEmail: 'a@b.com',
    gameId: 'g1', gameName: 'G1', packageId: 'p1', packageName: '1H',
    quantity: 1, unitPrice: 10, totalPrice: 10, paymentMethod: 'wallet',
    paymentStatus: 'PAID', deliveryStatus: 'DELIVERED', orderStatus: 'Completed',
    createdAt: '', updatedAt: '',
  };
  const stepsDone = computeOrderProgressSteps(walletCompleted);
  assert.ok(stepsDone.every((s) => s.state === 'completed'));

  const manualPending: Order = {
    ...walletCompleted,
    paymentMethod: 'bkash',
    paymentStatus: 'VERIFICATION_PENDING',
    deliveryStatus: 'PENDING',
    orderStatus: 'Payment Verification',
  };
  const stepsPending = computeOrderProgressSteps(manualPending);
  assert.equal(stepsPending[0].state, 'completed');
  assert.equal(stepsPending[1].state, 'active');
  assert.equal(stepsPending[2].state, 'pending');
});

test('formatKeyValidityProgress, getDeviceCompatibilitySpecs, coupons & receipt formatter behave cleanly', () => {
  const now = new Date('2026-11-27T12:00:00Z').getTime();
  const progress = formatKeyValidityProgress(
    '2026-11-27T00:00:00Z',
    '2026-11-28T00:00:00Z',
    '1 Day',
    now
  );
  assert.equal(progress.percentRemaining, 50);
  assert.equal(progress.state, 'active');

  const spec = getDeviceCompatibilitySpecs(sampleProducts[0]);
  assert.ok(spec.osRequirement.includes('Android'));

  const coupons: CouponItem[] = [
    { id: 'c1', code: 'EID20', discountPercent: 20, minOrderAmount: 200, usageCount: 0, active: true },
    { id: 'c2', code: 'SMALL', discountPercent: 5, minOrderAmount: 10, usageCount: 0, active: true },
  ];
  assert.deepEqual(getEligibleCouponsForOrder(coupons, 50, now).map((c) => c.code), ['SMALL']);

  const receipt = formatOrderReceiptText({
    id: 'o1', orderId: '#6832', customerName: 'A', customerEmail: 'a@b.com',
    gameId: 'drip-wire', gameName: 'DRIP WIRE', packageId: 'dw-1h', packageName: '1 Hour Key',
    quantity: 1, unitPrice: 20, totalPrice: 20, paymentMethod: 'wallet',
    paymentStatus: 'PAID', deliveryStatus: 'DELIVERED', orderStatus: 'Completed',
    digitalCode: 'TEST-KEY-99', createdAt: '2026-11-27T10:00:00Z', updatedAt: '2026-11-27T10:00:00Z',
  });
  assert.ok(receipt.includes('#6832'));
  assert.ok(receipt.includes('TEST-KEY-99'));
});
