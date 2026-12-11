import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getProductPriceSummary,
  getProductStockSummary,
  getCategoryCounts,
  selectPopularProducts,
  getProductSoldCount,
  mergeLiveTickerItems,
} from './marketplaceHelpers.ts';
import type { CategoryConfig, Game } from '../types/index.ts';

const makeProduct = (overrides: Partial<Game> = {}): Game => ({
  id: 'drip-wire',
  slug: 'drip-wire',
  name: 'DRIP WIRE - NON ROOT',
  category: 'non_root',
  categoryLabel: 'Non Root Panel',
  image: '',
  bannerImage: '',
  description: '',
  deliveryTime: 'Instant License Key',
  productType: 'game_key',
  fields: [],
  packages: [
    { id: 'p1', name: '1 Hour', originalPrice: 20, price: 20, inStock: true, availableKeysCount: 4 },
    { id: 'p2', name: '1 Day', originalPrice: 240, price: 240, inStock: true, availableKeysCount: 2 },
  ],
  ...overrides,
});

test('getProductPriceSummary calculates min, max, and range accurately', () => {
  const summary = getProductPriceSummary(makeProduct());
  assert.deepEqual(summary, { minPrice: 20, maxPrice: 240, hasRange: true });

  const single = getProductPriceSummary(
    makeProduct({
      packages: [{ id: 's1', name: '1 Day', originalPrice: 150, price: 150, inStock: true }],
    })
  );
  assert.deepEqual(single, { minPrice: 150, maxPrice: 150, hasRange: false });
});

test('getProductStockSummary respects live key counts and detects stock-out cleanly', () => {
  const inStock = getProductStockSummary(makeProduct());
  assert.equal(inStock.isOutOfStock, false);
  assert.equal(inStock.totalAvailableKeys, 6);
  assert.equal(inStock.inStockPackageCount, 2);
  assert.equal(inStock.stockLabel, 'In Stock · 6 Keys');

  const outOfStock = getProductStockSummary(
    makeProduct({
      packages: [
        { id: 'p1', name: '1 Hour', originalPrice: 20, price: 20, inStock: false, availableKeysCount: 0 },
      ],
    })
  );
  assert.equal(outOfStock.isOutOfStock, true);
  assert.equal(outOfStock.totalAvailableKeys, 0);
  assert.equal(outOfStock.stockLabel, 'Out of Stock');
});

test('getCategoryCounts computes per-category counts accurately', () => {
  const categories: CategoryConfig[] = [
    { id: 'all', label: 'All', labelBn: 'সকল', icon: 'sparkles', visible: true, order: 1 },
    { id: 'non_root', label: 'Non Root', labelBn: 'নন রুট', icon: 'shield', visible: true, order: 2 },
    { id: 'root', label: 'Root', labelBn: 'রুট', icon: 'flame', visible: true, order: 3 },
    { id: 'ios', label: 'iOS', labelBn: 'আইওএস', icon: 'apple', visible: true, order: 4 },
  ];
  const products = [
    makeProduct({ id: '1', category: 'non_root' }),
    makeProduct({ id: '2', category: 'non-root' }),
    makeProduct({ id: '3', category: 'root' }),
  ];

  const counts = getCategoryCounts(products, categories);
  assert.deepEqual(counts, {
    all: 3,
    non_root: 2,
    root: 1,
    ios: 0,
  });
});

test('selectPopularProducts prioritizes popular items and fills up to limit', () => {
  const products = [
    makeProduct({ id: 'a', isPopular: false, isFeatured: false, isHot: false }),
    makeProduct({ id: 'b', isPopular: true }),
    makeProduct({ id: 'c', isFeatured: true }),
    makeProduct({ id: 'd', isPopular: false }),
  ];

  const top3 = selectPopularProducts(products, 3);
  assert.deepEqual(
    top3.map((p) => p.id),
    ['b', 'c', 'a']
  );
});

test('getProductSoldCount combines admin base soldCount and completed order quantities', () => {
  const product = makeProduct({ id: 'drip-wire', soldCount: 25 });
  const orders = [
    { gameId: 'drip-wire', quantity: 2, orderStatus: 'Completed', paymentStatus: 'PAID' },
    { gameId: 'drip-wire', quantity: 1, orderStatus: 'Delivered', paymentStatus: 'PAID' },
    { gameId: 'drip-wire', quantity: 5, orderStatus: 'Rejected', paymentStatus: 'REJECTED' },
    { gameId: 'other-panel', quantity: 4, orderStatus: 'Completed', paymentStatus: 'PAID' },
  ];

  assert.equal(getProductSoldCount(product, orders), 28);
  assert.equal(getProductSoldCount(makeProduct({ id: 'fresh-panel' }), orders), 0);
});

test('mergeLiveTickerItems honors enabled flag and combines custom admin items with live feed', () => {
  const feed = [
    { id: 'ord-1001', gameName: 'DRIP WIRE', duration: '1 Day', amount: 240 },
  ];

  assert.deepEqual(mergeLiveTickerItems(feed, { enabled: false }), []);

  const merged = mergeLiveTickerItems(feed, {
    enabled: true,
    includeLiveOrders: true,
    customItems: [{ id: 'c1', gameName: 'NEW BUILD V4', duration: 'UNDETECTED', badgeText: 'SAFE' }],
  });

  assert.equal(merged.length, 2);
  assert.equal(merged[0].gameName, 'NEW BUILD V4');
  assert.equal(merged[0].badgeText, 'SAFE');
  assert.equal(merged[1].gameName, 'DRIP WIRE');
  assert.ok(merged[1].badgeText.includes('৳240'));
});
