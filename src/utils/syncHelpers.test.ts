import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveWalletBalance,
  isDepositApprovedStatus,
  isDepositAlreadyCredited,
  calculateDepositCredit,
  mergeDepositRecords,
  mergeOrderRecords
} from './syncHelpers';
import { Deposit, Order } from '../types';

test('resolveWalletBalance prioritizes walletBalance then balance cleanly', () => {
  assert.equal(resolveWalletBalance({ walletBalance: 500, balance: 200 }), 500);
  assert.equal(resolveWalletBalance({ balance: 350 }), 350);
  assert.equal(resolveWalletBalance({ balance: -50 }), 0);
  assert.equal(resolveWalletBalance(null), 0);
  assert.equal(resolveWalletBalance({}), 0);
});

test('isDepositApprovedStatus and isDepositAlreadyCredited prevent double-crediting', () => {
  assert.equal(isDepositApprovedStatus('COMPLETED'), true);
  assert.equal(isDepositApprovedStatus('APPROVED'), true);
  assert.equal(isDepositApprovedStatus('approved'), true);
  assert.equal(isDepositApprovedStatus('VERIFICATION_PENDING'), false);

  assert.equal(isDepositAlreadyCredited({ status: 'VERIFICATION_PENDING', credited: false }), false);
  assert.equal(isDepositAlreadyCredited({ status: 'VERIFICATION_PENDING', credited: true }), true);
  assert.equal(isDepositAlreadyCredited({ status: 'COMPLETED' }), true);
  assert.equal(isDepositAlreadyCredited({ status: 'APPROVED' }), true);
  assert.equal(isDepositAlreadyCredited({ approved: true }), true);
});

test('calculateDepositCredit computes exact amount plus bonus when eligible', () => {
  const noBonus = calculateDepositCredit(200, { enabled: false, bonusPercent: 10, minAmount: 100 });
  assert.deepEqual(noBonus, { baseAmount: 200, bonusAmount: 0, totalCredit: 200 });

  const belowMin = calculateDepositCredit(50, { enabled: true, bonusPercent: 10, minAmount: 100 });
  assert.deepEqual(belowMin, { baseAmount: 50, bonusAmount: 0, totalCredit: 50 });

  const withBonus = calculateDepositCredit(500, { enabled: true, bonusPercent: 10, minAmount: 100 });
  assert.deepEqual(withBonus, { baseAmount: 500, bonusAmount: 50, totalCredit: 550 });
});

test('mergeDepositRecords keeps COMPLETED status even if secondary subcollection doc is stale', () => {
  const topLevel: Deposit[] = [
    {
      id: 'dep-1',
      depositRef: '#DEP-1001',
      userId: 'u1',
      amount: 300,
      paymentMethod: 'bkash',
      status: 'COMPLETED',
      credited: true,
      createdAt: '2026-11-14T10:00:00Z',
      updatedAt: '2026-11-14T10:05:00Z'
    }
  ];
  const subCollection: Deposit[] = [
    {
      id: 'dep-1',
      depositRef: '#DEP-1001',
      userId: 'u1',
      amount: 300,
      paymentMethod: 'bkash',
      status: 'VERIFICATION_PENDING',
      createdAt: '2026-11-14T10:00:00Z',
      updatedAt: '2026-11-14T10:00:00Z'
    }
  ];

  const merged = mergeDepositRecords(topLevel, subCollection);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].status, 'COMPLETED');
  assert.equal(merged[0].credited, true);
});

test('mergeOrderRecords preserves Completed status and digitalCode when secondary is stale', () => {
  const topLevel: Order[] = [
    {
      id: 'ord-1',
      orderId: '#5512',
      userId: 'u1',
      customerName: 'Test',
      customerEmail: 't@example.com',
      gameId: 'g1',
      gameName: 'Game',
      packageId: 'p1',
      packageName: 'Pkg',
      quantity: 1,
      unitPrice: 100,
      totalPrice: 100,
      paymentMethod: 'bkash',
      paymentStatus: 'PAID',
      orderStatus: 'Completed',
      digitalCode: 'KEY-1234',
      createdAt: '2026-11-14T10:00:00Z',
      updatedAt: '2026-11-14T10:05:00Z'
    }
  ];
  const subCollection: Order[] = [
    {
      ...topLevel[0],
      paymentStatus: 'VERIFICATION_PENDING',
      orderStatus: 'Payment Verification',
      digitalCode: undefined,
      updatedAt: '2026-11-14T10:00:00Z'
    }
  ];

  const merged = mergeOrderRecords(topLevel, subCollection);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].orderStatus, 'Completed');
  assert.equal(merged[0].digitalCode, 'KEY-1234');
});
