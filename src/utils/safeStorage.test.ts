import test from 'node:test';
import assert from 'node:assert/strict';
import { stripHeavyBase64ForCache } from './safeStorage.ts';

test('stripHeavyBase64ForCache strips oversized data:image blobs while preserving metadata & https URLs', () => {
  const bigBase64 = 'data:image/jpeg;base64,' + 'A'.repeat(12000);
  const input = [
    {
      id: 'ord-1',
      orderId: '#1001',
      totalPrice: 250,
      paymentScreenshot: bigBase64,
      remoteThumb: 'https://example.com/thumb.jpg',
      smallIcon: 'data:image/png;base64,iVBORw0KGgo=',
    },
  ];

  const sanitized = stripHeavyBase64ForCache(input);
  assert.equal(sanitized[0].id, 'ord-1');
  assert.equal(sanitized[0].totalPrice, 250);
  assert.equal(sanitized[0].paymentScreenshot, '');
  assert.equal(sanitized[0].remoteThumb, 'https://example.com/thumb.jpg');
  assert.equal(sanitized[0].smallIcon, 'data:image/png;base64,iVBORw0KGgo=');
  // Ensure original in-memory object was not mutated
  assert.equal(input[0].paymentScreenshot, bigBase64);
});
