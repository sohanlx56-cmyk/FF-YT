import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePackageSellingPrice,
  checkPackagePurchaseEligibility,
  computeFinanceSummary,
  countAvailableKeysForPackage,
  maskCustomerName,
  matchAvailableKey
} from '../src/utils/pricingAndStock';
import { getResellerSavingsPercent, getResellerUnitPrice } from '../src/utils/resellerPricing';
import { ExpenseRecord, Game, KeyStockItem, Order, PaymentMethodConfig, TopUpPackage, UserProfile } from '../src/types';

describe('2XESHOP Key Stock, Pricing & Finance Core Logic', () => {
  const sampleKeys: KeyStockItem[] = [
    {
      id: 'k-1',
      gameId: 'drip-wire',
      packageId: 'dw-1h',
      duration: '1 Hour',
      keyCode: 'DW-1H-USED',
      status: 'DELIVERED',
      createdAt: '2026-11-01T00:00:00Z'
    },
    {
      id: 'k-2',
      gameId: 'drip-wire',
      packageId: 'dw-1h',
      duration: '1 Hour',
      keyCode: 'DW-1H-REAL-001',
      status: 'AVAILABLE',
      createdAt: '2026-11-02T00:00:00Z'
    },
    {
      id: 'k-3',
      gameId: 'drip-wire',
      packageId: 'dw-1d',
      duration: '1 Day',
      keyCode: 'DW-1D-REAL-999',
      status: 'AVAILABLE',
      createdAt: '2026-11-03T00:00:00Z'
    }
  ];

  test('matchAvailableKey pulls exact pre-stocked key and NEVER falls back across durations', () => {
    const k1h = matchAvailableKey(sampleKeys, 'drip-wire', 'dw-1h', '1 Hour');
    assert.equal(k1h?.keyCode, 'DW-1H-REAL-001');

    // Asking for 30 Day when only 1 Hour and 1 Day exist MUST return null (never allocate a 1H/1D key!)
    const k30d = matchAvailableKey(sampleKeys, 'drip-wire', 'dw-30d', '30 Day');
    assert.equal(k30d, null);

    assert.equal(countAvailableKeysForPackage(sampleKeys, 'drip-wire', 'dw-1h', '1 Hour'), 1);
    assert.equal(countAvailableKeysForPackage(sampleKeys, 'drip-wire', 'dw-30d', '30 Day'), 0);
  });

  test('checkPackagePurchaseEligibility enforces manual Stock Out & key stock exhaustion', () => {
    const inStockPkg: TopUpPackage = {
      id: 'dw-1h',
      name: '1 Hour Key',
      duration: '1 Hour',
      price: 14,
      originalPrice: 14,
      inStock: true,
      availableKeysCount: 1
    };
    assert.equal(checkPackagePurchaseEligibility(inStockPkg, 1, 'game_key').eligible, true);
    assert.equal(checkPackagePurchaseEligibility(inStockPkg, 2, 'game_key').eligible, false);

    const stockOutPkg: TopUpPackage = { ...inStockPkg, inStock: false };
    const res1 = checkPackagePurchaseEligibility(stockOutPkg, 1, 'game_key');
    assert.equal(res1.eligible, false);
    assert.match(res1.reason || '', /Stock Out/i);

    const zeroKeysPkg: TopUpPackage = { ...inStockPkg, inStock: true, availableKeysCount: 0 };
    const res2 = checkPackagePurchaseEligibility(zeroKeysPkg, 1, 'game_key');
    assert.equal(res2.eligible, false);
    assert.match(res2.reason || '', /Stock Out/i);
  });

  test('calculatePackageSellingPrice applies zero discount unless explicitly > 0', () => {
    const exact = calculatePackageSellingPrice(240, 0);
    assert.equal(exact.sellingPrice, 240);
    assert.equal(exact.originalPrice, 240);
    assert.equal(exact.discountPercent, 0);

    const explicitDiscount = calculatePackageSellingPrice(240, 25);
    assert.equal(explicitDiscount.sellingPrice, 180);
    assert.equal(explicitDiscount.originalPrice, 240);
    assert.equal(explicitDiscount.discountPercent, 25);
  });

  test('getResellerUnitPrice does NOT force unwanted discounts on admin or regular customers', () => {
    const pkg: TopUpPackage = {
      id: 'dw-1d',
      name: '1 Day Key',
      price: 240,
      originalPrice: 240,
      inStock: true
    };

    const adminUser: UserProfile = {
      uid: 'u-admin',
      name: 'LX Sohan',
      email: 'sohan647644@gmail.com',
      balance: 0,
      totalOrders: 0,
      totalSpent: 0,
      role: 'admin',
      createdAt: '2026-11-01T00:00:00Z'
    };

    const customerUser: UserProfile = { ...adminUser, uid: 'u-cust', email: 'buyer@gmail.com', role: 'customer' };
    const resellerUser: UserProfile = {
      ...adminUser,
      uid: 'u-res',
      email: 'dealer@gmail.com',
      role: 'reseller',
      resellerTier: 'gold',
      resellerDiscountPercent: 20
    };

    assert.equal(getResellerUnitPrice(pkg, adminUser), 240, 'Admin on storefront pays exact base price');
    assert.equal(getResellerSavingsPercent(pkg, adminUser), 0);
    assert.equal(getResellerUnitPrice(pkg, customerUser), 240, 'Customer pays exact base price');
    assert.equal(getResellerUnitPrice(pkg, resellerUser), 192, 'Approved reseller receives 20% off');
    assert.equal(getResellerSavingsPercent(pkg, resellerUser), 20);
  });

  test('maskCustomerName protects PII in public live feed', () => {
    const masked = maskCustomerName('Tanvir Hossain', 'tanvir@gmail.com');
    assert.equal(masked.includes('tanvir@gmail.com'), false);
    assert.equal(masked, 'Ta**** Ho****');

    const fallback = maskCustomerName('Customer', 'sohan647644@gmail.com');
    assert.equal(fallback, 'so***');
  });

  test('computeFinanceSummary calculates Gross Revenue, COGS, Gateway Fees & Net Profit', () => {
    const products: Game[] = [
      {
        id: 'drip-wire',
        slug: 'drip-wire',
        name: 'DRIP WIRE',
        category: 'non_root',
        categoryLabel: 'Non Root',
        image: '',
        bannerImage: '',
        description: '',
        deliveryTime: 'Instant',
        productType: 'game_key',
        fields: [],
        packages: [
          { id: 'dw-1d', name: '1 Day', price: 240, originalPrice: 240, costPrice: 120, inStock: true }
        ]
      }
    ];
    const orders: Order[] = [
      {
        id: 'o-1',
        orderId: '#1001',
        customerName: 'A',
        customerEmail: 'a@b.com',
        gameId: 'drip-wire',
        gameName: 'DRIP WIRE',
        packageId: 'dw-1d',
        packageName: '1 Day',
        quantity: 2,
        unitPrice: 240,
        totalPrice: 480,
        paymentMethod: 'bkash',
        paymentStatus: 'PAID',
        orderStatus: 'Completed',
        createdAt: '2026-11-10T00:00:00Z',
        updatedAt: '2026-11-10T00:00:00Z'
      }
    ];
    const methods: PaymentMethodConfig[] = [
      {
        id: 'bkash',
        name: 'bKash',
        nameBn: 'bKash',
        accountNumber: '017',
        accountType: 'Personal',
        feePercent: 2,
        logo: '',
        color: '',
        enabled: true,
        instructions: [],
        instructionsBn: []
      }
    ];
    const expenses: ExpenseRecord[] = [
      {
        id: 'exp-1',
        title: 'Server Hosting',
        category: 'hosting',
        amount: 30,
        date: '2026-11-10',
        createdAt: '2026-11-10T00:00:00Z'
      }
    ];

    const summary = computeFinanceSummary(orders, products, expenses, methods);
    assert.equal(summary.grossRevenue, 480);
    assert.equal(summary.estimatedCogs, 240); // 120 * 2
    assert.equal(summary.gatewayFees, 10); // round(480 * 0.02)
    assert.equal(summary.operatingExpenses, 30);
    assert.equal(summary.netProfit, 200);
    assert.equal(summary.profitMarginPct, 42);
  });
});
