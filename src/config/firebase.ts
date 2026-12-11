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

// Helper to sanitize config values against placeholders
const sanitizeConfigValue = (val: string | undefined, fallback: string): string => {
  if (!val || val.includes("YOUR_") || val.includes("your-") || val.includes("placeholder") || val.trim() === "") {
    return fallback;
  }
  return val.trim();
};

// Official Verified Firebase Project Configuration for 2XESHOP (xeshop-622db)
export const firebaseConfig = {
  apiKey: sanitizeConfigValue(import.meta.env.VITE_FIREBASE_API_KEY, "AIzaSyDX4cxKIkpBltL9Ysy1XEW_OzfJg62oFi8"),
  authDomain: sanitizeConfigValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, "xeshop-622db.firebaseapp.com"),
  projectId: sanitizeConfigValue(import.meta.env.VITE_FIREBASE_PROJECT_ID, "xeshop-622db"),
  storageBucket: sanitizeConfigValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET, "xeshop-622db.firebasestorage.app"),
  messagingSenderId: sanitizeConfigValue(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID, "959446254900"),
  appId: sanitizeConfigValue(import.meta.env.VITE_FIREBASE_APP_ID, "1:959446254900:web:26ad1fa3372438acf4d161"),
  measurementId: sanitizeConfigValue(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID, "G-MSES42JD24")
};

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
    console.warn('[2XESHOP Auth Persistence]:', err?.message);
  });

  // REAL-TIME CROSS-DEVICE FIRESTORE INITIALIZATION:
  // 1. memoryLocalCache(): eliminates stale IndexedDB disk cache so refreshes & mobile/desktop devices always sync live server state
  // 2. experimentalAutoDetectLongPolling: true ensures smooth WebSocket/WebChannel with automatic proxy/mobile fallback
  try {
    db = initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
      localCache: memoryLocalCache()
    });
  } catch (fsInitErr) {
    db = getFirestore(app);
  }

  // Firebase Storage initialization (pointing directly to verified bucket)
  storage = getStorage(app, firebaseConfig.storageBucket);

  // Cloud Functions initialization
  try {
    functions = getFunctions(app);
  } catch (fnErr) {
    console.warn('[Cloud Functions Init]:', fnErr);
  }

  console.log('[2XESHOP] Connected to verified Firebase project:', firebaseConfig.projectId);
} catch (error) {
  console.error('[2XESHOP] Error initializing Firebase:', error);
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
  db = getFirestore(app);
  storage = getStorage(app);
  functions = getFunctions(app);
}

// 1. Google Analytics 4 (Only initialized in supported browser contexts)
export const analyticsPromise: Promise<Analytics | null> = (async () => {
  if (typeof window === 'undefined') return null;
  try {
    const supported = await isAnalyticsSupported();
    if (supported && app) {
      const analyticsInstance = getAnalytics(app);
      console.log('[2XESHOP Analytics] GA4 initialized for measurement ID:', firebaseConfig.measurementId);
      return analyticsInstance;
    }
  } catch (err) {
    console.warn('[2XESHOP Analytics notice]:', err);
  }
  return null;
})();

export const logAnalyticsCustomEvent = async (eventName: string, eventParams?: Record<string, any>) => {
  try {
    const analytics = await analyticsPromise;
    if (analytics) {
      logEvent(analytics, eventName, eventParams);
    }
  } catch (e) {
    // Non-blocking
  }
};

// 2. Firebase App Check & reCAPTCHA v3 Integration
export const appCheckPromise: Promise<AppCheck | null> = (async () => {
  if (typeof window === 'undefined') return null;
  const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
  if (!recaptchaSiteKey || recaptchaSiteKey.trim() === '') {
    // App Check is optional until site key is added to Firebase Console
    return null;
  }

  try {
    // Enable debug token for local development / testing if flagged
    if (import.meta.env.DEV) {
      (self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    const appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true
    });
    console.log('[2XESHOP AppCheck] reCAPTCHA v3 App Check active.');
    return appCheckInstance;
  } catch (err) {
    console.warn('[2XESHOP AppCheck Notice]:', err);
    return null;
  }
})();

// 3. Firebase Cloud Messaging (FCM) Integration
export const messagingPromise: Promise<Messaging | null> = (async () => {
  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  try {
    const supported = await isMessagingSupported();
    if (supported && app) {
      const messagingInstance = getMessaging(app);
      return messagingInstance;
    }
  } catch (err) {
    console.warn('[2XESHOP FCM Notice]:', err);
  }
  return null;
})();

export const requestPushNotificationToken = async (): Promise<string | null> => {
  try {
    const messaging = await messagingPromise;
    if (!messaging) return null;

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      console.info('[FCM] Notification permission was not granted:', permission);
      return null;
    }

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
    const token = await getToken(messaging, vapidKey ? { vapidKey } : undefined);
    return token;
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

// 5. Server-Fresh Read Helpers (Bypass Local Cache for Cross-Device Sync)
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
    // If client is offline or permissions error
    return { 
      firestore: false, 
      auth: !!auth, 
      error: err?.message || 'Firestore connection check failed' 
    };
  }
};

export const isFirebaseConfigured = true;

export { app, auth, db, storage, googleProvider, functions };
