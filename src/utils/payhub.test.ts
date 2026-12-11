import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidPayhubOrderId,
  generatePayhubOrderId,
  parseAndFormatInrAmount,
  convertInrToBdt,
  convertBdtToInr,
  buildSafeRedirectUrl,
  validatePayhubPaymentUrl,
  normalizePayhubTxnStatus,
  canCreateOrReopenPayhubOrder
} from './payhub.ts';

test('PayHub order_id validation and generator', () => {
  assert.equal(isValidPayhubOrderId('2XE_1234_AB'), true);
  assert.equal(isValidPayhubOrderId('order-9981'), true);
  assert.equal(isValidPayhubOrderId('abc'), false); // < 4 chars
  assert.equal(isValidPayhubOrderId('bad order id!'), false);
  assert.equal(isValidPayhubOrderId('a'.repeat(65)), false); // > 64 chars

  const generated = generatePayhubOrderId('2XE');
  assert.equal(isValidPayhubOrderId(generated), true);
  assert.ok(generated.startsWith('2XE_'));
});

test('INR amount parsing and formatting supports integers and decimals like 100 and 100.50', () => {
  const intRes = parseAndFormatInrAmount('100');
  assert.equal(intRes.ok, true);
  if (intRes.ok) {
    assert.equal(intRes.numeric, 100);
    assert.equal(intRes.formatted, '100');
  }

  const decRes = parseAndFormatInrAmount('100.50');
  assert.equal(decRes.ok, true);
  if (decRes.ok) {
    assert.equal(decRes.numeric, 100.5);
    assert.equal(decRes.formatted, '100.50');
  }

  const singleDecRes = parseAndFormatInrAmount('100.5');
  assert.equal(singleDecRes.ok, true);
  if (singleDecRes.ok) {
    assert.equal(singleDecRes.numeric, 100.5);
    assert.equal(singleDecRes.formatted, '100.50');
  }

  assert.equal(parseAndFormatInrAmount('0').ok, false);
  assert.equal(parseAndFormatInrAmount('-50').ok, false);
  assert.equal(parseAndFormatInrAmount('10.123').ok, false);
  assert.equal(parseAndFormatInrAmount('abc').ok, false);
});

test('INR <-> BDT conversions preserve precision', () => {
  assert.equal(convertInrToBdt(100, 1.4), 140);
  assert.equal(convertInrToBdt(100.5, 1.4), 140.7);
  const bdtToInr = convertBdtToInr(140.7, 1.4);
  assert.equal(bdtToInr.numeric, 100.5);
  assert.equal(bdtToInr.formatted, '100.50');
});

test('buildSafeRedirectUrl appends payhub_order_id and blocks cross-origin hijacking', () => {
  const url = buildSafeRedirectUrl('https://2xeshop.com', '2XE_TEST_100');
  assert.equal(url, 'https://2xeshop.com/?payhub_order_id=2XE_TEST_100');

  assert.throws(() => {
    buildSafeRedirectUrl('https://2xeshop.com', '2XE_TEST_100', 'https://evil.example/callback');
  });

  const localUrl = buildSafeRedirectUrl('http://localhost:3000', '2XE_LOCAL_1');
  assert.equal(localUrl, 'http://localhost:3000/?payhub_order_id=2XE_LOCAL_1');
});

test('validatePayhubPaymentUrl rejects non-http protocols', () => {
  assert.equal(validatePayhubPaymentUrl('javascript:alert(1)'), null);
  assert.equal(
    validatePayhubPaymentUrl('https://bkashnagad.site/paytm/pay?token=abc'),
    'https://bkashnagad.site/paytm/pay?token=abc'
  );
});

test('normalizePayhubTxnStatus handles SUCCESS, PENDING, FAILED, EXPIRED', () => {
  assert.equal(normalizePayhubTxnStatus('SUCCESS'), 'SUCCESS');
  assert.equal(normalizePayhubTxnStatus('PENDING'), 'PENDING');
  assert.equal(normalizePayhubTxnStatus('FAILED'), 'FAILED');
  assert.equal(normalizePayhubTxnStatus('EXPIRED'), 'EXPIRED');
  assert.equal(normalizePayhubTxnStatus('something_else'), 'UNKNOWN');
});

test('canCreateOrReopenPayhubOrder blocks amount mutation and duplicate fulfillment', () => {
  assert.deepEqual(canCreateOrReopenPayhubOrder(undefined, 'u1', '100.50'), {
    allowed: true,
    mode: 'create'
  });

  assert.deepEqual(
    canCreateOrReopenPayhubOrder(
      { uid: 'u1', amountInrFormatted: '100.50', fulfilled: false, txnStatus: 'EXPIRED' },
      'u1',
      '100.50'
    ),
    { allowed: true, mode: 'reopen' }
  );

  const mismatch = canCreateOrReopenPayhubOrder(
    { uid: 'u1', amountInrFormatted: '100.50', fulfilled: false, txnStatus: 'PENDING' },
    'u1',
    '200'
  );
  assert.equal(mismatch.allowed, false);
  if (!mismatch.allowed) assert.equal(mismatch.code, 'AMOUNT_MISMATCH');

  const alreadyDone = canCreateOrReopenPayhubOrder(
    { uid: 'u1', amountInrFormatted: '100.50', fulfilled: true, txnStatus: 'SUCCESS' },
    'u1',
    '100.50'
  );
  assert.equal(alreadyDone.allowed, false);
  if (!alreadyDone.allowed) assert.equal(alreadyDone.code, 'ALREADY_FULFILLED');
});
