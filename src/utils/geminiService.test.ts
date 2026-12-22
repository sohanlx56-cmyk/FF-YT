import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAdminSpecialistInstruction,
  buildCustomerSpecialistInstruction,
  generateAdminAssistantReply,
  generateCustomerSupportReply,
  isGeminiKeyConfigured,
} from '../server/geminiService';

test('isGeminiKeyConfigured rejects empty and placeholder keys and accepts real env value', () => {
  const prev = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = '';
    assert.equal(isGeminiKeyConfigured(), false);

    process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';
    assert.equal(isGeminiKeyConfigured(), false);

    process.env.GEMINI_API_KEY = 'AIzaSyTestExampleKey12345';
    assert.equal(isGeminiKeyConfigured(), true);
  } finally {
    process.env.GEMINI_API_KEY = prev;
  }
});

test('generateCustomerSupportReply and generateAdminAssistantReply return structured 503 when GEMINI_API_KEY missing', async () => {
  const prev = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';

    const cust = await generateCustomerSupportReply({ prompt: 'My key shows HWID mismatch' });
    assert.equal(cust.ok, false);
    assert.equal(cust.httpStatus, 503);
    assert.equal(cust.errorCode, 'GEMINI_KEY_MISSING');

    const admin = await generateAdminAssistantReply({ prompt: 'Summarize pending queue' });
    assert.equal(admin.ok, false);
    assert.equal(admin.httpStatus, 503);
    assert.equal(admin.errorCode, 'GEMINI_KEY_MISSING');
  } finally {
    process.env.GEMINI_API_KEY = prev;
  }
});

test('buildCustomerSpecialistInstruction enforces panel, payment & privacy boundaries', () => {
  const prompt = buildCustomerSpecialistInstruction({
    topic: 'buying-keys',
    language: 'bn',
    catalog: [
      {
        id: 'drip-wire',
        name: 'Drip Client',
        categoryLabel: 'PC Panel',
        packages: [{ name: '1 Day', duration: '1 Day', price: 150, availableCount: 4, inStock: true }],
      },
    ],
    customerContext: {
      authenticated: true,
      displayName: 'Test Buyer',
      walletBalance: 100,
    },
    useWebResearch: false,
  });

  assert.match(prompt, /bKash, Nagad/);
  assert.match(prompt, /Hosted Gateway Redirect \(UPI \/ Paytm INR & PayHub\)/);
  assert.match(prompt, /TrxID/);
  assert.match(prompt, /HWID/);
  assert.match(prompt, /NEVER invent, guess, or reveal secret license keys/);
  assert.match(prompt, /Bengali/);
});

test('buildAdminSpecialistInstruction adapts cleanly for support_draft and operations modes', () => {
  const draftPrompt = buildAdminSpecialistInstruction({
    mode: 'support_draft',
    metrics: { pendingOrders: 2, pendingDeposits: 1 },
    catalog: [],
    customerThreadContext: { customerName: 'Rafi', status: 'OPEN' },
  });
  assert.match(draftPrompt, /MODE = SUPPORT DRAFT REPLY/);
  assert.match(draftPrompt, /Rafi/);

  const opsPrompt = buildAdminSpecialistInstruction({
    mode: 'operations',
    metrics: { grossRevenue: 5000, availableKeys: 12 },
    catalog: [],
  });
  assert.match(opsPrompt, /MODE = OPERATIONS & PROFIT AUDIT/);
  assert.match(opsPrompt, /5000/);
});
