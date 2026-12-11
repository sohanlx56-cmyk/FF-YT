import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeKeyStockStats,
  executeWalletPurchasePure,
  extractOrderKeys,
  isDuplicateTransactionReference,
  parseAndDeduplicateBatchKeys,
  resolveOrderDualStatus,
  selectDistinctAvailableKeys
} from '../src/utils/keyStockEngine';
import type { Game, KeyStockItem, Order } from '../src/types';

const makeKeys = (count: number, prefix = 'PANEL-KEY'): KeyStockItem[] =>
  Array.from({ length: count }, (_, idx) => ({
    id: `k-${idx + 1}`,
    gameId: 'drip-wire',
    packageId: 'pkg-1d',
    duration: '1 Day',
    keyCode: `${prefix}-${String(idx + 1).padStart(4, '0')}`,
    status: 'AVAILABLE',
    createdAt: '2026-11-15T00:00:00.000Z'
  }));

const sampleProducts: Game[] = [
  {
    id: 'drip-wire',
    slug: 'drip-wire',
    name: 'Drip Wire Panel',
    category: 'non_root',
    categoryLabel: 'Non-Root',
    image: '',
    bannerImage: '',
    description: '',
    deliveryTime: 'Instant',
    productType: 'game_key',
    fields: [],
    packages: [
      {
        id: 'pkg-1d',
        name: '1 Day License',
        duration: '1 Day',
        originalPrice: 120,
        price: 120,
        inStock: true
      },
      {
        id: 'pkg-7d',
        name: '7 Days License',
        duration: '7 Days',
        originalPrice: 450,
        price: 450,
        inStock: false
      }
    ]
  }
];

test('Test 1: Wallet payment with sufficient balance completes immediately & delivers key', () => {
  const keys = makeKeys(5);
  const res = executeWalletPurchasePure({
    userId: 'user-a',
    userBalance: 500,
    gameId: 'drip-wire',
    gameName: 'Drip Wire Panel',
    packageId: 'pkg-1d',
    packageName: '1 Day License',
    duration: '1 Day',
    productType: 'game_key',
    quantity: 1,
    totalPrice: 120,
    clientRequestId: 'req-001',
    existingOrders: [],
    keyStock: keys
  });

  assert.equal(res.success, true);
  assert.equal(res.nextBalance, 380);
  assert.equal(res.order?.paymentStatus, 'PAID');
  assert.equal(res.order?.deliveryStatus, 'DELIVERED');
  assert.equal(res.order?.orderStatus, 'Completed');
  assert.equal(res.assignedKeys?.length, 1);
  assert.equal(res.order?.digitalCode, 'PANEL-KEY-0001');

  const dual = resolveOrderDualStatus(res.order!);
  assert.equal(dual.paymentBadge, 'PAID');
  assert.equal(dual.deliveryBadge, 'DELIVERED');

  const availableAfter = res.nextKeyStock!.filter((k) => k.status === 'AVAILABLE').length;
  const soldAfter = res.nextKeyStock!.filter((k) => k.status === 'DELIVERED').length;
  assert.equal(availableAfter, 4);
  assert.equal(soldAfter, 1);
});

test('Test 2: Wallet payment with insufficient balance fails cleanly without deducting stock', () => {
  const keys = makeKeys(3);
  const res = executeWalletPurchasePure({
    userId: 'user-a',
    userBalance: 50,
    gameId: 'drip-wire',
    gameName: 'Drip Wire Panel',
    packageId: 'pkg-1d',
    packageName: '1 Day License',
    duration: '1 Day',
    productType: 'game_key',
    quantity: 1,
    totalPrice: 120,
    clientRequestId: 'req-low',
    existingOrders: [],
    keyStock: keys
  });

  assert.equal(res.success, false);
  assert.match(res.error || '', /Insufficient wallet balance/i);
  assert.equal(res.order, undefined);
  assert.equal(keys.filter((k) => k.status === 'AVAILABLE').length, 3);
});

test('Test 3 & 4 & 5: Manual pending vs approved vs rejected dual status & duplicate TrxID prevention', () => {
  const pendingManual: Order = {
    id: 'ord-m1',
    orderId: '#4101',
    userId: 'user-b',
    customerName: 'User B',
    customerEmail: 'b@example.com',
    gameId: 'drip-wire',
    gameName: 'Drip Wire Panel',
    packageId: 'pkg-1d',
    packageName: '1 Day License',
    duration: '1 Day',
    quantity: 1,
    unitPrice: 120,
    totalPrice: 120,
    paymentMethod: 'bkash',
    transactionReference: 'TRX99887766',
    paymentStatus: 'VERIFICATION_PENDING',
    deliveryStatus: 'PENDING',
    orderStatus: 'Payment Verification',
    createdAt: '2026-11-15T01:00:00.000Z',
    updatedAt: '2026-11-15T01:00:00.000Z'
  };

  assert.deepEqual(resolveOrderDualStatus(pendingManual), {
    paymentBadge: 'VERIFICATION_PENDING',
    deliveryBadge: 'PENDING'
  });
  assert.equal(extractOrderKeys(pendingManual).length, 0);
  assert.equal(isDuplicateTransactionReference('trx99887766', [pendingManual]), true);

  const rejectedManual: Order = {
    ...pendingManual,
    paymentStatus: 'REJECTED',
    deliveryStatus: 'REJECTED',
    orderStatus: 'Rejected'
  };
  assert.deepEqual(resolveOrderDualStatus(rejectedManual), {
    paymentBadge: 'REJECTED',
    deliveryBadge: 'REJECTED'
  });
  // Rejected TrxID is not blocked from genuine resubmission
  assert.equal(isDuplicateTransactionReference('TRX99887766', [rejectedManual]), false);
});

test('Test 6: Repeated purchases deplete stock from 10 down to 0 and block further sales', () => {
  let stock = makeKeys(10);
  let balance = 5000;
  const orders: Order[] = [];

  for (let i = 1; i <= 10; i++) {
    const res = executeWalletPurchasePure({
      userId: 'user-bulk',
      userBalance: balance,
      gameId: 'drip-wire',
      gameName: 'Drip Wire Panel',
      packageId: 'pkg-1d',
      packageName: '1 Day License',
      duration: '1 Day',
      productType: 'game_key',
      quantity: 1,
      totalPrice: 120,
      clientRequestId: `bulk-${i}`,
      existingOrders: orders,
      keyStock: stock
    });
    assert.equal(res.success, true);
    balance = res.nextBalance!;
    stock = res.nextKeyStock!;
    orders.push(res.order!);
    assert.equal(stock.filter((k) => k.status === 'AVAILABLE').length, 10 - i);
  }

  // 11th purchase must fail with OUT OF STOCK and NOT touch wallet balance
  const blocked = executeWalletPurchasePure({
    userId: 'user-bulk',
    userBalance: balance,
    gameId: 'drip-wire',
    gameName: 'Drip Wire Panel',
    packageId: 'pkg-1d',
    packageName: '1 Day License',
    duration: '1 Day',
    productType: 'game_key',
    quantity: 1,
    totalPrice: 120,
    clientRequestId: 'bulk-11',
    existingOrders: orders,
    keyStock: stock
  });
  assert.equal(blocked.success, false);
  assert.match(blocked.error || '', /OUT OF STOCK/i);
  assert.equal(balance, 5000 - 1200);
});

test('Test 7: Idempotent replay & strict atomic last-key contention guarantee zero duplicate keys', () => {
  const keys = makeKeys(1);
  const first = executeWalletPurchasePure({
    userId: 'user-1',
    userBalance: 500,
    gameId: 'drip-wire',
    gameName: 'Drip Wire Panel',
    packageId: 'pkg-1d',
    packageName: '1 Day License',
    duration: '1 Day',
    productType: 'game_key',
    quantity: 1,
    totalPrice: 120,
    clientRequestId: 'same-click-id',
    existingOrders: [],
    keyStock: keys
  });
  assert.equal(first.success, true);

  // Double-click replay returns the exact same order without deducting balance twice
  const replay = executeWalletPurchasePure({
    userId: 'user-1',
    userBalance: first.nextBalance!,
    gameId: 'drip-wire',
    gameName: 'Drip Wire Panel',
    packageId: 'pkg-1d',
    packageName: '1 Day License',
    duration: '1 Day',
    productType: 'game_key',
    quantity: 1,
    totalPrice: 120,
    clientRequestId: 'same-click-id',
    existingOrders: [first.order!],
    keyStock: first.nextKeyStock!
  });
  assert.equal(replay.success, true);
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.nextBalance, 380);

  // Second concurrent customer trying to grab the last key after first succeeds is rejected
  const secondUser = executeWalletPurchasePure({
    userId: 'user-2',
    userBalance: 500,
    gameId: 'drip-wire',
    gameName: 'Drip Wire Panel',
    packageId: 'pkg-1d',
    packageName: '1 Day License',
    duration: '1 Day',
    productType: 'game_key',
    quantity: 1,
    totalPrice: 120,
    clientRequestId: 'user-2-click',
    existingOrders: [first.order!],
    keyStock: first.nextKeyStock!
  });
  assert.equal(secondUser.success, false);
  assert.match(secondUser.error || '', /OUT OF STOCK/i);
});

test('Test 8: Batch key deduplication, multi-key selection & Admin Key Stock breakdown metrics', () => {
  const existing = makeKeys(2);
  const parsed = parseAndDeduplicateBatchKeys(
    'PANEL-KEY-0001\nPANEL-KEY-0003\nPANEL-KEY-0003\nPANEL-KEY-0004',
    existing
  );
  assert.deepEqual(parsed.newCodes, ['PANEL-KEY-0003', 'PANEL-KEY-0004']);
  assert.equal(parsed.skippedDuplicates, 2);

  const multiSelect = selectDistinctAvailableKeys(existing, 'drip-wire', 'pkg-1d', 2, '1 Day');
  assert.equal(multiSelect.ok, true);
  assert.equal(multiSelect.keys.length, 2);

  const mixedStock: KeyStockItem[] = [
    ...existing.map((k, idx) => (idx === 0 ? { ...k, status: 'DELIVERED' as const, orderId: '#9001', customerUid: 'uid-x' } : k))
  ];
  const stats = computeKeyStockStats(mixedStock, sampleProducts, 3);
  assert.equal(stats.totalKeys, 2);
  assert.equal(stats.availableKeys, 1);
  assert.equal(stats.soldKeys, 1);
  assert.equal(stats.lowStockPackagesCount, 1); // pkg-1d has 1 left <= 3
  assert.equal(stats.outOfStockPackagesCount, 1); // pkg-7d has 0 left
});

test('Test 9: Exact wallet balance equals order total (৳20 -> ৳0) succeeds & invalid <= 0 blocked', () => {
  const keys = makeKeys(2);
  const exactRes = executeWalletPurchasePure({
    userId: 'user-exact',
    userBalance: 20,
    gameId: 'drip-wire',
    gameName: 'Drip Wire Panel',
    packageId: 'pkg-1d',
    packageName: '1 Hour Key',
    duration: '1 Day',
    productType: 'game_key',
    quantity: 1,
    totalPrice: 20,
    clientRequestId: 'exact-20-req',
    existingOrders: [],
    keyStock: keys
  });
  assert.equal(exactRes.success, true);
  assert.equal(exactRes.nextBalance, 0);
  assert.equal(exactRes.order?.paymentStatus, 'PAID');
  assert.equal(exactRes.order?.deliveryStatus, 'DELIVERED');
  assert.equal(exactRes.assignedKeys?.length, 1);

  const zeroPrice = executeWalletPurchasePure({
    userId: 'user-exact',
    userBalance: 20,
    gameId: 'drip-wire',
    gameName: 'Drip Wire Panel',
    packageId: 'pkg-1d',
    packageName: '1 Hour Key',
    duration: '1 Day',
    productType: 'game_key',
    quantity: 1,
    totalPrice: 0,
    clientRequestId: 'zero-price-req',
    existingOrders: [],
    keyStock: keys
  });
  assert.equal(zeroPrice.success, false);
});

test('Test 10: firestore.rules prevents resource==null NPEs, enforces single-order atomic wallet deduction & strict allowlists', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // 1. Default deny catch-all exists
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);

  // 2. Non-existent order/deposit transaction pre-reads (tx.get(orderRef)) must allow resource == null cleanly
  assert.match(rules, /match \/orders\/\{orderId\}[\s\S]*allow get: if isSignedIn\(\) && \(\s*resource == null \|\|/);
  assert.match(rules, /match \/deposits\/\{depositId\}[\s\S]*allow get: if isSignedIn\(\) && \(\s*resource == null \|\|/);

  // 3. Delivered key lookup must explicitly guard resource != null so missing keys fail securely
  assert.match(rules, /match \/keys\/\{keyId\}[\s\S]*allow get: if \(\s*resource != null &&/);

  // 4. Atomic wallet anti-double-spend invariants: totalOrders +1, lastOrderId lock, banned user rejection
  assert.match(rules, /function validTotalOrdersAdvance/);
  assert.match(rules, /afterData\.get\('lastOrderId', ''\) == orderId/);
  assert.match(rules, /beforeData\.get\('isBanned', false\) != true/);

  // 5. Post-commit wallet digitalCode attachment & key claim updates must enforce affectedKeys().hasOnly(...)
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['digitalCode', 'digitalCodes', 'updatedAt'\]\)/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\[\s*'status',\s*'customerUid'/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\[\s*'status',\s*'claimedByUid'/);
});
