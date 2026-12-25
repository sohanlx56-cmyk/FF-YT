import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  Order,
  Deposit,
  DigitalCodeItem,
  PaymentMethodType,
  OrderStatus,
  PaymentStatus,
  SupportTicket,
  LiveFeedItem,
  LiveChatMessage,
  Game
} from '../types';
import { DEFAULT_LIVE_FEED } from '../config/storeCatalog';
import { useAuth } from './AuthContext';
import { auth, db, firebaseConfig, isFirebaseConfigured, logAnalyticsCustomEvent, fetchCollectionFresh, fetchDocFresh } from '../config/firebase';
import { doc, setDoc, collection, onSnapshot, query, where, orderBy, limit, runTransaction } from 'firebase/firestore';
import { toast } from 'sonner';
import confetti from 'canvas-confetti';
import { computeExpiresAtFromDuration } from '../utils/hwidHelper';
import { mergeDepositRecords, mergeOrderRecords, resolveWalletBalance } from '../utils/syncHelpers';
import { safeGetStorage, safeSetStorage } from '../utils/safeStorage';
import { checkPackagePurchaseEligibility, maskCustomerName, normalizeDurationStr } from '../utils/pricingAndStock';
import {
  executeWalletPurchasePure,
  extractOrderKeys,
  isDuplicateTransactionReference
} from '../utils/keyStockEngine';
import {
  convertInrToBdt,
  generatePayhubOrderId,
  parseAndFormatInrAmount,
  PayhubTxnStatus,
  validatePayhubPaymentUrl
} from '../utils/payhub';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  createdAt?: number;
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

// Strictly await real Firestore server write confirmation (never fake success on timeout)
const persistDocSafe = async (
  docRef: any,
  data: Record<string, any>,
  timeoutMs = 9500,
  merge = false
): Promise<{ ok: boolean; error?: string; code?: string }> => {
  try {
    const writePromise = (merge ? setDoc(docRef, data, { merge: true }) : setDoc(docRef, data)).then(() => ({
      ok: true as const
    }));
    const timeoutPromise = new Promise<{ ok: false; code: string; error: string }>((resolve) =>
      setTimeout(
        () =>
          resolve({
            ok: false,
            code: 'timeout',
            error: 'Connection timed out reaching Firestore server. Please check your internet and retry.'
          }),
        timeoutMs
      )
    );
    return await Promise.race([writePromise, timeoutPromise]);
  } catch (err: any) {
    return {
      ok: false,
      code: err?.code || 'unknown',
      error: err?.message || 'Failed to save record to Firestore'
    };
  }
};

// Resolve a verified Firebase Auth user (waiting for initial auth restoration if needed)
const getVerifiedAuthUid = async (): Promise<{ uid: string | null; expired: boolean }> => {
  if (!auth) return { uid: null, expired: true };
  try {
    await auth.authStateReady();
  } catch {
    // ignore
  }
  const current = auth.currentUser;
  if (!current) {
    return { uid: null, expired: true };
  }
  await current.getIdToken().catch(() => {});
  return { uid: current.uid, expired: false };
};

interface CreateOrderInput {
  clientRequestId?: string;
  gameId: string;
  gameName: string;
  packageId: string;
  packageName: string;
  duration?: string;
  productType: 'id_topup' | 'voucher' | 'game_key' | 'service';
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  couponCode?: string;
  discountAmount?: number;
  playerId?: string;
  serverId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail: string;
  paymentMethod: PaymentMethodType;
  senderPhone?: string;
  transactionReference?: string;
  paymentScreenshot?: string;
  screenshotName?: string;
}

export interface PayhubCreateResult {
  success: boolean;
  order_id?: string;
  payment_url?: string;
  amountInr?: number;
  amountBdt?: number;
  deposit?: Deposit;
  order?: Order;
  error?: string;
}

export interface PayhubVerifyResult {
  status: boolean;
  order_id: string;
  txnStatus: PayhubTxnStatus;
  verified: boolean;
  alreadyFulfilled: boolean;
  serverFulfilled: boolean;
  kind?: 'deposit' | 'order';
  amountInr?: number;
  amountBdt?: number;
  depositId?: string;
  orderDocId?: string;
  orderNumber?: string;
  deliveredKeys?: string[];
  newWalletBalance?: number;
  creditedAmount?: number;
  paymentUrl?: string;
  message?: string;
}

interface OrderContextType {
  orders: Order[];
  deposits: Deposit[];
  digitalKeys: DigitalCodeItem[];
  liveFeed: LiveFeedItem[];
  liveChatMessages: LiveChatMessage[];
  isLoadingData: boolean;
  toasts: Toast[];
  showToast: (type: ToastType, title: string, message?: string) => void;
  removeToast: (id: string) => void;
  createOrder: (input: CreateOrderInput) => Promise<{ success: boolean; order?: Order; error?: string }>;
  addDeposit: (amount: number, method: PaymentMethodType, senderPhone?: string, trxId?: string, depositScreenshot?: string) => Promise<{ success: boolean; deposit?: Deposit; error?: string }>;
  initiatePayhubDeposit: (params: { amountInr: string | number; inrToBdtRate?: number; existingOrderId?: string }) => Promise<PayhubCreateResult>;
  initiatePayhubOrder: (input: Omit<CreateOrderInput, 'paymentMethod'> & { amountInr: string | number; inrToBdtRate?: number; existingOrderId?: string }) => Promise<PayhubCreateResult>;
  reopenPayhubPayment: (params: { orderId: string; amountInr: string | number; kind?: 'deposit' | 'order' }) => Promise<PayhubCreateResult>;
  verifyPayhubPayment: (orderId: string) => Promise<PayhubVerifyResult>;
  updateDepositStatus: (depositId: string, status: Deposit['status'], reason?: string, bonusAmount?: number) => Promise<boolean>;
  updateOrderStatus: (orderId: string, orderStatus: OrderStatus, paymentStatus: PaymentStatus, digitalCode?: string, notes?: string) => Promise<boolean>;
  activateKeyDeviceHwid: (keyId: string, hwid: string) => Promise<{ success: boolean; error?: string }>;
  getOrderById: (orderId: string) => Order | undefined;
  submitSupportTicket: (ticket: Omit<SupportTicket, 'id' | 'status' | 'createdAt'>) => Promise<{ success: boolean; ticket?: SupportTicket }>;
  sendCustomerLiveMessage: (text: string) => Promise<{ success: boolean; error?: string }>;
  refreshOrdersAndDeposits: () => Promise<void>;
}

const OrderContext = createContext<OrderContextType | undefined>(undefined);

export const OrderProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, refreshUserProfile } = useAuth();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [digitalKeys, setDigitalKeys] = useState<DigitalCodeItem[]>([]);
  const [liveFeed, setLiveFeed] = useState<LiveFeedItem[]>(() => {
    const saved = safeGetStorage<LiveFeedItem[]>('2xe_public_live_feed', DEFAULT_LIVE_FEED);
    return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_LIVE_FEED;
  });
  const [liveChatMessages, setLiveChatMessages] = useState<LiveChatMessage[]>([]);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);

  // Clean up any legacy shared unscoped storage keys once to eliminate cross-account leaks
  useEffect(() => {
    localStorage.removeItem('2xe_orders');
    localStorage.removeItem('2xe_deposits');
    localStorage.removeItem('2xe_digital_keys');
  }, []);

  const activeUid = user?.uid || auth?.currentUser?.uid || null;
  const isAdminSession =
    Boolean(auth?.currentUser?.emailVerified) &&
    (user?.role === 'admin' ||
      user?.email === 'sohan647644@gmail.com' ||
      auth?.currentUser?.email === 'sohan647644@gmail.com');

  // Scoped storage keys strictly partitioned by authenticated user UID and isolated to FF YT SHOP v2
  const ordersStorageKey = activeUid ? `ffyt_v2_orders_${activeUid}` : null;
  const depositsStorageKey = activeUid ? `ffyt_v2_deposits_${activeUid}` : null;
  const keysStorageKey = activeUid ? `ffyt_v2_keys_${activeUid}` : null;

  const lastSyncRef = React.useRef<number>(0);

  // Server-fresh manual/focus sync for orders, deposits, and license keys
  const refreshOrdersAndDeposits = async (): Promise<void> => {
    if (!isFirebaseConfigured || !db) return;
    if (auth) {
      await auth.authStateReady().catch(() => {});
    }
    const uid = user?.uid || auth?.currentUser?.uid;
    if (!uid) return;
    lastSyncRef.current = Date.now();

    const isAdminUser =
      Boolean(auth?.currentUser?.emailVerified) &&
      (user?.role === 'admin' ||
        user?.email === 'sohan647644@gmail.com' ||
        auth?.currentUser?.email === 'sohan647644@gmail.com');

    try {
      const depositsQuery = isAdminUser
        ? collection(db, 'deposits')
        : query(collection(db, 'deposits'), where('userId', '==', uid));
      const ordersQuery = isAdminUser
        ? collection(db, 'orders')
        : query(collection(db, 'orders'), where('userId', '==', uid));

      const [topDepSnap, subDepSnap, topOrdSnap, subOrdSnap, keysSnap, vaultKeysSnap] = await Promise.all([
        fetchCollectionFresh(depositsQuery).catch(() => null),
        !isAdminUser ? fetchCollectionFresh(collection(db, 'users', uid, 'deposits')).catch(() => null) : Promise.resolve(null),
        fetchCollectionFresh(ordersQuery).catch(() => null),
        !isAdminUser ? fetchCollectionFresh(collection(db, 'users', uid, 'orders')).catch(() => null) : Promise.resolve(null),
        fetchCollectionFresh(collection(db, 'users', uid, 'keys')).catch(() => null),
        fetchCollectionFresh(
          query(collection(db, 'keys'), where('customerUid', '==', uid), where('status', '==', 'DELIVERED'))
        ).catch(() => null)
      ]);

      if (topDepSnap || subDepSnap) {
        const topDeps: Deposit[] = [];
        const subDeps: Deposit[] = [];
        topDepSnap?.forEach((d) => topDeps.push({ id: d.id, ...(d.data() as any) }));
        subDepSnap?.forEach((d) => subDeps.push({ id: d.id, ...(d.data() as any), userId: uid }));
        const mergedDeps = mergeDepositRecords(topDeps, subDeps);
        setDeposits(mergedDeps);
      }

      if (topOrdSnap || subOrdSnap) {
        const topOrds: Order[] = [];
        const subOrds: Order[] = [];
        topOrdSnap?.forEach((d) => topOrds.push({ id: d.id, ...(d.data() as any) }));
        subOrdSnap?.forEach((d) => subOrds.push({ id: d.id, ...(d.data() as any), userId: uid }));
        const mergedOrds = mergeOrderRecords(topOrds, subOrds);
        setOrders(mergedOrds);
      }

      if (keysSnap || vaultKeysSnap) {
        const byCode = new Map<string, DigitalCodeItem>();
        keysSnap?.forEach((d) => {
          const item: DigitalCodeItem = { id: d.id, ...(d.data() as any), userId: uid };
          if (item.code) byCode.set(item.code, item);
        });
        vaultKeysSnap?.forEach((d) => {
          const raw = d.data() as any;
          if (raw?.keyCode && !byCode.has(raw.keyCode)) {
            byCode.set(raw.keyCode, {
              id: d.id,
              userId: uid,
              gameId: raw.gameId,
              packageId: raw.packageId,
              orderRef: raw.orderId || '',
              gameName: raw.gameName || 'Panel License',
              packageName: raw.duration || 'Standard',
              duration: raw.duration,
              price: 0,
              date: raw.deliveredAt ? new Date(raw.deliveredAt).toLocaleString('en-GB') : 'Delivered',
              code: raw.keyCode,
              status: 'COMPLETED',
              hwid: raw.hwid,
              hwidLocked: !!raw.hwidLocked,
              hwidStatus: raw.hwidStatus || 'UNBOUND',
              expiresAt: raw.expiresAt
            });
          }
        });
        setDigitalKeys(Array.from(byCode.values()));
      }
    } catch (err) {
      console.warn('[Fresh Sync Orders/Deposits Warn]:', err);
    }
  };

  // STRICT USER-ISOLATED REAL-TIME FIRESTORE SYNCHRONIZATION
  useEffect(() => {
    const uid = activeUid;

    // Immediately wipe previous customer's in-memory data when logged out or switching accounts
    if (!uid) {
      setOrders([]);
      setDeposits([]);
      setDigitalKeys([]);
      setIsLoadingData(false);
      return;
    }

    // Hydrate user's own UID-scoped safe local cache briefly while live Firestore snapshot connects
    setOrders(safeGetStorage<Order[]>(`2xe_orders_${uid}`, []));
    setDeposits(safeGetStorage<Deposit[]>(`2xe_deposits_${uid}`, []));
    setDigitalKeys(safeGetStorage<DigitalCodeItem[]>(`2xe_keys_${uid}`, []));

    if (!isFirebaseConfigured || !db) {
      setIsLoadingData(false);
      return;
    }

    setIsLoadingData(true);
    let isCancelled = false;
    let unsubDeposits: () => void = () => {};
    let unsubUserDeposits: () => void = () => {};
    let unsubOrders: () => void = () => {};
    let unsubUserOrders: () => void = () => {};
    let unsubKeys: () => void = () => {};
    let unsubVaultKeys: () => void = () => {};

    const attachListeners = async () => {
      if (auth) {
        await auth.authStateReady().catch(() => {});
      }
      if (isCancelled) return;

      const isAdminUser =
        Boolean(auth?.currentUser?.emailVerified) &&
        (user?.role === 'admin' ||
          user?.email === 'sohan647644@gmail.com' ||
          auth?.currentUser?.email === 'sohan647644@gmail.com');

      // Trigger an immediate server-fresh pull alongside real-time listeners
      refreshOrdersAndDeposits().catch(() => {});

      // 1. Live Deposits Listener: merges /deposits (UID-filtered) and /users/{uid}/deposits
      let topLevelDeposits: Deposit[] = [];
      let subCollectionDeposits: Deposit[] = [];

      const publishMergedDeposits = () => {
        if (isCancelled) return;
        const merged = mergeDepositRecords(topLevelDeposits, subCollectionDeposits);
        setDeposits(merged);
      };

      const depositsQuery = isAdminUser
        ? collection(db!, 'deposits')
        : query(collection(db!, 'deposits'), where('userId', '==', uid));

      unsubDeposits = onSnapshot(
        depositsQuery,
        (snapshot) => {
          if (isCancelled) return;
          const list: Deposit[] = [];
          snapshot.forEach((d) => {
            list.push({ id: d.id, ...(d.data() as any) });
          });
          topLevelDeposits = list;
          publishMergedDeposits();
        },
        (err) => {
          console.warn('[Firestore Live Deposits]:', err.message);
        }
      );

      if (!isAdminUser) {
        unsubUserDeposits = onSnapshot(
          collection(db!, 'users', uid, 'deposits'),
          (snapshot) => {
            if (isCancelled) return;
            const list: Deposit[] = [];
            snapshot.forEach((d) => {
              list.push({ id: d.id, ...(d.data() as any), userId: uid });
            });
            subCollectionDeposits = list;
            publishMergedDeposits();
          },
          (err) => {
            console.warn('[Firestore Live User Deposits]:', err.message);
          }
        );
      }

      // 2. Live Orders Listener: merges /orders (UID-filtered) and /users/{uid}/orders
      let topLevelOrders: Order[] = [];
      let subCollectionOrders: Order[] = [];
      let topLevelReady = false;
      let subCollectionReady = isAdminUser;

      const publishMergedOrders = () => {
        if (isCancelled) return;
        const merged = mergeOrderRecords(topLevelOrders, subCollectionOrders);
        setOrders(merged);
        if (topLevelReady || subCollectionReady) {
          setIsLoadingData(false);
        }
      };

      const ordersQuery = isAdminUser
        ? collection(db!, 'orders')
        : query(collection(db!, 'orders'), where('userId', '==', uid));

      unsubOrders = onSnapshot(
        ordersQuery,
        (snapshot) => {
          if (isCancelled) return;
          const list: Order[] = [];
          snapshot.forEach((d) => {
            list.push({ id: d.id, ...(d.data() as any) });
          });
          topLevelOrders = list;
          topLevelReady = true;
          publishMergedOrders();
        },
        (err) => {
          console.warn('[Firestore Live Orders]:', err.message);
          topLevelReady = true;
          if (!isCancelled) setIsLoadingData(false);
        }
      );

      if (!isAdminUser) {
        unsubUserOrders = onSnapshot(
          collection(db!, 'users', uid, 'orders'),
          (snapshot) => {
            if (isCancelled) return;
            const list: Order[] = [];
            snapshot.forEach((d) => {
              list.push({ id: d.id, ...(d.data() as any), userId: uid });
            });
            subCollectionOrders = list;
            subCollectionReady = true;
            publishMergedOrders();
          },
          (err) => {
            console.warn('[Firestore Live User Orders]:', err.message);
            subCollectionReady = true;
            if (!isCancelled) setIsLoadingData(false);
          }
        );
      }

      // 3. Live Personal License Keys Subcollection (/users/{uid}/keys) + Delivered /keys recovery listener
      let personalKeysList: DigitalCodeItem[] = [];
      let vaultKeysList: DigitalCodeItem[] = [];
      const publishMergedKeys = () => {
        if (isCancelled) return;
        const map = new Map<string, DigitalCodeItem>();
        personalKeysList.forEach((k) => {
          if (k.code) map.set(k.code, k);
        });
        vaultKeysList.forEach((k) => {
          if (k.code && !map.has(k.code)) map.set(k.code, k);
        });
        setDigitalKeys(Array.from(map.values()));
      };

      const userKeysRef = collection(db!, 'users', uid, 'keys');
      unsubKeys = onSnapshot(
        userKeysRef,
        (snapshot) => {
          if (isCancelled) return;
          const liveKeys: DigitalCodeItem[] = [];
          snapshot.forEach((d) => {
            liveKeys.push({ id: d.id, ...(d.data() as any), userId: uid });
          });
          personalKeysList = liveKeys;
          publishMergedKeys();
        },
        (err) => {
          console.warn('[Firestore Live User Keys]:', err.message);
        }
      );

      unsubVaultKeys = onSnapshot(
        query(collection(db!, 'keys'), where('customerUid', '==', uid), where('status', '==', 'DELIVERED')),
        (snapshot) => {
          if (isCancelled) return;
          const vKeys: DigitalCodeItem[] = [];
          snapshot.forEach((d) => {
            const raw = d.data() as any;
            if (raw?.keyCode) {
              vKeys.push({
                id: d.id,
                userId: uid,
                gameId: raw.gameId,
                packageId: raw.packageId,
                orderRef: raw.orderId || '',
                gameName: raw.gameName || 'Panel License',
                packageName: raw.duration || 'Standard',
                duration: raw.duration,
                price: 0,
                date: raw.deliveredAt ? new Date(raw.deliveredAt).toLocaleString('en-GB') : 'Delivered',
                code: raw.keyCode,
                status: 'COMPLETED',
                hwid: raw.hwid,
                hwidLocked: !!raw.hwidLocked,
                hwidStatus: raw.hwidStatus || 'UNBOUND',
                expiresAt: raw.expiresAt
              });
            }
          });
          vaultKeysList = vKeys;
          publishMergedKeys();
        },
        (err) => {
          console.warn('[Firestore Live Delivered Vault Keys]:', err.message);
        }
      );
    };

    attachListeners();

    const handleFocusRefresh = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSyncRef.current > 5000) {
        refreshOrdersAndDeposits().catch(() => {});
      }
    };
    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleFocusRefresh);

    return () => {
      isCancelled = true;
      unsubDeposits();
      unsubUserDeposits();
      unsubOrders();
      unsubUserOrders();
      unsubKeys();
      unsubVaultKeys();
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleFocusRefresh);
    };
  }, [activeUid, user?.role, user?.email, isAdminSession]);

  // Keep UID-scoped metadata cache safely updated (stripping heavy Base64 screenshots to prevent mobile QuotaExceededError)
  useEffect(() => {
    if (ordersStorageKey) {
      safeSetStorage(ordersStorageKey, orders, { stripBase64: true, maxItems: 60 });
    }
  }, [orders, ordersStorageKey]);

  useEffect(() => {
    if (depositsStorageKey) {
      safeSetStorage(depositsStorageKey, deposits, { stripBase64: true, maxItems: 60 });
    }
  }, [deposits, depositsStorageKey]);

  useEffect(() => {
    if (keysStorageKey) {
      safeSetStorage(keysStorageKey, digitalKeys, { stripBase64: true, maxItems: 80 });
    }
  }, [digitalKeys, keysStorageKey]);

  // Public masked live purchase feed listener (/liveFeed)
  useEffect(() => {
    safeSetStorage('2xe_public_live_feed', liveFeed.slice(0, 20), { stripBase64: true });
  }, [liveFeed]);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    let cancelled = false;
    const q = query(collection(db, 'liveFeed'), orderBy('createdAt', 'desc'), limit(20));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (cancelled) return;
        const rows: LiveFeedItem[] = [];
        snap.forEach((d) => rows.push({ id: d.id, ...(d.data() as any) }));
        if (rows.length > 0) {
          setLiveFeed(rows);
        }
      },
      (err) => {
        console.warn('[Firestore LiveFeed Listener]:', err.message);
      }
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  // Customer 1:1 Support Live Chat listener (/liveChats/{uid}/messages)
  useEffect(() => {
    if (!activeUid) {
      setLiveChatMessages([]);
      return;
    }
    if (!isFirebaseConfigured || !db) {
      setLiveChatMessages(safeGetStorage<LiveChatMessage[]>(`2xe_livechat_${activeUid}`, []));
      return;
    }
    let cancelled = false;
    const msgQuery = query(collection(db, 'liveChats', activeUid, 'messages'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(
      msgQuery,
      (snap) => {
        if (cancelled) return;
        const list: LiveChatMessage[] = [];
        snap.forEach((d) => list.push({ id: d.id, ...(d.data() as any) }));
        setLiveChatMessages(list);
      },
      (err) => {
        console.warn('[Firestore Customer LiveChat Listener]:', err.message);
      }
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, [activeUid]);

  // Recent toast history to prevent duplicate rapid spamming
  const recentToastsRef = React.useRef<{ [key: string]: number }>({});

  const showToast = (type: ToastType, title: string, message?: string) => {
    const key = `${type}:${title.trim().toLowerCase()}`;
    const now = Date.now();

    if (recentToastsRef.current[key] && now - recentToastsRef.current[key] < 1800) {
      return;
    }
    recentToastsRef.current[key] = now;

    const id = `toast-${now}-${Math.random().toString(36).substring(2, 6)}`;
    const newToast: Toast = { id, type, title, message, createdAt: now };

    setToasts(prev => [newToast, ...prev.slice(0, 3)]);

    setTimeout(() => {
      removeToast(id);
    }, 4500);

    if (type === 'success') {
      toast.success(title, { description: message });
    } else if (type === 'error') {
      toast.error(title, { description: message });
    } else if (type === 'warning') {
      toast.warning(title, { description: message });
    } else {
      toast.info(title, { description: message });
    }
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const updateDepositStatus = async (
    depositId: string,
    status: Deposit['status'],
    reason?: string,
    bonusAmount?: number
  ): Promise<boolean> => {
    const verifiedAt = new Date().toISOString();
    const isApproved = status === 'COMPLETED' || status === 'APPROVED';

    const existingLocal = deposits.find(d => d.id === depositId || d.depositRef === depositId);
    let targetDocId = existingLocal?.id || depositId;
    let targetUserId = existingLocal?.userId;

    if (isFirebaseConfigured && db) {
      try {
        if (!targetUserId) {
          const snap = await fetchDocFresh(doc(db, 'deposits', targetDocId)).catch(() => null);
          if (snap?.exists()) {
            targetDocId = snap.id;
            targetUserId = (snap.data() as any)?.userId;
          }
        }

        const updatePayload = stripUndefined({
          status,
          approved: isApproved,
          verifiedAt: isApproved ? verifiedAt : null,
          rejectionReason: status === 'REJECTED' ? (reason || 'Rejected by Admin') : null,
          bonusAmount: bonusAmount !== undefined ? bonusAmount : undefined,
          updatedAt: verifiedAt
        });

        await setDoc(doc(db, 'deposits', targetDocId), updatePayload, { merge: true });

        if (targetUserId && targetUserId !== 'guest') {
          await setDoc(doc(db, 'users', targetUserId, 'deposits', targetDocId), updatePayload, { merge: true }).catch(() => {});
        }
      } catch (err: any) {
        console.warn('[Firestore Deposit Update Error]:', err.message);
        showToast(
          'error',
          'Firestore Update Failed',
          err?.code === 'permission-denied'
            ? 'Permission denied. Please sign in with your Authorized Admin Google account on /admin.'
            : (err?.message || 'Could not update deposit status in Firestore.')
        );
        return false;
      }
    }

    setDeposits(prev => prev.map(d => {
      if (d.id === targetDocId || d.id === depositId || d.depositRef === depositId) {
        return {
          ...d,
          status,
          approved: isApproved,
          verifiedAt: isApproved ? verifiedAt : d.verifiedAt,
          updatedAt: verifiedAt,
          rejectionReason: status === 'REJECTED' ? reason : undefined,
          bonusAmount: bonusAmount !== undefined ? bonusAmount : d.bonusAmount
        };
      }
      return d;
    }));

    return true;
  };

  const updateOrderStatus = async (
    orderId: string,
    orderStatus: OrderStatus,
    paymentStatus: PaymentStatus,
    digitalCode?: string,
    notes?: string
  ): Promise<boolean> => {
    const updatedAt = new Date().toISOString();
    const matchedOrder = orders.find(o => o.orderId === orderId || o.id === orderId);
    let targetDocId = matchedOrder?.id || orderId;
    let targetUserId = matchedOrder?.userId;

    if (isFirebaseConfigured && db) {
      try {
        if (!targetUserId) {
          const snap = await fetchDocFresh(doc(db, 'orders', targetDocId)).catch(() => null);
          if (snap?.exists()) {
            targetDocId = snap.id;
            targetUserId = (snap.data() as any)?.userId;
          }
        }

        const resolvedDeliveryStatus =
          orderStatus === 'Completed' || orderStatus === 'Approved' || orderStatus === 'Delivered'
            ? 'DELIVERED'
            : orderStatus === 'Rejected'
            ? 'REJECTED'
            : orderStatus === 'Cancelled'
            ? 'CANCELLED'
            : 'PENDING';

        const orderPatch = stripUndefined({
          orderStatus,
          paymentStatus,
          deliveryStatus: resolvedDeliveryStatus,
          digitalCode: digitalCode || null,
          notes: notes || null,
          approvedAt: orderStatus === 'Completed' || orderStatus === 'Approved' || orderStatus === 'Delivered' ? updatedAt : undefined,
          updatedAt
        });

        await setDoc(doc(db, 'orders', targetDocId), orderPatch, { merge: true });

        if (targetUserId && targetUserId !== 'guest') {
          await setDoc(doc(db, 'users', targetUserId, 'orders', targetDocId), orderPatch, { merge: true }).catch(() => {});
        }
      } catch (err: any) {
        console.warn('[Firestore Order Update Error]:', err.message);
        showToast(
          'error',
          'Order Sync Failed',
          err?.code === 'permission-denied'
            ? 'Permission denied. Sign in with your Authorized Admin Google account on /admin.'
            : (err?.message || 'Could not update order status in Firestore.')
        );
        return false;
      }
    }

    setOrders(prev => prev.map(o => {
      if (o.orderId === orderId || o.id === orderId || o.id === targetDocId) {
        return {
          ...o,
          orderStatus,
          paymentStatus,
          digitalCode: digitalCode || o.digitalCode,
          notes: notes || o.notes,
          approvedAt: orderStatus === 'Completed' || orderStatus === 'Approved' ? updatedAt : o.approvedAt,
          updatedAt
        };
      }
      return o;
    }));

    return true;
  };

  const createOrder = async (input: CreateOrderInput): Promise<{ success: boolean; order?: Order; error?: string }> => {
    const authCheck = await getVerifiedAuthUid();
    const activeUid = authCheck.uid;
    if (!activeUid) {
      const msg = 'Your login session expired or is not verified. Please log out and sign in again to place an order.';
      showToast('error', 'Authentication Required', msg);
      return { success: false, error: msg };
    }

    if (user?.isBanned) {
      showToast('error', 'Account Suspended', user.banReason || 'Your account has been suspended from placing orders.');
      return { success: false, error: 'Account suspended. Contact support.' };
    }

    const reqId = input.clientRequestId || `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const orderDocId = `ord-${reqId}`;

    // Idempotency guard: prevent duplicate execution if double-clicked
    const replayExisting = orders.find(
      (o) => (o.clientRequestId && o.clientRequestId === reqId) || o.id === orderDocId
    );
    if (replayExisting) {
      return { success: true, order: replayExisting };
    }

    if (input.paymentScreenshot && input.paymentScreenshot.length > 780_000) {
      const msg = 'Screenshot image is still too large after compression. Please select a smaller screenshot.';
      return { success: false, error: msg };
    }

    const qty = Math.max(1, Math.floor(input.quantity || 1));
    const isWalletPaid = input.paymentMethod === 'wallet';
    const cleanTrxId = (input.transactionReference || '').trim();
    const now = new Date().toISOString();
    const orderId = `#${Math.floor(1000 + Math.random() * 9000)}`;

    // -------------------------------------------------------------------------
    // BRANCH A: WALLET BALANCE PAYMENT (INSTANT ATOMIC DEDUCTION + KEY DELIVERY)
    // NEVER enters Pending / Payment Verification / Processing!
    // -------------------------------------------------------------------------
    if (isWalletPaid) {
      if (!Number.isFinite(input.totalPrice) || input.totalPrice <= 0) {
        const err = 'Invalid order amount. Total payable must be greater than ৳0.';
        showToast('error', 'Invalid Order Amount', err);
        return { success: false, error: err };
      }

      const currentBal = user?.walletBalance ?? user?.balance ?? 0;
      if (currentBal < input.totalPrice) {
        const err = `Insufficient wallet balance! Available: ৳${currentBal}, Required: ৳${input.totalPrice}. Please add funds or select bKash/Nagad.`;
        showToast('error', 'Insufficient Funds', err);
        return { success: false, error: err };
      }

      // Optional trusted server check with short 1.2s timeout so static hosts or slow networks never stall atomic checkout
      try {
        const token = await auth?.currentUser?.getIdToken().catch(() => '');
        if (token) {
          const ctrl = new AbortController();
          const abortTimer = setTimeout(() => ctrl.abort(), 1200);
          await fetch('/api/orders/wallet-purchase', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              gameId: input.gameId,
              packageId: input.packageId,
              quantity: qty,
              totalPrice: input.totalPrice,
              clientRequestId: reqId
            }),
            signal: ctrl.signal
          })
            .finally(() => clearTimeout(abortTimer))
            .catch(() => null);
        }
      } catch {
        // Proceed cleanly to atomic Firestore runTransaction
      }

      if (!isFirebaseConfigured || !db) {
        const sim = executeWalletPurchasePure({
          userId: activeUid,
          userBalance: currentBal,
          gameId: input.gameId,
          gameName: input.gameName,
          packageId: input.packageId,
          packageName: input.packageName,
          duration: input.duration,
          productType: input.productType,
          quantity: qty,
          totalPrice: input.totalPrice,
          clientRequestId: reqId,
          existingOrders: orders,
          keyStock: []
        });
        if (!sim.success || !sim.order) {
          showToast('error', 'Wallet Order Failed', sim.error || 'Unable to process wallet purchase.');
          return { success: false, error: sim.error };
        }
        setOrders((prev) => [sim.order!, ...prev]);
        return { success: true, order: sim.order };
      }

      try {
        // Resolve product metadata & check stock eligibility first
        const prodSnap = await fetchDocFresh(doc(db, 'products', input.gameId)).catch(() => null);
        const prodData = prodSnap?.exists() ? (prodSnap.data() as Game) : undefined;
        const pkgData = prodData?.packages?.find((p) => p.id === input.packageId);
        const resolvedProductType = prodData?.productType || input.productType;
        const isSupplierApiPkg =
          pkgData?.fulfillmentMode === 'supplier_api' && Boolean(pkgData?.supplierApiId?.trim());
        const needsLocalKeyDispatch =
          !isSupplierApiPkg && (resolvedProductType === 'game_key' || resolvedProductType === 'voucher');
        const needsKeyDispatch = needsLocalKeyDispatch;

        if (prodData && pkgData) {
          const check = checkPackagePurchaseEligibility(pkgData, qty, resolvedProductType);
          if (!check.eligible) {
            const msg = check.reason || 'OUT OF STOCK — This package is currently out of stock.';
            showToast('error', 'Stock Out', msg);
            return { success: false, error: msg };
          }
        }

        const targetNormDuration = normalizeDurationStr(input.duration || pkgData?.duration || input.packageName);
        const computedExpiry = computeExpiresAtFromDuration(input.duration || pkgData?.duration || input.packageName);
        const downloadUrl = pkgData?.downloadUrl || prodData?.downloadUrl;
        const setupGuide = pkgData?.setupGuide || prodData?.setupGuide;

        let claimedKeyIds: string[] = [];
        let committedOrder: Order | null = null;
        let wasReplayed = false;
        const excludedSlotIds = new Set<string>();

        // Up to 3 atomic conflict retries if two customers race for the last slot or a stale slot is skipped
        for (let attempt = 0; attempt < 3; attempt++) {
          let candidateSlotIds: string[] = [];

          if (needsLocalKeyDispatch) {
            const slotsSnap = await fetchCollectionFresh(
              query(
                collection(db, 'keySlots'),
                where('gameId', '==', input.gameId),
                where('status', '==', 'AVAILABLE')
              )
            );
            const availableSlots: Array<{ id: string; packageId?: string; duration?: string }> = [];
            slotsSnap.forEach((d) => {
              if (!excludedSlotIds.has(d.id)) {
                availableSlots.push({ id: d.id, ...(d.data() as any) });
              }
            });

            const matchingSlots = availableSlots.filter((s) => {
              if (s.packageId === input.packageId) return true;
              if (!s.packageId && targetNormDuration && normalizeDurationStr(s.duration) === targetNormDuration) {
                return true;
              }
              return false;
            });

            if (matchingSlots.length < qty) {
              const outMsg =
                matchingSlots.length === 0
                  ? 'OUT OF STOCK — No pre-stocked unused license keys left for this duration.'
                  : `Insufficient stock: requested ${qty} key(s), only ${matchingSlots.length} available.`;
              showToast('error', 'Out of Stock', outMsg);
              return { success: false, error: outMsg };
            }

            candidateSlotIds = matchingSlots.slice(0, qty).map((s) => s.id);
          }

          try {
            const txRes = await runTransaction(db, async (tx) => {
              const userRef = doc(db, 'users', activeUid);
              const orderRef = doc(db, 'orders', orderDocId);
              const userOrderRef = doc(db, 'users', activeUid, 'orders', orderDocId);

              const [userSnap, existingOrderSnap] = await Promise.all([
                tx.get(userRef),
                tx.get(orderRef)
              ]);

              if (existingOrderSnap.exists()) {
                return {
                  replayed: true as const,
                  order: existingOrderSnap.data() as Order,
                  claimedIds: [] as string[]
                };
              }

              if (!userSnap.exists()) {
                throw new Error('USER_PROFILE_MISSING');
              }

              const serverData = userSnap.data() as any;
              if (serverData?.isBanned) {
                throw new Error('ACCOUNT_BANNED');
              }

              const serverBal = resolveWalletBalance(serverData);

              if (serverBal < input.totalPrice) {
                throw new Error(`INSUFFICIENT_FUNDS:${serverBal}`);
              }

              // Verify all candidate slots inside the transaction to defeat concurrent races
              for (const slotId of candidateSlotIds) {
                const slotSnap = await tx.get(doc(db, 'keySlots', slotId));
                if (!slotSnap.exists() || (slotSnap.data() as any)?.status !== 'AVAILABLE') {
                  throw new Error('SLOT_RACE_CONFLICT');
                }
              }

              const nextBal = Math.round((serverBal - input.totalPrice) * 100) / 100;
              const prevSpent = typeof serverData.totalSpent === 'number' && Number.isFinite(serverData.totalSpent) ? serverData.totalSpent : 0;
              const prevOrders = typeof serverData.totalOrders === 'number' && Number.isFinite(serverData.totalOrders) ? serverData.totalOrders : 0;
              const nextSpent = Math.round((prevSpent + input.totalPrice) * 100) / 100;
              const nextOrdersCount = prevOrders + 1;

              tx.update(userRef, {
                balance: nextBal,
                walletBalance: nextBal,
                totalSpent: nextSpent,
                totalOrders: nextOrdersCount,
                lastOrderId: orderDocId,
                updatedAt: now
              });

              const walletOrder: Order = stripUndefined({
                id: orderDocId,
                orderId,
                clientRequestId: reqId,
                userId: activeUid,
                customerName: input.customerName || user?.displayName || user?.name || 'Customer',
                customerEmail: input.customerEmail || user?.email || auth?.currentUser?.email || '',
                customerPhone: input.customerPhone,
                gameId: input.gameId,
                gameName: input.gameName,
                packageId: input.packageId,
                packageName: input.packageName,
                duration: input.duration,
                quantity: qty,
                unitPrice: input.unitPrice,
                totalPrice: input.totalPrice,
                couponCode: input.couponCode,
                discountAmount: input.discountAmount,
                playerId: input.playerId,
                serverId: input.serverId,
                paymentMethod: 'wallet',
                transactionReference: `WALLET-${reqId.slice(-6).toUpperCase()}`,
                paymentStatus: 'PAID',
                deliveryStatus: 'DELIVERED',
                orderStatus: 'Completed',
                approvedAt: now,
                approvedBy: 'SYSTEM_WALLET_AUTO',
                fulfillmentMode: isSupplierApiPkg ? 'supplier_api' : 'local_stock',
                supplierApiId: isSupplierApiPkg ? pkgData?.supplierApiId : undefined,
                supplierProductCode: isSupplierApiPkg ? pkgData?.supplierProductCode : undefined,
                supplierDurationCode: isSupplierApiPkg ? pkgData?.supplierDurationCode : undefined,
                supplierStatus: isSupplierApiPkg ? 'PENDING' : undefined,
                notes: isSupplierApiPkg
                  ? 'Instant Wallet Purchase — Requesting fresh license key from Supplier API...'
                  : needsLocalKeyDispatch
                  ? 'Instant Wallet Purchase — Key automatically assigned from Admin stock.'
                  : 'Instant Wallet Purchase — Completed automatically.',
                createdAt: now,
                updatedAt: now
              });

              tx.set(orderRef, walletOrder);
              tx.set(userOrderRef, walletOrder);

              for (const slotId of candidateSlotIds) {
                tx.update(doc(db, 'keySlots', slotId), {
                  status: 'DELIVERED',
                  claimedByUid: activeUid,
                  orderId,
                  orderDocId,
                  deliveredAt: now
                });
                tx.update(doc(db, 'keys', slotId), {
                  status: 'DELIVERED',
                  customerUid: activeUid,
                  customerEmail: walletOrder.customerEmail || null,
                  orderId,
                  orderDocId,
                  deliveredAt: now,
                  expiresAt: computedExpiry || null,
                  hwidStatus: 'UNBOUND',
                  hwidLocked: false
                });
              }

              return {
                replayed: false as const,
                order: walletOrder,
                claimedIds: candidateSlotIds
              };
            });

            committedOrder = txRes.order;
            claimedKeyIds = txRes.claimedIds;
            wasReplayed = txRes.replayed;
            break;
          } catch (txErr: any) {
            if ((txErr?.message === 'SLOT_RACE_CONFLICT' || txErr?.code === 'not-found') && attempt < 2) {
              candidateSlotIds.forEach((id) => excludedSlotIds.add(id));
              continue; // Re-fetch remaining AVAILABLE slots and retry cleanly
            }
            if (txErr?.message === 'USER_PROFILE_MISSING') {
              const msg = 'Your user profile is not synced to Firestore yet. Please refresh the page and try again.';
              showToast('error', 'Profile Sync Needed', msg);
              return { success: false, error: msg };
            }
            if (txErr?.message === 'ACCOUNT_BANNED') {
              const msg = 'Your account has been suspended from placing orders.';
              showToast('error', 'Account Suspended', msg);
              return { success: false, error: msg };
            }
            if (txErr?.message?.startsWith('INSUFFICIENT_FUNDS:')) {
              const bal = txErr.message.split(':')[1] || '0';
              const msg = `Insufficient wallet balance! You have ৳${bal}, but total is ৳${input.totalPrice}.`;
              showToast('error', 'Insufficient Balance', msg);
              return { success: false, error: msg };
            }
            throw txErr;
          }
        }

        if (!committedOrder) {
          const msg = 'OUT OF STOCK — All available keys were just claimed by another customer. No amount was deducted.';
          showToast('error', 'Stock Out', msg);
          return { success: false, error: msg };
        }

        // Now that /keys/{slotId} is DELIVERED & owned by activeUid, securely reveal the exact keyCode(s)
        // Also recover delivered keys if an idempotent replay occurred before digitalCode was written to the order doc.
        let deliveredCodes: string[] = extractOrderKeys(committedOrder);
        if ((claimedKeyIds.length > 0 || (wasReplayed && needsKeyDispatch && deliveredCodes.length === 0))) {
          let keySnaps: Array<any> = [];
          if (claimedKeyIds.length > 0) {
            keySnaps = await Promise.all(
              claimedKeyIds.map((kid) => fetchDocFresh(doc(db!, 'keys', kid)).catch(() => null))
            );
          } else {
            const recoveredSnap = await fetchCollectionFresh(
              query(collection(db, 'keys'), where('customerUid', '==', activeUid), where('status', '==', 'DELIVERED'))
            ).catch(() => null);
            recoveredSnap?.forEach((d) => {
              const data = d.data() as any;
              if (data.orderDocId === committedOrder!.id || data.orderId === committedOrder!.orderId) {
                keySnaps.push(d);
              }
            });
          }

          deliveredCodes = [];
          const userKeyDocs: DigitalCodeItem[] = [];
          keySnaps.forEach((snap, idx) => {
            if (!snap?.exists()) return;
            const kData = snap.data() as any;
            const code = String(kData.keyCode || '').trim();
            if (!code) return;
            deliveredCodes.push(code);

            const keyDocItem: DigitalCodeItem = stripUndefined({
              id: `key-${orderDocId}-${idx}`,
              userId: activeUid,
              gameId: input.gameId,
              packageId: input.packageId,
              orderRef: committedOrder!.orderId,
              gameName: input.gameName,
              packageName: input.packageName,
              duration: input.duration || kData.duration,
              price: qty > 1 ? Math.round(input.totalPrice / qty) : input.totalPrice,
              date: new Date().toLocaleString('en-GB'),
              code,
              status: 'COMPLETED',
              hwidStatus: 'UNBOUND',
              hwidLocked: false,
              expiresAt: computedExpiry,
              downloadUrl,
              setupGuide,
              telegramGroupUrl: 'https://t.me/official_2xe'
            });
            userKeyDocs.push(keyDocItem);
          });

          if (deliveredCodes.length > 0) {
            const joinedCodes = deliveredCodes.join('\n');
            committedOrder = {
              ...committedOrder,
              digitalCode: joinedCodes,
              digitalCodes: deliveredCodes
            };
            await Promise.all([
              setDoc(
                doc(db, 'orders', committedOrder.id),
                { digitalCode: joinedCodes, digitalCodes: deliveredCodes, updatedAt: new Date().toISOString() },
                { merge: true }
              ).catch(() => {}),
              setDoc(
                doc(db, 'users', activeUid, 'orders', committedOrder.id),
                { digitalCode: joinedCodes, digitalCodes: deliveredCodes, updatedAt: new Date().toISOString() },
                { merge: true }
              ).catch(() => {}),
              ...userKeyDocs.map((uk) =>
                setDoc(doc(db!, 'users', activeUid, 'keys', uk.id), uk, { merge: true }).catch(() => {})
              )
            ]);
            setDigitalKeys((prev) => [...userKeyDocs, ...prev.filter((k) => !userKeyDocs.some((u) => u.code === k.code))]);
          }
        }

        // If this duration package uses Supplier API Auto-Buy, immediately call our server route to buy fresh key(s)
        let supplierApiErrorMsg: string | undefined;
        let supplierApiRefunded = false;
        if (isSupplierApiPkg && pkgData?.supplierApiId && deliveredCodes.length === 0) {
          try {
            const idToken = await auth?.currentUser?.getIdToken();
            if (!idToken) {
              throw new Error('Authentication session expired.');
            }
            const supRes = await fetch('/api/supplier/buy-key', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`
              },
              body: JSON.stringify({
                orderDocId: committedOrder.id,
                orderId: committedOrder.orderId,
                gameId: input.gameId,
                gameName: input.gameName,
                packageId: input.packageId,
                packageName: input.packageName,
                duration: input.duration || pkgData.duration,
                quantity: qty,
                supplierApiId: pkgData.supplierApiId,
                supplierProductCode: pkgData.supplierProductCode,
                supplierDurationCode: pkgData.supplierDurationCode
              })
            });
            const supData = await supRes.json();
            if (supRes.ok && supData?.ok && Array.isArray(supData.keys) && supData.keys.length > 0) {
              deliveredCodes = supData.keys;
              const joinedCodes = deliveredCodes.join('\n');
              const userKeyDocs: DigitalCodeItem[] = deliveredCodes.map((code, idx) =>
                stripUndefined({
                  id: `key-${orderDocId}-${idx}`,
                  userId: activeUid,
                  gameId: input.gameId,
                  packageId: input.packageId,
                  orderRef: committedOrder!.orderId,
                  gameName: input.gameName,
                  packageName: input.packageName,
                  duration: input.duration || pkgData.duration,
                  price: qty > 1 ? Math.round(input.totalPrice / qty) : input.totalPrice,
                  date: new Date().toLocaleString('en-GB'),
                  code,
                  status: 'COMPLETED',
                  hwidStatus: 'UNBOUND',
                  hwidLocked: false,
                  expiresAt: computedExpiry,
                  downloadUrl,
                  setupGuide,
                  telegramGroupUrl: 'https://t.me/official_2xe'
                })
              );

              committedOrder = {
                ...committedOrder,
                digitalCode: joinedCodes,
                digitalCodes: deliveredCodes,
                supplierStatus: 'SUCCESS',
                notes: 'Instant Wallet Purchase — Key auto-delivered via Supplier API.'
              };

              if (!supData.usedServerWrite) {
                await Promise.all([
                  setDoc(
                    doc(db, 'orders', committedOrder.id),
                    { digitalCode: joinedCodes, digitalCodes: deliveredCodes, updatedAt: new Date().toISOString() },
                    { merge: true }
                  ).catch(() => {}),
                  setDoc(
                    doc(db, 'users', activeUid, 'orders', committedOrder.id),
                    { digitalCode: joinedCodes, digitalCodes: deliveredCodes, updatedAt: new Date().toISOString() },
                    { merge: true }
                  ).catch(() => {}),
                  ...userKeyDocs.map((uk) =>
                    setDoc(doc(db!, 'users', activeUid, 'keys', uk.id), uk, { merge: true }).catch(() => {})
                  )
                ]);
              }
              setDigitalKeys((prev) => [...userKeyDocs, ...prev.filter((k) => !userKeyDocs.some((u) => u.code === k.code))]);
            } else {
              supplierApiErrorMsg = supData?.error || 'Supplier API could not generate a key right now.';
              supplierApiRefunded = Boolean(supData?.refunded);
              committedOrder = {
                ...committedOrder,
                ...(supplierApiRefunded
                  ? {
                      paymentStatus: 'REFUNDED' as const,
                      orderStatus: 'Cancelled' as const,
                      deliveryStatus: 'PENDING' as const,
                    }
                  : {}),
                supplierStatus: 'FAILED',
                supplierError: supplierApiErrorMsg
              };
            }
          } catch (apiErr: any) {
            supplierApiErrorMsg = apiErr?.message || 'Supplier API connection error.';
            committedOrder = {
              ...committedOrder,
              supplierStatus: 'FAILED',
              supplierError: supplierApiErrorMsg
            };
          }
        }

        // Sync fresh wallet balance immediately
        refreshUserProfile().catch(() => {});
        setOrders((prev) => [committedOrder!, ...prev.filter((o) => o.id !== committedOrder!.id)]);

        if (isSupplierApiPkg && supplierApiRefunded) {
          showToast(
            'error',
            'Supplier Unavailable — Wallet Refunded',
            supplierApiErrorMsg || `Order ${committedOrder.orderId} could not be fulfilled and your wallet balance was refunded automatically.`
          );
          return {
            success: false,
            error: supplierApiErrorMsg || 'Supplier API failed or is out of stock. Your wallet balance has been refunded.'
          };
        }

        // Live feed for completed purchases
        const feedId = `feed-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        const feedDoc: LiveFeedItem = {
          id: feedId,
          maskedCustomer: maskCustomerName(committedOrder.customerName, committedOrder.customerEmail),
          gameName: committedOrder.gameName,
          packageName: committedOrder.packageName,
          duration: committedOrder.duration || committedOrder.packageName,
          amount: committedOrder.totalPrice,
          paymentMethod: 'wallet',
          status: 'Completed',
          createdAt: now
        };
        setLiveFeed((prev) => [feedDoc, ...prev.slice(0, 19)]);
        setDoc(doc(db, 'liveFeed', feedId), stripUndefined(feedDoc)).catch(() => {});

        logAnalyticsCustomEvent('purchase', {
          transaction_id: committedOrder.orderId,
          value: input.totalPrice,
          currency: 'BDT',
          payment_type: 'wallet',
          coupon: input.couponCode || undefined
        });

        try {
          confetti({ particleCount: 95, spread: 80, origin: { y: 0.6 } });
        } catch {
          // ignore
        }

        if (isSupplierApiPkg && deliveredCodes.length === 0) {
          showToast(
            'warning',
            'Supplier Key Pending',
            supplierApiErrorMsg
              ? `Order ${committedOrder.orderId}: ${supplierApiErrorMsg}`
              : `Order ${committedOrder.orderId} is paid and queued for fast key delivery.`
          );
        } else {
          showToast(
            'success',
            'Wallet Payment Confirmed!',
            deliveredCodes.length > 0
              ? `Order ${committedOrder.orderId} completed & ${deliveredCodes.length} key(s) delivered instantly!`
              : `Order ${committedOrder.orderId} completed via Wallet!`
          );
        }
        return { success: true, order: committedOrder };
      } catch (err: any) {
        console.error('[Wallet Checkout Transaction Error]:', err);
        const msg =
          err?.code === 'permission-denied'
            ? 'Firestore permission denied on atomic wallet checkout. Please publish the latest firestore.rules.'
            : err?.message || 'Wallet checkout failed. No balance or stock was modified.';
        showToast('error', 'Wallet Checkout Failed', msg);
        return { success: false, error: msg };
      }
    }

    // -------------------------------------------------------------------------
    // BRANCH B: MANUAL BKASH / NAGAD / UPI TRXID PAYMENT (PENDING ADMIN APPROVAL)
    // Strictly requires Transaction ID (TrxID / UTR). Never self-confirms!
    // -------------------------------------------------------------------------
    if (!cleanTrxId || cleanTrxId.length < 4) {
      const msg = 'Please enter a valid Transaction ID (TrxID / UTR) from your payment receipt.';
      showToast('warning', 'Transaction ID Required', msg);
      return { success: false, error: msg };
    }

    if (isDuplicateTransactionReference(cleanTrxId, orders, deposits)) {
      const msg = `Transaction ID "${cleanTrxId}" has already been submitted. Duplicate TrxID is not allowed.`;
      showToast('error', 'Duplicate Transaction ID', msg);
      return { success: false, error: msg };
    }

    if (isFirebaseConfigured && db) {
      try {
        const prodSnap = await fetchDocFresh(doc(db, 'products', input.gameId)).catch(() => null);
        if (prodSnap?.exists()) {
          const prodData = prodSnap.data() as Game;
          const pkgData = prodData.packages?.find((p) => p.id === input.packageId);
          const check = checkPackagePurchaseEligibility(pkgData, qty, prodData.productType);
          if (!check.eligible) {
            const msg = check.reason || 'Stock Out — This package is currently out of stock.';
            showToast('error', 'Stock Out', msg);
            return { success: false, error: msg };
          }
        }
      } catch {
        // Admin approval also verifies live stock atomically
      }
    }

    const newOrder: Order = stripUndefined({
      id: orderDocId,
      orderId,
      clientRequestId: reqId,
      userId: activeUid,
      customerName: input.customerName || user?.displayName || user?.name || 'Customer',
      customerEmail: input.customerEmail || user?.email || auth?.currentUser?.email || '',
      customerPhone: input.customerPhone,
      gameId: input.gameId,
      gameName: input.gameName,
      packageId: input.packageId,
      packageName: input.packageName,
      duration: input.duration,
      quantity: qty,
      unitPrice: input.unitPrice,
      totalPrice: input.totalPrice,
      couponCode: input.couponCode,
      discountAmount: input.discountAmount,
      playerId: input.playerId,
      serverId: input.serverId,
      paymentMethod: input.paymentMethod,
      senderPhone: input.senderPhone,
      transactionReference: cleanTrxId.toUpperCase(),
      paymentScreenshot: input.paymentScreenshot,
      screenshotName: input.screenshotName,
      paymentStatus: 'VERIFICATION_PENDING',
      deliveryStatus: 'PENDING',
      orderStatus: 'Payment Verification',
      notes: 'Transaction ID submitted. Waiting for Admin verification.',
      createdAt: now,
      updatedAt: now
    });

    if (isFirebaseConfigured && db) {
      const cleanOrder = stripUndefined(newOrder);
      const [mainWrite, userSubWrite] = await Promise.all([
        persistDocSafe(doc(db, 'orders', newOrder.id), cleanOrder, 9500, false),
        persistDocSafe(doc(db, 'users', activeUid, 'orders', newOrder.id), cleanOrder, 9500, false)
      ]);

      if (!mainWrite.ok) {
        const errMsg =
          mainWrite.code === 'permission-denied' || userSubWrite.code === 'permission-denied'
            ? `Firestore permission denied for orders. Please make sure the updated firestore.rules are published in Firebase Console for project ${firebaseConfig.projectId}.`
            : mainWrite.error || userSubWrite.error || 'Could not save your order to Firestore. Please try again.';
        return { success: false, error: errMsg };
      }

      const feedId = `feed-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const feedDoc: LiveFeedItem = {
        id: feedId,
        maskedCustomer: maskCustomerName(newOrder.customerName, newOrder.customerEmail),
        gameName: newOrder.gameName,
        packageName: newOrder.packageName,
        duration: newOrder.duration || newOrder.packageName,
        amount: newOrder.totalPrice,
        paymentMethod: newOrder.paymentMethod,
        status: 'Payment Verification',
        createdAt: now
      };
      setLiveFeed((prev) => [feedDoc, ...prev.slice(0, 19)]);
      setDoc(doc(db, 'liveFeed', feedId), stripUndefined(feedDoc)).catch(() => {});
    }

    setOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);

    logAnalyticsCustomEvent('add_payment_info', {
      transaction_id: orderId,
      value: input.totalPrice,
      currency: 'BDT',
      payment_type: input.paymentMethod
    });

    showToast(
      'success',
      'Payment Submitted for Verification',
      `Order ${orderId} (TrxID: ${cleanTrxId.toUpperCase()}) is waiting for Admin approval.`
    );

    return { success: true, order: newOrder };
  };

  const addDeposit = async (
    amount: number,
    method: PaymentMethodType,
    senderPhone?: string,
    trxId?: string,
    depositScreenshot?: string
  ): Promise<{ success: boolean; deposit?: Deposit; error?: string }> => {
    const authCheck = await getVerifiedAuthUid();
    const activeUid = authCheck.uid;
    if (!activeUid) {
      const msg = 'Your login session expired or is not verified. Please log out and sign in again to submit a deposit.';
      showToast('error', 'Authentication Required', msg);
      return { success: false, error: msg };
    }

    const cleanTrxId = (trxId || '').trim().toUpperCase();
    if (!cleanTrxId || cleanTrxId.length < 4) {
      const msg = 'Please enter a valid Transaction ID (TrxID / UTR) from your payment receipt.';
      showToast('warning', 'Transaction ID Required', msg);
      return { success: false, error: msg };
    }

    if (isDuplicateTransactionReference(cleanTrxId, orders, deposits)) {
      const msg = `Transaction ID "${cleanTrxId}" has already been submitted. Duplicate TrxID is not allowed.`;
      showToast('error', 'Duplicate Transaction ID', msg);
      return { success: false, error: msg };
    }

    if (depositScreenshot && depositScreenshot.length > 780_000) {
      const msg = 'Attached image is too large for Firestore.';
      return { success: false, error: msg };
    }

    const depositRef = `#DEP-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date().toISOString();

    const newDeposit: Deposit = stripUndefined({
      id: `dep-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      depositRef,
      userId: activeUid,
      amount,
      paymentMethod: method,
      method,
      senderPhone: senderPhone || '',
      transactionReference: cleanTrxId,
      depositScreenshot,
      screenshotUrl: depositScreenshot,
      status: 'VERIFICATION_PENDING',
      approved: false,
      credited: false,
      createdAt: now,
      updatedAt: now
    });

    if (isFirebaseConfigured && db) {
      const cleanDeposit = stripUndefined(newDeposit);
      const [mainWrite, userSubWrite] = await Promise.all([
        persistDocSafe(doc(db, 'deposits', newDeposit.id), cleanDeposit, 9500, false),
        persistDocSafe(doc(db, 'users', activeUid, 'deposits', newDeposit.id), cleanDeposit, 9500, false)
      ]);

      if (!mainWrite.ok) {
        const errMsg = mainWrite.code === 'permission-denied' || userSubWrite.code === 'permission-denied'
          ? `Firestore permission denied for deposits. Please publish the latest firestore.rules in Firebase Console for project ${firebaseConfig.projectId}.`
          : (mainWrite.error || userSubWrite.error || 'Could not save deposit request to Firestore. Please try again.');
        return { success: false, error: errMsg };
      }
    }

    setDeposits(prev => [newDeposit, ...prev.filter(d => d.id !== newDeposit.id)]);

    logAnalyticsCustomEvent('add_payment_info', {
      value: amount,
      currency: 'BDT',
      payment_type: method
    });

    showToast(
      'success',
      'Deposit TrxID Submitted!',
      `Deposit of ৳${amount} (TrxID: ${cleanTrxId}) via ${method.toUpperCase()} is waiting for Admin verification.`
    );
    return { success: true, deposit: newDeposit };
  };

  // ---------------------------------------------------------------------------
  // PAYHUB AUTOMATED INDIAN UPI / PAYTM (INR) WORKFLOW
  // ---------------------------------------------------------------------------
  const initiatePayhubDeposit = async (params: {
    amountInr: string | number;
    inrToBdtRate?: number;
    existingOrderId?: string;
  }): Promise<PayhubCreateResult> => {
    const authCheck = await getVerifiedAuthUid();
    const activeUid = authCheck.uid;
    if (!activeUid || !auth?.currentUser) {
      const msg = 'Please sign in first to add money via UPI / Paytm (INR).';
      showToast('error', 'Login Required', msg);
      return { success: false, error: msg };
    }

    const parsedAmt = parseAndFormatInrAmount(params.amountInr);
    if (!parsedAmt.ok) {
      showToast('warning', 'Invalid INR Amount', parsedAmt.error);
      return { success: false, error: parsedAmt.error };
    }

    const rate = typeof params.inrToBdtRate === 'number' && params.inrToBdtRate > 0 ? params.inrToBdtRate : 1.4;
    const amountBdt = convertInrToBdt(parsedAmt.numeric, rate);
    const payhubOrderId = params.existingOrderId?.trim() || generatePayhubOrderId('2XEDEP');
    const depositId = `dep-${payhubOrderId}`;
    const depositRef = `#DEP-${payhubOrderId.slice(-6)}`;
    const now = new Date().toISOString();

    try {
      const idToken = await auth.currentUser.getIdToken();
      const apiRes = await fetch('/api/payhub/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          kind: 'deposit',
          order_id: payhubOrderId,
          amount: parsedAmt.formatted,
          amountBdt,
          inrToBdtRate: rate,
          depositId,
          redirect_url: `${window.location.origin}/`
        })
      });

      const data = await apiRes.json().catch(() => ({}));
      const safePaymentUrl = validatePayhubPaymentUrl(data?.payment_url);

      if (!apiRes.ok || !data?.status || !safePaymentUrl) {
        const msg = data?.message || 'Unable to initiate UPI / Paytm payment. Please try again.';
        showToast('error', 'PayHub Gateway Error', msg);
        return { success: false, error: msg };
      }

      const pendingDeposit: Deposit = stripUndefined({
        id: depositId,
        depositRef,
        userId: activeUid,
        amount: amountBdt,
        amountInr: parsedAmt.numeric,
        currency: 'INR',
        payhubOrderId,
        payhubTxnStatus: 'PENDING',
        paymentMethod: 'payhub',
        method: 'payhub',
        senderPhone: user?.whatsapp || user?.phone || '',
        transactionReference: payhubOrderId,
        status: 'UNPAID',
        approved: false,
        credited: false,
        createdAt: now,
        updatedAt: now
      });

      if (isFirebaseConfigured && db) {
        const cleanDeposit = stripUndefined(pendingDeposit);
        await Promise.all([
          persistDocSafe(doc(db, 'deposits', depositId), cleanDeposit, 7000, true),
          persistDocSafe(doc(db, 'users', activeUid, 'deposits', depositId), cleanDeposit, 7000, true)
        ]);
      }

      setDeposits((prev) => [pendingDeposit, ...prev.filter((d) => d.id !== depositId)]);
      safeSetStorage(`2xe_payhub_pending_${payhubOrderId}`, {
        kind: 'deposit',
        order_id: payhubOrderId,
        depositId,
        amountInr: parsedAmt.numeric,
        amountBdt,
        createdAt: now
      });

      return {
        success: true,
        order_id: payhubOrderId,
        payment_url: safePaymentUrl,
        amountInr: parsedAmt.numeric,
        amountBdt,
        deposit: pendingDeposit
      };
    } catch (err: any) {
      const msg = err?.message || 'Network error initiating UPI / Paytm payment.';
      showToast('error', 'Payment Init Failed', msg);
      return { success: false, error: msg };
    }
  };

  const initiatePayhubOrder = async (
    input: Omit<CreateOrderInput, 'paymentMethod'> & {
      amountInr: string | number;
      inrToBdtRate?: number;
      existingOrderId?: string;
    }
  ): Promise<PayhubCreateResult> => {
    const authCheck = await getVerifiedAuthUid();
    const activeUid = authCheck.uid;
    if (!activeUid || !auth?.currentUser) {
      const msg = 'Please sign in first to complete checkout via UPI / Paytm (INR).';
      showToast('error', 'Login Required', msg);
      return { success: false, error: msg };
    }

    if (user?.isBanned) {
      const msg = user.banReason || 'Your account has been suspended from placing orders.';
      showToast('error', 'Account Suspended', msg);
      return { success: false, error: msg };
    }

    const parsedAmt = parseAndFormatInrAmount(input.amountInr);
    if (!parsedAmt.ok) {
      showToast('warning', 'Invalid INR Amount', parsedAmt.error);
      return { success: false, error: parsedAmt.error };
    }

    const qty = Math.max(1, Math.floor(input.quantity || 1));
    if (isFirebaseConfigured && db) {
      try {
        const prodSnap = await fetchDocFresh(doc(db, 'products', input.gameId)).catch(() => null);
        if (prodSnap?.exists()) {
          const prodData = prodSnap.data() as Game;
          const pkgData = prodData.packages?.find((p) => p.id === input.packageId);
          const check = checkPackagePurchaseEligibility(pkgData, qty, prodData.productType);
          if (!check.eligible) {
            const msg = check.reason || 'OUT OF STOCK — This package is currently out of stock.';
            showToast('error', 'Stock Out', msg);
            return { success: false, error: msg };
          }
        }
      } catch {
        // Proceed cleanly
      }
    }

    const payhubOrderId = input.existingOrderId?.trim() || generatePayhubOrderId('2XEORD');
    const orderDocId = `ord-${payhubOrderId}`;
    const orderNumber = `#${Math.floor(1000 + Math.random() * 9000)}`;
    const rate = typeof input.inrToBdtRate === 'number' && input.inrToBdtRate > 0 ? input.inrToBdtRate : 1.4;
    const now = new Date().toISOString();

    try {
      const idToken = await auth.currentUser.getIdToken();
      const apiRes = await fetch('/api/payhub/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          kind: 'order',
          order_id: payhubOrderId,
          amount: parsedAmt.formatted,
          amountBdt: input.totalPrice,
          inrToBdtRate: rate,
          orderDocId,
          orderNumber,
          gameId: input.gameId,
          gameName: input.gameName,
          packageId: input.packageId,
          packageName: input.packageName,
          duration: input.duration,
          quantity: qty,
          redirect_url: `${window.location.origin}/`
        })
      });

      const data = await apiRes.json().catch(() => ({}));
      const safePaymentUrl = validatePayhubPaymentUrl(data?.payment_url);

      if (!apiRes.ok || !data?.status || !safePaymentUrl) {
        const msg = data?.message || 'Unable to initiate UPI / Paytm order.';
        showToast('error', 'PayHub Gateway Error', msg);
        return { success: false, error: msg };
      }

      const pendingOrder: Order = stripUndefined({
        id: orderDocId,
        orderId: orderNumber,
        clientRequestId: input.clientRequestId || payhubOrderId,
        userId: activeUid,
        customerName: input.customerName || user?.displayName || user?.name || 'Customer',
        customerEmail: input.customerEmail || user?.email || auth.currentUser.email || '',
        customerPhone: input.customerPhone,
        gameId: input.gameId,
        gameName: input.gameName,
        packageId: input.packageId,
        packageName: input.packageName,
        duration: input.duration,
        quantity: qty,
        unitPrice: input.unitPrice,
        totalPrice: input.totalPrice,
        amountInr: parsedAmt.numeric,
        currency: 'INR',
        payhubOrderId,
        payhubTxnStatus: 'PENDING',
        couponCode: input.couponCode,
        discountAmount: input.discountAmount,
        playerId: input.playerId,
        serverId: input.serverId,
        paymentMethod: 'payhub',
        transactionReference: payhubOrderId,
        paymentStatus: 'VERIFICATION_PENDING',
        deliveryStatus: 'PENDING',
        orderStatus: 'Payment Verification',
        notes: `Awaiting UPI / Paytm (₹${parsedAmt.formatted} INR) completion via PayHub.`,
        createdAt: now,
        updatedAt: now
      });

      if (isFirebaseConfigured && db) {
        const cleanOrder = stripUndefined(pendingOrder);
        const [mainWrite] = await Promise.all([
          persistDocSafe(doc(db, 'orders', orderDocId), cleanOrder, 7000, true),
          persistDocSafe(doc(db, 'users', activeUid, 'orders', orderDocId), cleanOrder, 7000, true)
        ]);
        if (!mainWrite.ok) {
          return {
            success: false,
            error: mainWrite.error || 'Could not record pending order in Firestore before redirect.'
          };
        }
      }

      setOrders((prev) => [pendingOrder, ...prev.filter((o) => o.id !== orderDocId)]);
      safeSetStorage(`2xe_payhub_pending_${payhubOrderId}`, {
        kind: 'order',
        order_id: payhubOrderId,
        orderDocId,
        orderNumber,
        amountInr: parsedAmt.numeric,
        amountBdt: input.totalPrice,
        createdAt: now
      });

      return {
        success: true,
        order_id: payhubOrderId,
        payment_url: safePaymentUrl,
        amountInr: parsedAmt.numeric,
        amountBdt: input.totalPrice,
        order: pendingOrder
      };
    } catch (err: any) {
      const msg = err?.message || 'Network error initiating UPI / Paytm order.';
      showToast('error', 'Order Init Failed', msg);
      return { success: false, error: msg };
    }
  };

  const verifyPayhubPayment = async (orderId: string): Promise<PayhubVerifyResult> => {
    const cleanOrderId = orderId.trim();
    const authCheck = await getVerifiedAuthUid();
    if (!authCheck.uid || !auth?.currentUser) {
      return {
        status: false,
        order_id: cleanOrderId,
        txnStatus: 'UNKNOWN',
        verified: false,
        alreadyFulfilled: false,
        serverFulfilled: false,
        message: 'Sign in required to verify your UPI / Paytm payment status.'
      };
    }

    try {
      const idToken = await auth.currentUser.getIdToken();
      const apiRes = await fetch('/api/payhub/check-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({ order_id: cleanOrderId })
      });

      const data = (await apiRes.json().catch(() => ({}))) as PayhubVerifyResult;

      if (data?.txnStatus === 'SUCCESS') {
        if (!data.serverFulfilled && isFirebaseConfigured && db) {
          const patchNow = new Date().toISOString();
          if (data.kind === 'deposit' && data.depositId) {
            await Promise.all([
              setDoc(
                doc(db, 'deposits', data.depositId),
                { payhubTxnStatus: 'SUCCESS', status: 'VERIFICATION_PENDING', updatedAt: patchNow },
                { merge: true }
              ).catch(() => {}),
              setDoc(
                doc(db, 'users', authCheck.uid, 'deposits', data.depositId),
                { payhubTxnStatus: 'SUCCESS', status: 'VERIFICATION_PENDING', updatedAt: patchNow },
                { merge: true }
              ).catch(() => {})
            ]);
          } else if (data.kind === 'order' && data.orderDocId) {
            await Promise.all([
              setDoc(
                doc(db, 'orders', data.orderDocId),
                {
                  payhubTxnStatus: 'SUCCESS',
                  notes: 'PayHub payment verified (SUCCESS). Ready for automated or Admin key release.',
                  updatedAt: patchNow
                },
                { merge: true }
              ).catch(() => {}),
              setDoc(
                doc(db, 'users', authCheck.uid, 'orders', data.orderDocId),
                {
                  payhubTxnStatus: 'SUCCESS',
                  notes: 'PayHub payment verified (SUCCESS). Ready for automated or Admin key release.',
                  updatedAt: patchNow
                },
                { merge: true }
              ).catch(() => {})
            ]);
          }
        }

        await Promise.all([
          refreshUserProfile().catch(() => {}),
          refreshOrdersAndDeposits().catch(() => {})
        ]);

        if (!data.alreadyFulfilled) {
          try {
            confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
          } catch {
            // ignore
          }
          showToast(
            'success',
            'UPI / Paytm Payment Verified!',
            data.message || `Order ${cleanOrderId} verified as SUCCESS.`
          );
        }
      }

      return data;
    } catch (err: any) {
      return {
        status: false,
        order_id: cleanOrderId,
        txnStatus: 'UNKNOWN',
        verified: false,
        alreadyFulfilled: false,
        serverFulfilled: false,
        message: err?.message || 'Could not reach backend to verify PayHub status.'
      };
    }
  };

  const reopenPayhubPayment = async (params: {
    orderId: string;
    amountInr: string | number;
    kind?: 'deposit' | 'order';
  }): Promise<PayhubCreateResult> => {
    const authCheck = await getVerifiedAuthUid();
    if (!authCheck.uid || !auth?.currentUser) {
      const msg = 'Please sign in first to re-open this UPI / Paytm payment link.';
      showToast('error', 'Login Required', msg);
      return { success: false, error: msg };
    }

    const parsedAmt = parseAndFormatInrAmount(params.amountInr);
    if (!parsedAmt.ok) {
      return { success: false, error: parsedAmt.error };
    }

    try {
      const idToken = await auth.currentUser.getIdToken();
      const apiRes = await fetch('/api/payhub/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          kind: params.kind || 'deposit',
          order_id: params.orderId.trim(),
          amount: parsedAmt.formatted,
          redirect_url: `${window.location.origin}/`
        })
      });

      const data = await apiRes.json().catch(() => ({}));
      const safePaymentUrl = validatePayhubPaymentUrl(data?.payment_url);

      if (!apiRes.ok || !data?.status || !safePaymentUrl) {
        const msg = data?.message || 'Could not re-open this PayHub payment link.';
        showToast('error', 'PayHub Re-open Failed', msg);
        return { success: false, error: msg };
      }

      return {
        success: true,
        order_id: data.order_id || params.orderId.trim(),
        payment_url: safePaymentUrl,
        amountInr: parsedAmt.numeric,
        amountBdt: typeof data.amountBdt === 'number' ? data.amountBdt : undefined
      };
    } catch (err: any) {
      const msg = err?.message || 'Network error re-opening PayHub payment.';
      showToast('error', 'PayHub Re-open Failed', msg);
      return { success: false, error: msg };
    }
  };

  const submitSupportTicket = async (
    ticket: Omit<SupportTicket, 'id' | 'status' | 'createdAt'>
  ): Promise<{ success: boolean; ticket?: SupportTicket }> => {
    const newTicket: SupportTicket = stripUndefined({
      ...ticket,
      userId: user?.uid || auth?.currentUser?.uid,
      id: `tick-${Date.now()}`,
      status: 'OPEN',
      createdAt: new Date().toISOString()
    });

    try {
      const existing = safeGetStorage<SupportTicket[]>('2xe_admin_tickets', []);
      safeSetStorage('2xe_admin_tickets', [newTicket, ...existing], { stripBase64: true, maxItems: 60 });
      window.dispatchEvent(new CustomEvent('2xe_ticket_added', { detail: newTicket }));
    } catch {
      // ignore
    }

    if (isFirebaseConfigured && db) {
      setDoc(doc(db, 'supportTickets', newTicket.id), newTicket, { merge: true }).catch(err => {
        console.warn('[Firestore Support Ticket Warn]:', err);
      });
    }

    showToast('success', 'Support Ticket Submitted', `Ticket ${newTicket.id} sent to our support desk.`);
    return { success: true, ticket: newTicket };
  };

  const sendCustomerLiveMessage = async (text: string): Promise<{ success: boolean; error?: string }> => {
    const trimmed = text.trim();
    if (!trimmed) return { success: false, error: 'Message cannot be empty.' };
    const authCheck = await getVerifiedAuthUid();
    const uid = authCheck.uid || activeUid;
    if (!uid) {
      const msg = 'Please log in to start a live chat with support.';
      showToast('error', 'Login Required', msg);
      return { success: false, error: msg };
    }

    const now = new Date().toISOString();
    const msgObj: LiveChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      sender: 'customer',
      senderName: user?.displayName || user?.name || 'Customer',
      text: trimmed,
      createdAt: now
    };

    setLiveChatMessages((prev) => {
      const next = [...prev, msgObj];
      safeSetStorage(`2xe_livechat_${uid}`, next, { stripBase64: true, maxItems: 100 });
      return next;
    });

    if (isFirebaseConfigured && db) {
      const threadMeta = stripUndefined({
        id: uid,
        userId: uid,
        customerName: user?.displayName || user?.name || 'Customer',
        customerEmail: user?.email || auth?.currentUser?.email || '',
        lastMessage: trimmed,
        status: 'OPEN',
        unreadAdmin: 1,
        updatedAt: now
      });
      await setDoc(doc(db, 'liveChats', uid), threadMeta, { merge: true }).catch(() => {});
      const write = await persistDocSafe(doc(db, 'liveChats', uid, 'messages', msgObj.id), msgObj, 6000, false);
      if (!write.ok) {
        return { success: false, error: write.error || 'Could not deliver chat message.' };
      }
    }

    return { success: true };
  };

  // Strictly only look up orders belonging to the active user
  const getOrderById = (queryStr: string): Order | undefined => {
    if (!user?.uid) return undefined;
    const cleanQuery = queryStr.trim().replace('#', '').toLowerCase();
    return orders.find(o =>
      o.userId === user.uid &&
      (o.orderId.replace('#', '').toLowerCase() === cleanQuery ||
        o.id.toLowerCase() === cleanQuery)
    );
  };

  const activateKeyDeviceHwid = async (keyId: string, hwid: string): Promise<{ success: boolean; error?: string }> => {
    const authCheck = await getVerifiedAuthUid();
    const activeUid = authCheck.uid || user?.uid;
    if (!activeUid) {
      return { success: false, error: 'Please log in to bind this key to your device.' };
    }
    const cleanHwid = hwid.trim().toUpperCase();
    if (!cleanHwid) {
      return { success: false, error: 'Device Hardware ID is required.' };
    }

    const target = combinedDigitalKeys.find(k => k.id === keyId);
    if (!target) {
      return { success: false, error: 'License key not found.' };
    }
    if (target.hwidStatus === 'BLOCKED') {
      return { success: false, error: 'This key has been blocked by Admin. Contact support.' };
    }
    if (target.hwidLocked && target.hwid && target.hwid !== cleanHwid) {
      return { success: false, error: `Key is locked to another device (${target.hwid}). Ask Admin to reset HWID.` };
    }

    const nowIso = new Date().toISOString();
    const expiresAtIso = target.expiresAt || computeExpiresAtFromDuration(target.duration || target.packageName);

    const updatedFields = {
      hwid: cleanHwid,
      hwidLocked: true,
      hwidStatus: 'BOUND' as const,
      boundAt: target.boundAt || nowIso,
      activatedAt: target.activatedAt || nowIso,
      expiresAt: expiresAtIso
    };

    setDigitalKeys(prev => {
      const exists = prev.some(k => k.id === keyId);
      if (exists) {
        return prev.map(k => (k.id === keyId ? { ...k, ...updatedFields } : k));
      }
      return [{ ...target, ...updatedFields }, ...prev];
    });

    if (isFirebaseConfigured && db) {
      const writeRes = await persistDocSafe(
        doc(db, 'users', activeUid, 'keys', keyId),
        stripUndefined({ ...target, ...updatedFields, userId: activeUid }),
        5000,
        true
      );
      if (!writeRes.ok) {
        return { success: false, error: writeRes.error || 'Could not bind HWID in Firestore.' };
      }
    }

    showToast('success', 'Device HWID Bound & Activated!', `Locked securely to ${cleanHwid}`);
    return { success: true };
  };

  // Strictly isolated digital keys: ONLY from this user's /keys subcollection or this user's completed orders
  const combinedDigitalKeys: DigitalCodeItem[] = React.useMemo(() => {
    if (!user?.uid) return [];
    const list: DigitalCodeItem[] = digitalKeys.filter(k => !k.userId || k.userId === user.uid);
    const existingCodes = new Set(list.map(k => k.code));

    orders.forEach(ord => {
      const ordKeys = extractOrderKeys(ord);
      if (
        ord.userId === user.uid &&
        ordKeys.length > 0 &&
        (ord.orderStatus === 'Completed' || ord.orderStatus === 'Approved' || ord.orderStatus === 'Delivered')
      ) {
        let formattedDate = 'Just now';
        try {
          const raw = ord.approvedAt || ord.createdAt;
          if (raw) formattedDate = new Date(raw).toLocaleString('en-GB');
        } catch {
          formattedDate = ord.createdAt || 'Just now';
        }

        ordKeys.forEach((singleCode, idx) => {
          if (existingCodes.has(singleCode)) return;
          list.unshift({
            id: `key-${ord.id || ord.orderId}-${idx}`,
            userId: user.uid,
            gameId: ord.gameId,
            packageId: ord.packageId,
            orderRef: ord.orderId,
            gameName: ord.gameName,
            packageName: ord.packageName,
            duration: ord.duration,
            price: ord.quantity > 1 ? Math.round(ord.totalPrice / ord.quantity) : ord.totalPrice,
            date: formattedDate,
            code: singleCode,
            status: 'COMPLETED',
            hwidStatus: 'UNBOUND',
            hwidLocked: false,
            telegramGroupUrl: 'https://t.me/official_2xe'
          });
          existingCodes.add(singleCode);
        });
      }
    });

    return list;
  }, [digitalKeys, orders, user?.uid]);

  return (
    <OrderContext.Provider
      value={{
        orders,
        deposits,
        digitalKeys: combinedDigitalKeys,
        liveFeed,
        liveChatMessages,
        isLoadingData,
        toasts,
        showToast,
        removeToast,
        createOrder,
        addDeposit,
        initiatePayhubDeposit,
        initiatePayhubOrder,
        reopenPayhubPayment,
        verifyPayhubPayment,
        updateDepositStatus,
        updateOrderStatus,
        activateKeyDeviceHwid,
        getOrderById,
        submitSupportTicket,
        sendCustomerLiveMessage,
        refreshOrdersAndDeposits
      }}
    >
      {children}
    </OrderContext.Provider>
  );
};

export const useOrder = () => {
  const context = useContext(OrderContext);
  if (!context) {
    throw new Error('useOrder must be used within an OrderProvider');
  }
  return context;
};
