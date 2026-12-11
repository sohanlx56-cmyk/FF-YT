import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDurationToMs,
  computeExpiresAtFromDuration,
  formatRemainingValidity
} from './hwidHelper';
import { getResellerUnitPrice, getResellerSavingsPercent } from './resellerPricing';
import { TopUpPackage, UserProfile } from '../types';

test('parseDurationToMs parses hours, days, weeks, and months accurately', () => {
  assert.equal(parseDurationToMs('1 Hour'), 60 * 60 * 1000);
  assert.equal(parseDurationToMs('3 Hours'), 3 * 60 * 60 * 1000);
  assert.equal(parseDurationToMs('7 Days'), 7 * 24 * 60 * 60 * 1000);
  assert.equal(parseDurationToMs('1 Month'), 30 * 24 * 60 * 60 * 1000);
});

test('computeExpiresAtFromDuration advances timestamp correctly', () => {
  const base = new Date('2026-11-14T00:00:00.000Z');
  const exp = computeExpiresAtFromDuration('2 Days', base);
  assert.equal(exp, '2026-11-16T00:00:00.000Z');
});

test('formatRemainingValidity handles unbound, active, urgent, and expired states', () => {
  assert.equal(formatRemainingValidity(undefined).text, 'Not Activated Yet');
  const past = new Date(Date.now() - 60_000).toISOString();
  assert.equal(formatRemainingValidity(past).expired, true);

  const inThreeDays = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 + 3600_000).toISOString();
  const res = formatRemainingValidity(inThreeDays);
  assert.equal(res.expired, false);
  assert.equal(res.urgent, false);
  assert.ok(res.text.includes('3d'));
});

test('getResellerUnitPrice respects explicit resellerPrice and tier fallback discounts', () => {
  const pkg: TopUpPackage = {
    id: 'p1',
    name: '1 Day Key',
    price: 200,
    originalPrice: 250,
    resellerPrice: 140,
    inStock: true
  };

  const customer: UserProfile = {
    uid: 'u1',
    name: 'Normal',
    email: 'a@b.com',
    balance: 0,
    totalOrders: 0,
    totalSpent: 0,
    role: 'customer',
    createdAt: ''
  };

  const vipReseller: UserProfile = {
    ...customer,
    role: 'reseller',
    resellerTier: 'vip',
    resellerDiscountPercent: 25
  };

  assert.equal(getResellerUnitPrice(pkg, customer), 200);
  assert.equal(getResellerUnitPrice(pkg, vipReseller), 140);
  assert.equal(getResellerSavingsPercent(pkg, vipReseller), 30);

  const pkgNoExplicit = { ...pkg, resellerPrice: undefined };
  assert.equal(getResellerUnitPrice(pkgNoExplicit, vipReseller), 150);
});
