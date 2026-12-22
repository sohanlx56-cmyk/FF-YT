import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { UserProfile } from '../types';
import { auth, db, firebaseConfig, isFirebaseConfigured, googleProvider, logAnalyticsCustomEvent, fetchDocFresh } from '../config/firebase';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  sendPasswordResetEmail,
  updateProfile as updateFirebaseProfile,
  User as FirebaseUser
} from 'firebase/auth';
import { doc, setDoc, updateDoc, onSnapshot } from 'firebase/firestore';
import { resolveWalletBalance } from '../utils/syncHelpers';
import { safeGetStorage, safeSetStorage } from '../utils/safeStorage';

export interface RegisterPayload {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  phone: string;
  password?: string;
  whatsapp?: string;
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isFirebaseLive: boolean;
  redirectError: string | null;
  clearRedirectError: () => void;
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  registerCustomer: (data: RegisterPayload) => Promise<{ success: boolean; error?: string }>;
  register: (name: string, email: string, phone: string, pass: string, refCode?: string) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogle: () => Promise<{ success: boolean; error?: string; redirecting?: boolean }>;
  sendPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateBalance: (delta: number) => void;
  updateUserProfile: (data: Partial<UserProfile>) => void;
  saveWhatsAppNumber: (whatsapp: string) => Promise<void>;
  refreshUserProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Safe server-fresh doc reader that distinguishes between "missing doc" vs "network timeout/error"
const fetchDocSafe = async (
  docRef: any,
  timeoutMs = 5000
): Promise<{ exists: boolean; data: any | null; failed?: boolean }> => {
  try {
    const fetchPromise = fetchDocFresh(docRef);
    const timeoutPromise = new Promise<{ __timeout: true }>((resolve) =>
      setTimeout(() => resolve({ __timeout: true }), timeoutMs)
    );
    const result = (await Promise.race([fetchPromise, timeoutPromise])) as any;
    if (result && result.__timeout) {
      return { exists: false, data: null, failed: true };
    }
    if (result && typeof result.exists === 'function') {
      if (result.exists()) {
        return { exists: true, data: result.data() };
      }
      return { exists: false, data: null, failed: false };
    }
    return { exists: false, data: null, failed: true };
  } catch (e) {
    console.warn('[Fresh Firestore Read Notice]:', e);
    return { exists: false, data: null, failed: true };
  }
};

// Map Firebase Auth error codes to clear, actionable messages
const mapFirebaseAuthError = (err: any): string => {
  const code = err?.code || '';
  const msg = err?.message || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    const activeProject = firebaseConfig.projectId || 'unknown';
    const activeDomain = firebaseConfig.authDomain || 'unknown';
    return `Google/Auth domain "${host}" is not authorized for Firebase project "${activeProject}" (authDomain: ${activeDomain}). If using a custom domain, add "${host}" under Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google Sign-In window was closed before completing login. Please try again and select your Gmail account.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the Google Sign-In popup. Redirecting to Google account chooser...';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using password login. Please sign in with Email & Password.';
  }
  if (code === 'auth/user-not-found' || code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
    return 'Invalid email or password. Please verify your credentials or register a new account.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'This email is already registered. Please login with your existing account.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/weak-password') {
    return 'Password is too weak. Please use at least 6 characters.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many failed attempts. Please wait a minute and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error. Please check your mobile data or Wi-Fi connection and retry.';
  }
  if (code === 'auth/api-key-not-valid' || msg.includes('api-key-not-valid')) {
    return 'Firebase API Key is invalid or restricted for this domain. Check Firebase Console API key restrictions.';
  }
  return msg ? msg.replace(/^Firebase:\s*/i, '') : 'Authentication failed. Please try again.';
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Restore session instantly from local storage cache if previously authenticated
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const isAuthExplicitlyActive = localStorage.getItem('2xe_auth_active') === 'true';
      if (!isAuthExplicitlyActive) return null;
      const parsed = safeGetStorage<UserProfile | null>('2xe_user', null);
      if (parsed) {
        if (parsed.isBanned) {
          localStorage.removeItem('2xe_auth_active');
          localStorage.removeItem('2xe_user');
          return null;
        }
        if (typeof parsed.balance !== 'number') {
          parsed.balance = 0;
        }
        return parsed;
      }
    } catch {
      return null;
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [redirectError, setRedirectError] = useState<string | null>(null);
  const isFirebaseLive = isFirebaseConfigured && auth !== null;

  // Guard to prevent redundant duplicate onAuthStateChanged calls during manual login/registration
  const isAuthenticatingRef = useRef<boolean>(false);
  const userUidRef = useRef<string | undefined>(user?.uid);
  userUidRef.current = user?.uid;
  const lastProfileSyncRef = useRef<number>(0);

  useEffect(() => {
    if (user) {
      safeSetStorage('2xe_user', user, { stripBase64: true });
      safeSetStorage('2xe_auth_active', 'true', { stripBase64: false });
    } else {
      try {
        localStorage.removeItem('2xe_user');
      } catch {
        // ignore
      }
    }
  }, [user]);

  // Helper to hydrate & sync a verified Firebase user to Firestore + local state
  const hydrateFirebaseUser = async (fbUser: FirebaseUser): Promise<{ profile: UserProfile | null; banned?: boolean }> => {
    const fullName = fbUser.displayName || fbUser.email?.split('@')[0] || 'Gamer';
    const [fName, ...rest] = fullName.split(' ');
    const lName = rest.join(' ');
    const uid = fbUser.uid;

    let firestoreData: any = null;
    if (db) {
      const lookup = await fetchDocSafe(doc(db, 'users', uid), 3500);
      firestoreData = lookup.data;

      if (firestoreData?.isBanned) {
        await signOut(auth).catch(() => {});
        localStorage.removeItem('2xe_auth_active');
        localStorage.removeItem('2xe_user');
        return { profile: null, banned: true };
      }

      // Create the user document ONLY if Firestore explicitly confirms the document does not exist yet
      if (!lookup.exists && !lookup.failed) {
        firestoreData = {
          uid,
          name: fullName,
          displayName: fullName,
          firstName: fName || 'Gamer',
          lastName: lName || '',
          username: fbUser.email ? fbUser.email.split('@')[0] : 'gamer',
          email: fbUser.email || '',
          phone: fbUser.phoneNumber || '',
          whatsapp: '',
          avatar: fbUser.photoURL || '',
          balance: 0,
          walletBalance: 0,
          totalOrders: 0,
          totalSpent: 0,
          rewardPoints: 0,
          role: fbUser.email === 'sohan647644@gmail.com' ? 'admin' : 'customer',
          createdAt: new Date().toISOString()
        };
        await setDoc(doc(db, 'users', uid), firestoreData, { merge: true }).catch(console.warn);
      } else if (lookup.exists && fbUser.photoURL && !firestoreData?.avatar) {
        setDoc(doc(db, 'users', uid), { avatar: fbUser.photoURL }, { merge: true }).catch(() => {});
      }
    }

    const syncedBal = resolveWalletBalance(firestoreData);
    const resolvedUser: UserProfile = {
      id: uid,
      uid,
      name: firestoreData?.name || fullName,
      displayName: firestoreData?.displayName || firestoreData?.name || fullName,
      firstName: firestoreData?.firstName || fName || 'Valued',
      lastName: firestoreData?.lastName || lName || '',
      username: firestoreData?.username || fbUser.email?.split('@')[0] || 'gamer',
      email: fbUser.email || firestoreData?.email || '',
      phone: firestoreData?.phone || fbUser.phoneNumber || '',
      whatsapp: firestoreData?.whatsapp || firestoreData?.phone || '',
      avatar: firestoreData?.avatar || fbUser.photoURL || '',
      balance: syncedBal,
      walletBalance: syncedBal,
      totalOrders: typeof firestoreData?.totalOrders === 'number' ? firestoreData.totalOrders : 0,
      totalSpent: typeof firestoreData?.totalSpent === 'number' ? firestoreData.totalSpent : 0,
      rewardPoints: typeof firestoreData?.rewardPoints === 'number' ? firestoreData.rewardPoints : 0,
      role: (fbUser.email === 'sohan647644@gmail.com' ? 'admin' : (firestoreData?.role || 'customer')) as any,
      resellerTier: firestoreData?.resellerTier,
      resellerDiscountPercent: firestoreData?.resellerDiscountPercent,
      createdAt: firestoreData?.createdAt || new Date().toISOString(),
      isBanned: !!firestoreData?.isBanned
    };

    safeSetStorage('2xe_auth_active', 'true', { stripBase64: false });
    safeSetStorage('2xe_user', resolvedUser, { stripBase64: true });
    setUser(resolvedUser);

    return { profile: resolvedUser };
  };

  // Handle Google Mobile OAuth Redirect Result upon page return
  useEffect(() => {
    if (!isFirebaseLive || !auth) return;
    let isCancelled = false;

    const pendingRedirect = sessionStorage.getItem('2xe_google_redirect_pending') === 'true';
    if (pendingRedirect) {
      setIsLoading(true);
    }

    getRedirectResult(auth)
      .then(async (result) => {
        if (isCancelled) return;
        sessionStorage.removeItem('2xe_google_redirect_pending');
        if (result?.user) {
          isAuthenticatingRef.current = true;
          const hydrated = await hydrateFirebaseUser(result.user);
          if (!isCancelled) {
            if (hydrated.banned) {
              setRedirectError('This account has been suspended by an administrator.');
            } else {
              logAnalyticsCustomEvent('login', { method: 'google_redirect' });
            }
          }
          setTimeout(() => {
            isAuthenticatingRef.current = false;
          }, 500);
        }
      })
      .catch((err) => {
        if (isCancelled) return;
        sessionStorage.removeItem('2xe_google_redirect_pending');
        console.warn('[Google Redirect Result Error]:', err?.code, err?.message);
        if (pendingRedirect) {
          setRedirectError(mapFirebaseAuthError(err));
        }
      })
      .finally(() => {
        if (!isCancelled && pendingRedirect) {
          setIsLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [isFirebaseLive]);

  // Persist Firebase Auth session reliably across page refreshes & clear stale local state on sign-out
  useEffect(() => {
    if (!isFirebaseLive || !auth) return;
    let isCancelled = false;

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (isCancelled || isAuthenticatingRef.current) return;

      if (fbUser) {
        if (userUidRef.current !== fbUser.uid) {
          const hydrated = await hydrateFirebaseUser(fbUser);
          if (!isCancelled && hydrated.banned) {
            setRedirectError('Your account has been suspended. Please contact support.');
            setUser(null);
          }
        }
      } else {
        const isRedirectPending = sessionStorage.getItem('2xe_google_redirect_pending') === 'true';
        if (!isRedirectPending) {
          try {
            localStorage.removeItem('2xe_auth_active');
            localStorage.removeItem('2xe_user');
          } catch {
            // ignore
          }
          setUser(null);
        }
      }
    });

    return () => {
      isCancelled = true;
      unsubscribe();
    };
  }, [isFirebaseLive]);

  // Helper to apply live user document only if fields changed (stops cascading re-renders)
  const applyLiveUserFields = (prev: UserProfile | null, targetUid: string, liveData: any): UserProfile | null => {
    if (!prev || prev.uid !== targetUid) return prev;
    const hasBal = typeof liveData.walletBalance === 'number' || typeof liveData.balance === 'number';
    const nextBal = hasBal ? resolveWalletBalance(liveData) : prev.balance;
    const nextName = liveData.name || prev.name;
    const nextDisplayName = liveData.displayName || liveData.name || prev.displayName;
    const nextTotalOrders = typeof liveData.totalOrders === 'number' ? liveData.totalOrders : prev.totalOrders;
    const nextTotalSpent = typeof liveData.totalSpent === 'number' ? liveData.totalSpent : prev.totalSpent;
    const nextRole = liveData.role || prev.role;
    const nextTier = liveData.resellerTier;
    const nextDiscount = liveData.resellerDiscountPercent;
    const nextWhatsapp = liveData.whatsapp !== undefined ? liveData.whatsapp : prev.whatsapp;

    if (
      prev.name === nextName &&
      prev.displayName === nextDisplayName &&
      prev.balance === nextBal &&
      prev.walletBalance === nextBal &&
      prev.totalOrders === nextTotalOrders &&
      prev.totalSpent === nextTotalSpent &&
      prev.role === nextRole &&
      prev.resellerTier === nextTier &&
      prev.resellerDiscountPercent === nextDiscount &&
      prev.whatsapp === nextWhatsapp &&
      prev.isBanned === false
    ) {
      return prev;
    }

    return {
      ...prev,
      name: nextName,
      displayName: nextDisplayName,
      balance: nextBal,
      walletBalance: nextBal,
      totalOrders: nextTotalOrders,
      totalSpent: nextTotalSpent,
      role: nextRole,
      resellerTier: nextTier,
      resellerDiscountPercent: nextDiscount,
      whatsapp: nextWhatsapp,
      isBanned: false
    };
  };

  // Manual or focus-triggered fresh server profile pull
  const refreshUserProfile = async (): Promise<void> => {
    if (!isFirebaseLive || !db) return;
    const targetUid = auth?.currentUser?.uid || userUidRef.current;
    if (!targetUid) return;
    lastProfileSyncRef.current = Date.now();
    const lookup = await fetchDocSafe(doc(db, 'users', targetUid), 5000);
    if (!lookup.exists || !lookup.data) return;
    const liveData = lookup.data;
    if (liveData.isBanned) {
      try {
        localStorage.removeItem('2xe_auth_active');
        localStorage.removeItem('2xe_user');
      } catch {
        // ignore
      }
      setUser(null);
      setRedirectError(liveData.banReason ? `Account suspended: ${liveData.banReason}` : 'Your account has been suspended by Admin.');
      if (auth) signOut(auth).catch(() => {});
      return;
    }
    setUser(prev => applyLiveUserFields(prev, targetUid, liveData));
  };

  // Live onSnapshot listener + throttled tab-focus pull for active user document
  useEffect(() => {
    if (!isFirebaseLive || !db || !user?.uid) return;
    const activeTargetUid = user.uid;
    let isCancelled = false;
    let unsub: () => void = () => {};

    try {
      const userRef = doc(db, 'users', activeTargetUid);
      refreshUserProfile().catch(() => {});

      unsub = onSnapshot(userRef, (snap) => {
        if (isCancelled || !snap.exists()) return;
        const liveData = snap.data();
        if (liveData.isBanned) {
          try {
            localStorage.removeItem('2xe_auth_active');
            localStorage.removeItem('2xe_user');
          } catch {
            // ignore
          }
          setUser(null);
          setRedirectError(liveData.banReason ? `Account suspended: ${liveData.banReason}` : 'Your account has been suspended by Admin.');
          if (auth) signOut(auth).catch(() => {});
          return;
        }

        setUser(prev => applyLiveUserFields(prev, activeTargetUid, liveData));
      }, (err) => console.warn('[User onSnapshot Warn]:', err));
    } catch (e) {
      console.warn('[User onSnapshot setup error]:', e);
    }

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastProfileSyncRef.current > 5000) {
        refreshUserProfile().catch(() => {});
      }
    };
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    return () => {
      isCancelled = true;
      unsub();
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [isFirebaseLive, user?.uid]);

  // LIGHTNING-FAST Email + Password Login
  const login = async (email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);
    isAuthenticatingRef.current = true;

    try {
      if (isFirebaseLive && auth) {
        try {
          const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
          const hydrated = await hydrateFirebaseUser(cred.user);
          if (hydrated.banned) {
            return { success: false, error: 'Your account has been suspended. Please contact support.' };
          }
          logAnalyticsCustomEvent('login', { method: 'email_password' });
          return { success: true };
        } catch (firebaseErr: any) {
          console.warn('[Firebase Auth Login]:', firebaseErr.code, firebaseErr.message);
          return { success: false, error: mapFirebaseAuthError(firebaseErr) };
        }
      }

      return { success: false, error: 'Firebase Authentication is not configured.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Login failed. Please check credentials.' };
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        isAuthenticatingRef.current = false;
      }, 500);
    }
  };

  // LIGHTNING-FAST Customer Registration with STRICT zero balance (balance: 0)
  const registerCustomer = async (data: RegisterPayload): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);
    isAuthenticatingRef.current = true;

    try {
      const fullName = `${data.firstName.trim()} ${data.lastName.trim()}`.trim();

      if (isFirebaseLive && auth) {
        try {
          const cred = await createUserWithEmailAndPassword(auth, data.email.trim(), data.password || '');
          const createdUid = cred.user.uid;

          const userDoc: UserProfile = {
            id: createdUid,
            uid: createdUid,
            name: fullName,
            displayName: fullName,
            firstName: data.firstName.trim(),
            lastName: data.lastName.trim(),
            username: data.username.trim(),
            email: data.email.trim(),
            phone: data.phone.trim(),
            whatsapp: data.whatsapp || data.phone.trim(),
            balance: 0,
            walletBalance: 0,
            totalOrders: 0,
            totalSpent: 0,
            rewardPoints: 0,
            role: data.email.trim().toLowerCase() === 'sohan647644@gmail.com' ? 'admin' : 'customer',
            createdAt: new Date().toISOString()
          };

          // Non-blocking background profile update + Firestore save
          Promise.allSettled([
            updateFirebaseProfile(cred.user, { displayName: fullName }),
            db ? setDoc(doc(db, 'users', createdUid), userDoc, { merge: true }) : Promise.resolve()
          ]).catch(console.warn);

          safeSetStorage('2xe_auth_active', 'true', { stripBase64: false });
          safeSetStorage('2xe_user', userDoc, { stripBase64: true });
          setUser(userDoc);
          logAnalyticsCustomEvent('sign_up', { method: 'email_password' });
          return { success: true };
        } catch (firebaseErr: any) {
          console.warn('[Firebase Registration Notice]:', firebaseErr.code, firebaseErr.message);
          return { success: false, error: mapFirebaseAuthError(firebaseErr) };
        }
      }

      return { success: false, error: 'Firebase Authentication is not configured.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Registration failed.' };
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        isAuthenticatingRef.current = false;
      }, 500);
    }
  };

  // Compatibility helper
  const register = async (name: string, email: string, phone: string, pass: string, _refCode?: string) => {
    const parts = name.trim().split(' ');
    const firstName = parts[0] || name;
    const lastName = parts.slice(1).join(' ') || '';
    const username = email.split('@')[0] || name.toLowerCase().replace(/\s+/g, '');
    return registerCustomer({
      firstName,
      lastName,
      username,
      email,
      phone,
      password: pass
    });
  };

  // REAL Google Sign-In: uses customer's real phone/desktop Gmail account selector + automatic mobile redirect fallback
  const loginWithGoogle = async (): Promise<{ success: boolean; error?: string; redirecting?: boolean }> => {
    setIsLoading(true);
    setRedirectError(null);
    isAuthenticatingRef.current = true;

    try {
      if (!isFirebaseLive || !auth || !googleProvider) {
        return { success: false, error: 'Firebase Authentication is not initialized.' };
      }

      // Always force real Google account picker so customers can select any Gmail on their phone
      googleProvider.setCustomParameters({
        prompt: 'select_account'
      });

      const res = await signInWithPopup(auth, googleProvider);
      const hydrated = await hydrateFirebaseUser(res.user);
      if (hydrated.banned) {
        return { success: false, error: 'This account has been suspended by the administrator.' };
      }

      logAnalyticsCustomEvent('login', { method: 'google_popup' });
      return { success: true };
    } catch (err: any) {
      console.warn('[Google Sign-in Notice]:', err?.code, err?.message);
      const code = err?.code || '';

      // Mobile browsers / WebViews often block popups — automatically trigger Google Redirect flow so customer can pick their phone Gmail!
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          sessionStorage.setItem('2xe_google_redirect_pending', 'true');
          await signInWithRedirect(auth, googleProvider);
          return { success: false, redirecting: true };
        } catch (redirErr: any) {
          sessionStorage.removeItem('2xe_google_redirect_pending');
          return { success: false, error: mapFirebaseAuthError(redirErr) };
        }
      }

      return { success: false, error: mapFirebaseAuthError(err) };
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        isAuthenticatingRef.current = false;
      }, 500);
    }
  };

  // Real Firebase Password Reset Email
  const sendPasswordReset = async (email: string): Promise<{ success: boolean; error?: string }> => {
    if (!isFirebaseLive || !auth) {
      return { success: false, error: 'Firebase Auth is not initialized.' };
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { success: true };
    } catch (err: any) {
      return { success: false, error: mapFirebaseAuthError(err) };
    }
  };

  // Explicit User Logout
  const logout = async (): Promise<void> => {
    localStorage.removeItem('2xe_auth_active');
    localStorage.removeItem('2xe_user');
    setUser(null);
    if (isFirebaseLive && auth) {
      try {
        await signOut(auth);
      } catch (e) {
        console.error('[Firebase SignOut Error]:', e);
      }
    }
  };

  // Update customer balance & permanently sync to Firestore (keeps balance & walletBalance identical)
  const updateBalance = (delta: number) => {
    setUser(prev => {
      if (!prev) return null;
      const newBal = Math.max(0, (prev.balance || 0) + delta);
      const updated = {
        ...prev,
        balance: newBal,
        walletBalance: newBal,
        totalSpent: delta < 0 ? (prev.totalSpent || 0) + Math.abs(delta) : (prev.totalSpent || 0),
        totalOrders: delta < 0 ? (prev.totalOrders || 0) + 1 : (prev.totalOrders || 0)
      };
      
      safeSetStorage('2xe_user', updated, { stripBase64: true });

      if (isFirebaseLive && db && prev.uid) {
        updateDoc(doc(db, 'users', prev.uid), {
          balance: newBal,
          walletBalance: newBal,
          totalSpent: updated.totalSpent,
          totalOrders: updated.totalOrders
        }).catch(err => console.warn('[Balance update sync warn]:', err));
      }

      return updated;
    });
  };

  // Update non-financial profile details safely & sync to Firestore
  const updateUserProfile = (data: Partial<UserProfile>) => {
    const safeUpdates: Partial<UserProfile> = {};
    if (data.name !== undefined) safeUpdates.name = data.name;
    if (data.displayName !== undefined) safeUpdates.displayName = data.displayName;
    if (data.firstName !== undefined) safeUpdates.firstName = data.firstName;
    if (data.lastName !== undefined) safeUpdates.lastName = data.lastName;
    if (data.username !== undefined) safeUpdates.username = data.username;
    if (data.phone !== undefined) safeUpdates.phone = data.phone;
    if (data.whatsapp !== undefined) safeUpdates.whatsapp = data.whatsapp;
    if (data.avatar !== undefined) safeUpdates.avatar = data.avatar;

    setUser(prev => {
      if (!prev) return null;
      const updated = { ...prev, ...safeUpdates };
      safeSetStorage('2xe_user', updated, { stripBase64: true });
      if (isFirebaseLive && db && prev.uid && Object.keys(safeUpdates).length > 0) {
        updateDoc(doc(db, 'users', prev.uid), safeUpdates as any).catch(err => console.warn('[Profile sync warn]:', err));
      }
      return updated;
    });
  };

  // Save WhatsApp number & sync to Firestore
  const saveWhatsAppNumber = async (whatsapp: string) => {
    const cleanNumber = whatsapp.trim();
    if (!cleanNumber) return;
    setUser(prev => {
      if (!prev) return null;
      const updated = { ...prev, whatsapp: cleanNumber };
      safeSetStorage('2xe_user', updated, { stripBase64: true });
      if (isFirebaseLive && db && prev.uid) {
        updateDoc(doc(db, 'users', prev.uid), { whatsapp: cleanNumber }).catch(e => console.warn(e));
      }
      return updated;
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        isFirebaseLive,
        redirectError,
        clearRedirectError: () => setRedirectError(null),
        login,
        registerCustomer,
        register,
        loginWithGoogle,
        sendPasswordReset,
        logout,
        updateBalance,
        updateUserProfile,
        saveWhatsAppNumber,
        refreshUserProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
