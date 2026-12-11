import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAvailableKeysForDuration,
  computeDurationKeyBoxDiff,
  executeWalletPurchasePure
} from './keyStockEngine.ts';
import { KeyStockItem } from '../types';

const makeKey = (
  id: string,
  code: string,
  opts: Partial<KeyStockItem> = {}
): KeyStockItem => ({
  id,
  gameId: 'bala-mods',
  packageId: 'bm-1h',
  duration: '1 Hour',
  keyCode: code,
  status: 'AVAILABLE',
  createdAt: '2026-11-19T00:00:00Z',
  ...opts
});

test('getAvailableKeysForDuration strictly separates 1 Hour from 1 Day and excludes delivered keys', () => {
  const stock: KeyStockItem[] = [
    makeKey('k1', '1H-AAA', { packageId: 'bm-1h', duration: '1 Hour', status: 'AVAILABLE' }),
    makeKey('k2', '1H-SOLD', { packageId: 'bm-1h', duration: '1 Hour', status: 'DELIVERED' }),
    makeKey('k3', '1D-BBB', { packageId: 'bm-1d', duration: '1 Day', status: 'AVAILABLE' })
  ];

  const oneHourAvail = getAvailableKeysForDuration(stock, 'bala-mods', 'bm-1h', '1 Hour');
  assert.deepEqual(
    oneHourAvail.map((k) => k.keyCode),
    ['1H-AAA']
  );

  const oneDayAvail = getAvailableKeysForDuration(stock, 'bala-mods', 'bm-1d', '1 Day');
  assert.deepEqual(
    oneDayAvail.map((k) => k.keyCode),
    ['1D-BBB']
  );
});

test('computeDurationKeyBoxDiff detects additions, removals, duplicates, and blocks delivered keys', () => {
  const soldKey = makeKey('k-sold', 'SOLD-KEY-999', { status: 'DELIVERED' });
  const avail1 = makeKey('k-a1', 'KEEP-KEY-1');
  const avail2 = makeKey('k-a2', 'REMOVE-KEY-2');
  const allStock = [soldKey, avail1, avail2];

  const editorText = [
    'KEEP-KEY-1',
    'NEW-KEY-3',
    'NEW-KEY-4',
    'NEW-KEY-3',
    'SOLD-KEY-999'
  ].join('\n');

  const diff = computeDurationKeyBoxDiff(allStock, [avail1, avail2], editorText);

  assert.deepEqual(diff.toAddCodes, ['NEW-KEY-3', 'NEW-KEY-4']);
  assert.deepEqual(
    diff.toRemoveItems.map((i) => i.keyCode),
    ['REMOVE-KEY-2']
  );
  assert.deepEqual(diff.skippedDeliveredDuplicates, ['SOLD-KEY-999']);
});

test('wallet purchase automatically removes delivered 1-Hour key from available duration stock box', () => {
  const initialStock: KeyStockItem[] = [
    makeKey('k1', 'BALA-1H-001'),
    makeKey('k2', 'BALA-1H-002'),
    makeKey('k3', 'BALA-1D-001', { packageId: 'bm-1d', duration: '1 Day' })
  ];

  const res = executeWalletPurchasePure({
    userId: 'user-1',
    userBalance: 500,
    gameId: 'bala-mods',
    gameName: 'BALA MODS - ROOT',
    packageId: 'bm-1h',
    packageName: '1 Hour',
    duration: '1 Hour',
    productType: 'game_key',
    quantity: 1,
    totalPrice: 20,
    clientRequestId: 'req-12345',
    existingOrders: [],
    keyStock: initialStock
  });

  assert.equal(res.success, true);
  assert.deepEqual(res.assignedKeys, ['BALA-1H-001']);
  assert.equal(res.nextBalance, 480);

  const remainingOneHour = getAvailableKeysForDuration(
    res.nextKeyStock!,
    'bala-mods',
    'bm-1h',
    '1 Hour'
  );
  assert.deepEqual(
    remainingOneHour.map((k) => k.keyCode),
    ['BALA-1H-002']
  );

  // Buying again picks the next unused key and never repeats BALA-1H-001
  const res2 = executeWalletPurchasePure({
    userId: 'user-2',
    userBalance: 500,
    gameId: 'bala-mods',
    gameName: 'BALA MODS - ROOT',
    packageId: 'bm-1h',
    packageName: '1 Hour',
    duration: '1 Hour',
    productType: 'game_key',
    quantity: 1,
    totalPrice: 20,
    clientRequestId: 'req-67890',
    existingOrders: [res.order!],
    keyStock: res.nextKeyStock!
  });

  assert.equal(res2.success, true);
  assert.deepEqual(res2.assignedKeys, ['BALA-1H-002']);

  const afterEmpty = getAvailableKeysForDuration(
    res2.nextKeyStock!,
    'bala-mods',
    'bm-1h',
    '1 Hour'
  );
  assert.equal(afterEmpty.length, 0);
});
