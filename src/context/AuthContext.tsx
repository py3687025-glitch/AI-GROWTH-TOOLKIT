import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getRedirectResult,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  type IdTokenResult,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  checkIsAdminUser,
  createSavedProject,
  DEFAULT_GLOBAL_SETTINGS,
  deleteGenerationItem,
  deleteSavedProject,
  ensureUserProfile,
  fetchGlobalSettings,
  fetchMySubscriptionRequests,
  fetchUserGenerations,
  fetchUserProjects,
  getEffectiveDailyLimit,
  PLAN_LIMITS,
  recordAuthActivity,
  recordGenerationInFirestore,
  submitSubscriptionRequest,
  todayDateString,
  toggleGenerationSaved,
  updateFavoriteAndRecentTools,
  updateUserSettingsInFirestore,
} from '../lib/firestoreRepo';
import type {
  AppLanguage,
  AppTheme,
  BillingCycle,
  GenerationRecord,
  GlobalAppSettings,
  SavedProjectRecord,
  SubscriptionRequestRecord,
  UserProfile,
} from '../types';

interface AuthResult {
  ok: boolean;
  code?: string;
  message?: string;
  isAdmin?: boolean;
  needsEmailVerification?: boolean;
}

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  globalSettings: GlobalAppSettings;
  mySubRequests: SubscriptionRequestRecord[];
  generations: GenerationRecord[];
  projects: SavedProjectRecord[];
  loadingData: boolean;
  theme: AppTheme;
  language: AppLanguage;
  guestFavorites: string[];
  guestRecents: string[];
  guestDailyUsed: number;
  effectiveDailyLimit: number;
  setTheme: (next: AppTheme) => void;
  setLanguage: (next: AppLanguage) => void;
  incrementGuestUsage: () => void;
  signInWithGoogle: () => Promise<AuthResult>;
  loginWithEmail: (email: string, password: string) => Promise<AuthResult>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<AuthResult>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  changePassword: (newPassword: string, currentPassword?: string) => Promise<AuthResult>;
  resendVerification: () => Promise<AuthResult>;
  refreshAuthSession: () => Promise<AuthResult>;
  logout: () => Promise<void>;
  updateProfileInfo: (displayName: string, photoURL?: string) => Promise<void>;
  toggleFavoriteTool: (toolId: string) => Promise<void>;
  markToolVisited: (toolId: string) => Promise<void>;
  saveGeneration: (item: {
    toolId: string;
    toolName: string;
    category: string;
    promptSummary: string;
    output: string;
    tone: string;
    language: string;
  }) => Promise<void>;
  toggleSavedGeneration: (id: string, nextSaved: boolean) => Promise<void>;
  removeGeneration: (id: string) => Promise<void>;
  addProject: (project: {
    title: string;
    description: string;
    category: string;
    content: string;
    toolId: string;
  }) => Promise<void>;
  removeProject: (id: string) => Promise<void>;
  requestPlanUpgrade: (
    plan: 'pro' | 'business',
    billingCycle: BillingCycle,
    referenceNote: string,
  ) => Promise<void>;
  refreshUserData: () => Promise<void>;
  refreshGlobalSettings: () => Promise<void>;
  isFavorite: (toolId: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const LS_THEME_KEY = 'ai_toolkit_theme';
const LS_LANG_KEY = 'ai_toolkit_lang';
const LS_FAVS_KEY = 'ai_toolkit_favs';
const LS_RECENTS_KEY = 'ai_toolkit_recents';
const LS_GUEST_QUOTA_KEY = 'ai_toolkit_guest_quota';
const SS_LOGGED_UID_KEY = 'ai_toolkit_logged_uid';

function readGuestDailyCount(): number {
  try {
    const raw = localStorage.getItem(LS_GUEST_QUOTA_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date?: string; count?: number };
    if (parsed.date !== todayDateString()) return 0;
    return typeof parsed.count === 'number' && parsed.count >= 0 ? parsed.count : 0;
  } catch {
    return 0;
  }
}

function mapFirebaseAuthError(err: unknown, context: 'google' | 'email' = 'email'): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user') return 'Sign-in popup was closed before completing.';
  if (code === 'auth/cancelled-popup-request') {
    return 'Another sign-in popup is already open. Please complete or close it and try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This website domain is not yet allowed in Firebase Authentication Authorized domains.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while signing in. Please check your internet connection and try again.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using a different sign-in method.';
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported'
  ) {
    return 'Browser storage or popup sign-in is blocked in this view. Please open the site directly in a full browser tab with cookies and popups enabled.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-email'
  ) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/email-already-in-use') return 'An account with this email already exists.';
  if (code === 'auth/weak-password') return 'Password must be at least 6 characters long.';
  if (code === 'auth/operation-not-allowed') {
    return context === 'google'
      ? 'Google sign-in is not yet enabled in Firebase Console (Authentication > Sign-in method).'
      : 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication > Sign-in method).';
  }
  if (code === 'auth/requires-recent-login') {
    return 'For security, please sign out and sign back in before changing your password.';
  }
  return err instanceof Error ? err.message : 'Authentication request failed.';
}

async function extractUserIdentity(
  user: User,
  fallbackProvider?: string | null,
  forceRefresh = false,
): Promise<{
  email: string | null;
  emailVerified: boolean;
  signInProvider: string | null;
}> {
  let tokenResult: IdTokenResult | null = null;
  try {
    tokenResult = await user.getIdTokenResult(forceRefresh);
  } catch {
    // Fall back to user object and providerData when token inspection fails transiently.
  }
  const claimEmail =
    typeof tokenResult?.claims?.email === 'string' ? tokenResult.claims.email : null;
  const providerEmail =
    user.providerData.find((p) => typeof p.email === 'string' && p.email.trim().length > 0)
      ?.email ?? null;
  const email = user.email || claimEmail || providerEmail;
  const emailVerified = Boolean(
    user.emailVerified || tokenResult?.claims?.email_verified === true,
  );
  const signInProvider =
    tokenResult?.signInProvider ||
    fallbackProvider ||
    user.providerData[0]?.providerId ||
    null;

  return { email, emailVerified, signInProvider };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [globalSettings, setGlobalSettings] = useState<GlobalAppSettings>(DEFAULT_GLOBAL_SETTINGS);
  const [mySubRequests, setMySubRequests] = useState<SubscriptionRequestRecord[]>([]);
  const [generations, setGenerations] = useState<GenerationRecord[]>([]);
  const [projects, setProjects] = useState<SavedProjectRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [guestDailyUsed, setGuestDailyUsed] = useState<number>(() => readGuestDailyCount());

  const [theme, setThemeState] = useState<AppTheme>(() => {
    const saved = localStorage.getItem(LS_THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [language, setLanguageState] = useState<AppLanguage>(() => {
    const saved = localStorage.getItem(LS_LANG_KEY);
    return saved === 'hi' ? 'hi' : 'en';
  });

  const [guestFavorites, setGuestFavorites] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(LS_FAVS_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.slice(0, 50) : [];
    } catch {
      return [];
    }
  });

  const [guestRecents, setGuestRecents] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(LS_RECENTS_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
    } catch {
      return [];
    }
  });

  // Refs keep callbacks like markToolVisited reference-stable so tool workspaces never reset on profile updates.
  const firebaseUserRef = useRef<User | null>(null);
  const profileRef = useRef<UserProfile | null>(null);

  useEffect(() => {
    firebaseUserRef.current = firebaseUser;
  }, [firebaseUser]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(LS_THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(LS_LANG_KEY, language);
  }, [language]);

  const refreshGlobalSettings = useCallback(async () => {
    const settings = await fetchGlobalSettings();
    setGlobalSettings(settings);
  }, []);

  useEffect(() => {
    refreshGlobalSettings().catch(() => {});
  }, [refreshGlobalSettings]);

  const incrementGuestUsage = useCallback(() => {
    const today = todayDateString();
    setGuestDailyUsed((prev) => {
      const base = readGuestDailyCount() || prev;
      const next = base + 1;
      try {
        localStorage.setItem(LS_GUEST_QUOTA_KEY, JSON.stringify({ date: today, count: next }));
      } catch {
        // Ignore storage errors in restricted contexts.
      }
      return next;
    });
  }, []);

  const loadAuthenticatedWorkspace = useCallback(async (user: User, recordLoginIfNew: boolean) => {
    const identity = await extractUserIdentity(user);
    const resolvedEmail = identity.email || '';

    if (!identity.emailVerified) {
      setIsAdmin(false);
      setProfile({
        uid: user.uid,
        displayName: user.displayName || resolvedEmail.split('@')[0] || 'Creator',
        email: resolvedEmail,
        photoURL: user.photoURL || undefined,
        plan: 'free',
        billingCycle: 'monthly',
        dailyLimit: PLAN_LIMITS.free,
        dailyUsed: 0,
        lastUsageDate: todayDateString(),
        totalGenerations: 0,
        preferredLanguage: language,
        theme,
        favoriteToolIds: guestFavorites,
        recentToolIds: guestRecents,
        isSuspended: false,
      });
      setGenerations([]);
      setProjects([]);
      setMySubRequests([]);
      return;
    }

    setLoadingData(true);
    try {
      const adminFlag = await checkIsAdminUser(
        user.uid,
        identity.email,
        identity.emailVerified,
        identity.signInProvider,
      );
      setIsAdmin(adminFlag);

      const prof = await ensureUserProfile({
        uid: user.uid,
        displayName: user.displayName || resolvedEmail.split('@')[0] || 'Creator',
        email: resolvedEmail || 'user@example.com',
        photoURL: user.photoURL || undefined,
      });

      setProfile(prof);

      if (prof.theme === 'dark' || prof.theme === 'light') {
        setThemeState(prof.theme);
      }
      if (prof.preferredLanguage === 'en' || prof.preferredLanguage === 'hi') {
        setLanguageState(prof.preferredLanguage);
      }

      if (recordLoginIfNew) {
        try {
          if (sessionStorage.getItem(SS_LOGGED_UID_KEY) !== user.uid) {
            sessionStorage.setItem(SS_LOGGED_UID_KEY, user.uid);
            recordAuthActivity({
              uid: user.uid,
              userName: prof.displayName,
              userEmail: prof.email,
              action: 'login',
            }).catch(() => {});
          }
        } catch {
          // Ignore sessionStorage restrictions.
        }
      }

      const [gens, projs, subReqs] = await Promise.all([
        fetchUserGenerations(user.uid).catch((e) => {
          console.error('Failed to load generations:', e);
          return [];
        }),
        fetchUserProjects(user.uid).catch((e) => {
          console.error('Failed to load projects:', e);
          return [];
        }),
        fetchMySubscriptionRequests(user.uid).catch((e) => {
          console.error('Failed to load subscription requests:', e);
          return [];
        }),
      ]);
      setGenerations(gens);
      setProjects(projs);
      setMySubRequests(subReqs);
    } finally {
      setLoadingData(false);
    }
  }, [guestFavorites, guestRecents, language, theme]);

  useEffect(() => {
    getRedirectResult(auth).catch(() => {
      // Ignore transient redirect recovery errors; onAuthStateChanged handles active sessions.
    });
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      try {
        if (user) {
          await loadAuthenticatedWorkspace(user, true);
        } else {
          setIsAdmin(false);
          setProfile(null);
          setGenerations([]);
          setProjects([]);
          setMySubRequests([]);
        }
      } catch (err) {
        console.error('Failed to initialize authenticated workspace:', err);
        if (user) {
          const identity = await extractUserIdentity(user);
          const fallbackAdmin = await checkIsAdminUser(
            user.uid,
            identity.email,
            identity.emailVerified,
            identity.signInProvider,
          );
          setIsAdmin(fallbackAdmin);
          setProfile({
            uid: user.uid,
            displayName: user.displayName || identity.email?.split('@')[0] || 'Creator',
            email: identity.email || '',
            photoURL: user.photoURL || undefined,
            plan: 'free',
            billingCycle: 'monthly',
            dailyLimit: PLAN_LIMITS.free,
            dailyUsed: 0,
            lastUsageDate: todayDateString(),
            totalGenerations: 0,
            preferredLanguage: language,
            theme,
            favoriteToolIds: guestFavorites,
            recentToolIds: guestRecents,
            isSuspended: false,
          });
        }
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshUserData = useCallback(async () => {
    if (!firebaseUser) return;
    await Promise.all([
      loadAuthenticatedWorkspace(firebaseUser, false),
      refreshGlobalSettings(),
    ]);
  }, [firebaseUser, loadAuthenticatedWorkspace, refreshGlobalSettings]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    const user = firebaseUserRef.current;
    const prof = profileRef.current;
    if (user && user.emailVerified && prof) {
      setProfile((p) => (p ? { ...p, theme: next } : p));
      updateUserSettingsInFirestore(user.uid, { theme: next }).catch((e) =>
        console.error('Theme sync failed:', e),
      );
    }
  }, []);

  const setLanguage = useCallback((next: AppLanguage) => {
    setLanguageState(next);
    const user = firebaseUserRef.current;
    const prof = profileRef.current;
    if (user && user.emailVerified && prof) {
      setProfile((p) => (p ? { ...p, preferredLanguage: next } : p));
      updateUserSettingsInFirestore(user.uid, { preferredLanguage: next }).catch((e) =>
        console.error('Language sync failed:', e),
      );
    }
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<AuthResult> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const identity = await extractUserIdentity(cred.user, cred.providerId || 'google.com', true);
      const adminFlag = await checkIsAdminUser(
        cred.user.uid,
        identity.email,
        identity.emailVerified,
        identity.signInProvider,
      );
      setFirebaseUser(cred.user);
      setIsAdmin(adminFlag);
      setAuthReady(true);
      return {
        ok: true,
        isAdmin: adminFlag,
        needsEmailVerification: !identity.emailVerified,
      };
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const isTopWindow = typeof window !== 'undefined' && window.self === window.top;
      if (
        isTopWindow &&
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          if (window.location.hash.startsWith('#/auth/admin')) {
            sessionStorage.setItem('ai_toolkit_admin_redirect', '1');
          }
        } catch {
          // Ignore storage restrictions.
        }
        try {
          await signInWithRedirect(auth, googleProvider);
          return { ok: false, code, message: 'Redirecting to Google Sign-In...' };
        } catch (redirectErr) {
          return {
            ok: false,
            code: (redirectErr as { code?: string })?.code,
            message: mapFirebaseAuthError(redirectErr, 'google'),
          };
        }
      }
      return {
        ok: false,
        code,
        message: mapFirebaseAuthError(err, 'google'),
      };
    }
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await cred.user.reload().catch(() => {});
      const identity = await extractUserIdentity(cred.user, cred.providerId || 'password', true);
      const adminFlag = await checkIsAdminUser(
        cred.user.uid,
        identity.email,
        identity.emailVerified,
        identity.signInProvider,
      );
      setFirebaseUser(cred.user);
      setIsAdmin(adminFlag);
      setAuthReady(true);
      return {
        ok: true,
        isAdmin: adminFlag,
        needsEmailVerification: !identity.emailVerified,
      };
    } catch (err) {
      return {
        ok: false,
        code: (err as { code?: string })?.code,
        message: mapFirebaseAuthError(err, 'email'),
      };
    }
  }, []);

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string): Promise<AuthResult> => {
      try {
        const cleanName = name.trim().slice(0, 120) || 'Creator';
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: cleanName });
        setProfile((prev) => (prev ? { ...prev, displayName: cleanName } : prev));
        await sendEmailVerification(cred.user);
        return {
          ok: true,
          message: 'Account created. Please check your inbox to verify your email address for cloud sync.',
        };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthError(err) };
      }
    },
    [],
  );

  const requestPasswordReset = useCallback(async (email: string): Promise<AuthResult> => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return {
        ok: true,
        message: 'Password reset link sent to your email address.',
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    }
  }, []);

  const changePassword = useCallback(
    async (newPassword: string, currentPassword?: string): Promise<AuthResult> => {
      const user = auth.currentUser;
      if (!user) {
        return { ok: false, message: 'You must be signed in to update your password.' };
      }
      if (newPassword.length < 6) {
        return { ok: false, message: 'New password must be at least 6 characters long.' };
      }
      try {
        const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
        if (hasPasswordProvider) {
          if (currentPassword && user.email) {
            const cred = EmailAuthProvider.credential(user.email, currentPassword);
            await reauthenticateWithCredential(user, cred);
          }
          await updatePassword(user, newPassword);
          return { ok: true, message: 'Password updated successfully.' };
        }
        if (user.email) {
          const cred = EmailAuthProvider.credential(user.email, newPassword);
          await linkWithCredential(user, cred);
          return {
            ok: true,
            message: 'Admin email password set! You can now sign in with email and password or Google.',
          };
        }
        return { ok: false, message: 'Could not determine account email to update password.' };
      } catch (err) {
        return { ok: false, message: mapFirebaseAuthError(err) };
      }
    },
    [],
  );

  const resendVerification = useCallback(async (): Promise<AuthResult> => {
    if (!auth.currentUser) {
      return { ok: false, message: 'Sign in first to verify your email.' };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true, message: 'Verification email sent.' };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    }
  }, []);

  const refreshAuthSession = useCallback(async (): Promise<AuthResult> => {
    const user = auth.currentUser;
    if (!user) {
      return { ok: false, message: 'Please sign in again to continue.' };
    }
    try {
      await user.reload();
      const identity = await extractUserIdentity(user, undefined, true);
      const adminFlag = await checkIsAdminUser(
        user.uid,
        identity.email,
        identity.emailVerified,
        identity.signInProvider,
      );
      setFirebaseUser(user);
      setIsAdmin(adminFlag);
      if (identity.emailVerified) {
        await loadAuthenticatedWorkspace(user, true);
      }
      return {
        ok: true,
        isAdmin: adminFlag,
        needsEmailVerification: !identity.emailVerified,
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    }
  }, [loadAuthenticatedWorkspace]);

  const logout = useCallback(async () => {
    const user = firebaseUserRef.current || auth.currentUser;
    const prof = profileRef.current;
    if (user && user.emailVerified) {
      await Promise.race([
        recordAuthActivity({
          uid: user.uid,
          userName: prof?.displayName || user.displayName || user.email?.split('@')[0] || 'Creator',
          userEmail: prof?.email || user.email || 'user@example.com',
          action: 'logout',
        }).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    }
    try {
      sessionStorage.removeItem(SS_LOGGED_UID_KEY);
      sessionStorage.removeItem('ai_toolkit_instant_answer');
      sessionStorage.removeItem('ai_creator_doubt_messages');
      sessionStorage.removeItem('ai_toolkit_post_login_hash');
      for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith('ai_toolkit_out_')) {
          sessionStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage errors.
    }
    try {
      await signOut(auth);
    } finally {
      setIsAdmin(false);
      setProfile(null);
      setFirebaseUser(null);
    }
  }, []);

  const updateProfileInfo = useCallback(
    async (displayName: string, photoURL?: string) => {
      const user = firebaseUserRef.current;
      if (!user) return;
      await updateProfile(user, {
        displayName: displayName.trim().slice(0, 120),
        photoURL: photoURL?.trim() || undefined,
      });
      if (user.emailVerified) {
        await updateUserSettingsInFirestore(user.uid, {
          displayName,
          photoURL: photoURL?.trim() || undefined,
        });
      }
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: displayName.trim().slice(0, 120),
              photoURL: photoURL?.trim() || prev.photoURL,
            }
          : prev,
      );
    },
    [],
  );

  const toggleFavoriteTool = useCallback(async (toolId: string) => {
    const user = firebaseUserRef.current;
    const prof = profileRef.current;
    if (user && user.emailVerified && prof) {
      const exists = prof.favoriteToolIds.includes(toolId);
      const nextFavs = exists
        ? prof.favoriteToolIds.filter((id) => id !== toolId)
        : [toolId, ...prof.favoriteToolIds].slice(0, 50);
      setProfile((p) => (p ? { ...p, favoriteToolIds: nextFavs } : p));
      await updateFavoriteAndRecentTools(user.uid, nextFavs, prof.recentToolIds);
      return;
    }
    setGuestFavorites((prev) => {
      const exists = prev.includes(toolId);
      const next = exists ? prev.filter((id) => id !== toolId) : [toolId, ...prev].slice(0, 50);
      localStorage.setItem(LS_FAVS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const markToolVisited = useCallback(async (toolId: string) => {
    const user = firebaseUserRef.current;
    const prof = profileRef.current;
    if (user && user.emailVerified && prof) {
      if (prof.recentToolIds[0] === toolId) return;
      const nextRecents = [toolId, ...prof.recentToolIds.filter((id) => id !== toolId)].slice(0, 20);
      setProfile((p) => (p ? { ...p, recentToolIds: nextRecents } : p));
      await updateFavoriteAndRecentTools(user.uid, prof.favoriteToolIds, nextRecents);
      return;
    }
    setGuestRecents((prev) => {
      if (prev[0] === toolId) return prev;
      const next = [toolId, ...prev.filter((id) => id !== toolId)].slice(0, 20);
      localStorage.setItem(LS_RECENTS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const saveGeneration = useCallback(
    async (item: {
      toolId: string;
      toolName: string;
      category: string;
      promptSummary: string;
      output: string;
      tone: string;
      language: string;
    }) => {
      const user = firebaseUserRef.current;
      const prof = profileRef.current;
      if (!user || !user.emailVerified || !prof) {
        return;
      }
      const created = await recordGenerationInFirestore(prof, item);
      const today = todayDateString();
      setGenerations((prev) => [created, ...prev].slice(0, 50));
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              dailyUsed: prev.lastUsageDate === today ? prev.dailyUsed + 1 : 1,
              lastUsageDate: today,
              totalGenerations: prev.totalGenerations + 1,
              recentToolIds: [
                item.toolId,
                ...prev.recentToolIds.filter((id) => id !== item.toolId),
              ].slice(0, 20),
            }
          : prev,
      );
    },
    [],
  );

  const toggleSavedGeneration = useCallback(async (id: string, nextSaved: boolean) => {
    const user = firebaseUserRef.current;
    if (!user || !user.emailVerified) return;
    setGenerations((prev) => prev.map((g) => (g.id === id ? { ...g, isSaved: nextSaved } : g)));
    await toggleGenerationSaved(user.uid, id, nextSaved);
  }, []);

  const removeGeneration = useCallback(async (id: string) => {
    const user = firebaseUserRef.current;
    if (!user || !user.emailVerified) return;
    setGenerations((prev) => prev.filter((g) => g.id !== id));
    await deleteGenerationItem(user.uid, id);
  }, []);

  const addProject = useCallback(
    async (project: {
      title: string;
      description: string;
      category: string;
      content: string;
      toolId: string;
    }) => {
      const user = firebaseUserRef.current;
      if (!user || !user.emailVerified) return;
      const created = await createSavedProject(user.uid, project);
      setProjects((prev) => [created, ...prev]);
    },
    [],
  );

  const removeProject = useCallback(async (id: string) => {
    const user = firebaseUserRef.current;
    if (!user || !user.emailVerified) return;
    setProjects((prev) => prev.filter((p) => p.id !== id));
    await deleteSavedProject(user.uid, id);
  }, []);

  const requestPlanUpgrade = useCallback(
    async (plan: 'pro' | 'business', billingCycle: BillingCycle, referenceNote: string) => {
      const user = firebaseUserRef.current;
      const prof = profileRef.current;
      if (!user || !user.emailVerified || !prof) {
        throw new Error('Verified sign-in required.');
      }
      const created = await submitSubscriptionRequest({
        uid: user.uid,
        userName: prof.displayName,
        userEmail: prof.email,
        requestedPlan: plan,
        billingCycle,
        referenceNote,
      });
      setMySubRequests((prev) => [created, ...prev]);
    },
    [],
  );

  const isFavorite = useCallback(
    (toolId: string) => {
      if (profile) return profile.favoriteToolIds.includes(toolId);
      return guestFavorites.includes(toolId);
    },
    [guestFavorites, profile],
  );

  const effectiveDailyLimit = useMemo(
    () => getEffectiveDailyLimit(profile, globalSettings, isAdmin),
    [profile, globalSettings, isAdmin],
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        isAdmin,
        globalSettings,
        mySubRequests,
        generations,
        projects,
        loadingData,
        theme,
        language,
        guestFavorites,
        guestRecents,
        guestDailyUsed,
        effectiveDailyLimit,
        setTheme,
        setLanguage,
        incrementGuestUsage,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        requestPasswordReset,
        changePassword,
        resendVerification,
        refreshAuthSession,
        logout,
        updateProfileInfo,
        toggleFavoriteTool,
        markToolVisited,
        saveGeneration,
        toggleSavedGeneration,
        removeGeneration,
        addProject,
        removeProject,
        requestPlanUpgrade,
        refreshUserData,
        refreshGlobalSettings,
        isFavorite,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
