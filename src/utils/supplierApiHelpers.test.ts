import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateSupplierUrl,
  maskApiKey,
  extractValueByPath,
  extractLicenseKeysFromResponse,
  renderSupplierTemplate,
  isValidSupplierEnvVarName,
  redactSecretFromText,
  parseSupplierApiSnippet,
} from './supplierApiHelpers';

test('validateSupplierUrl allows valid HTTPS supplier endpoints', () => {
  const res = validateSupplierUrl('https://reseller.panelbot.com/api/v1/keys/create');
  assert.equal(res.valid, true);
  assert.equal(res.hostname, 'reseller.panelbot.com');
});

test('validateSupplierUrl blocks HTTP, localhost, private IPs, and cloud metadata', () => {
  const blocked = [
    'http://reseller.panelbot.com/api/order',
    'https://localhost/api/order',
    'https://127.0.0.1/api/order',
    'https://0.0.0.0/api/order',
    'https://169.254.169.254/latest/meta-data',
    'https://10.0.0.5/api',
    'https://172.16.4.2/api',
    'https://192.168.1.10/api',
    'https://[::1]/api',
    'https://metadata.google.internal/computeMetadata/v1',
    'https://service.local/api',
    'https://user:pass@reseller.example.com/api',
    'file:///etc/passwd',
    'javascript:alert(1)',
  ];

  for (const url of blocked) {
    const res = validateSupplierUrl(url);
    assert.equal(res.valid, false, `Expected blocked URL: ${url}`);
  }
});

test('maskApiKey masks secrets without exposing full value', () => {
  assert.equal(maskApiKey(''), '');
  assert.equal(maskApiKey('12345'), '••••••');
  assert.equal(maskApiKey('sk_live_9876543210abcd'), 'sk_l••••abcd');
});

test('extractValueByPath extracts nested values safely and blocks prototype traversal', () => {
  const payload = {
    status: 'ok',
    data: {
      keys: ['KEY-AAAA-1111', 'KEY-BBBB-2222'],
      nested: { license: 'VIP-9999' },
    },
  };

  assert.equal(extractValueByPath(payload, 'status'), 'ok');
  assert.equal(extractValueByPath(payload, 'data.keys.0'), 'KEY-AAAA-1111');
  assert.equal(extractValueByPath(payload, 'data.keys[1]'), 'KEY-BBBB-2222');
  assert.equal(extractValueByPath(payload, 'data.nested.license'), 'VIP-9999');
  assert.equal(extractValueByPath(payload, '__proto__.polluted'), undefined);
  assert.equal(extractValueByPath(payload, 'constructor.prototype'), undefined);
});

test('extractLicenseKeysFromResponse extracts custom path and fallback formats', () => {
  assert.deepEqual(
    extractLicenseKeysFromResponse({ result: { token: 'REZ-1H-XXXX-8888' } }, 'result.token'),
    ['REZ-1H-XXXX-8888']
  );
  assert.deepEqual(
    extractLicenseKeysFromResponse({ data: { keys: ['K1-AAA', 'K2-BBB', 'K1-AAA'] } }),
    ['K1-AAA', 'K2-BBB']
  );
  assert.deepEqual(
    extractLicenseKeysFromResponse({ key: 'LINE-111\nLINE-222' }),
    ['LINE-111', 'LINE-222']
  );
  assert.deepEqual(
    extractLicenseKeysFromResponse({ status: 'success', message: 'no key here' }),
    []
  );
});

test('renderSupplierTemplate escapes values safely inside JSON templates', () => {
  const tpl = '{"api_key":"{api_key}","product":"{product_code}","duration":"{duration}","qty":{quantity},"note":"{order_id}"}';
  const rendered = renderSupplierTemplate(tpl, {
    api_key: 'sk_test_123',
    product_code: 'rezz"mod\\vip',
    duration: '2h',
    quantity: 2,
    order_id: '#2XE-101',
  });

  const parsed = JSON.parse(rendered);
  assert.equal(parsed.api_key, 'sk_test_123');
  assert.equal(parsed.product, 'rezz"mod\\vip');
  assert.equal(parsed.duration, '2h');
  assert.equal(parsed.qty, 2);
  assert.equal(parsed.note, '#2XE-101');
});

test('isValidSupplierEnvVarName enforces SUPPLIER_* naming', () => {
  assert.equal(isValidSupplierEnvVarName('SUPPLIER_REZZ_KEY'), true);
  assert.equal(isValidSupplierEnvVarName('SUPPLIER_BOT_1_TOKEN'), true);
  assert.equal(isValidSupplierEnvVarName('GEMINI_API_KEY'), false);
  assert.equal(isValidSupplierEnvVarName('supplier_rezz_key'), false);
  assert.equal(isValidSupplierEnvVarName('SUPPLIER_KEY;rm -rf'), false);
});

test('redactSecretFromText strips secret tokens from logs', () => {
  const secret = 'PH_SUPER_SECRET_KEY_999';
  const cleaned = redactSecretFromText(`Upstream error using ${secret} failed`, secret);
  assert.equal(cleaned.includes(secret), false);
  assert.equal(cleaned.includes('[REDACTED]'), true);
});

test('parseSupplierApiSnippet parses LicenceDashboard-style cURL form snippet', () => {
  const snippet = `curl -X POST -H "X-API-Token: demo_test_token_123456" \\
    -d "product_id=128397&quantity=1" \\
    https://licencedashboard.store/api/v1/generate_key.php`;
  const parsed = parseSupplierApiSnippet(snippet);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.orderEndpoint, 'https://licencedashboard.store/api/v1/generate_key.php');
  assert.equal(parsed.httpMethod, 'POST');
  assert.equal(parsed.contentType, 'form');
  assert.equal(parsed.authType, 'header');
  assert.equal(parsed.authKeyName, 'X-API-Token');
  assert.equal(parsed.apiKey, 'demo_test_token_123456');
  assert.equal(parsed.productId, '128397');
  assert.equal(parsed.quantity, 1);
  assert.equal(parsed.requestBodyTemplate, 'product_id={product_code}&quantity={quantity}');
});

test('parseSupplierApiSnippet parses JSON cURL snippet with Bearer token', () => {
  const snippet = `curl -X POST -H "Authorization: Bearer tok_demo_abc123" -d '{"product_id":"9988","quantity":2}' https://api.example.com/v1/order`;
  const parsed = parseSupplierApiSnippet(snippet);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.contentType, 'json');
  assert.equal(parsed.authType, 'bearer');
  assert.equal(parsed.authKeyName, 'Authorization');
  assert.equal(parsed.apiKey, 'tok_demo_abc123');
  assert.equal(parsed.productId, '9988');
  assert.equal(parsed.quantity, 2);
  assert.equal(parsed.requestBodyTemplate, '{"product_id":"{product_code}","quantity":{quantity}}');
});

test('parseSupplierApiSnippet handles plain product ID and blocks HTTP URLs', () => {
  const idOnly = parseSupplierApiSnippet('128397');
  assert.equal(idOnly.ok, true);
  assert.equal(idOnly.productId, '128397');

  const blocked = parseSupplierApiSnippet('curl -X POST -d "product_id=123" http://insecure.example.com/api');
  assert.equal(blocked.ok, false);
});
