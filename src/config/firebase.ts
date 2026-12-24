import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported, Analytics, logEvent } from "firebase/analytics";
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  browserLocalPersistence,
  setPersistence
} from "firebase/auth";
import {
  initializeFirestore,
  memoryLocalCache,
  getFirestore,
  Firestore,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  getDocsFromServer,
  DocumentReference,
  Query,
  CollectionReference
} from "firebase/firestore";
import {
  getStorage,
  FirebaseStorage,
  ref,
  uploadBytes,
  getDownloadURL
} from "firebase/storage";
import {
  initializeAppCheck,
  ReCaptchaV3Provider,
  AppCheck
} from "firebase/app-check";
import {
  getMessaging,
  isSupported as isMessagingSupported,
  Messaging,
  getToken
} from "firebase/messaging";
import {
  getFunctions,
  Functions
} from "firebase/functions";
import appletFirebaseConfig from "../../firebase-applet-config.json";

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const FF_YT_FIREBASE_PROJECT_ID = 'ff-yt-d61b7';
const FF_YT_DEFAULT_DB_ID = '(default)';

const FF_YT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDAw7qOSu_GqidkMErfNvDGyRs4SeNgXvU',
  authDomain: 'ff-yt-d61b7.firebaseapp.com',
  projectId: FF_YT_FIREBASE_PROJECT_ID,
  storageBucket: 'ff-yt-d61b7.firebasestorage.app',
  messagingSenderId: '448099659100',
  appId: '1:448099659100:web:e0db8395cfc5e00ff52599',
  measurementId: 'G-WDMJV4N9WF',
};

function normalizeAuthDomain(raw?: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  return val.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim();
}

function normalizeFirestoreDatabaseId(raw: string | undefined, fallback: string): string {
  const val = (raw || '').trim();
  if (!val) return fallback;
  // Guard against Realtime Database URLs accidentally stored in VITE_FIREBASE_DATABASE_ID
  if (
    /^https?:\/\//i.test(val) ||
    val.includes('/') ||
    val.includes('firebaseio.com') ||
    val.includes('firebasedatabase.app')
  ) {
    return fallback;
  }
  return val;
}

const envApiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
const envAuthDomain = normalizeAuthDomain(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN);
const envProjectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();
const envAppId = (import.meta.env.VITE_FIREBASE_APP_ID || '').trim();
const envStorageBucket = (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim();
const envMessagingSenderId = (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim();
const envMeasurementId = (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '').trim();
const rawEnvDatabaseId = (import.meta.env.VITE_FIREBASE_DATABASE_ID || '').trim();

// Only accept VITE_FIREBASE_* overrides when they explicitly target ff-yt-d61b7 so stale env vars
// from older Firebase projects can never hijack Auth, Firestore, or Storage.
const hasMatchingEnv = Boolean(
  envProjectId === FF_YT_FIREBASE_PROJECT_ID && envApiKey && envAuthDomain && envAppId
);

export const isUsingCustomFirebaseEnv = hasMatchingEnv;

export const firebaseConfig = hasMatchingEnv
  ? {
      apiKey: envApiKey,
      authDomain: envAuthDomain,
      projectId: FF_YT_FIREBASE_PROJECT_ID,
      storageBucket: envStorageBucket || FF_YT_FIREBASE_CONFIG.storageBucket,
      messagingSenderId: envMessagingSenderId || FF_YT_FIREBASE_CONFIG.messagingSenderId,
      appId: envAppId,
      measurementId: envMeasurementId || FF_YT_FIREBASE_CONFIG.measurementId,
      databaseURL: undefined,
      firestoreDatabaseId: normalizeFirestoreDatabaseId(rawEnvDatabaseId, FF_YT_DEFAULT_DB_ID)
    }
  : {
      apiKey: FF_YT_FIREBASE_CONFIG.apiKey,
      authDomain: FF_YT_FIREBASE_CONFIG.authDomain,
      projectId: FF_YT_FIREBASE_CONFIG.projectId,
      storageBucket: FF_YT_FIREBASE_CONFIG.storageBucket,
      messagingSenderId: FF_YT_FIREBASE_CONFIG.messagingSenderId,
      appId: FF_YT_FIREBASE_CONFIG.appId,
      measurementId: FF_YT_FIREBASE_CONFIG.measurementId,
      databaseURL: undefined,
      firestoreDatabaseId: FF_YT_DEFAULT_DB_ID
    };

export const firestoreDatabaseId: string = firebaseConfig.firestoreDatabaseId;

let app: FirebaseApp;
let auth: Auth;
let db: Firestore;
let storage: FirebaseStorage;
let googleProvider: GoogleAuthProvider;
let functions: Functions;

try {
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);

  // Configure Google Auth Provider with interactive account selection
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({
    prompt: 'select_account'
  });
  googleProvider.addScope('email');
  googleProvider.addScope('profile');

  // Enforce browser local persistence for zero re-login latency
  setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn('[FF YT SHOP Auth Persistence]:', err?.message);
  });

  // Pass named database ID when configured; use default database for external projects
  const useNamedDb = Boolean(firestoreDatabaseId && firestoreDatabaseId !== '(default)');
  try {
    db = useNamedDb
      ? initializeFirestore(
          app,
          {
            experimentalAutoDetectLongPolling: true,
            localCache: memoryLocalCache()
          },
          firestoreDatabaseId
        )
      : initializeFirestore(app, {
          experimentalAutoDetectLongPolling: true,
          localCache: memoryLocalCache()
        });
  } catch {
    db = useNamedDb ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
  }

  storage = firebaseConfig.storageBucket
    ? getStorage(app, firebaseConfig.storageBucket)
    : getStorage(app);

  try {
    functions = getFunctions(app);
  } catch (fnErr) {
    console.warn('[Cloud Functions Init]:', fnErr);
  }

  console.log('[FF YT SHOP] Connected to Firebase project:', firebaseConfig.projectId, 'DB:', firestoreDatabaseId);
} catch (error) {
  console.error('[FF YT SHOP] Error initializing Firebase:', error);
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
  db = getFirestore(app, firestoreDatabaseId);
  storage = getStorage(app);
  functions = getFunctions(app);
}

// Structured Firestore Error Handler (surfaces operation, path, and auth context for rule diagnostics)
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup Firestore Connection Validation
async function testConnection() {
  if (typeof window === 'undefined' || !db) return;
  try {
    await getDocFromServer(doc(db, 'site_settings', 'global'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

// 1. Google Analytics 4 (only initialized when measurementId is present and supported)
export const analyticsPromise: Promise<Analytics | null> = (async () => {
  if (typeof window === 'undefined' || !firebaseConfig.measurementId) return null;
  try {
    const supported = await isAnalyticsSupported();
    if (supported && app) {
      return getAnalytics(app);
    }
  } catch (err) {
    console.warn('[FF YT SHOP Analytics notice]:', err);
  }
  return null;
})();

export const logAnalyticsCustomEvent = async (eventName: string, eventParams?: Record<string, any>) => {
  try {
    const analytics = await analyticsPromise;
    if (analytics) {
      logEvent(analytics, eventName, eventParams);
    }
  } catch {
    // Non-blocking
  }
};

// 2. Firebase App Check & reCAPTCHA v3 Integration (optional when site key configured)
export const appCheckPromise: Promise<AppCheck | null> = (async () => {
  if (typeof window === 'undefined') return null;
  const recaptchaSiteKey =
    import.meta.env.VITE_RECAPTCHA_SITE_KEY || appletFirebaseConfig.recaptchaSiteKey || '';
  if (!recaptchaSiteKey || recaptchaSiteKey.trim() === '') {
    return null;
  }

  try {
    if (import.meta.env.DEV) {
      (self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    return initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true
    });
  } catch (err) {
    console.warn('[FF YT SHOP AppCheck Notice]:', err);
    return null;
  }
})();

// 3. Firebase Cloud Messaging (FCM) Integration
export const messagingPromise: Promise<Messaging | null> = (async () => {
  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  try {
    const supported = await isMessagingSupported();
    if (supported && app) {
      return getMessaging(app);
    }
  } catch (err) {
    console.warn('[FF YT SHOP FCM Notice]:', err);
  }
  return null;
})();

export const requestPushNotificationToken = async (): Promise<string | null> => {
  try {
    const messaging = await messagingPromise;
    if (!messaging) return null;

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return null;
    }

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
    return await getToken(messaging, vapidKey ? { vapidKey } : undefined);
  } catch (err) {
    console.warn('[FCM Token Request Warning]:', err);
    return null;
  }
};

// 4. Secure Firebase Storage Payment Proof Upload Helper (fail-fast + compressed fallback)
export const uploadPaymentScreenshot = async (file: File, folderPath: string): Promise<string> => {
  try {
    if (!storage) throw new Error('Firebase Storage is not initialized');
    const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    const storageRef = ref(storage, `${folderPath}/${safeName}`);

    const uploadTask = (async () => {
      const snapshot = await uploadBytes(storageRef, file, {
        contentType: file.type || 'image/jpeg',
        customMetadata: {
          uploadedAt: new Date().toISOString()
        }
      });
      return await getDownloadURL(snapshot.ref);
    })();

    const timeoutTask = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Storage upload timed out after 3.5s')), 3500)
    );

    return await Promise.race([uploadTask, timeoutTask]);
  } catch (storageError: any) {
    console.warn('[Firebase Storage Notice]: Using compressed Firestore-safe image fallback:', storageError?.message);
    try {
      const { compressImage } = await import('../utils/imageCompressor');
      return await compressImage(file, 720, 720, 0.65);
    } catch {
      return '';
    }
  }
};

// 5. Server-Fresh Read Helpers
export const fetchDocFresh = async (docRef: DocumentReference<any>) => {
  try {
    return await getDocFromServer(docRef);
  } catch {
    return await getDoc(docRef);
  }
};

export const fetchCollectionFresh = async (q: Query<any> | CollectionReference<any>) => {
  try {
    return await getDocsFromServer(q);
  } catch {
    return await getDocs(q);
  }
};

// 6. Connectivity Health Checker
export const verifyFirebaseConnection = async (): Promise<{ firestore: boolean; auth: boolean; error?: string }> => {
  try {
    if (!db) return { firestore: false, auth: !!auth, error: 'Firestore instance missing' };
    await getDocFromServer(doc(db, 'site_settings', 'global'));
    return { firestore: true, auth: !!auth };
  } catch (err: any) {
    return {
      firestore: false,
      auth: !!auth,
      error: err?.message || 'Firestore connection check failed'
    };
  }
};

export const isFirebaseConfigured = Boolean(firebaseConfig.projectId && firebaseConfig.firestoreDatabaseId);

export { app, auth, db, storage, googleProvider, functions };
