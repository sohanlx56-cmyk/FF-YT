import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { 
  Game, 
  TopUpPackage, 
  PaymentMethodConfig, 
  KeyStockItem, 
  SiteSettings, 
  AdminActivityLog, 
  CouponItem, 
  Order, 
  Deposit, 
  SupportTicket, 
  PaymentMethodType,
  BannerItem,
  ReviewItem,
  ProofItem,
  UserProfile,
  ExpenseRecord,
  CustomPageItem,
  AutomationRule,
  StaffMember,
  LiveChatThread,
  LiveChatMessage,
  BackupSnapshot,
  KeySlotItem,
  SupplierApiProvider,
  SupplierApiLog
} from '../types';
import { 
  GAMES, 
  PAYMENT_METHODS, 
  DEFAULT_KEY_STOCK, 
  DEFAULT_SITE_SETTINGS, 
  DEFAULT_ADMIN_ACTIVITIES, 
  DEFAULT_COUPONS,
  REVIEWS,
  DEFAULT_PROOFS,
  DEFAULT_AUTOMATION_RULES,
  DEFAULT_CUSTOM_PAGES
} from '../config/storeCatalog';
import { useAuth } from './AuthContext';
import { useOrder } from './OrderContext';
import { auth, db, firebaseConfig, googleProvider, isFirebaseConfigured, fetchCollectionFresh, fetchDocFresh } from '../config/firebase';
import { signInWithEmailAndPassword, signInWithPopup, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDocs, setDoc, collection, onSnapshot, deleteDoc, query, where, runTransaction, writeBatch } from 'firebase/firestore';
import { toast } from 'sonner';
import { computeExpiresAtFromDuration } from '../utils/hwidHelper';
import { calculateDepositCredit, isDepositAlreadyCredited, resolveWalletBalance } from '../utils/syncHelpers';
import { safeGetStorage, safeSetStorage } from '../utils/safeStorage';
import { readCachedProducts, writeCachedProducts } from '../utils/fastProductCache';
import { calculatePackageSellingPrice, countAvailableKeysForPackage, normalizeDurationStr } from '../utils/pricingAndStock';
import {
  computeDurationKeyBoxDiff,
  getAvailableKeysForDuration,
  keyMatchesTargetPackage,
  parseAndDeduplicateBatchKeys,
  selectDistinctAvailableKeys
} from '../utils/keyStockEngine';

interface AdminUser {
  email: string;
  name: string;
  role: 'super_admin' | 'moderator';
}

const stripUndefinedValue = (val: any): any => {
  if (val === undefined) return undefined;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedValue(item));
  }
  const proto = Object.getPrototypeOf(val);
  if (proto !== Object.prototype && proto !== null) {
    return val;
  }
  const clean: Record<string, any> = {};
  Object.keys(val).forEach((k) => {
    const cleaned = stripUndefinedValue(val[k]);
    if (cleaned !== undefined) {
      clean[k] = cleaned;
    }
  });
  return clean;
};

const stripUndefined = <T extends Record<string, any>>(obj: T): T => {
  return stripUndefinedValue(obj) as T;
};

const mergePaymentMethods = (defaults: PaymentMethodConfig[], incoming?: PaymentMethodConfig[]): PaymentMethodConfig[] => {
  if (!Array.isArray(incoming) || incoming.length === 0) return defaults;
  const byId = new Map<string, PaymentMethodConfig>();
  incoming.forEach((m) => {
    if (m && m.id) byId.set(m.id, m);
  });
  const merged: PaymentMethodConfig[] = incoming.map((m) => {
    const def = defaults.find((d) => d.id === m.id);
    if (!def) return m;
    const isStaleDummyUpi = m.id === 'upi' && m.accountNumber === 'ffytshop@upi';
    const isStaleDummyBkash = m.id === 'bkash' && m.accountNumber === '01319098849';
    return {
      ...def,
      ...m,
      accountNumber: isStaleDummyUpi || isStaleDummyBkash ? def.accountNumber : m.accountNumber,
    };
  });
  defaults.forEach((def) => {
    if (!byId.has(def.id)) {
      const nagadIdx = merged.findIndex((m) => m.id === 'nagad');
      if (def.id === 'payhub' && nagadIdx >= 0) {
        merged.splice(nagadIdx + 1, 0, def);
      } else {
        merged.push(def);
      }
    }
  });
  return merged;
};

const mergeSiteSettings = (base: SiteSettings, incoming?: Partial<SiteSettings>): SiteSettings => {
  if (!incoming) return base;
  const rawPrefix = incoming.brandPrefix ?? base.brandPrefix;
  const migratedPrefix = !rawPrefix || rawPrefix.trim().toUpperCase() === '2XE' ? 'FF YT ' : rawPrefix;
  const rawCopyright = incoming.copyrightText ?? base.copyrightText;
  const migratedCopyright = rawCopyright ? rawCopyright.replace(/2XESHOP/gi, 'FF YT SHOP') : '© 2026 FF YT SHOP. All rights reserved.';
  const rawSeoTitle = incoming.seoTitle ?? base.seoTitle;
  const migratedSeoTitle = rawSeoTitle ? rawSeoTitle.replace(/2XESHOP/gi, 'FF YT SHOP') : 'FF YT SHOP — Trusted Digital Panel Storefront';
  const rawFooterBn = incoming.footerDescriptionBn ?? base.footerDescriptionBn;
  const migratedFooterBn = rawFooterBn ? rawFooterBn.replace(/2XESHOP/gi, 'FF YT SHOP') : rawFooterBn;
  const rawFooterEn = incoming.footerDescription ?? base.footerDescription;
  const migratedFooterEn = rawFooterEn ? rawFooterEn.replace(/2XESHOP/gi, 'FF YT SHOP') : rawFooterEn;
  const rawWelcome = incoming.welcomeBannerText ?? base.welcomeBannerText;
  const migratedWelcome = rawWelcome ? rawWelcome.replace(/2XESHOP/gi, 'FF YT SHOP') : rawWelcome;
  return {
    ...base,
    ...incoming,
    brandPrefix: migratedPrefix,
    copyrightText: migratedCopyright,
    seoTitle: migratedSeoTitle,
    footerDescription: migratedFooterEn,
    footerDescriptionBn: migratedFooterBn,
    welcomeBannerText: migratedWelcome,
    whatsappGroupUrl: incoming.whatsappGroupUrl ?? base.whatsappGroupUrl ?? '',
    telegramGroupUrl: incoming.telegramGroupUrl ?? base.telegramGroupUrl ?? '',
    heroButtons: {
      ...DEFAULT_SITE_SETTINGS.heroButtons!,
      ...(base.heroButtons || {}),
      ...(incoming.heroButtons || {})
    },
    heroBanner: {
      ...DEFAULT_SITE_SETTINGS.heroBanner!,
      ...(base.heroBanner || {}),
      ...(incoming.heroBanner || {})
    },
    liveTicker: {
      ...DEFAULT_SITE_SETTINGS.liveTicker!,
      ...(base.liveTicker || {}),
      ...(incoming.liveTicker || {}),
      customItems: (() => {
        const items = incoming.liveTicker?.customItems ?? base.liveTicker?.customItems ?? [];
        const isLegacyDummyTicker =
          items.length > 0 && items.every((t) => t.id === 'tk-1' || t.id === 'tk-2' || t.id === 'tk-3');
        return isLegacyDummyTicker ? [] : items;
      })(),
    },
    theme: {
      ...DEFAULT_SITE_SETTINGS.theme!,
      ...(base.theme || {}),
      ...(incoming.theme || {})
    },
    sections: {
      ...DEFAULT_SITE_SETTINGS.sections!,
      ...(base.sections || {}),
      ...(incoming.sections || {})
    },
    depositBonus: {
      ...DEFAULT_SITE_SETTINGS.depositBonus!,
      ...(base.depositBonus || {}),
      ...(incoming.depositBonus || {})
    },
    broadcast: incoming.broadcast !== undefined ? incoming.broadcast : base.broadcast,
    telegramBot: {
      ...DEFAULT_SITE_SETTINGS.telegramBot,
      ...(base.telegramBot || {}),
      ...(incoming.telegramBot || {})
    },
    categories: incoming.categories && incoming.categories.length > 0 ? incoming.categories : (base.categories || DEFAULT_SITE_SETTINGS.categories),
    banners: (() => {
      const raw = incoming.banners && incoming.banners.length > 0 ? incoming.banners : (base.banners || DEFAULT_SITE_SETTINGS.banners);
      const isLegacyBannerSet =
        raw.length > 0 &&
        raw.every((b) => b.id === 'banner-1' || b.id === 'banner-2' || b.id === 'banner-3');
      if (isLegacyBannerSet) return DEFAULT_SITE_SETTINGS.banners;
      return raw.map((b, idx) => {
        if (
          b.imageUrl === '/assets/aistudio/Screenshot_20261106-190039_Chrome_e4eb9ccc.jpg' ||
          b.imageUrl === '/assets/aistudio/Screenshot_20261106-144741_Chrome_0d3fc2fa.jpg' ||
          b.imageUrl === '/assets/aistudio/Screenshot_20261107-142205_Chrome_726fe042.jpg'
        ) {
          const replacement = DEFAULT_SITE_SETTINGS.banners[idx % DEFAULT_SITE_SETTINGS.banners.length];
          return replacement ? { ...b, imageUrl: replacement.imageUrl } : b;
        }
        return b;
      });
    })(),
    navItems: incoming.navItems && incoming.navItems.length > 0 ? incoming.navItems : (base.navItems || DEFAULT_SITE_SETTINGS.navItems),
  };
};

const LEGACY_PLACEHOLDER_PRODUCT_IDS = new Set([
  'drip-wire-nonroot',
  'rezzx-mod-root',
  'pc-pro-optimizer',
  'ios-elite-certificate',
]);

const isLegacyPlaceholderProducts = (items?: Game[] | null): boolean => {
  if (!Array.isArray(items) || items.length === 0) return true;
  return items.every((item) => Boolean(item?.id && LEGACY_PLACEHOLDER_PRODUCT_IDS.has(item.id)));
};

export interface PendingAdminOtpState {
  uid: string;
  email: string;
  displayName: string;
  telegramConfigured: boolean;
  isFirestoreOwner?: boolean;
  mode?: 'firebase' | 'direct';
  challengeId?: string;
  expiresAt?: number;
  resendAvailableAt?: number;
  maskedChatId?: string;
  statusMessage?: string;
}

interface AdminContextType {
  isAdminLoggedIn: boolean;
  isCloudAdminActive: boolean;
  adminUser: AdminUser | null;
  pendingAdminOtp: PendingAdminOtpState | null;
  loginAdmin: (email: string, pass: string) => Promise<{
    success: boolean;
    requiresOtp?: boolean;
    telegramConfigured?: boolean;
    error?: string;
  }>;
  sendAdminOtp: () => Promise<{
    success: boolean;
    configured: boolean;
    error?: string;
  }>;
  sendDirectAdminOtp: () => Promise<{
    success: boolean;
    configured: boolean;
    error?: string;
  }>;
  verifyAdminOtp: (otp: string) => Promise<{
    success: boolean;
    error?: string;
  }>;
  continueWithoutTelegramOtp: () => Promise<{
    success: boolean;
    error?: string;
  }>;
  cancelAdminOtp: () => Promise<void>;
  loginAdminWithGoogle: () => Promise<{
    success: boolean;
    requiresOtp?: boolean;
    telegramConfigured?: boolean;
    error?: string;
    redirecting?: boolean;
  }>;
  logoutAdmin: () => void;
  
  // Products & custom packages
  products: Game[];
  addProduct: (product: Game) => void;
  updateProduct: (productId: string, data: Partial<Game>) => void;
  deleteProduct: (productId: string) => void;
  addCustomDuration: (
    gameId: string,
    duration: string,
    name: string,
    basePrice: number,
    originalPrice: number,
    discountPercent?: number,
    costPrice?: number,
    extraFields?: Partial<TopUpPackage>
  ) => void;
  updateDuration: (gameId: string, packageId: string, data: Partial<TopUpPackage>) => void;
  deleteDuration: (gameId: string, packageId: string) => void;
  togglePackageStock: (gameId: string, packageId: string, inStock: boolean) => void;
  setProductStockAll: (gameId: string, inStock: boolean) => void;
  
  // Keys & Stock + HWID
  keyStock: KeyStockItem[];
  keySlots: KeySlotItem[];
  addKeys: (gameId: string, packageId: string, duration: string, keyCodes: string[]) => { added: number; skippedDuplicates: number };
  syncDurationKeyBox: (
    gameId: string,
    packageId: string,
    duration: string,
    rawEditorText: string
  ) => Promise<{ added: number; removed: number; skippedDuplicates: number }>;
  updateUnusedKeyCode: (keyId: string, newCode: string) => Promise<boolean>;
  deleteKey: (keyId: string) => void;
  syncKeySlotsToCloud: () => Promise<number>;
  getAvailableKeysCount: (gameId: string, packageId: string, duration?: string) => number;
  updateKeyHwidAction: (
    keyId: string,
    action: 'BIND' | 'RESET' | 'BLOCK',
    customHwid?: string,
    expiresAt?: string
  ) => Promise<boolean>;
  
  // Orders & Approval
  approveOrder: (orderId: string, notes?: string) => Promise<{ success: boolean; deliveredKey?: string }>;
  rejectOrder: (orderId: string, reason: string) => void;
  
  // Wallet Deposits, Users & Resellers
  approveDeposit: (depositId: string) => Promise<boolean>;
  rejectDeposit: (depositId: string, reason: string) => Promise<boolean>;
  adjustCustomerBalance: (userId: string, amount: number, reason: string) => Promise<boolean>;
  toggleBanCustomer: (userId: string, isBanned: boolean, reason?: string) => Promise<boolean>;
  updateUserResellerRole: (
    userId: string,
    role: UserProfile['role'],
    tier?: UserProfile['resellerTier'],
    discountPercent?: number
  ) => Promise<boolean>;
  
  // Payments & QR
  paymentMethods: PaymentMethodConfig[];
  updatePaymentMethod: (id: PaymentMethodType, data: Partial<PaymentMethodConfig>) => void;
  togglePaymentMethod: (id: PaymentMethodType, enabled: boolean) => void;
  
  // Telegram Bot
  telegramSettings: SiteSettings['telegramBot'];
  updateTelegramSettings: (settings: SiteSettings['telegramBot']) => void;
  sendTelegramNotification: (title: string, message: string) => Promise<boolean>;
  testTelegramNotification: () => Promise<{ success: boolean; message: string }>;
  
  // Site Links, Theme, Store Builder & Settings
  siteSettings: SiteSettings;
  updateSiteSettings: (data: Partial<SiteSettings>) => void;
  resetThemeToDefault: () => void;
  addBanner: (banner: Omit<BannerItem, 'id'>) => void;
  updateBanner: (id: string, data: Partial<BannerItem>) => void;
  deleteBanner: (id: string) => void;
  reorderBanner: (id: string, direction: 'UP' | 'DOWN') => void;
  replaceBanners: (banners: BannerItem[]) => void;
  sendBroadcast: (title: string, message: string, type: 'info' | 'promo' | 'warning') => void;
  clearBroadcast: () => void;
  
  // Coupons, Reviews, Proofs & Support
  coupons: CouponItem[];
  addCoupon: (coupon: CouponItem) => void;
  updateCoupon: (id: string, data: Partial<CouponItem>) => void;
  toggleCoupon: (id: string, active: boolean) => void;
  deleteCoupon: (id: string) => void;
  incrementCouponUsage: (code: string) => void;

  reviews: ReviewItem[];
  submitReview: (input: { author: string; game: string; rating: number; comment: string; proofImageUrl?: string }) => Promise<boolean>;
  updateReviewStatus: (reviewId: string, status: 'APPROVED' | 'REJECTED') => Promise<void>;
  deleteReview: (reviewId: string) => Promise<void>;

  proofs: ProofItem[];
  addProof: (proof: Omit<ProofItem, 'id' | 'createdAt'>) => Promise<void>;
  deleteProof: (proofId: string) => Promise<void>;

  supportTickets: SupportTicket[];
  replySupportTicket: (ticketId: string, reply: string) => void;
  updateTicketStatus: (ticketId: string, status: SupportTicket['status']) => void;
  deleteSupportTicket: (ticketId: string) => void;
  
  // Audit Logs, Cloud Sync & Backup
  activityLogs: AdminActivityLog[];
  logAction: (action: string, details: string) => void;
  syncAllToCloud: () => Promise<{ success: boolean; syncedCount: number }>;
  refreshFromServer: () => Promise<void>;
  exportDatabaseBackup: () => string;
  importDatabaseBackup: (jsonStr: string) => boolean;

  // CRM, Finance, Custom Pages, Automation, Staff, Live Chat & Cloud Recovery
  updateCustomerCrm: (userId: string, crmTags: string[], crmNotes: string) => Promise<boolean>;
  expenses: ExpenseRecord[];
  addExpense: (exp: Omit<ExpenseRecord, 'id' | 'createdAt' | 'createdBy'>) => Promise<boolean>;
  deleteExpense: (expenseId: string) => Promise<void>;
  customPages: CustomPageItem[];
  saveCustomPage: (page: Omit<CustomPageItem, 'updatedAt'>) => Promise<boolean>;
  deleteCustomPage: (pageId: string) => Promise<void>;
  automationRules: AutomationRule[];
  updateAutomationRule: (ruleId: string, patch: Partial<AutomationRule>) => Promise<void>;
  staffMembers: StaffMember[];
  addStaffMember: (staff: Omit<StaffMember, 'addedAt'>) => Promise<boolean>;
  updateStaffMember: (uid: string, patch: Partial<StaffMember>) => Promise<boolean>;
  removeStaffMember: (uid: string) => Promise<void>;
  liveChats: LiveChatThread[];
  sendAdminChatReply: (chatId: string, text: string) => Promise<boolean>;
  updateLiveChatStatus: (chatId: string, status: 'OPEN' | 'RESOLVED') => Promise<void>;
  cloudBackups: BackupSnapshot[];
  createCloudBackup: (label: string) => Promise<boolean>;
  restoreCloudBackup: (backupId: string) => Promise<boolean>;
  deleteCloudBackup: (backupId: string) => Promise<void>;

  // Supplier / Reseller Panel API Auto-Buy
  supplierApis: SupplierApiProvider[];
  supplierLogs: SupplierApiLog[];
  saveSupplierApi: (provider: Omit<SupplierApiProvider, 'updatedAt'> & { updatedAt?: string }) => Promise<boolean>;
  deleteSupplierApi: (providerId: string) => Promise<void>;
  fulfillOrderViaSupplierApi: (orderId: string) => Promise<{ success: boolean; keys?: string[]; error?: string }>;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { orders, deposits, showToast, updateDepositStatus, updateOrderStatus } = useOrder();

  // Admin Session — strictly starts locked until verified by live Firebase Auth Admin session + Telegram OTP
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(false);

  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [pendingAdminOtp, setPendingAdminOtp] = useState<PendingAdminOtpState | null>(null);
  const directOtpUnlockedRef = React.useRef<boolean>(false);
  const directOtpSessionTokenRef = React.useRef<string>('');

  // Products (hydrates full cached images from IndexedDB immediately on mount; upgrades legacy 4-item placeholder cache to the 12 real bundled mods)
  const [products, setProducts] = useState<Game[]>(() => {
    const saved = safeGetStorage<Game[]>('2xe_admin_products', GAMES);
    return isLegacyPlaceholderProducts(saved) ? GAMES : saved;
  });

  // Key Stock & Non-Secret Key Slots Availability Pool
  const [keyStock, setKeyStock] = useState<KeyStockItem[]>(() =>
    safeGetStorage<KeyStockItem[]>('2xe_admin_keys', DEFAULT_KEY_STOCK)
  );
  const [keySlots, setKeySlots] = useState<KeySlotItem[]>([]);

  // Payment Methods (auto-merges newly introduced gateways like PayHub INR without losing Admin edits)
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodConfig[]>(() =>
    mergePaymentMethods(PAYMENT_METHODS, safeGetStorage<PaymentMethodConfig[]>('2xe_admin_payment_methods', PAYMENT_METHODS))
  );

  // Site Settings (deep merged with defaults so new customizability keys always exist)
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => {
    const saved = safeGetStorage<Partial<SiteSettings> | null>('2xe_admin_settings', null);
    if (saved) {
      return mergeSiteSettings(DEFAULT_SITE_SETTINGS, saved);
    }
    return DEFAULT_SITE_SETTINGS;
  });

  // Activity Logs
  const [activityLogs, setActivityLogs] = useState<AdminActivityLog[]>(() =>
    safeGetStorage<AdminActivityLog[]>('2xe_admin_activities', DEFAULT_ADMIN_ACTIVITIES)
  );

  // Coupons
  const [coupons, setCoupons] = useState<CouponItem[]>(() =>
    safeGetStorage<CouponItem[]>('2xe_admin_coupons', DEFAULT_COUPONS)
  );

  // Reviews & Verified Delivery Proofs
  const [reviews, setReviews] = useState<ReviewItem[]>(() =>
    safeGetStorage<ReviewItem[]>('2xe_admin_reviews', REVIEWS)
  );

  const [proofs, setProofs] = useState<ProofItem[]>(() =>
    safeGetStorage<ProofItem[]>('2xe_admin_proofs', DEFAULT_PROOFS)
  );

  // Support Tickets (real Firestore data only — no hardcoded placeholders)
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>(() =>
    safeGetStorage<SupportTicket[]>('ffyt_v2_admin_tickets', [])
  );

  // Advanced Admin Features State
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() =>
    safeGetStorage<ExpenseRecord[]>('2xe_admin_expenses', [])
  );
  const [customPages, setCustomPages] = useState<CustomPageItem[]>(() => {
    const saved = safeGetStorage<CustomPageItem[]>('2xe_admin_custom_pages', DEFAULT_CUSTOM_PAGES);
    return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_CUSTOM_PAGES;
  });
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>(() =>
    safeGetStorage<AutomationRule[]>('2xe_admin_automation_rules', DEFAULT_AUTOMATION_RULES)
  );
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>(() =>
    safeGetStorage<StaffMember[]>('2xe_admin_staff', [
      {
        uid: 'owner-sohan',
        email: 'sohan647644@gmail.com',
        name: 'LX Sohan (Owner)',
        role: 'super_admin',
        permissions: ['all'],
        active: true,
        addedAt: '2026-01-01T00:00:00Z'
      }
    ])
  );
  const [liveChats, setLiveChats] = useState<LiveChatThread[]>([]);
  const [cloudBackups, setCloudBackups] = useState<BackupSnapshot[]>(() =>
    safeGetStorage<BackupSnapshot[]>('2xe_admin_cloud_backups', [])
  );
  const [supplierApis, setSupplierApis] = useState<SupplierApiProvider[]>([]);
  const [supplierLogs, setSupplierLogs] = useState<SupplierApiLog[]>([]);

  // Persisted Sync Refs (prevents React 18 async updater stale closures skipping Firestore writes)
  const productsRef = React.useRef<Game[]>(products);
  productsRef.current = products;
  const keyStockRef = React.useRef<KeyStockItem[]>(keyStock);
  keyStockRef.current = keyStock;
  const automationRulesRef = React.useRef<AutomationRule[]>(automationRules);
  automationRulesRef.current = automationRules;
  const paymentMethodsRef = React.useRef<PaymentMethodConfig[]>(paymentMethods);
  paymentMethodsRef.current = paymentMethods;
  const siteSettingsRef = React.useRef<SiteSettings>(siteSettings);
  siteSettingsRef.current = siteSettings;

  const isCloudAdminActive =
    !!auth?.currentUser &&
    (auth.currentUser.email === 'sohan647644@gmail.com' ||
      user?.role === 'admin' ||
      user?.email === 'sohan647644@gmail.com');

  const lastServerSyncRef = React.useRef<number>(0);

  // Strictly verify Admin session against live Firebase Auth state (never trust client storage or auto-elevate customers)
  useEffect(() => {
    // Clear legacy insecure session keys from older builds
    try {
      sessionStorage.removeItem('2xe_admin_session');
      sessionStorage.removeItem('2xe_admin_user');
    } catch {
      // ignore
    }

    if (!isFirebaseConfigured || !auth) return;

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        if (directOtpUnlockedRef.current && directOtpSessionTokenRef.current) {
          return;
        }
        setIsAdminLoggedIn(false);
        setAdminUser(null);
        try {
          sessionStorage.removeItem('ffyt_v2_admin_unlocked_uid');
        } catch {
          // ignore
        }
        return;
      }

      const unlockedUid = (() => {
        try {
          return sessionStorage.getItem('ffyt_v2_admin_unlocked_uid');
        } catch {
          return null;
        }
      })();

      if (unlockedUid !== fbUser.uid) {
        setIsAdminLoggedIn(false);
        setAdminUser(null);
        return;
      }

      const signedEmail = (fbUser.email || '').toLowerCase();
      let isAuthorized = signedEmail === 'sohan647644@gmail.com';
      if (!isAuthorized && db) {
        const adminDoc = await fetchDocFresh(doc(db, 'admins', fbUser.uid)).catch(() => null);
        if (adminDoc?.exists()) isAuthorized = true;
      }

      if (!isAuthorized) {
        setIsAdminLoggedIn(false);
        setAdminUser(null);
        try {
          sessionStorage.removeItem('ffyt_v2_admin_unlocked_uid');
        } catch {
          // ignore
        }
        return;
      }

      setIsAdminLoggedIn(true);
      setAdminUser({
        email: signedEmail,
        name: fbUser.displayName || 'Authorized Admin',
        role: 'super_admin',
      });
    });

    return () => unsub();
  }, []);

  // Hydrate full products (with images) from IndexedDB immediately so images paint in ~10ms
  useEffect(() => {
    let active = true;
    readCachedProducts().then((cached) => {
      if (active && cached && cached.length > 0 && !isLegacyPlaceholderProducts(cached)) {
        productsRef.current = cached;
        setProducts(cached);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Quota-safe persistence sync to localStorage + full image cache to IndexedDB
  useEffect(() => {
    safeSetStorage('2xe_admin_products', products, { stripBase64: true });
    if (products && products.length > 0) {
      writeCachedProducts(products);
    }
  }, [products]);

  useEffect(() => {
    safeSetStorage('2xe_admin_keys', keyStock, { stripBase64: true, maxItems: 250 });
  }, [keyStock]);

  useEffect(() => {
    safeSetStorage('2xe_admin_payment_methods', paymentMethods, { stripBase64: true });
  }, [paymentMethods]);

  useEffect(() => {
    safeSetStorage('2xe_admin_settings', siteSettings, { stripBase64: true });
  }, [siteSettings]);

  useEffect(() => {
    safeSetStorage('2xe_admin_activities', activityLogs, { stripBase64: true, maxItems: 100 });
  }, [activityLogs]);

  useEffect(() => {
    safeSetStorage('2xe_admin_coupons', coupons, { stripBase64: true });
  }, [coupons]);

  useEffect(() => {
    safeSetStorage('2xe_admin_reviews', reviews, { stripBase64: true, maxItems: 100 });
  }, [reviews]);

  useEffect(() => {
    safeSetStorage('2xe_admin_proofs', proofs, { stripBase64: true, maxItems: 40 });
  }, [proofs]);

  useEffect(() => {
    safeSetStorage('2xe_admin_tickets', supportTickets, { stripBase64: true, maxItems: 80 });
  }, [supportTickets]);

  useEffect(() => {
    safeSetStorage('2xe_admin_expenses', expenses, { stripBase64: true, maxItems: 200 });
  }, [expenses]);

  useEffect(() => {
    safeSetStorage('2xe_admin_custom_pages', customPages, { stripBase64: true });
  }, [customPages]);

  useEffect(() => {
    safeSetStorage('2xe_admin_automation_rules', automationRules, { stripBase64: true });
  }, [automationRules]);

  useEffect(() => {
    safeSetStorage('2xe_admin_staff', staffMembers, { stripBase64: true });
  }, [staffMembers]);

  useEffect(() => {
    safeSetStorage('2xe_admin_cloud_backups', cloudBackups, { stripBase64: true, maxItems: 15 });
  }, [cloudBackups]);

  // Listen to custom local ticket events when created in storefront
  useEffect(() => {
    const handleNewTicket = (e: any) => {
      const t = e?.detail as SupportTicket | undefined;
      if (t) {
        setSupportTickets(prev => (prev.some(x => x.id === t.id) ? prev : [t, ...prev]));
      }
    };
    window.addEventListener('2xe_ticket_added', handleNewTicket);
    return () => window.removeEventListener('2xe_ticket_added', handleNewTicket);
  }, []);

  // Server-Fresh Refresh across all public & admin collections (cross-device sync)
  const refreshFromServer = async (): Promise<void> => {
    if (!isFirebaseConfigured || !db) return;
    lastServerSyncRef.current = Date.now();
    try {
      const isAdminContext = isAdminLoggedIn && Boolean(auth?.currentUser);
      const reviewsSource = isAdminContext
        ? collection(db, 'reviews')
        : query(collection(db, 'reviews'), where('status', '==', 'APPROVED'));

      const [prodSnap, settingsSnap, paySnap, couponSnap, revSnap, proofSnap] = await Promise.all([
        fetchCollectionFresh(collection(db, 'products')).catch(() => null),
        fetchDocFresh(doc(db, 'site_settings', 'global')).catch(() => null),
        fetchDocFresh(doc(db, 'site_settings', 'payment_methods')).catch(() => null),
        fetchCollectionFresh(collection(db, 'coupons')).catch(() => null),
        fetchCollectionFresh(reviewsSource).catch(() => null),
        fetchCollectionFresh(collection(db, 'proofs')).catch(() => null)
      ]);

      if (prodSnap && !prodSnap.empty) {
        const list: Game[] = [];
        prodSnap.forEach(d => list.push({ ...(d.data() as Game), id: d.id }));
        if (JSON.stringify(list) !== JSON.stringify(productsRef.current)) {
          productsRef.current = list;
          setProducts(list);
        }
      }
      if (settingsSnap?.exists()) {
        const remote = settingsSnap.data() as Partial<SiteSettings>;
        const merged = mergeSiteSettings(siteSettingsRef.current, remote);
        if (JSON.stringify(merged) !== JSON.stringify(siteSettingsRef.current)) {
          siteSettingsRef.current = merged;
          setSiteSettings(merged);
        }
      }
      if (paySnap?.exists()) {
        const data = paySnap.data() as { methods?: PaymentMethodConfig[] };
        if (data?.methods && Array.isArray(data.methods) && data.methods.length > 0) {
          const mergedMethods = mergePaymentMethods(PAYMENT_METHODS, data.methods);
          if (JSON.stringify(mergedMethods) !== JSON.stringify(paymentMethodsRef.current)) {
            paymentMethodsRef.current = mergedMethods;
            setPaymentMethods(mergedMethods);
          }
        }
      }
      if (couponSnap && !couponSnap.empty) {
        const list: CouponItem[] = [];
        couponSnap.forEach(d => list.push({ ...(d.data() as CouponItem), id: d.id }));
        setCoupons(prev => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
      }
      if (revSnap && !revSnap.empty) {
        const list: ReviewItem[] = [];
        revSnap.forEach(d => list.push({ ...(d.data() as ReviewItem), id: d.id }));
        setReviews(prev => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
      }
      if (proofSnap && !proofSnap.empty) {
        const list: ProofItem[] = [];
        proofSnap.forEach(d => list.push({ ...(d.data() as ProofItem), id: d.id }));
        list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setProofs(prev => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
      }

      if (isAdminContext && auth?.currentUser) {
        const [keysSnap, ticketsSnap, logsSnap] = await Promise.all([
          fetchCollectionFresh(collection(db, 'keys')).catch(() => null),
          fetchCollectionFresh(collection(db, 'supportTickets')).catch(() => null),
          fetchCollectionFresh(collection(db, 'activityLogs')).catch(() => null)
        ]);
        if (keysSnap && !keysSnap.empty) {
          const list: KeyStockItem[] = [];
          keysSnap.forEach(d => list.push({ ...(d.data() as KeyStockItem), id: d.id }));
          setKeyStock(prev => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
        }
        if (ticketsSnap && !ticketsSnap.empty) {
          const list: SupportTicket[] = [];
          ticketsSnap.forEach(d => list.push({ ...(d.data() as SupportTicket), id: d.id }));
          list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
          setSupportTickets(prev => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
        }
        if (logsSnap && !logsSnap.empty) {
          const list: AdminActivityLog[] = [];
          logsSnap.forEach(d => list.push({ ...(d.data() as AdminActivityLog), id: d.id }));
          list.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
          const sliced = list.slice(0, 150);
          setActivityLogs(prev => (JSON.stringify(prev) === JSON.stringify(sliced) ? prev : sliced));
        }
      }
    } catch (err) {
      console.warn('[Firestore Force Refresh Warn]:', err);
    }
  };

  // Real-time Firestore sync + throttled focus refresh for public Storefront data
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    let isCancelled = false;
    refreshFromServer().catch(() => {});

    const unsubs: (() => void)[] = [];
    try {
      unsubs.push(
        onSnapshot(collection(db, 'products'), (snapshot) => {
          if (isCancelled || snapshot.empty) return;
          const loadedProducts: Game[] = [];
          snapshot.forEach(docSnap => {
            loadedProducts.push({ ...(docSnap.data() as Game), id: docSnap.id });
          });
          if (loadedProducts.length > 0 && JSON.stringify(loadedProducts) !== JSON.stringify(productsRef.current)) {
            productsRef.current = loadedProducts;
            setProducts(loadedProducts);
          }
        }, (err) => console.warn('[Firestore Products onSnapshot Warning]:', err))
      );

      unsubs.push(
        onSnapshot(doc(db, 'site_settings', 'global'), (docSnap) => {
          if (isCancelled || !docSnap.exists()) return;
          const remoteSettings = docSnap.data() as Partial<SiteSettings>;
          const merged = mergeSiteSettings(siteSettingsRef.current, remoteSettings);
          if (JSON.stringify(merged) !== JSON.stringify(siteSettingsRef.current)) {
            siteSettingsRef.current = merged;
            setSiteSettings(merged);
          }
        }, (err) => console.warn('[Firestore Site Settings onSnapshot Warning]:', err))
      );

      unsubs.push(
        onSnapshot(doc(db, 'site_settings', 'payment_methods'), (docSnap) => {
          if (isCancelled || !docSnap.exists()) return;
          const data = docSnap.data() as { methods?: PaymentMethodConfig[] };
          if (data?.methods && Array.isArray(data.methods) && data.methods.length > 0) {
            const mergedMethods = mergePaymentMethods(PAYMENT_METHODS, data.methods);
            if (JSON.stringify(mergedMethods) !== JSON.stringify(paymentMethodsRef.current)) {
              paymentMethodsRef.current = mergedMethods;
              setPaymentMethods(mergedMethods);
            }
          }
        }, (err) => console.warn('[Firestore Payment Methods onSnapshot Warning]:', err))
      );

      unsubs.push(
        onSnapshot(collection(db, 'coupons'), (snapshot) => {
          if (isCancelled || snapshot.empty) return;
          const loaded: CouponItem[] = [];
          snapshot.forEach(d => loaded.push({ ...(d.data() as CouponItem), id: d.id }));
          setCoupons(prev => (JSON.stringify(prev) === JSON.stringify(loaded) ? prev : loaded));
        }, (err) => console.warn('[Firestore Coupons onSnapshot Warning]:', err))
      );

      // Public non-secret /keySlots availability listener (zero keyCode/PII) so ALL storefronts reflect real-time 10->9->...->0 stock
      unsubs.push(
        onSnapshot(collection(db, 'keySlots'), (snapshot) => {
          if (isCancelled) return;
          const loadedSlots: KeySlotItem[] = [];
          snapshot.forEach(d => loadedSlots.push({ ...(d.data() as KeySlotItem), id: d.id }));
          setKeySlots(prev => (JSON.stringify(prev) === JSON.stringify(loadedSlots) ? prev : loadedSlots));
        }, (err) => console.warn('[Firestore KeySlots Listener Warning]:', err.message))
      );
    } catch (e) {
      console.warn('[Firestore Storefront Listener Setup Warning]:', e);
    }

    const handleFocusSync = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastServerSyncRef.current > 5000) {
        refreshFromServer().catch(() => {});
      }
    };
    window.addEventListener('focus', handleFocusSync);
    document.addEventListener('visibilitychange', handleFocusSync);

    return () => {
      isCancelled = true;
      unsubs.forEach(u => u());
      window.removeEventListener('focus', handleFocusSync);
      document.removeEventListener('visibilitychange', handleFocusSync);
    };
  }, []);

  // Real-time Firestore sync for Reviews & Proofs
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    let isCancelled = false;
    const isAdminContext = isAdminLoggedIn && Boolean(auth?.currentUser);
    const unsubs: (() => void)[] = [];

    try {
      const reviewsSource = isAdminContext
        ? collection(db, 'reviews')
        : query(collection(db, 'reviews'), where('status', '==', 'APPROVED'));

      unsubs.push(
        onSnapshot(
          reviewsSource,
          (snapshot) => {
            if (isCancelled || snapshot.empty) return;
            const loaded: ReviewItem[] = [];
            snapshot.forEach((d) => loaded.push({ ...(d.data() as ReviewItem), id: d.id }));
            setReviews(prev => (JSON.stringify(prev) === JSON.stringify(loaded) ? prev : loaded));
          },
          (err) => console.warn('[Firestore Reviews Listener]:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'proofs'),
          (snapshot) => {
            if (isCancelled || snapshot.empty) return;
            const loaded: ProofItem[] = [];
            snapshot.forEach((d) => loaded.push({ ...(d.data() as ProofItem), id: d.id }));
            loaded.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
            setProofs(prev => (JSON.stringify(prev) === JSON.stringify(loaded) ? prev : loaded));
          },
          (err) => console.warn('[Firestore Proofs Listener]:', err.message)
        )
      );
    } catch (e) {
      console.warn('[Firestore Reviews/Proofs Setup Warning]:', e);
    }

    return () => {
      isCancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [isAdminLoggedIn]);

  // Real-time Firestore sync for Key Stock, Support Tickets & Activity Logs (strictly after Admin unlock)
  useEffect(() => {
    const isAdminContext = isAdminLoggedIn && Boolean(auth?.currentUser);
    if (!isFirebaseConfigured || !db || !isAdminContext) return;
    let isCancelled = false;

    const unsubs: (() => void)[] = [];

    try {
      unsubs.push(onSnapshot(collection(db, 'keys'), (snapshot) => {
        if (isCancelled) return;
        const loadedKeys: KeyStockItem[] = [];
        snapshot.forEach(docSnap => {
          loadedKeys.push({ ...(docSnap.data() as KeyStockItem), id: docSnap.id });
        });
        keyStockRef.current = loadedKeys;
        setKeyStock(prev => (JSON.stringify(prev) === JSON.stringify(loadedKeys) ? prev : loadedKeys));
      }, (err) => console.warn('[Firestore Keys onSnapshot Warning]:', err)));

      unsubs.push(onSnapshot(collection(db, 'supportTickets'), (snapshot) => {
        if (isCancelled || snapshot.empty) return;
        const loadedTickets: SupportTicket[] = [];
        snapshot.forEach(docSnap => {
          loadedTickets.push({ ...(docSnap.data() as SupportTicket), id: docSnap.id });
        });
        loadedTickets.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setSupportTickets(prev => (JSON.stringify(prev) === JSON.stringify(loadedTickets) ? prev : loadedTickets));
      }, (err) => console.warn('[Firestore Support Tickets onSnapshot Warning]:', err)));

      unsubs.push(onSnapshot(collection(db, 'activityLogs'), (snapshot) => {
        if (isCancelled || snapshot.empty) return;
        const loadedLogs: AdminActivityLog[] = [];
        snapshot.forEach(docSnap => {
          loadedLogs.push({ ...(docSnap.data() as AdminActivityLog), id: docSnap.id });
        });
        loadedLogs.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
        const sliced = loadedLogs.slice(0, 150);
        setActivityLogs(prev => (JSON.stringify(prev) === JSON.stringify(sliced) ? prev : sliced));
      }, (err) => console.warn('[Firestore Activity Logs onSnapshot Warning]:', err)));

      unsubs.push(onSnapshot(collection(db, 'expenses'), (snapshot) => {
        if (isCancelled) return;
        const list: ExpenseRecord[] = [];
        snapshot.forEach(d => list.push({ ...(d.data() as ExpenseRecord), id: d.id }));
        list.sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime());
        if (list.length > 0) setExpenses(list);
      }, (err) => console.warn('[Firestore Expenses Listener]:', err.message)));

      unsubs.push(onSnapshot(collection(db, 'automationRules'), (snapshot) => {
        if (isCancelled || snapshot.empty) return;
        const list: AutomationRule[] = [];
        snapshot.forEach(d => list.push({ ...(d.data() as AutomationRule), id: d.id }));
        automationRulesRef.current = list;
        setAutomationRules(list);
      }, (err) => console.warn('[Firestore Automation Listener]:', err.message)));

      unsubs.push(onSnapshot(collection(db, 'admins'), (snapshot) => {
        if (isCancelled || snapshot.empty) return;
        const list: StaffMember[] = [];
        snapshot.forEach(d => list.push({ ...(d.data() as StaffMember), uid: d.id }));
        setStaffMembers(list);
      }, (err) => console.warn('[Firestore Staff Listener]:', err.message)));

      unsubs.push(onSnapshot(collection(db, 'liveChats'), (snapshot) => {
        if (isCancelled) return;
        const list: LiveChatThread[] = [];
        snapshot.forEach(d => list.push({ ...(d.data() as LiveChatThread), id: d.id }));
        list.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
        setLiveChats(list);
      }, (err) => console.warn('[Firestore LiveChats Listener]:', err.message)));

      unsubs.push(onSnapshot(collection(db, 'backups'), (snapshot) => {
        if (isCancelled) return;
        const list: BackupSnapshot[] = [];
        snapshot.forEach(d => list.push({ ...(d.data() as BackupSnapshot), id: d.id }));
        list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        if (list.length > 0) setCloudBackups(list);
      }, (err) => console.warn('[Firestore Backups Listener]:', err.message)));

      unsubs.push(onSnapshot(collection(db, 'supplierApis'), (snapshot) => {
        if (isCancelled) return;
        const list: SupplierApiProvider[] = [];
        snapshot.forEach(d => list.push({ ...(d.data() as SupplierApiProvider), id: d.id }));
        list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setSupplierApis(list);
      }, (err) => console.warn('[Firestore SupplierAPIs Listener]:', err.message)));

      unsubs.push(onSnapshot(collection(db, 'supplierLogs'), (snapshot) => {
        if (isCancelled) return;
        const list: SupplierApiLog[] = [];
        snapshot.forEach(d => list.push({ ...(d.data() as SupplierApiLog), id: d.id }));
        list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setSupplierLogs(list.slice(0, 60));
      }, (err) => console.warn('[Firestore SupplierLogs Listener]:', err.message)));
    } catch (e) {
      console.warn('[Firestore Admin Listeners Setup Warning]:', e);
    }

    return () => {
      isCancelled = true;
      unsubs.forEach(u => u());
    };
  }, [isAdminLoggedIn, user?.role, user?.email, user?.uid]);

  // Public Custom Pages Listener (/customPages)
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    let isCancelled = false;
    const isAdminContext = isAdminLoggedIn && Boolean(auth?.currentUser);
    const pagesQuery = isAdminContext
      ? collection(db, 'customPages')
      : query(collection(db, 'customPages'), where('published', '==', true));

    const unsub = onSnapshot(
      pagesQuery,
      (snapshot) => {
        if (isCancelled || snapshot.empty) return;
        const list: CustomPageItem[] = [];
        snapshot.forEach((d) => list.push({ ...(d.data() as CustomPageItem), id: d.id }));
        if (list.length > 0) setCustomPages(list);
      },
      (err) => console.warn('[Firestore CustomPages Listener]:', err.message)
    );
    return () => {
      isCancelled = true;
      unsub();
    };
  }, [isAdminLoggedIn, user?.role, user?.email]);

  const logAction = (action: string, details: string) => {
    const newLog: AdminActivityLog = {
      id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      adminEmail: adminUser?.email || user?.email || 'admin@2xeshop.com',
      action,
      details,
      timestamp: new Date().toISOString()
    };
    setActivityLogs(prev => [newLog, ...prev.slice(0, 149)]);

    if (isFirebaseConfigured && db && (isAdminLoggedIn || user?.role === 'admin' || user?.email === 'sohan647644@gmail.com')) {
      setDoc(doc(db, 'activityLogs', newLog.id), newLog, { merge: true }).catch(() => {});
    }
  };

  const finalizeAdminUnlock = (uid: string, email: string, displayName: string, methodLabel: string) => {
    const adminObj: AdminUser = {
      email,
      name: displayName || 'Authorized Admin',
      role: 'super_admin',
    };
    setPendingAdminOtp(null);
    setIsAdminLoggedIn(true);
    setAdminUser(adminObj);
    safeSetStorage('ffyt_v2_auth_active', 'true', { stripBase64: false });
    try {
      sessionStorage.setItem('ffyt_v2_admin_unlocked_uid', uid);
      sessionStorage.removeItem('2xe_admin_session');
      sessionStorage.removeItem('2xe_admin_user');
    } catch {
      // ignore
    }
    logAction('Admin Login', `Authenticated verified Admin (${methodLabel}): ${email}`);
  };

  const requestServerAdminOtp = async (
    fbUser: NonNullable<NonNullable<typeof auth>['currentUser']>
  ): Promise<{
    ok: boolean;
    authFailed?: boolean;
    configured: boolean;
    isFirestoreOwner?: boolean;
    challengeId?: string;
    expiresAt?: number;
    resendAvailableAt?: number;
    maskedChatId?: string;
    message?: string;
  }> => {
    const callSend = async (forceRefresh: boolean) => {
      const idToken = await fbUser.getIdToken(forceRefresh);
      return fetch('/api/admin-otp/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({}),
      });
    };

    let res = await callSend(false);
    if (res.status === 401) {
      res = await callSend(true);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json') || res.status === 404 || res.status === 405) {
      return {
        ok: false,
        authFailed: false,
        configured: false,
        message:
          'Unable to reach /api/admin-otp/send (server returned an invalid response). Verify the Vercel Serverless deployment and TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID environment variables.',
      };
    }

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      configured?: boolean;
      isFirestoreOwner?: boolean;
      challengeId?: string;
      expiresInMs?: number;
      resendCooldownMs?: number;
      maskedChatId?: string;
      message?: string;
    };
    const now = Date.now();
    return {
      ok: Boolean(res.ok && data.ok),
      authFailed: res.status === 401,
      configured: data.configured === true,
      isFirestoreOwner: Boolean(data.isFirestoreOwner),
      challengeId: data.challengeId,
      expiresAt: data.expiresInMs ? now + data.expiresInMs : undefined,
      resendAvailableAt: data.resendCooldownMs ? now + data.resendCooldownMs : undefined,
      maskedChatId: data.maskedChatId,
      message: data.message,
    };
  };

  const completeAuthorizedAdminStep1 = async (
    firebaseUser: NonNullable<typeof auth>['currentUser'],
    fallbackEmail = ''
  ): Promise<{
    success: boolean;
    requiresOtp?: boolean;
    telegramConfigured?: boolean;
    error?: string;
  }> => {
    if (!firebaseUser || !auth) {
      return { success: false, error: 'Authentication session could not be established.' };
    }
    const signedEmail = (firebaseUser.email || fallbackEmail).toLowerCase();
    let isFirestoreOwner = signedEmail === 'sohan647644@gmail.com';
    if (!isFirestoreOwner && db) {
      const adminDoc = await fetchDocFresh(doc(db, 'admins', firebaseUser.uid)).catch(() => null);
      if (adminDoc?.exists()) isFirestoreOwner = true;
    }

    // ALWAYS lock Admin Panel until the fresh 1-minute Telegram Bot OTP is verified
    const displayName = firebaseUser.displayName || signedEmail.split('@')[0] || 'Admin Session';
    setIsAdminLoggedIn(false);
    setAdminUser(null);

    try {
      const otpRes = await requestServerAdminOtp(firebaseUser);
      if (otpRes.authFailed) {
        await signOut(auth).catch(() => {});
        setPendingAdminOtp(null);
        return {
          success: false,
          error:
            otpRes.message ||
            'Your cached Firebase login session expired or belonged to another project. Please sign in again.',
        };
      }
      setPendingAdminOtp({
        uid: firebaseUser.uid,
        email: signedEmail,
        displayName,
        telegramConfigured: otpRes.configured,
        isFirestoreOwner: otpRes.isFirestoreOwner ?? isFirestoreOwner,
        challengeId: otpRes.challengeId,
        expiresAt: otpRes.expiresAt,
        resendAvailableAt: otpRes.resendAvailableAt,
        maskedChatId: otpRes.maskedChatId,
        statusMessage: otpRes.message,
      });
      return {
        success: true,
        requiresOtp: true,
        telegramConfigured: otpRes.configured,
        error: otpRes.ok ? undefined : otpRes.message,
      };
    } catch {
      setPendingAdminOtp({
        uid: firebaseUser.uid,
        email: signedEmail,
        displayName,
        telegramConfigured: false,
        isFirestoreOwner,
        statusMessage: 'Could not reach the Telegram OTP endpoint. Verify your connection and Vercel Environment Variables.',
      });
      return {
        success: true,
        requiresOtp: true,
        telegramConfigured: false,
      };
    }
  };

  const loginAdmin = async (
    email: string,
    pass: string
  ): Promise<{
    success: boolean;
    requiresOtp?: boolean;
    telegramConfigured?: boolean;
    error?: string;
  }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !pass) {
      return { success: false, error: 'Please enter both Admin email and password.' };
    }
    if (!isFirebaseConfigured || !auth) {
      return { success: false, error: 'Authentication service is unavailable. Please try again.' };
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, pass);
      return await completeAuthorizedAdminStep1(cred.user, cleanEmail);
    } catch (err: any) {
      const code = err?.code || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        return {
          success: false,
          error: 'Invalid Admin email or password. Use your authorized Admin account (sohan647644@gmail.com).',
        };
      }
      if (code === 'auth/invalid-email') {
        return { success: false, error: 'Please enter a valid Admin email address.' };
      }
      if (code === 'auth/operation-not-allowed') {
        return {
          success: false,
          error: 'Email/Password sign-in is disabled in Firebase Console. Enable it under Authentication → Sign-in method.',
        };
      }
      if (code === 'auth/too-many-requests') {
        return { success: false, error: 'Too many failed attempts. Please wait a few minutes and try again.' };
      }
      if (code === 'auth/network-request-failed') {
        return { success: false, error: 'Network connection error. Please check your internet and try again.' };
      }
      return {
        success: false,
        error: `Admin verification failed (${code || 'auth error'}). Check your email and password.`,
      };
    }
  };

  const sendDirectAdminOtp = async (): Promise<{
    success: boolean;
    configured: boolean;
    error?: string;
  }> => {
    try {
      const res = await fetch('/api/admin-otp/direct-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json') || res.status === 404 || res.status === 405) {
        return {
          success: false,
          configured: false,
          error:
            'Unable to reach /api/admin-otp/direct-send (server returned an invalid response). Verify the Vercel Serverless deployment and TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID environment variables.',
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        configured?: boolean;
        challengeId?: string;
        expiresInMs?: number;
        resendCooldownMs?: number;
        maskedChatId?: string;
        message?: string;
      };
      const now = Date.now();
      if (!res.ok || !data.ok) {
        if (data.configured === false && res.status === 503) {
          setPendingAdminOtp({
            uid: 'direct_telegram_owner',
            email: 'Telegram Owner (Direct OTP)',
            displayName: 'FF YT Owner',
            mode: 'direct',
            telegramConfigured: false,
            isFirestoreOwner: Boolean(auth?.currentUser?.email?.toLowerCase() === 'sohan647644@gmail.com'),
            statusMessage: data.message,
          });
        }
        return {
          success: false,
          configured: data.configured === true,
          error: data.message || 'Could not send Telegram OTP right now.',
        };
      }
      setPendingAdminOtp({
        uid: 'direct_telegram_owner',
        email: 'Telegram Owner (Direct OTP)',
        displayName: 'FF YT Owner',
        mode: 'direct',
        telegramConfigured: true,
        isFirestoreOwner: Boolean(auth?.currentUser?.email?.toLowerCase() === 'sohan647644@gmail.com'),
        challengeId: data.challengeId,
        expiresAt: data.expiresInMs ? now + data.expiresInMs : undefined,
        resendAvailableAt: data.resendCooldownMs ? now + data.resendCooldownMs : undefined,
        maskedChatId: data.maskedChatId,
        statusMessage: data.message,
      });
      return { success: true, configured: true };
    } catch {
      return {
        success: false,
        configured: false,
        error: 'Network error reaching Telegram OTP server.',
      };
    }
  };

  const sendAdminOtp = async (): Promise<{
    success: boolean;
    configured: boolean;
    error?: string;
  }> => {
    if (pendingAdminOtp?.mode === 'direct') {
      return sendDirectAdminOtp();
    }
    if (!auth?.currentUser || !pendingAdminOtp) {
      return { success: false, configured: false, error: 'Please sign in or use Instant Telegram OTP first.' };
    }
    try {
      const otpRes = await requestServerAdminOtp(auth.currentUser);
      setPendingAdminOtp((prev) =>
        prev
          ? {
              ...prev,
              telegramConfigured: otpRes.configured,
              challengeId: otpRes.challengeId || prev.challengeId,
              expiresAt: otpRes.expiresAt || prev.expiresAt,
              resendAvailableAt: otpRes.resendAvailableAt || prev.resendAvailableAt,
              maskedChatId: otpRes.maskedChatId || prev.maskedChatId,
              statusMessage: otpRes.message,
            }
          : null
      );
      if (!otpRes.ok) {
        return { success: false, configured: otpRes.configured, error: otpRes.message };
      }
      return { success: true, configured: true };
    } catch {
      return { success: false, configured: pendingAdminOtp.telegramConfigured, error: 'Network error sending Telegram OTP.' };
    }
  };

  const verifyAdminOtp = async (otp: string): Promise<{ success: boolean; error?: string }> => {
    if (!pendingAdminOtp) {
      return { success: false, error: 'OTP session expired. Please request a fresh OTP.' };
    }
    if (!pendingAdminOtp.challengeId) {
      return { success: false, error: 'No active OTP code found. Tap Resend OTP to receive a new code.' };
    }

    if (pendingAdminOtp.mode === 'direct') {
      try {
        const res = await fetch('/api/admin-otp/direct-verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeId: pendingAdminOtp.challengeId,
            otp: otp.trim(),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          verified?: boolean;
          otpSessionToken?: string;
          email?: string;
          message?: string;
        };
        if (!res.ok || !data.verified || !data.otpSessionToken) {
          return {
            success: false,
            error: data.message || 'Wrong OTP code. Please check Telegram and try again.',
          };
        }
        directOtpUnlockedRef.current = true;
        directOtpSessionTokenRef.current = data.otpSessionToken;
        finalizeAdminUnlock(
          'direct_telegram_owner',
          data.email || 'sohan647644@gmail.com',
          'FF YT Owner (Telegram OTP)',
          'Direct Telegram OTP'
        );
        return { success: true };
      } catch {
        return { success: false, error: 'Network error verifying OTP. Please try again.' };
      }
    }

    if (!auth?.currentUser) {
      return { success: false, error: 'OTP session expired. Please sign in again.' };
    }
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch('/api/admin-otp/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          challengeId: pendingAdminOtp.challengeId,
          otp: otp.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        verified?: boolean;
        message?: string;
      };
      if (!res.ok || !data.verified) {
        return { success: false, error: data.message || 'Wrong OTP code. Please check Telegram and try again.' };
      }
      finalizeAdminUnlock(pendingAdminOtp.uid, pendingAdminOtp.email, pendingAdminOtp.displayName, 'Telegram OTP 2FA');
      return { success: true };
    } catch {
      return { success: false, error: 'Network error verifying OTP. Please try again.' };
    }
  };

  const continueWithoutTelegramOtp = async (): Promise<{ success: boolean; error?: string }> => {
    // Strictly fail closed: Telegram 1-minute OTP can NEVER be bypassed
    return {
      success: false,
      error: 'Telegram 1-minute OTP verification is strictly mandatory to unlock Admin Panel. Configure TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Vercel Environment Variables.',
    };
  };

  const cancelAdminOtp = async (): Promise<void> => {
    directOtpUnlockedRef.current = false;
    directOtpSessionTokenRef.current = '';
    setPendingAdminOtp(null);
    setIsAdminLoggedIn(false);
    setAdminUser(null);
    if (auth) {
      await signOut(auth).catch(() => {});
    }
  };

  const loginAdminWithGoogle = async (): Promise<{
    success: boolean;
    requiresOtp?: boolean;
    telegramConfigured?: boolean;
    error?: string;
    redirecting?: boolean;
  }> => {
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      return { success: false, error: 'Google Sign-In service is unavailable right now.' };
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return await completeAuthorizedAdminStep1(cred.user);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return { success: false, error: 'Google sign-in popup was closed. Please try again.' };
      }
      if (code === 'auth/popup-blocked') {
        return { success: false, error: 'Browser blocked the Google sign-in popup. Please allow popups and retry.' };
      }
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        return {
          success: false,
          error: `Domain "${host}" is not authorized for Firebase project "${firebaseConfig.projectId}" (authDomain: ${firebaseConfig.authDomain}). Add it under Authorized domains or use Direct 1-Min Telegram OTP above.`,
        };
      }
      if (code === 'auth/operation-not-allowed') {
        return {
          success: false,
          error: 'Google sign-in is disabled in Firebase Console. Enable it under Authentication → Sign-in method.',
        };
      }
      return {
        success: false,
        error: `Google verification failed (${code || 'auth error'}). Please try again.`,
      };
    }
  };

  const logoutAdmin = () => {
    directOtpUnlockedRef.current = false;
    directOtpSessionTokenRef.current = '';
    logAction('Admin Logout', `Admin signed out: ${adminUser?.email || 'unknown'}`);
    setPendingAdminOtp(null);
    setIsAdminLoggedIn(false);
    setAdminUser(null);
    try {
      sessionStorage.removeItem('ffyt_v2_admin_unlocked_uid');
      sessionStorage.removeItem('2xe_admin_session');
      sessionStorage.removeItem('2xe_admin_user');
    } catch {
      // ignore
    }
  };

  // Helper to surface Firestore permission/network issues loudly instead of silent failures
  const notifyFirestoreWriteError = (label: string, err: any) => {
    console.warn(`[Firestore ${label} Error]:`, err);
    if (err?.code === 'permission-denied') {
      toast.error(`${label}: Permission Denied`, {
        description: 'Connect your Firebase Admin Google session (sohan647644@gmail.com) at the top bar to save changes across devices.'
      });
    } else {
      toast.error(`${label}: Cloud Sync Failed`, {
        description: err?.message || 'Could not save to Firestore server.'
      });
    }
  };

  // Products & Custom Durations (computes synchronously via productsRef so Firestore never receives stale/empty arrays)
  const addProduct = (product: Game) => {
    const nextProducts = [product, ...productsRef.current];
    productsRef.current = nextProducts;
    setProducts(nextProducts);
    logAction('Product Created', `Added new product: ${product.name}`);
    toast.success('Product Created', { description: `${product.name} is now live.` });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'products', product.id), stripUndefined(product), { merge: true }).catch(err =>
        notifyFirestoreWriteError('Add Product', err)
      );
    }
  };

  const updateProduct = (productId: string, data: Partial<Game>) => {
    const nextProducts = productsRef.current.map(p => (p.id === productId ? { ...p, ...data } : p));
    productsRef.current = nextProducts;
    setProducts(nextProducts);
    logAction('Product Updated', `Updated product: ${productId}`);
    toast.success('Product Updated', { description: 'Product changes saved successfully.' });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'products', productId), stripUndefined(data), { merge: true }).catch(err =>
        notifyFirestoreWriteError('Update Product', err)
      );
    }
  };

  const deleteProduct = (productId: string) => {
    const prod = productsRef.current.find(p => p.id === productId);
    const nextProducts = productsRef.current.filter(p => p.id !== productId);
    productsRef.current = nextProducts;
    setProducts(nextProducts);
    logAction('Product Deleted', `Removed product: ${prod?.name || productId}`);
    toast.info('Product Deleted', { description: 'Product removed from store.' });

    if (isFirebaseConfigured && db) {
      deleteDoc(doc(db, 'products', productId)).catch(err =>
        notifyFirestoreWriteError('Delete Product', err)
      );
    }
  };

  // Helper to sync live key counts onto /products/{gameId}.packages and enforce automatic Stock-Out at 0
  const syncProductKeyCounts = (nextKeys: KeyStockItem[], targetGameId?: string, checkDepletionAlert = false) => {
    const autoStockOutRule = automationRulesRef.current.find(r => r.trigger === 'key_stock_zero' && r.enabled);
    const lowStockRule = automationRulesRef.current.find(r => r.trigger === 'low_stock_threshold' && r.enabled);
    const lowThreshold = lowStockRule?.threshold ?? 3;

    const changedGameIds: string[] = [];
    const nextProducts = productsRef.current.map(prod => {
      if (targetGameId && prod.id !== targetGameId) return prod;
      if (prod.productType !== 'game_key' && prod.productType !== 'voucher') return prod;

      let gameModified = false;
      const updatedPackages = (prod.packages || []).map(pkg => {
        const count = countAvailableKeysForPackage(nextKeys, prod.id, pkg.id, pkg.duration || pkg.name);
        const totalPoolForPkg = nextKeys.filter(k =>
          keyMatchesTargetPackage(k, prod.id, pkg.id, pkg.duration || pkg.name)
        ).length;

        let nextInStock = pkg.inStock;
        if (count > 0) {
          nextInStock = true;
        } else if (count === 0 && (totalPoolForPkg > 0 || pkg.availableKeysCount !== undefined)) {
          nextInStock = false;
          if (checkDepletionAlert && autoStockOutRule && pkg.inStock) {
            sendTelegramNotification(
              'Auto Stock-Out Triggered',
              `${prod.name} (${pkg.duration || pkg.name}) reached 0 available keys and was automatically marked OUT OF STOCK.`
            ).catch(() => {});
          }
        }

        if (checkDepletionAlert && lowStockRule && count > 0 && count <= lowThreshold) {
          sendTelegramNotification(
            'Low Key Stock Warning',
            `${prod.name} (${pkg.duration || pkg.name}) has only ${count} unused key(s) remaining in vault.`
          ).catch(() => {});
        }

        if (pkg.availableKeysCount !== count || pkg.inStock !== nextInStock) {
          gameModified = true;
          return {
            ...pkg,
            availableKeysCount: count,
            inStock: nextInStock
          };
        }
        return pkg;
      });

      if (gameModified) {
        changedGameIds.push(prod.id);
        return { ...prod, packages: updatedPackages };
      }
      return prod;
    });

    if (changedGameIds.length > 0) {
      productsRef.current = nextProducts;
      setProducts(nextProducts);
      if (isFirebaseConfigured && db) {
        changedGameIds.forEach(gid => {
          const updatedProd = nextProducts.find(p => p.id === gid);
          if (updatedProd) {
            setDoc(doc(db!, 'products', gid), { packages: updatedProd.packages }, { merge: true }).catch(() => {});
          }
        });
      }
    }
  };

  const addCustomDuration = (
    gameId: string, 
    duration: string, 
    name: string, 
    basePriceInput: number, 
    originalPrice: number,
    discountPercentInput = 0,
    costPriceInput?: number,
    extraFields?: Partial<TopUpPackage>
  ) => {
    const calc = calculatePackageSellingPrice(basePriceInput, discountPercentInput);
    const newPkgId = `${gameId}-${duration.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString().slice(-4)}`;
    const newPackage: TopUpPackage = stripUndefined({
      id: newPkgId,
      name,
      duration,
      basePrice: calc.basePrice,
      discountPercent: calc.discountPercent,
      price: calc.sellingPrice,
      originalPrice: calc.discountPercent > 0 ? calc.basePrice : (originalPrice || calc.sellingPrice),
      costPrice: typeof costPriceInput === 'number' && costPriceInput >= 0 ? costPriceInput : undefined,
      inStock: true,
      availableKeysCount: 0,
      sortOrder: Date.now(),
      ...(extraFields || {})
    });

    const targetGame = productsRef.current.find(p => p.id === gameId);
    if (!targetGame) return;
    const updatedPackages = [...(targetGame.packages || []), newPackage];
    const nextProducts = productsRef.current.map(p => (p.id === gameId ? { ...p, packages: updatedPackages } : p));
    productsRef.current = nextProducts;
    setProducts(nextProducts);

    logAction('Package Created', `Added duration "${duration}" (${calc.sellingPrice} BDT) to ${gameId}`);
    toast.success('Duration Added', { description: `Created ${name} (${duration}) successfully.` });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'products', gameId), stripUndefined({ packages: updatedPackages }), { merge: true }).catch(err =>
        notifyFirestoreWriteError('Add Package', err)
      );
    }
  };

  const updateDuration = (gameId: string, packageId: string, data: Partial<TopUpPackage>) => {
    const targetGame = productsRef.current.find(p => p.id === gameId);
    if (!targetGame) return;
    const updatedPackages = (targetGame.packages || []).map(pkg => {
      if (pkg.id !== packageId) return pkg;
      const merged = { ...pkg, ...data };
      const rawBase = data.basePrice ?? data.price ?? merged.basePrice ?? merged.price;
      const rawDiscount = data.discountPercent ?? merged.discountPercent ?? 0;
      if (data.basePrice !== undefined || data.discountPercent !== undefined || data.price !== undefined) {
        const calc = calculatePackageSellingPrice(rawBase, rawDiscount);
        merged.basePrice = calc.basePrice;
        merged.discountPercent = calc.discountPercent;
        merged.price = data.price !== undefined && data.basePrice === undefined && data.discountPercent === undefined
          ? data.price
          : calc.sellingPrice;
        merged.originalPrice = calc.discountPercent > 0 ? calc.basePrice : merged.price;
      }
      return stripUndefined(merged);
    });
    const nextProducts = productsRef.current.map(p => (p.id === gameId ? { ...p, packages: updatedPackages } : p));
    productsRef.current = nextProducts;
    setProducts(nextProducts);

    logAction('Package Updated', `Updated package ${packageId} for game ${gameId}`);
    toast.success('Package Updated', { description: 'Changes saved successfully.' });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'products', gameId), stripUndefined({ packages: updatedPackages }), { merge: true }).catch(err =>
        notifyFirestoreWriteError('Update Package', err)
      );
    }
  };

  const deleteDuration = (gameId: string, packageId: string) => {
    const targetGame = productsRef.current.find(p => p.id === gameId);
    if (!targetGame) return;
    const updatedPackages = (targetGame.packages || []).filter(pkg => pkg.id !== packageId);
    const nextProducts = productsRef.current.map(p => (p.id === gameId ? { ...p, packages: updatedPackages } : p));
    productsRef.current = nextProducts;
    setProducts(nextProducts);

    logAction('Package Removed', `Deleted package ${packageId} from ${gameId}`);
    toast.info('Package Removed', { description: 'Package deleted from product.' });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'products', gameId), stripUndefined({ packages: updatedPackages }), { merge: true }).catch(err =>
        notifyFirestoreWriteError('Delete Package', err)
      );
    }
  };

  const togglePackageStock = (gameId: string, packageId: string, inStock: boolean) => {
    const targetGame = productsRef.current.find(p => p.id === gameId);
    if (!targetGame) return;
    const updatedPackages = (targetGame.packages || []).map(pkg =>
      pkg.id === packageId ? { ...pkg, inStock } : pkg
    );
    const nextProducts = productsRef.current.map(p => (p.id === gameId ? { ...p, packages: updatedPackages } : p));
    productsRef.current = nextProducts;
    setProducts(nextProducts);

    logAction(inStock ? 'Package Restocked' : 'Package Stocked Out', `${targetGame.name} package ${packageId} -> ${inStock ? 'IN STOCK' : 'STOCK OUT'}`);
    toast.success(inStock ? 'Package In Stock' : 'Package Marked Stock Out', {
      description: `${targetGame.name} package availability updated.`
    });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'products', gameId), stripUndefined({ packages: updatedPackages }), { merge: true }).catch(err =>
        notifyFirestoreWriteError('Toggle Stock', err)
      );
    }
  };

  const setProductStockAll = (gameId: string, inStock: boolean) => {
    const targetGame = productsRef.current.find(p => p.id === gameId);
    if (!targetGame) return;
    const updatedPackages = (targetGame.packages || []).map(pkg => ({ ...pkg, inStock }));
    const nextProducts = productsRef.current.map(p => (p.id === gameId ? { ...p, packages: updatedPackages } : p));
    productsRef.current = nextProducts;
    setProducts(nextProducts);

    logAction(inStock ? 'Product Restocked All' : 'Product Stocked Out All', `${targetGame.name} -> all ${updatedPackages.length} packages set ${inStock ? 'IN STOCK' : 'STOCK OUT'}`);
    toast.success(inStock ? `Restocked All (${targetGame.name})` : `Stocked Out All (${targetGame.name})`, {
      description: `All ${updatedPackages.length} packages updated & synced.`
    });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'products', gameId), stripUndefined({ packages: updatedPackages }), { merge: true }).catch(err =>
        notifyFirestoreWriteError('Bulk Stock Update', err)
      );
    }
  };

  // Sync all /keys into non-secret /keySlots for real-time atomic wallet checkout availability
  const syncKeySlotsToCloud = async (): Promise<number> => {
    if (!isFirebaseConfigured || !db || keyStockRef.current.length === 0) return 0;
    const isAdminContext = isAdminLoggedIn || user?.role === 'admin' || user?.email === 'sohan647644@gmail.com';
    if (!isAdminContext) return 0;

    let synced = 0;
    try {
      const keyIdSet = new Set(keyStockRef.current.map(k => k.id));
      const existingSlotIds = new Set(keySlots.map(s => s.id));
      const pendingSync = keyStockRef.current.filter(
        k => !existingSlotIds.has(k.id) || keySlots.find(s => s.id === k.id)?.status !== k.status
      );
      const orphanSlots = keySlots.filter(s => !keyIdSet.has(s.id));
      if (pendingSync.length === 0 && orphanSlots.length === 0) return 0;

      for (let i = 0; i < pendingSync.length; i += 350) {
        const batch = writeBatch(db);
        const slice = pendingSync.slice(i, i + 350);
        slice.forEach(k => {
          const slotDoc: KeySlotItem = stripUndefined({
            id: k.id,
            gameId: k.gameId,
            packageId: k.packageId,
            duration: k.duration,
            status: k.status,
            claimedByUid: k.customerUid,
            orderId: k.orderId,
            deliveredAt: k.deliveredAt,
            createdAt: k.createdAt
          });
          batch.set(doc(db!, 'keySlots', k.id), slotDoc, { merge: true });
          synced++;
        });
        await batch.commit();
      }

      for (let i = 0; i < orphanSlots.length; i += 350) {
        const batch = writeBatch(db);
        orphanSlots.slice(i, i + 350).forEach(s => {
          batch.delete(doc(db!, 'keySlots', s.id));
        });
        await batch.commit();
      }
    } catch (err) {
      console.warn('[KeySlots Sync Warn]:', err);
    }
    return synced;
  };

  // Auto-backfill missing /keySlots whenever Admin loads keys from Firestore
  useEffect(() => {
    const isAdminContext = isAdminLoggedIn || user?.role === 'admin' || user?.email === 'sohan647644@gmail.com';
    if (!isFirebaseConfigured || !db || !isAdminContext || keyStock.length === 0) return;
    const missingOrStale = keyStock.some(k => {
      const slot = keySlots.find(s => s.id === k.id);
      return !slot || slot.status !== k.status;
    });
    if (missingOrStale) {
      syncKeySlotsToCloud().catch(() => {});
    }
  }, [keyStock.length, isAdminLoggedIn, user?.role, user?.email]);

  // Keys & Stock (Deduplicated batch upload + /keySlots sync)
  const addKeys = (
    gameId: string,
    packageId: string,
    duration: string,
    keyCodes: string[]
  ): { added: number; skippedDuplicates: number } => {
    const { newCodes, skippedDuplicates } = parseAndDeduplicateBatchKeys(
      keyCodes.join('\n'),
      keyStockRef.current
    );

    if (newCodes.length === 0) {
      showToast('warning', 'Duplicate Keys Skipped', 'All entered keys already exist in your stock vault.');
      return { added: 0, skippedDuplicates };
    }

    const now = new Date().toISOString();
    const newItems: KeyStockItem[] = newCodes.map((code, idx) => ({
      id: `k-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
      gameId,
      packageId,
      duration,
      keyCode: code,
      status: 'AVAILABLE',
      hwidStatus: 'UNBOUND',
      hwidLocked: false,
      createdAt: now
    }));

    const nextKeys = [...newItems, ...keyStockRef.current];
    keyStockRef.current = nextKeys;
    setKeyStock(nextKeys);
    syncProductKeyCounts(nextKeys, gameId, false);

    logAction('Keys Added', `Added ${newCodes.length} unique keys to ${gameId} (${duration})${skippedDuplicates ? `, skipped ${skippedDuplicates} dup(s)` : ''}`);
    showToast(
      'success',
      'Keys Stocked',
      `Added ${newCodes.length} unique secret key(s) to stock.${skippedDuplicates ? ` (${skippedDuplicates} duplicate skipped)` : ''}`
    );

    if (isFirebaseConfigured && db) {
      const batch = writeBatch(db);
      newItems.forEach(item => {
        batch.set(doc(db!, 'keys', item.id), stripUndefined(item), { merge: true });
        const slotDoc: KeySlotItem = {
          id: item.id,
          gameId: item.gameId,
          packageId: item.packageId,
          duration: item.duration,
          status: 'AVAILABLE',
          createdAt: item.createdAt
        };
        batch.set(doc(db!, 'keySlots', item.id), slotDoc, { merge: true });
      });
      batch.commit().catch(err => {
        console.warn('[Firestore Batch Add Keys Warn]:', err);
      });
    }

    return { added: newCodes.length, skippedDuplicates };
  };

  const deleteKey = (keyId: string) => {
    const target = keyStockRef.current.find(k => k.id === keyId);
    const nextKeys = keyStockRef.current.filter(k => k.id !== keyId);
    keyStockRef.current = nextKeys;
    setKeyStock(nextKeys);
    if (target) syncProductKeyCounts(nextKeys, target.gameId, false);

    logAction('Key Removed', `Deleted key stock item ${keyId}`);
    showToast('info', 'Key Deleted', 'Key item removed from stock & availability pool.');

    if (isFirebaseConfigured && db) {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'keys', keyId));
      batch.delete(doc(db, 'keySlots', keyId));
      batch.commit().catch(err => {
        console.warn('[Firestore Delete Key Warn]:', err);
      });
    }
  };

  const syncDurationKeyBox = async (
    gameId: string,
    packageId: string,
    duration: string,
    rawEditorText: string
  ): Promise<{ added: number; removed: number; skippedDuplicates: number }> => {
    const scopedAvailable = getAvailableKeysForDuration(
      keyStockRef.current,
      gameId,
      packageId,
      duration
    );

    const diff = computeDurationKeyBoxDiff(
      keyStockRef.current,
      scopedAvailable,
      rawEditorText
    );

    if (diff.toAddCodes.length === 0 && diff.toRemoveItems.length === 0) {
      if (diff.skippedDeliveredDuplicates.length > 0) {
        showToast(
          'warning',
          'Sold Keys Ignored',
          `${diff.skippedDeliveredDuplicates.length} already-delivered key(s) were ignored so no key can be sold twice.`
        );
      } else {
        showToast('info', 'No Changes', `Key stock for ${duration} is already up to date.`);
      }
      return {
        added: 0,
        removed: 0,
        skippedDuplicates: diff.skippedDeliveredDuplicates.length
      };
    }

    const now = new Date().toISOString();
    const removeIds = new Set(diff.toRemoveItems.map((item) => item.id));
    const newItems: KeyStockItem[] = diff.toAddCodes.map((code, idx) => ({
      id: `k-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
      gameId,
      packageId,
      duration,
      keyCode: code,
      status: 'AVAILABLE',
      hwidStatus: 'UNBOUND',
      hwidLocked: false,
      createdAt: now
    }));

    const nextKeys = [
      ...newItems,
      ...keyStockRef.current.filter((item) => !removeIds.has(item.id))
    ];
    keyStockRef.current = nextKeys;
    setKeyStock(nextKeys);
    syncProductKeyCounts(nextKeys, gameId, false);

    if (isFirebaseConfigured && db) {
      try {
        const batch = writeBatch(db);
        newItems.forEach((item) => {
          batch.set(doc(db!, 'keys', item.id), stripUndefined(item), { merge: true });
          const slotDoc: KeySlotItem = {
            id: item.id,
            gameId: item.gameId,
            packageId: item.packageId,
            duration: item.duration,
            status: 'AVAILABLE',
            createdAt: item.createdAt
          };
          batch.set(doc(db!, 'keySlots', item.id), slotDoc, { merge: true });
        });
        diff.toRemoveItems.forEach((rem) => {
          batch.delete(doc(db!, 'keys', rem.id));
          batch.delete(doc(db!, 'keySlots', rem.id));
        });
        await batch.commit();
      } catch (err) {
        console.warn('[Firestore Duration Box Sync Warn]:', err);
      }
    }

    logAction(
      'Duration Key Box Synced',
      `${gameId} (${duration}): +${newItems.length} added, -${diff.toRemoveItems.length} removed`
    );
    showToast(
      'success',
      `${duration} Key Box Updated`,
      `+${newItems.length} added, -${diff.toRemoveItems.length} removed (${diff.cleanEditorLines.length} live unused key(s)).`
    );

    return {
      added: newItems.length,
      removed: diff.toRemoveItems.length,
      skippedDuplicates: diff.skippedDeliveredDuplicates.length
    };
  };

  const updateUnusedKeyCode = async (keyId: string, newCode: string): Promise<boolean> => {
    const clean = newCode.trim();
    if (!clean) return false;

    const target = keyStockRef.current.find((k) => k.id === keyId);
    if (!target || target.status !== 'AVAILABLE') {
      showToast('error', 'Cannot Edit Key', 'Only unused AVAILABLE keys can be edited.');
      return false;
    }

    const dup = keyStockRef.current.some(
      (k) => k.id !== keyId && k.keyCode.trim() === clean
    );
    if (dup) {
      showToast('warning', 'Duplicate Key', 'Another key with this exact code already exists.');
      return false;
    }

    const nextKeys = keyStockRef.current.map((k) =>
      k.id === keyId ? { ...k, keyCode: clean } : k
    );
    keyStockRef.current = nextKeys;
    setKeyStock(nextKeys);

    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'keys', keyId), { keyCode: clean }, { merge: true }).catch((err) => {
        console.warn('[Firestore Edit Key Warn]:', err);
      });
    }

    logAction('Unused Key Edited', `Updated key ${keyId}`);
    showToast('success', 'Key Updated', 'Secret key code updated cleanly.');
    return true;
  };

  const getAvailableKeysCount = (gameId: string, packageId: string, duration?: string) => {
    return countAvailableKeysForPackage(keyStockRef.current, gameId, packageId, duration);
  };

  // HWID Lock / Reset / Block Management
  const updateKeyHwidAction = async (
    keyId: string,
    action: 'BIND' | 'RESET' | 'BLOCK',
    customHwid?: string,
    expiresAt?: string
  ): Promise<boolean> => {
    const target = keyStock.find(k => k.id === keyId);
    if (!target) return false;

    const nowIso = new Date().toISOString();
    const resolvedExpiresAt =
      expiresAt ||
      target.expiresAt ||
      (action === 'BIND' ? computeExpiresAtFromDuration(target.duration) : undefined);

    const patch: Partial<KeyStockItem> =
      action === 'RESET'
        ? {
            hwid: '',
            hwidLocked: false,
            hwidStatus: 'UNBOUND',
            boundAt: undefined
          }
        : action === 'BLOCK'
        ? {
            hwidLocked: true,
            hwidStatus: 'BLOCKED'
          }
        : {
            hwid: (customHwid || target.hwid || `HWID-ADMIN-${Date.now().toString(16).toUpperCase().slice(-6)}`).trim().toUpperCase(),
            hwidLocked: true,
            hwidStatus: 'BOUND',
            boundAt: nowIso,
            activatedAt: target.activatedAt || nowIso,
            expiresAt: resolvedExpiresAt
          };

    setKeyStock(prev => prev.map(k => (k.id === keyId ? { ...k, ...patch } : k)));

    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'keys', keyId), {
        hwid: patch.hwid ?? null,
        hwidLocked: patch.hwidLocked ?? false,
        hwidStatus: patch.hwidStatus,
        boundAt: patch.boundAt ?? null,
        activatedAt: patch.activatedAt ?? target.activatedAt ?? null,
        expiresAt: patch.expiresAt ?? target.expiresAt ?? null
      }, { merge: true }).catch(err => console.warn('[HWID Update Keys Warn]:', err));

      // Also propagate to customer's personal /users/{uid}/keys subcollection if customerUid or matching order exists
      const targetOrder = orders.find(o => o.orderId === target.orderId || o.digitalCode === target.keyCode);
      const customerUid = target.customerUid || targetOrder?.userId;
      if (customerUid && customerUid !== 'guest') {
        try {
          const userKeysSnap = await getDocs(collection(db, 'users', customerUid, 'keys'));
          userKeysSnap.forEach(d => {
            const kd = d.data() as any;
            if (kd.code === target.keyCode || (target.orderId && kd.orderRef === target.orderId)) {
              setDoc(doc(db, 'users', customerUid, 'keys', d.id), {
                hwid: patch.hwid ?? null,
                hwidLocked: patch.hwidLocked ?? false,
                hwidStatus: patch.hwidStatus,
                boundAt: patch.boundAt ?? null,
                activatedAt: patch.activatedAt ?? kd.activatedAt ?? null,
                expiresAt: patch.expiresAt ?? kd.expiresAt ?? null
              }, { merge: true }).catch(() => {});
            }
          });
        } catch (err) {
          console.warn('[HWID Propagate to User Keys Warn]:', err);
        }
      }
    }

    const actionLabel = action === 'RESET' ? 'HWID Reset' : action === 'BLOCK' ? 'Key HWID Blocked' : 'HWID Bound';
    logAction(actionLabel, `${actionLabel} on key ${target.keyCode}`);
    toast.success(actionLabel, { description: `${target.keyCode} updated (${patch.hwidStatus}).` });
    return true;
  };

  // Atomic Admin Order Approval & Key Dispatch via Firestore runTransaction (supports multi-quantity & prevents duplicate delivery)
  const approveOrder = async (orderId: string, notes?: string): Promise<{ success: boolean; deliveredKey?: string }> => {
    const targetOrder = orders.find(o => o.orderId === orderId || o.id === orderId);
    if (!targetOrder) {
      toast.error(`Order ${orderId} not found`);
      return { success: false };
    }

    if (
      (targetOrder.orderStatus === 'Completed' || targetOrder.orderStatus === 'Approved' || targetOrder.orderStatus === 'Delivered') &&
      targetOrder.digitalCode
    ) {
      toast.info(`Order ${targetOrder.orderId} Already Delivered`, {
        description: 'Duplicate key delivery prevented automatically.'
      });
      return { success: true, deliveredKey: targetOrder.digitalCode };
    }

    const qty = Math.max(1, Math.floor(targetOrder.quantity || 1));
    const matchingProduct = productsRef.current.find(p => p.id === targetOrder.gameId || p.name === targetOrder.gameName);
    const matchingPkg = matchingProduct?.packages?.find(pk => pk.id === targetOrder.packageId || pk.name === targetOrder.packageName);
    const downloadUrl = matchingPkg?.downloadUrl || matchingProduct?.downloadUrl;
    const setupGuide = matchingPkg?.setupGuide || matchingProduct?.setupGuide;
    const computedExpiry = computeExpiresAtFromDuration(targetOrder.duration || targetOrder.packageName);
    const needsLicenseKey =
      matchingProduct?.productType === 'game_key' ||
      matchingProduct?.productType === 'voucher' ||
      Boolean(targetOrder.duration);

    const verifiedAt = new Date().toISOString();
    const approver = adminUser?.email || auth?.currentUser?.email || 'admin';
    let deliveredCodes: string[] = [];

    if (isFirebaseConfigured && db) {
      // Refresh latest /keys snapshot from server to avoid stale stock cache
      try {
        const freshKeysSnap = await fetchCollectionFresh(collection(db, 'keys'));
        const freshKeys: KeyStockItem[] = [];
        freshKeysSnap.forEach(d => freshKeys.push({ ...(d.data() as KeyStockItem), id: d.id }));
        keyStockRef.current = freshKeys;
        setKeyStock(freshKeys);
      } catch {
        // Use current keyStockRef if offline
      }

      if (needsLicenseKey && !targetOrder.digitalCode) {
        const poolPick = selectDistinctAvailableKeys(
          keyStockRef.current,
          targetOrder.gameId,
          targetOrder.packageId,
          qty,
          targetOrder.duration || targetOrder.packageName
        );
        if (!poolPick.ok) {
          toast.error('Stock Out — Insufficient Pre-Stocked Keys', {
            description: poolPick.error || `Add ${qty} unused key(s) for ${targetOrder.gameName} (${targetOrder.duration || targetOrder.packageName}) first.`
          });
          return { success: false };
        }

        try {
          const txResult = await runTransaction(db, async (tx) => {
            const ordRef = doc(db!, 'orders', targetOrder.id);
            const ordSnap = await tx.get(ordRef);
            if (ordSnap.exists()) {
              const ordServer = ordSnap.data() as Order;
              if (
                (ordServer.orderStatus === 'Completed' || ordServer.orderStatus === 'Approved' || ordServer.orderStatus === 'Delivered') &&
                ordServer.digitalCode
              ) {
                throw new Error(`ALREADY_DELIVERED:${ordServer.digitalCode}`);
              }
            }

            // Lock candidate keys inside transaction verifying EVERY key is still AVAILABLE
            const verifiedKeys: KeyStockItem[] = [];
            for (const candidate of poolPick.keys) {
              const kRef = doc(db!, 'keys', candidate.id);
              const kSnap = await tx.get(kRef);
              if (!kSnap.exists() || (kSnap.data() as KeyStockItem).status !== 'AVAILABLE') {
                throw new Error('KEY_RACE_CONFLICT');
              }
              verifiedKeys.push({ ...(kSnap.data() as KeyStockItem), id: kSnap.id });
            }

            const codes = verifiedKeys.map(k => k.keyCode);
            const joinedCode = codes.join('\n');

            verifiedKeys.forEach(vk => {
              tx.set(
                doc(db!, 'keys', vk.id),
                stripUndefined({
                  status: 'DELIVERED',
                  orderId: targetOrder.orderId,
                  orderDocId: targetOrder.id,
                  customerEmail: targetOrder.customerEmail || null,
                  customerUid: targetOrder.userId || undefined,
                  hwidStatus: vk.hwidStatus || 'UNBOUND',
                  hwidLocked: !!vk.hwidLocked,
                  expiresAt: computedExpiry || vk.expiresAt,
                  deliveredAt: verifiedAt
                }),
                { merge: true }
              );
              tx.set(
                doc(db!, 'keySlots', vk.id),
                stripUndefined({
                  id: vk.id,
                  gameId: vk.gameId,
                  packageId: vk.packageId,
                  duration: vk.duration,
                  status: 'DELIVERED',
                  claimedByUid: targetOrder.userId || undefined,
                  orderId: targetOrder.orderId,
                  orderDocId: targetOrder.id,
                  deliveredAt: verifiedAt,
                  createdAt: vk.createdAt || verifiedAt
                }),
                { merge: true }
              );
            });

            const ordPatch = stripUndefined({
              orderStatus: 'Completed',
              paymentStatus: 'PAID',
              deliveryStatus: 'DELIVERED',
              digitalCode: joinedCode,
              digitalCodes: codes,
              notes: notes || targetOrder.notes || 'Approved by Admin & Key Delivered',
              approvedAt: verifiedAt,
              approvedBy: approver,
              updatedAt: verifiedAt
            });

            tx.set(ordRef, ordPatch, { merge: true });
            if (targetOrder.userId && targetOrder.userId !== 'guest') {
              tx.set(doc(db!, 'users', targetOrder.userId, 'orders', targetOrder.id), ordPatch, { merge: true });
              codes.forEach((singleCode, idx) => {
                const ukId = `key-${targetOrder.id}-${idx}`;
                tx.set(
                  doc(db!, 'users', targetOrder.userId!, 'keys', ukId),
                  stripUndefined({
                    id: ukId,
                    userId: targetOrder.userId,
                    gameId: targetOrder.gameId,
                    packageId: targetOrder.packageId,
                    orderRef: targetOrder.orderId,
                    gameName: targetOrder.gameName,
                    packageName: targetOrder.packageName,
                    duration: targetOrder.duration,
                    price: qty > 1 ? Math.round(targetOrder.totalPrice / qty) : targetOrder.totalPrice,
                    date: new Date().toLocaleString('en-GB'),
                    code: singleCode,
                    status: 'COMPLETED',
                    hwidStatus: 'UNBOUND',
                    hwidLocked: false,
                    expiresAt: computedExpiry,
                    downloadUrl,
                    setupGuide,
                    telegramGroupUrl: siteSettings.telegramChannelUrl || 'https://t.me/official_2xe'
                  }),
                  { merge: true }
                );
              });
            }

            return { verifiedIds: verifiedKeys.map(k => k.id), codes };
          });

          deliveredCodes = txResult.codes;
          const verifiedIdSet = new Set(txResult.verifiedIds);
          const nextKeys = keyStockRef.current.map(k =>
            verifiedIdSet.has(k.id)
              ? {
                  ...k,
                  status: 'DELIVERED' as const,
                  orderId: targetOrder.orderId,
                  customerEmail: targetOrder.customerEmail,
                  customerUid: targetOrder.userId,
                  deliveredAt: verifiedAt,
                  expiresAt: computedExpiry
                }
              : k
          );
          keyStockRef.current = nextKeys;
          setKeyStock(nextKeys);
          syncProductKeyCounts(nextKeys, targetOrder.gameId, true);
        } catch (err: any) {
          if (err?.message?.startsWith('ALREADY_DELIVERED:')) {
            const existingCode = err.message.slice('ALREADY_DELIVERED:'.length);
            toast.info('Already Delivered', { description: `Order ${targetOrder.orderId} already has assigned key(s).` });
            return { success: true, deliveredKey: existingCode };
          }
          if (err?.message === 'KEY_RACE_CONFLICT') {
            toast.error('Key Conflict Detected', {
              description: 'A key was just claimed concurrently. Please click Accept again to pick the next available key.'
            });
            return { success: false };
          }
          toast.error('Approval Transaction Failed', { description: err?.message || 'Could not approve order atomically.' });
          return { success: false };
        }
      } else {
        // Non-key order OR order already had digitalCode attached
        await updateOrderStatus(targetOrder.orderId, 'Completed' as any, 'PAID', targetOrder.digitalCode, notes);
        if (targetOrder.digitalCode) deliveredCodes = [targetOrder.digitalCode];
      }
    } else {
      // Offline / local fallback
      if (needsLicenseKey && !targetOrder.digitalCode) {
        const poolPick = selectDistinctAvailableKeys(
          keyStockRef.current,
          targetOrder.gameId,
          targetOrder.packageId,
          qty,
          targetOrder.duration || targetOrder.packageName
        );
        if (!poolPick.ok) {
          toast.error('Stock Out', { description: poolPick.error });
          return { success: false };
        }
        deliveredCodes = poolPick.keys.map(k => k.keyCode);
        const pickedSet = new Set(poolPick.keys.map(k => k.id));
        const nextKeys = keyStockRef.current.map(k =>
          pickedSet.has(k.id)
            ? { ...k, status: 'DELIVERED' as const, orderId: targetOrder.orderId, customerUid: targetOrder.userId, deliveredAt: verifiedAt }
            : k
        );
        keyStockRef.current = nextKeys;
        setKeyStock(nextKeys);
        syncProductKeyCounts(nextKeys, targetOrder.gameId, true);
      }
      await updateOrderStatus(
        targetOrder.orderId,
        'Completed' as any,
        'PAID',
        deliveredCodes.length > 0 ? deliveredCodes.join('\n') : targetOrder.digitalCode,
        notes
      );
    }

    const finalCodeStr = deliveredCodes.join('\n');
    logAction(
      'Order Approved',
      `Approved Order ${targetOrder.orderId} (৳${targetOrder.totalPrice}).${finalCodeStr ? ` Keys: ${finalCodeStr}` : ''}`
    );
    toast.success(`Order ${targetOrder.orderId} Approved & Delivered!`, {
      description: finalCodeStr ? `Assigned Key(s): ${finalCodeStr}` : 'Order marked completed.'
    });

    await sendTelegramNotification(
      'Order Approved & Delivered',
      `Order ${targetOrder.orderId} approved by Admin. Amount: ৳${targetOrder.totalPrice}.${finalCodeStr ? ` Key: ${finalCodeStr}.` : ''} Customer: ${targetOrder.customerEmail || targetOrder.customerName}.`
    );

    return { success: true, deliveredKey: finalCodeStr || undefined };
  };

  // Customer Ban/Unban Handler
  const toggleBanCustomer = async (userId: string, isBanned: boolean, reason?: string): Promise<boolean> => {
    try {
      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'users', userId), {
          isBanned,
          banReason: isBanned ? (reason || 'Violation of terms of service') : null,
          bannedAt: isBanned ? new Date().toISOString() : null
        }, { merge: true });
      }

      const regUsers = safeGetStorage<any[]>('2xe_registered_users', []);
      if (regUsers.length > 0) {
        const updated = regUsers.map((u: any) => {
          if (u.uid === userId || u.id === userId || u.email === userId) {
            return { ...u, isBanned, banReason: reason };
          }
          return u;
        });
        safeSetStorage('2xe_registered_users', updated, { stripBase64: true });
      }

      logAction(isBanned ? 'Customer Banned' : 'Customer Unbanned', `User ${userId} was ${isBanned ? 'banned' : 'unbanned'}`);
      toast.success(isBanned ? 'Customer Account Suspended' : 'Customer Account Restored', {
        description: isBanned ? `User has been restricted from placing orders.` : `User account is fully active.`
      });
      return true;
    } catch (err: any) {
      toast.error('Failed to update ban status', { description: err.message });
      return false;
    }
  };

  const rejectOrder = async (orderId: string, reason: string) => {
    await updateOrderStatus(orderId, 'Rejected' as any, 'REJECTED' as any, undefined, reason);

    logAction('Order Rejected', `Rejected Order ${orderId}. Reason: ${reason}`);
    toast.error(`Order ${orderId} Rejected`, { description: reason });
  };

  // Atomic Wallet Deposit Approval & Bonus Credit via Firestore Transaction (Zero Double-Credit)
  const approveDeposit = async (depositId: string): Promise<boolean> => {
    let dep = deposits.find(d => d.id === depositId || d.depositRef === depositId);

    if (!dep && isFirebaseConfigured && db) {
      const snap = await fetchDocFresh(doc(db, 'deposits', depositId)).catch(() => null);
      if (snap?.exists()) {
        dep = { id: snap.id, ...(snap.data() as any) };
      }
    }

    if (!dep) {
      toast.error('Deposit request not found');
      return false;
    }

    if (isDepositAlreadyCredited(dep)) {
      toast.info('Already Approved', {
        description: `Deposit ${dep.depositRef} was already approved & credited to customer wallet.`
      });
      return false;
    }

    const bonusCfg = siteSettingsRef.current.depositBonus;
    const { bonusAmount, totalCredit } = calculateDepositCredit(dep.amount, bonusCfg);
    const verifiedAt = new Date().toISOString();
    const verifier = adminUser?.email || auth?.currentUser?.email || 'admin';

    if (isFirebaseConfigured && db) {
      try {
        const txResult = await runTransaction(db, async (tx) => {
          const depRef = doc(db, 'deposits', dep!.id);
          const depSnap = await tx.get(depRef);
          const serverDep = depSnap.exists() ? (depSnap.data() as Partial<Deposit>) : dep!;

          if (isDepositAlreadyCredited(serverDep)) {
            throw new Error('ALREADY_CREDITED');
          }

          const targetUid = serverDep.userId || dep!.userId;
          if (!targetUid || targetUid === 'guest') {
            throw new Error('MISSING_USER_ID');
          }

          const userRef = doc(db, 'users', targetUid);
          const userSnap = await tx.get(userRef);
          const currentBal = userSnap.exists() ? resolveWalletBalance(userSnap.data()) : 0;
          const nextBal = currentBal + totalCredit;

          tx.set(
            userRef,
            {
              balance: nextBal,
              walletBalance: nextBal,
              updatedAt: verifiedAt
            },
            { merge: true }
          );

          tx.set(
            depRef,
            stripUndefined({
              status: 'COMPLETED',
              approved: true,
              credited: true,
              bonusAmount,
              creditedAmount: totalCredit,
              verifiedAt,
              updatedAt: verifiedAt,
              verifiedBy: verifier
            }),
            { merge: true }
          );

          return { targetUid, nextBal };
        });

        // Mirror COMPLETED status to customer's personal /users/{uid}/deposits subcollection
        await setDoc(
          doc(db, 'users', txResult.targetUid, 'deposits', dep.id),
          stripUndefined({
            status: 'COMPLETED',
            approved: true,
            credited: true,
            bonusAmount,
            creditedAmount: totalCredit,
            verifiedAt,
            updatedAt: verifiedAt,
            verifiedBy: verifier
          }),
          { merge: true }
        ).catch(() => {});

        // Refresh local order/deposit state if listener hasn't pulsed yet
        await updateDepositStatus(dep.id, 'COMPLETED', undefined, bonusAmount);

        const bonusText = bonusAmount > 0 ? ` (+৳${bonusAmount} bonus)` : '';
        logAction(
          'Deposit Approved',
          `Approved deposit ${dep.depositRef} for ৳${dep.amount}${bonusText}. New balance: ৳${txResult.nextBal}`
        );
        toast.success('Deposit Approved & Wallet Credited!', {
          description: `৳${totalCredit}${bonusText} added to customer wallet. Updated balance: ৳${txResult.nextBal}.`
        });

        sendTelegramNotification(
          'Wallet Deposit Approved',
          `Deposit ${dep.depositRef} for ৳${dep.amount}${bonusText} (${(dep.paymentMethod || dep.method || 'bkash').toUpperCase()}) APPROVED. Customer balance: ৳${txResult.nextBal}.`
        ).catch(console.warn);

        return true;
      } catch (err: any) {
        if (err?.message === 'ALREADY_CREDITED') {
          toast.info('Already Credited', { description: `Deposit ${dep.depositRef} was already approved previously.` });
          return false;
        }
        if (err?.message === 'MISSING_USER_ID') {
          toast.error('Invalid Customer UID', { description: 'Cannot credit wallet because deposit lacks a valid userId.' });
          return false;
        }
        notifyFirestoreWriteError('Approve Deposit', err);
        return false;
      }
    }

    await updateDepositStatus(dep.id, 'COMPLETED', undefined, bonusAmount);
    return true;
  };

  const rejectDeposit = async (depositId: string, reason: string): Promise<boolean> => {
    const dep = deposits.find(d => d.id === depositId || d.depositRef === depositId);
    const targetId = dep?.id || depositId;

    const ok = await updateDepositStatus(targetId, 'REJECTED', reason);
    if (!ok) return false;

    logAction('Deposit Rejected', `Rejected deposit ${dep?.depositRef || depositId}. Reason: ${reason}`);
    toast.error('Deposit Rejected', {
      description: `Request marked rejected. Reason: ${reason}`
    });

    sendTelegramNotification(
      'Deposit Rejected',
      `Deposit ${dep?.depositRef || depositId} was rejected by Admin. Reason: ${reason}`
    ).catch(console.warn);
    return true;
  };

  const adjustCustomerBalance = async (userIdOrEmail: string, amount: number, reason: string): Promise<boolean> => {
    if (!isFirebaseConfigured || !db || !userIdOrEmail) return false;
    try {
      let targetUid = userIdOrEmail.trim();
      if (targetUid.includes('@')) {
        const snap = await fetchCollectionFresh(query(collection(db, 'users'), where('email', '==', targetUid))).catch(() => null);
        if (snap && !snap.empty) {
          targetUid = snap.docs[0].id;
        }
      }

      const nextBalance = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', targetUid);
        const snap = await tx.get(userRef);
        const prevBal = snap.exists() ? resolveWalletBalance(snap.data()) : 0;
        const newBal = Math.max(0, prevBal + amount);
        tx.set(
          userRef,
          {
            balance: newBal,
            walletBalance: newBal,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
        return newBal;
      });

      logAction('Balance Adjusted', `${amount > 0 ? 'Added' : 'Deducted'} ৳${Math.abs(amount)} to user ${targetUid}. New balance: ৳${nextBalance}. Reason: ${reason}.`);
      showToast('success', 'Balance Updated', `Customer wallet updated to ৳${nextBalance}.`);
      return true;
    } catch (err: any) {
      notifyFirestoreWriteError('Adjust Balance', err);
      return false;
    }
  };

  const updateUserResellerRole = async (
    userId: string,
    role: UserProfile['role'],
    tier: UserProfile['resellerTier'] = 'silver',
    discountPercent?: number
  ): Promise<boolean> => {
    try {
      const defaultPct = tier === 'vip' ? 25 : tier === 'gold' ? 18 : 10;
      const finalDiscount = role === 'reseller' ? (discountPercent ?? defaultPct) : 0;

      if (isFirebaseConfigured && db && userId) {
        await setDoc(
          doc(db, 'users', userId),
          stripUndefined({
            role,
            resellerTier: role === 'reseller' ? tier : null,
            resellerDiscountPercent: role === 'reseller' ? finalDiscount : 0
          }),
          { merge: true }
        );
      }

      const regUsers = safeGetStorage<any[]>('2xe_registered_users', []);
      if (regUsers.length > 0) {
        const updated = regUsers.map((u: any) =>
          u.uid === userId || u.id === userId || u.email === userId
            ? { ...u, role, resellerTier: role === 'reseller' ? tier : undefined, resellerDiscountPercent: finalDiscount }
            : u
        );
        safeSetStorage('2xe_registered_users', updated, { stripBase64: true });
      }

      logAction('Reseller Tier Updated', `User ${userId} set to role "${role}" (${tier}, ${finalDiscount}% off)`);
      toast.success(role === 'reseller' ? 'Reseller Tier Activated!' : 'Role Updated', {
        description: role === 'reseller' ? `Assigned ${tier.toUpperCase()} reseller (${finalDiscount}% discount).` : `User role changed to ${role}.`
      });
      return true;
    } catch (err: any) {
      toast.error('Failed to update reseller role', { description: err.message });
      return false;
    }
  };

  // Payment Methods (with synchronous ref computation + Firestore sync)
  const updatePaymentMethod = (id: PaymentMethodType, data: Partial<PaymentMethodConfig>) => {
    const updated = paymentMethodsRef.current.map(m => m.id === id ? { ...m, ...data } : m);
    paymentMethodsRef.current = updated;
    setPaymentMethods(updated);

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'site_settings', 'payment_methods'), { methods: updated }, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Payment Method Save', err)
      );
    }
    logAction('Payment Method Edited', `Updated configuration for ${id}`);
    showToast('success', 'Payment Method Saved', `Updated ${id} details & synced to cloud.`);
  };

  const togglePaymentMethod = (id: PaymentMethodType, enabled: boolean) => {
    const updated = paymentMethodsRef.current.map(m => m.id === id ? { ...m, enabled } : m);
    paymentMethodsRef.current = updated;
    setPaymentMethods(updated);

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'site_settings', 'payment_methods'), { methods: updated }, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Payment Method Toggle', err)
      );
    }
    logAction('Payment Method Toggled', `${id} set to ${enabled ? 'ENABLED' : 'DISABLED'}`);
  };

  // Telegram Notifications (persisted in Firestore)
  const updateTelegramSettings = (settings: SiteSettings['telegramBot']) => {
    const nextSettings = { ...siteSettingsRef.current, telegramBot: settings };
    siteSettingsRef.current = nextSettings;
    setSiteSettings(nextSettings);

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'site_settings', 'global'), { telegramBot: settings }, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Telegram Settings', err)
      );
    }
    logAction('Telegram Bot Configured', `Token and Chat ID updated (Active: ${settings.enabled})`);
    showToast('success', 'Telegram Settings Saved', 'Bot settings updated & synced to cloud.');
  };

  const sendTelegramNotification = async (title: string, message: string): Promise<boolean> => {
    const bot = siteSettings.telegramBot;
    if (!bot.enabled || !bot.botToken || !bot.chatId) {
      return false;
    }

    try {
      const text = `🚨 *${title}*\n\n${message}\n\n🕒 _Time: ${new Date().toLocaleString('en-GB')}_`;
      const url = `https://api.telegram.org/bot${bot.botToken}/sendMessage`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: bot.chatId,
          text,
          parse_mode: 'Markdown'
        })
      });
      return res.ok;
    } catch (e) {
      console.warn('[Telegram Dispatch Failed]:', e);
      return false;
    }
  };

  const testTelegramNotification = async (): Promise<{ success: boolean; message: string }> => {
    const bot = siteSettings.telegramBot;
    if (!bot.botToken || !bot.chatId) {
      return { success: false, message: 'Please provide both Bot Token and Admin Chat ID first.' };
    }

    try {
      const url = `https://api.telegram.org/bot${bot.botToken}/sendMessage`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: bot.chatId,
          text: `⚡ *2XESHOP Test Notification*\n\nYour Telegram Bot is successfully connected to Admin Panel!\nYou will now receive instant alerts for customer orders, TrxID submissions, and wallet deposits.`,
          parse_mode: 'Markdown'
        })
      });

      if (res.ok) {
        logAction('Telegram Test Passed', 'Test notification sent to chat ID');
        return { success: true, message: 'Test message delivered to Telegram successfully!' };
      } else {
        const errorData = await res.json();
        return { success: false, message: errorData.description || 'Telegram API returned an error.' };
      }
    } catch (err: any) {
      return { success: false, message: err.message || 'Network error connecting to Telegram API.' };
    }
  };

  // Site Settings, Theme Studio, Sections & Banners (uses siteSettingsRef so Firestore writes exact updated state)
  const updateSiteSettings = (data: Partial<SiteSettings>) => {
    const nextMerged = mergeSiteSettings(siteSettingsRef.current, data);
    siteSettingsRef.current = nextMerged;
    setSiteSettings(nextMerged);
    logAction('Site Settings Updated', 'Modified branding, theme, links, or storefront layout');
    toast.success('Settings Saved', { description: 'Storefront changes are now live & synced.' });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'site_settings', 'global'), stripUndefined(nextMerged), { merge: true }).catch(err =>
        notifyFirestoreWriteError('Site Settings', err)
      );
    }
  };

  const resetThemeToDefault = () => {
    updateSiteSettings({
      theme: DEFAULT_SITE_SETTINGS.theme
    });
    logAction('Theme Reset', 'Restored default Cyber Neon gaming theme');
  };

  const sendBroadcast = (title: string, message: string, type: 'info' | 'promo' | 'warning') => {
    const broadcastObj = {
      id: `bc-${Date.now()}`,
      title,
      message,
      type,
      active: true,
      updatedAt: new Date().toISOString()
    };
    updateSiteSettings({ broadcast: broadcastObj });
    logAction('Broadcast Sent', `Published global ${type} banner: ${title}`);
  };

  const clearBroadcast = () => {
    updateSiteSettings({
      broadcast: {
        id: '',
        title: '',
        message: '',
        type: 'info',
        active: false,
        updatedAt: new Date().toISOString()
      }
    });
    logAction('Broadcast Cleared', 'Hidden global announcement alert');
  };

  const addBanner = (banner: Omit<BannerItem, 'id'>) => {
    const newBanner: BannerItem = {
      ...banner,
      id: `ban-${Date.now()}`
    };
    const updatedBanners = [...(siteSettingsRef.current.banners || []), newBanner];
    const nextSettings = { ...siteSettingsRef.current, banners: updatedBanners };
    siteSettingsRef.current = nextSettings;
    setSiteSettings(nextSettings);

    logAction('Banner Added', `Uploaded banner: ${banner.title}`);
    toast.success('Banner Added', { description: 'New promotional banner is live.' });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'site_settings', 'global'), { banners: updatedBanners }, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Add Banner', err)
      );
    }
  };

  const updateBanner = (id: string, data: Partial<BannerItem>) => {
    const updatedBanners = (siteSettingsRef.current.banners || []).map(b => b.id === id ? { ...b, ...data } : b);
    const nextSettings = { ...siteSettingsRef.current, banners: updatedBanners };
    siteSettingsRef.current = nextSettings;
    setSiteSettings(nextSettings);

    logAction('Banner Updated', `Updated banner ${id}`);
    toast.success('Banner Updated', { description: 'Banner changes saved.' });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'site_settings', 'global'), { banners: updatedBanners }, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Update Banner', err)
      );
    }
  };

  const deleteBanner = (id: string) => {
    const updatedBanners = (siteSettingsRef.current.banners || []).filter(b => b.id !== id);
    const nextSettings = { ...siteSettingsRef.current, banners: updatedBanners };
    siteSettingsRef.current = nextSettings;
    setSiteSettings(nextSettings);

    logAction('Banner Deleted', `Removed banner ${id}`);
    toast.info('Banner Removed', { description: 'Banner deleted successfully.' });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'site_settings', 'global'), { banners: updatedBanners }, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Delete Banner', err)
      );
    }
  };

  const reorderBanner = (id: string, direction: 'UP' | 'DOWN') => {
    const list = [...(siteSettingsRef.current.banners || [])];
    const idx = list.findIndex(b => b.id === id);
    if (idx < 0) return;
    const swapIdx = direction === 'UP' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= list.length) return;
    [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
    const updatedBanners = list.map((b, i) => ({ ...b, order: i + 1 }));
    const nextSettings = { ...siteSettingsRef.current, banners: updatedBanners };
    siteSettingsRef.current = nextSettings;
    setSiteSettings(nextSettings);

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'site_settings', 'global'), { banners: updatedBanners }, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Reorder Banners', err)
      );
    }
  };

  const replaceBanners = (banners: BannerItem[]) => {
    const normalized = banners.map((b, i) => ({ ...b, order: i + 1 }));
    const nextSettings = { ...siteSettingsRef.current, banners: normalized };
    siteSettingsRef.current = nextSettings;
    setSiteSettings(nextSettings);
    logAction('Banners Replaced', `Updated ${normalized.length} hero thumbnail slides`);
    toast.success('Thumbnail Slides Updated', { description: `${normalized.length} graphic slides saved.` });

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'site_settings', 'global'), { banners: normalized }, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Replace Banners', err)
      );
    }
  };

  // Coupons CRUD (with Firestore sync)
  const addCoupon = (coupon: CouponItem) => {
    setCoupons(prev => [coupon, ...prev]);
    logAction('Coupon Added', `Created coupon ${coupon.code} (${coupon.discountPercent}%)`);
    showToast('success', 'Coupon Created', `Coupon code ${coupon.code} is active.`);

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'coupons', coupon.id), stripUndefined(coupon), { merge: true }).catch(err => {
        console.warn('[Firestore Add Coupon Warn]:', err);
      });
    }
  };

  const updateCoupon = (id: string, data: Partial<CouponItem>) => {
    setCoupons(prev => prev.map(c => c.id === id ? { ...c, ...data } : c));
    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'coupons', id), stripUndefined(data), { merge: true }).catch(() => {});
    }
  };

  const toggleCoupon = (id: string, active: boolean) => {
    updateCoupon(id, { active });
    logAction('Coupon Toggled', `Coupon ${id} set to ${active ? 'ACTIVE' : 'PAUSED'}`);
  };

  const deleteCoupon = (id: string) => {
    setCoupons(prev => prev.filter(c => c.id !== id));
    logAction('Coupon Deleted', `Removed coupon ${id}`);
    if (isFirebaseConfigured && db) {
      deleteDoc(doc(db, 'coupons', id)).catch(() => {});
    }
  };

  const incrementCouponUsage = (code: string) => {
    const target = coupons.find(c => c.code.toUpperCase() === code.toUpperCase());
    if (!target) return;
    const nextCount = (target.usageCount || 0) + 1;
    updateCoupon(target.id, { usageCount: nextCount });
  };

  // Reviews & Verified Proofs Management
  const submitReview = async (input: {
    author: string;
    game: string;
    rating: number;
    comment: string;
    proofImageUrl?: string;
  }): Promise<boolean> => {
    const newRev: ReviewItem = stripUndefined({
      id: `rev-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      author: input.author.trim() || 'Gamer',
      avatarLetter: (input.author.trim().charAt(0) || 'G').toUpperCase(),
      game: input.game,
      rating: Math.max(1, Math.min(5, input.rating)),
      date: 'Just now',
      comment: input.comment.trim(),
      verifiedPurchase: true,
      status: isAdminLoggedIn ? 'APPROVED' : 'PENDING',
      proofImageUrl: input.proofImageUrl,
      userId: user?.uid
    });

    setReviews(prev => [newRev, ...prev]);

    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'reviews', newRev.id), newRev, { merge: true }).catch(err => {
        console.warn('[Firestore Submit Review Warn]:', err);
      });
    }

    toast.success(
      newRev.status === 'APPROVED' ? 'Review Published!' : 'Review Submitted for Approval',
      {
        description:
          newRev.status === 'APPROVED'
            ? 'Your review is now live on the storefront.'
            : 'Thank you! Admin will approve and publish your review shortly.'
      }
    );
    return true;
  };

  const updateReviewStatus = async (reviewId: string, status: 'APPROVED' | 'REJECTED') => {
    setReviews(prev => prev.map(r => (r.id === reviewId ? { ...r, status } : r)));
    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'reviews', reviewId), { status }, { merge: true }).catch(err =>
        console.warn('[Review Status Warn]:', err)
      );
    }
    logAction(`Review ${status}`, `Marked review ${reviewId} as ${status}`);
    toast.success(`Review ${status}`, { description: status === 'APPROVED' ? 'Now visible to all customers.' : 'Hidden from storefront.' });
  };

  const deleteReview = async (reviewId: string) => {
    setReviews(prev => prev.filter(r => r.id !== reviewId));
    if (isFirebaseConfigured && db) {
      await deleteDoc(doc(db, 'reviews', reviewId)).catch(() => {});
    }
    logAction('Review Deleted', `Removed review ${reviewId}`);
    toast.info('Review Removed');
  };

  const addProof = async (proof: Omit<ProofItem, 'id' | 'createdAt'>) => {
    const newProof: ProofItem = stripUndefined({
      ...proof,
      id: `prf-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      createdAt: new Date().toISOString()
    });
    setProofs(prev => [newProof, ...prev]);
    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'proofs', newProof.id), newProof, { merge: true }).catch(err =>
        console.warn('[Firestore Add Proof Warn]:', err)
      );
    }
    logAction('Delivery Proof Added', `Published verified proof: ${newProof.title}`);
    toast.success('Verified Proof Published!', { description: 'Screenshot is now visible in the storefront gallery.' });
  };

  const deleteProof = async (proofId: string) => {
    setProofs(prev => prev.filter(p => p.id !== proofId));
    if (isFirebaseConfigured && db) {
      await deleteDoc(doc(db, 'proofs', proofId)).catch(() => {});
    }
    logAction('Proof Removed', `Deleted proof item ${proofId}`);
    toast.info('Proof Removed');
  };

  // Support Tickets (with Firestore sync)
  const replySupportTicket = (ticketId: string, reply: string) => {
    const repliedAt = new Date().toISOString();
    setSupportTickets(prev => prev.map(t => {
      if (t.id === ticketId) {
        return {
          ...t,
          status: 'RESOLVED',
          reply,
          repliedAt
        };
      }
      return t;
    }));
    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'supportTickets', ticketId), {
        status: 'RESOLVED',
        reply,
        repliedAt
      }, { merge: true }).catch(err => console.warn('[Firestore Reply Ticket Warn]:', err));
    }
    logAction('Ticket Replied', `Replied to ticket ${ticketId}`);
    showToast('success', 'Reply Sent', 'Customer support ticket marked resolved.');
  };

  const updateTicketStatus = (ticketId: string, status: SupportTicket['status']) => {
    setSupportTickets(prev => prev.map(t => t.id === ticketId ? { ...t, status } : t));
    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'supportTickets', ticketId), { status }, { merge: true }).catch(() => {});
    }
  };

  const deleteSupportTicket = (ticketId: string) => {
    setSupportTickets(prev => prev.filter(t => t.id !== ticketId));
    if (isFirebaseConfigured && db) {
      deleteDoc(doc(db, 'supportTickets', ticketId)).catch(() => {});
    }
  };

  // Cloud Sync All Settings + Products + Coupons + Payments to Firestore
  const syncAllToCloud = async (): Promise<{ success: boolean; syncedCount: number }> => {
    if (!isFirebaseConfigured || !db) {
      showToast('error', 'Firebase Not Connected', 'Firestore connection is unavailable.');
      return { success: false, syncedCount: 0 };
    }
    let count = 0;
    try {
      await setDoc(doc(db, 'site_settings', 'global'), stripUndefined(siteSettings), { merge: true });
      count++;
      await setDoc(doc(db, 'site_settings', 'payment_methods'), { methods: paymentMethods }, { merge: true });
      count++;
      for (const prod of products) {
        await setDoc(doc(db, 'products', prod.id), stripUndefined(prod), { merge: true });
        count++;
      }
      for (const cpn of coupons) {
        await setDoc(doc(db, 'coupons', cpn.id), stripUndefined(cpn), { merge: true });
        count++;
      }
      logAction('Cloud Sync Completed', `Synced ${count} documents (Settings, Payments, Catalog, Coupons) to Firestore.`);
      showToast('success', 'Cloud Sync Successful', `Synced ${count} records to Firebase Firestore!`);
      return { success: true, syncedCount: count };
    } catch (err: any) {
      showToast('error', 'Cloud Sync Warning', err?.message || 'Ensure admin is signed in via Firebase Auth.');
      return { success: false, syncedCount: count };
    }
  };

  // Backup & Restore
  const exportDatabaseBackup = (): string => {
    const backup = {
      exportedAt: new Date().toISOString(),
      version: 'FF_YT_SHOP_v3.0_ADMIN',
      products,
      keyStock,
      paymentMethods,
      siteSettings,
      coupons,
      supportTickets,
      activityLogs
    };
    logAction('Database Backup', 'Admin downloaded full JSON backup');
    return JSON.stringify(backup, null, 2);
  };

  const importDatabaseBackup = (jsonStr: string): boolean => {
    try {
      const data = JSON.parse(jsonStr);
      const nextProducts: Game[] | null = Array.isArray(data.products) ? data.products : null;
      const nextKeys: KeyStockItem[] | null = Array.isArray(data.keyStock) ? data.keyStock : null;
      const nextPayments: PaymentMethodConfig[] | null = Array.isArray(data.paymentMethods) ? data.paymentMethods : null;
      const nextSettings: SiteSettings | null = data.siteSettings
        ? mergeSiteSettings(DEFAULT_SITE_SETTINGS, data.siteSettings)
        : null;
      const nextCoupons: CouponItem[] | null = Array.isArray(data.coupons) ? data.coupons : null;
      const nextTickets: SupportTicket[] | null = Array.isArray(data.supportTickets) ? data.supportTickets : null;

      if (nextProducts) {
        productsRef.current = nextProducts;
        setProducts(nextProducts);
      }
      if (nextKeys) {
        keyStockRef.current = nextKeys;
        setKeyStock(nextKeys);
      }
      if (nextPayments) {
        const mergedPay = mergePaymentMethods(PAYMENT_METHODS, nextPayments);
        paymentMethodsRef.current = mergedPay;
        setPaymentMethods(mergedPay);
      }
      if (nextSettings) {
        siteSettingsRef.current = nextSettings;
        setSiteSettings(nextSettings);
      }
      if (nextCoupons) setCoupons(nextCoupons);
      if (nextTickets) setSupportTickets(nextTickets);

      if (isFirebaseConfigured && db && auth?.currentUser) {
        const database = db;
        (async () => {
          try {
            const writes: Promise<unknown>[] = [];
            if (nextProducts) {
              nextProducts.forEach((p) => {
                if (p && p.id) {
                  writes.push(setDoc(doc(database, 'products', p.id), stripUndefined(p), { merge: true }));
                }
              });
            }
            if (nextSettings) {
              writes.push(setDoc(doc(database, 'site_settings', 'global'), stripUndefined(nextSettings), { merge: true }));
            }
            if (nextPayments) {
              writes.push(
                setDoc(
                  doc(database, 'site_settings', 'payment_methods'),
                  stripUndefined({ methods: mergePaymentMethods(PAYMENT_METHODS, nextPayments) }),
                  { merge: true }
                )
              );
            }
            if (nextCoupons) {
              nextCoupons.forEach((c) => {
                if (c && c.id) {
                  writes.push(setDoc(doc(database, 'coupons', c.id), stripUndefined(c), { merge: true }));
                }
              });
            }
            if (nextKeys) {
              nextKeys.forEach((k) => {
                if (k && k.id) {
                  writes.push(setDoc(doc(database, 'keys', k.id), stripUndefined(k), { merge: true }));
                }
              });
            }
            await Promise.all(writes);
            showToast('success', 'Cloud Sync Complete', 'All imported products, images & settings are now live on Firebase.');
          } catch (cloudErr: any) {
            notifyFirestoreWriteError('Import Backup Sync', cloudErr);
          }
        })();
      }

      logAction('Database Restored', 'Admin restored data from JSON file');
      showToast('success', 'Data Restored', 'Database successfully restored from backup.');
      return true;
    } catch {
      showToast('error', 'Restore Failed', 'Invalid JSON backup file format.');
      return false;
    }
  };

  // Customer CRM Tags & Notes
  const updateCustomerCrm = async (userId: string, crmTags: string[], crmNotes: string): Promise<boolean> => {
    try {
      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'users', userId), { crmTags, crmNotes, updatedAt: new Date().toISOString() }, { merge: true });
      }
      logAction('Customer CRM Updated', `Updated CRM tags/notes for ${userId}`);
      toast.success('CRM Profile Saved');
      return true;
    } catch (err: any) {
      notifyFirestoreWriteError('Customer CRM', err);
      return false;
    }
  };

  // Financial & Accounting Ledger (/expenses)
  const addExpense = async (exp: Omit<ExpenseRecord, 'id' | 'createdAt' | 'createdBy'>): Promise<boolean> => {
    const newExp: ExpenseRecord = stripUndefined({
      ...exp,
      id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      createdBy: adminUser?.email || auth?.currentUser?.email || 'admin',
      createdAt: new Date().toISOString()
    });
    setExpenses(prev => [newExp, ...prev]);
    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'expenses', newExp.id), newExp, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Add Expense', err)
      );
    }
    logAction('Expense Recorded', `${newExp.title}: ৳${newExp.amount}`);
    toast.success('Expense Recorded');
    return true;
  };

  const deleteExpense = async (expenseId: string): Promise<void> => {
    setExpenses(prev => prev.filter(e => e.id !== expenseId));
    if (isFirebaseConfigured && db) {
      await deleteDoc(doc(db, 'expenses', expenseId)).catch(() => {});
    }
    logAction('Expense Deleted', `Removed expense ${expenseId}`);
    toast.info('Expense Removed');
  };

  // Dynamic Custom Pages (/customPages)
  const saveCustomPage = async (page: Omit<CustomPageItem, 'updatedAt'>): Promise<boolean> => {
    const docData: CustomPageItem = stripUndefined({
      ...page,
      slug: page.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-|-$/g, '') || page.id,
      updatedAt: new Date().toISOString()
    });
    setCustomPages(prev => {
      const exists = prev.some(p => p.id === docData.id);
      return exists ? prev.map(p => (p.id === docData.id ? docData : p)) : [docData, ...prev];
    });
    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'customPages', docData.id), docData, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Save Custom Page', err)
      );
    }
    logAction('Custom Page Saved', `Saved page /${docData.slug} (Published: ${docData.published})`);
    toast.success('Custom Page Saved & Synced');
    return true;
  };

  const deleteCustomPage = async (pageId: string): Promise<void> => {
    setCustomPages(prev => prev.filter(p => p.id !== pageId));
    if (isFirebaseConfigured && db) {
      await deleteDoc(doc(db, 'customPages', pageId)).catch(() => {});
    }
    logAction('Custom Page Deleted', `Deleted page ${pageId}`);
    toast.info('Page Deleted');
  };

  // Workflow Automation Rules (/automationRules)
  const updateAutomationRule = async (ruleId: string, patch: Partial<AutomationRule>): Promise<void> => {
    const updated = automationRulesRef.current.map(r => (r.id === ruleId ? { ...r, ...patch } : r));
    automationRulesRef.current = updated;
    setAutomationRules(updated);
    const target = updated.find(r => r.id === ruleId);
    if (target && isFirebaseConfigured && db) {
      await setDoc(doc(db, 'automationRules', ruleId), stripUndefined(target), { merge: true }).catch(err =>
        notifyFirestoreWriteError('Automation Rule', err)
      );
    }
    logAction('Automation Rule Updated', `${ruleId} -> enabled=${target?.enabled}`);
    toast.success('Automation Rule Updated');
  };

  // Staff & RBAC (/admins)
  const addStaffMember = async (staff: Omit<StaffMember, 'addedAt'>): Promise<boolean> => {
    const docData: StaffMember = stripUndefined({
      ...staff,
      email: staff.email.trim().toLowerCase(),
      addedAt: new Date().toISOString()
    });
    setStaffMembers(prev => [docData, ...prev.filter(s => s.uid !== docData.uid)]);
    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'admins', docData.uid), docData, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Add Staff', err)
      );
    }
    logAction('Staff Added', `Added ${docData.email} as ${docData.role}`);
    toast.success('Staff Role Saved');
    return true;
  };

  const updateStaffMember = async (uid: string, patch: Partial<StaffMember>): Promise<boolean> => {
    setStaffMembers(prev => prev.map(s => (s.uid === uid ? { ...s, ...patch } : s)));
    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'admins', uid), stripUndefined(patch), { merge: true }).catch(err =>
        notifyFirestoreWriteError('Update Staff', err)
      );
    }
    logAction('Staff Updated', `Updated permissions/role for ${uid}`);
    toast.success('Staff Updated');
    return true;
  };

  const removeStaffMember = async (uid: string): Promise<void> => {
    setStaffMembers(prev => prev.filter(s => s.uid !== uid));
    if (isFirebaseConfigured && db) {
      await deleteDoc(doc(db, 'admins', uid)).catch(() => {});
    }
    logAction('Staff Removed', `Revoked access for ${uid}`);
    toast.info('Staff Access Revoked');
  };

  // Live Chat Admin Inbox (/liveChats/{chatId}/messages)
  const sendAdminChatReply = async (chatId: string, text: string): Promise<boolean> => {
    const trimmed = text.trim();
    if (!trimmed) return false;
    const now = new Date().toISOString();
    const msg: LiveChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      sender: 'admin',
      senderName: adminUser?.name || '2XESHOP Support',
      text: trimmed,
      createdAt: now
    };
    if (isFirebaseConfigured && db) {
      await setDoc(
        doc(db, 'liveChats', chatId),
        { lastMessage: trimmed, unreadAdmin: 0, status: 'OPEN', updatedAt: now },
        { merge: true }
      ).catch(() => {});
      await setDoc(doc(db, 'liveChats', chatId, 'messages', msg.id), msg).catch(err =>
        notifyFirestoreWriteError('Live Chat Reply', err)
      );
    }
    logAction('Live Chat Reply', `Sent live reply to ${chatId}`);
    return true;
  };

  const updateLiveChatStatus = async (chatId: string, status: 'OPEN' | 'RESOLVED'): Promise<void> => {
    setLiveChats(prev => prev.map(c => (c.id === chatId ? { ...c, status, unreadAdmin: 0 } : c)));
    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'liveChats', chatId), { status, unreadAdmin: 0, updatedAt: new Date().toISOString() }, { merge: true }).catch(() => {});
    }
  };

  // Cloud Data Recovery Snapshots (/backups)
  const createCloudBackup = async (label: string): Promise<boolean> => {
    const payloadJson = exportDatabaseBackup();
    const snapDoc: BackupSnapshot = {
      id: `bkp-${Date.now()}`,
      label: label.trim() || `Snapshot ${new Date().toLocaleDateString('en-GB')}`,
      createdBy: adminUser?.email || auth?.currentUser?.email || 'admin',
      createdAt: new Date().toISOString(),
      counts: {
        products: productsRef.current.length,
        keys: keyStockRef.current.length,
        coupons: coupons.length,
        customPages: customPages.length
      },
      payloadJson
    };
    setCloudBackups(prev => [snapDoc, ...prev]);
    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'backups', snapDoc.id), snapDoc, { merge: true }).catch(err =>
        notifyFirestoreWriteError('Create Cloud Backup', err)
      );
    }
    logAction('Cloud Snapshot Created', `Saved snapshot "${snapDoc.label}"`);
    toast.success('Cloud Recovery Snapshot Saved');
    return true;
  };

  const restoreCloudBackup = async (backupId: string): Promise<boolean> => {
    const target = cloudBackups.find(b => b.id === backupId);
    if (!target?.payloadJson) {
      toast.error('Backup payload not found');
      return false;
    }
    return importDatabaseBackup(target.payloadJson);
  };

  const deleteCloudBackup = async (backupId: string): Promise<void> => {
    setCloudBackups(prev => prev.filter(b => b.id !== backupId));
    if (isFirebaseConfigured && db) {
      await deleteDoc(doc(db, 'backups', backupId)).catch(() => {});
    }
    toast.info('Snapshot Deleted');
  };

  const productsWithLiveSlots = useMemo(() => {
    if (!keySlots || keySlots.length === 0) return products;
    return products.map((prod) => {
      if (prod.productType !== 'game_key' && prod.productType !== 'voucher') return prod;
      const productSlots = keySlots.filter((s) => s.gameId === prod.id);
      if (productSlots.length === 0) return prod;

      let changed = false;
      const nextPackages = (prod.packages || []).map((pkg) => {
        // Packages powered by Supplier API auto-buy stay purchasable even with 0 local pre-stocked keys
        if (pkg.fulfillmentMode === 'supplier_api' && pkg.supplierApiId?.trim()) {
          return pkg;
        }
        const targetNorm = normalizeDurationStr(pkg.duration || pkg.name);
        const matchingSlots = productSlots.filter((s) => {
          if (s.packageId === pkg.id) return true;
          if (!s.packageId && targetNorm && normalizeDurationStr(s.duration) === targetNorm) return true;
          return false;
        });

        if (matchingSlots.length === 0) return pkg;
        const availableCount = matchingSlots.filter((s) => s.status === 'AVAILABLE').length;
        const nextInStock = availableCount > 0;
        if (pkg.availableKeysCount !== availableCount || pkg.inStock !== nextInStock) {
          changed = true;
          return {
            ...pkg,
            availableKeysCount: availableCount,
            inStock: nextInStock
          };
        }
        return pkg;
      });

      return changed ? { ...prod, packages: nextPackages } : prod;
    });
  }, [products, keySlots]);

  const saveSupplierApi = async (
    provider: Omit<SupplierApiProvider, 'updatedAt'> & { updatedAt?: string }
  ): Promise<boolean> => {
    const now = new Date().toISOString();
    const record: SupplierApiProvider = stripUndefined({
      ...provider,
      createdAt: provider.createdAt || now,
      updatedAt: now
    });
    setSupplierApis((prev) => {
      const idx = prev.findIndex((p) => p.id === record.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = record;
        return next;
      }
      return [...prev, record];
    });
    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'supplierApis', record.id), stripUndefined(record), { merge: true });
      } catch (err) {
        notifyFirestoreWriteError('Save Supplier API', err);
        return false;
      }
    }
    logAction('Supplier API Saved', `Updated supplier API provider "${record.name}" (${record.enabled ? 'ACTIVE' : 'PAUSED'})`);
    toast.success('Supplier API Saved', { description: `${record.name} saved securely to admin config.` });
    return true;
  };

  const deleteSupplierApi = async (providerId: string): Promise<void> => {
    setSupplierApis((prev) => prev.filter((p) => p.id !== providerId));
    if (isFirebaseConfigured && db) {
      await deleteDoc(doc(db, 'supplierApis', providerId)).catch((err) =>
        notifyFirestoreWriteError('Delete Supplier API', err)
      );
    }
    logAction('Supplier API Deleted', `Removed supplier API provider ${providerId}`);
    toast.info('Supplier API Removed');
  };

  const fulfillOrderViaSupplierApi = async (
    orderId: string
  ): Promise<{ success: boolean; keys?: string[]; error?: string }> => {
    const targetOrder = orders.find((o) => o.orderId === orderId || o.id === orderId);
    if (!targetOrder) {
      toast.error(`Order ${orderId} not found`);
      return { success: false, error: 'Order not found' };
    }
    const matchingProduct = productsRef.current.find((p) => p.id === targetOrder.gameId || p.name === targetOrder.gameName);
    const matchingPkg = matchingProduct?.packages?.find((pk) => pk.id === targetOrder.packageId || pk.name === targetOrder.packageName);
    const supplierApiId = targetOrder.supplierApiId || matchingPkg?.supplierApiId || '';
    if (!supplierApiId) {
      toast.error('No Supplier API Linked', {
        description: 'Link this duration package to a Supplier API inside Products & Packages first.'
      });
      return { success: false, error: 'No supplier API linked to package' };
    }
    const providerObj = supplierApis.find((p) => p.id === supplierApiId);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) {
        toast.error('Admin sign-in required for API fulfillment.');
        return { success: false, error: 'Authentication required' };
      }

      const res = await fetch('/api/supplier/buy-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          orderDocId: targetOrder.id,
          orderId: targetOrder.orderId,
          gameId: targetOrder.gameId,
          gameName: targetOrder.gameName,
          packageId: targetOrder.packageId,
          packageName: targetOrder.packageName,
          duration: targetOrder.duration,
          quantity: targetOrder.quantity || 1,
          supplierApiId,
          supplierProductCode: targetOrder.supplierProductCode || matchingPkg?.supplierProductCode,
          supplierDurationCode: targetOrder.supplierDurationCode || matchingPkg?.supplierDurationCode,
          providerOverride: providerObj
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !Array.isArray(data.keys) || data.keys.length === 0) {
        const msg = data?.error || 'Supplier API did not return any license key.';
        toast.error('Supplier API Auto-Buy Failed', { description: msg });
        return { success: false, error: msg };
      }

      const keys: string[] = data.keys;
      const joinedCodes = keys.join('\n');
      const nowIso = new Date().toISOString();
      const computedExpiry = computeExpiresAtFromDuration(targetOrder.duration || targetOrder.packageName);

      if (isFirebaseConfigured && db && !data.usedServerWrite) {
        const orderPatch = stripUndefined({
          digitalCode: joinedCodes,
          digitalCodes: keys,
          paymentStatus: 'PAID',
          deliveryStatus: 'DELIVERED',
          orderStatus: 'Completed',
          supplierStatus: 'SUCCESS',
          supplierError: '',
          approvedAt: nowIso,
          approvedBy: adminUser?.email || 'ADMIN_SUPPLIER_API',
          updatedAt: nowIso,
          notes: `Fulfilled via Supplier API (${providerObj?.name || supplierApiId}).`
        });
        await Promise.all([
          setDoc(doc(db, 'orders', targetOrder.id), orderPatch, { merge: true }).catch(() => {}),
          targetOrder.userId
            ? setDoc(doc(db, 'users', targetOrder.userId, 'orders', targetOrder.id), orderPatch, { merge: true }).catch(() => {})
            : Promise.resolve(),
          ...(targetOrder.userId
            ? keys.map((code, idx) =>
                setDoc(
                  doc(db!, 'users', targetOrder.userId!, 'keys', `key-${targetOrder.id}-${idx}`),
                  stripUndefined({
                    id: `key-${targetOrder.id}-${idx}`,
                    userId: targetOrder.userId,
                    gameId: targetOrder.gameId,
                    packageId: targetOrder.packageId,
                    orderRef: targetOrder.orderId,
                    gameName: targetOrder.gameName,
                    packageName: targetOrder.packageName,
                    duration: targetOrder.duration || targetOrder.packageName,
                    price: targetOrder.quantity > 1 ? Math.round(targetOrder.totalPrice / targetOrder.quantity) : targetOrder.totalPrice,
                    date: new Date().toLocaleString('en-GB'),
                    code,
                    status: 'COMPLETED',
                    hwidStatus: 'UNBOUND',
                    hwidLocked: false,
                    expiresAt: computedExpiry,
                    downloadUrl: matchingPkg?.downloadUrl || matchingProduct?.downloadUrl,
                    setupGuide: matchingPkg?.setupGuide || matchingProduct?.setupGuide,
                    telegramGroupUrl: 'https://t.me/official_2xe'
                  }),
                  { merge: true }
                ).catch(() => {})
              )
            : [])
        ]);
      }

      logAction('Supplier API Fulfilled', `Auto-bought ${keys.length} key(s) for ${targetOrder.orderId} via ${providerObj?.name || supplierApiId}`);
      toast.success('Key Bought & Delivered via API!', {
        description: `${keys.length} fresh key(s) delivered to ${targetOrder.orderId}.`
      });
      return { success: true, keys };
    } catch (err: any) {
      const msg = err?.message || 'Network error calling Supplier API route.';
      toast.error('Supplier API Error', { description: msg });
      return { success: false, error: msg };
    }
  };

  return (
    <AdminContext.Provider
      value={{
        isAdminLoggedIn,
        isCloudAdminActive,
        adminUser,
        pendingAdminOtp,
        loginAdmin,
        sendAdminOtp,
        sendDirectAdminOtp,
        verifyAdminOtp,
        continueWithoutTelegramOtp,
        cancelAdminOtp,
        loginAdminWithGoogle,
        logoutAdmin,
        products: productsWithLiveSlots,
        addProduct,
        updateProduct,
        deleteProduct,
        addCustomDuration,
        updateDuration,
        deleteDuration,
        togglePackageStock,
        setProductStockAll,
        keyStock,
        keySlots,
        addKeys,
        syncDurationKeyBox,
        updateUnusedKeyCode,
        deleteKey,
        syncKeySlotsToCloud,
        getAvailableKeysCount,
        updateKeyHwidAction,
        approveOrder,
        rejectOrder,
        approveDeposit,
        rejectDeposit,
        adjustCustomerBalance,
        toggleBanCustomer,
        updateUserResellerRole,
        paymentMethods,
        updatePaymentMethod,
        togglePaymentMethod,
        telegramSettings: siteSettings.telegramBot,
        updateTelegramSettings,
        sendTelegramNotification,
        testTelegramNotification,
        siteSettings,
        updateSiteSettings,
        resetThemeToDefault,
        addBanner,
        updateBanner,
        deleteBanner,
        reorderBanner,
        replaceBanners,
        sendBroadcast,
        clearBroadcast,
        coupons,
        addCoupon,
        updateCoupon,
        toggleCoupon,
        deleteCoupon,
        incrementCouponUsage,
        reviews,
        submitReview,
        updateReviewStatus,
        deleteReview,
        proofs,
        addProof,
        deleteProof,
        supportTickets,
        replySupportTicket,
        updateTicketStatus,
        deleteSupportTicket,
        activityLogs,
        logAction,
        syncAllToCloud,
        refreshFromServer,
        exportDatabaseBackup,
        importDatabaseBackup,
        updateCustomerCrm,
        expenses,
        addExpense,
        deleteExpense,
        customPages,
        saveCustomPage,
        deleteCustomPage,
        automationRules,
        updateAutomationRule,
        staffMembers,
        addStaffMember,
        updateStaffMember,
        removeStaffMember,
        liveChats,
        sendAdminChatReply,
        updateLiveChatStatus,
        cloudBackups,
        createCloudBackup,
        restoreCloudBackup,
        deleteCloudBackup,
        supplierApis,
        supplierLogs,
        saveSupplierApi,
        deleteSupplierApi,
        fulfillOrderViaSupplierApi
      }}
    >
      {children}
    </AdminContext.Provider>
  );
};

export const useAdmin = () => {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
};
