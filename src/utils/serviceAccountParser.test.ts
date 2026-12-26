import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFirebaseServiceAccountJson } from '../server/firebaseRestAdmin';

const VALID_KEY_ESCAPED = '-----BEGIN PRIVATE KEY-----\\nABC123\\n-----END PRIVATE KEY-----\\n';
const VALID_KEY_EXPECTED = '-----BEGIN PRIVATE KEY-----\nABC123\n-----END PRIVATE KEY-----';

test('parseFirebaseServiceAccountJson handles single-line JSON with escaped \\n', () => {
  const raw = `{"type":"service_account","project_id":"ff-yt-d61b7","client_email":"sa@ff-yt-d61b7.iam.gserviceaccount.com","private_key":"${VALID_KEY_ESCAPED}"}`;
  const res = parseFirebaseServiceAccountJson(raw);
  assert.ok(res);
  assert.equal(res.project_id, 'ff-yt-d61b7');
  assert.equal(res.client_email, 'sa@ff-yt-d61b7.iam.gserviceaccount.com');
  assert.equal(res.private_key, VALID_KEY_EXPECTED);
});

test('parseFirebaseServiceAccountJson handles double-escaped \\\\n and outer quotes', () => {
  const inner = `{"project_id":"ff-yt-d61b7","client_email":"sa@ff-yt-d61b7.iam.gserviceaccount.com","private_key":"-----BEGIN PRIVATE KEY-----\\\\nXYZ\\\\n-----END PRIVATE KEY-----\\\\n"}`;
  const res = parseFirebaseServiceAccountJson(`"${inner}"`);
  assert.ok(res);
  assert.equal(res.private_key, '-----BEGIN PRIVATE KEY-----\nXYZ\n-----END PRIVATE KEY-----');
});

test('parseFirebaseServiceAccountJson handles BOM, raw newline inside private_key, and base64', () => {
  const rawWithRealNl = `\uFEFF{"project_id":"ff-yt-d61b7","client_email":"sa@ff-yt-d61b7.iam.gserviceaccount.com","private_key":"-----BEGIN PRIVATE KEY-----\nRAW\n-----END PRIVATE KEY-----\n"}`;
  const res1 = parseFirebaseServiceAccountJson(rawWithRealNl);
  assert.ok(res1);
  assert.equal(res1.private_key, '-----BEGIN PRIVATE KEY-----\nRAW\n-----END PRIVATE KEY-----');

  const b64 = Buffer.from(
    JSON.stringify({
      project_id: 'ff-yt-d61b7',
      client_email: 'sa@ff-yt-d61b7.iam.gserviceaccount.com',
      private_key: '-----BEGIN PRIVATE KEY-----\\nB64\\n-----END PRIVATE KEY-----\\n',
    }),
    'utf8'
  ).toString('base64');
  const res2 = parseFirebaseServiceAccountJson(b64);
  assert.ok(res2);
  assert.equal(res2.private_key, '-----BEGIN PRIVATE KEY-----\nB64\n-----END PRIVATE KEY-----');
});

test('parseFirebaseServiceAccountJson safely returns null for empty or invalid values', () => {
  assert.equal(parseFirebaseServiceAccountJson(undefined), null);
  assert.equal(parseFirebaseServiceAccountJson(''), null);
  assert.equal(parseFirebaseServiceAccountJson('{broken-json'), null);
  assert.equal(parseFirebaseServiceAccountJson('{"project_id":"ff-yt-d61b7"}'), null);
  assert.equal(
    parseFirebaseServiceAccountJson('{"project_id":"ff-yt-d61b7","client_email":"a@b.com","private_key":"not-a-key"}'),
    null
  );
});
