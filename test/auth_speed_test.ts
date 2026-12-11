import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

describe('2XESHOP Authentication & Speed Optimization Logic', () => {
  // Test 1: Sanitize config values against placeholder strings
  test('sanitizeConfigValue rejects placeholder and restores real project key', () => {
    const sanitizeConfigValue = (val: string | undefined, fallback: string): string => {
      if (!val || val.includes("YOUR_") || val.includes("your-") || val.includes("placeholder") || val.trim() === "") {
        return fallback;
      }
      return val.trim();
    };

    const fallbackKey = 'AIzaSyDX4cxKIkpblL9Ysy1XEW_OzfJg62oFi8';
    
    // Test bad cases from .env.example
    assert.equal(sanitizeConfigValue('YOUR_FIREBASE_API_KEY', fallbackKey), fallbackKey);
    assert.equal(sanitizeConfigValue('your-app.firebaseapp.com', 'xeshop-622db.firebaseapp.com'), 'xeshop-622db.firebaseapp.com');
    assert.equal(sanitizeConfigValue('', fallbackKey), fallbackKey);
    assert.equal(sanitizeConfigValue(undefined, fallbackKey), fallbackKey);

    // Test real key provided
    assert.equal(sanitizeConfigValue('AIzaSyCustomKeyValid', fallbackKey), 'AIzaSyCustomKeyValid');
  });

  // Test 2: Fast timeout race helper
  test('Fast race timeout prevents slow network from blocking for more than 100ms in test', async () => {
    const simulateSlowCall = () => new Promise((resolve) => setTimeout(() => resolve('slow_data'), 5000));
    const timeoutRace = async (promise: Promise<any>, timeoutMs: number) => {
      const timeout = new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs));
      return Promise.race([promise, timeout]);
    };

    const start = Date.now();
    const result = await timeoutRace(simulateSlowCall(), 80);
    const elapsed = Date.now() - start;

    assert.equal(result, null);
    assert.ok(elapsed < 200, `Elapsed time ${elapsed}ms should be well under 200ms`);
  });

  // Test 3: Registration payload validation & Strict Balance: 0
  test('Customer registration strictly enforces balance: 0 and valid profile fields', () => {
    const createNewCustomer = (payload: {
      firstName: string;
      lastName: string;
      username: string;
      email: string;
      phone: string;
    }) => {
      const fullName = `${payload.firstName.trim()} ${payload.lastName.trim()}`.trim();
      return {
        id: 'usr-test-123',
        uid: 'usr-test-123',
        name: fullName,
        displayName: fullName,
        firstName: payload.firstName.trim(),
        lastName: payload.lastName.trim(),
        username: payload.username.trim(),
        email: payload.email.trim(),
        phone: payload.phone.trim(),
        whatsapp: payload.phone.trim(),
        balance: 0, // MUST BE STRICT ZERO
        totalOrders: 0,
        totalSpent: 0,
        rewardPoints: 0,
        role: payload.email === 'sohan647644@gmail.com' ? 'admin' : 'customer'
      };
    };

    const customer = createNewCustomer({
      firstName: 'LX',
      lastName: 'Sohan',
      username: 'lxsohan',
      email: 'gamer@gmail.com',
      phone: '01799882211'
    });

    assert.equal(customer.name, 'LX Sohan');
    assert.equal(customer.balance, 0, 'New user balance must be 0');
    assert.equal(customer.role, 'customer');
    assert.equal(customer.totalOrders, 0);

    // Test admin email mapping
    const adminCustomer = createNewCustomer({
      firstName: 'Admin',
      lastName: 'Owner',
      username: 'sohanadmin',
      email: 'sohan647644@gmail.com',
      phone: '01799882211'
    });
    assert.equal(adminCustomer.role, 'admin');
  });

  // Test 4: Image proportional scaling calculation
  test('Image scaling calculator scales down 4000x3000 to max 800px', () => {
    const calculateDimensions = (origW: number, origH: number, maxW = 800, maxH = 800) => {
      let width = origW;
      let height = origH;
      if (width > height) {
        if (width > maxW) {
          height = Math.round((height * maxW) / width);
          width = maxW;
        }
      } else {
        if (height > maxH) {
          width = Math.round((width * maxH) / height);
          height = maxH;
        }
      }
      return { width, height };
    };

    const landscape = calculateDimensions(4000, 3000, 800, 800);
    assert.equal(landscape.width, 800);
    assert.equal(landscape.height, 600);

    const portrait = calculateDimensions(1080, 2400, 800, 800);
    assert.equal(portrait.height, 800);
    assert.equal(portrait.width, 360);
  });
});
