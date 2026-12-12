import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { DEFAULT_ENABLED_UPI_APPS, isValidUpiId } from './upiUtils';
import type {
  AppLanguage,
  AppTheme,
  AuthActivityLogRecord,
  BillingCycle,
  ContactMessageRecord,
  GenerationRecord,
  GlobalAppSettings,
  NewsletterSubscriberRecord,
  PlanTier,
  SavedProjectRecord,
  SubscriptionRequestRecord,
  UserProfile,
} from '../types';

export const ADMIN_GOOGLE_EMAIL = 'abhishekkryadav0595@gmail.com';
export const ADMIN_PASSWORD_EMAIL = 'abhishekkryadav0595@gmail.com';
export const PRIMARY_ADMIN_EMAIL = ADMIN_GOOGLE_EMAIL;

export const PLAN_LIMITS: Record<PlanTier, number> = {
  free: 10,
  pro: 150,
  business: 1000,
};

export const TIER_RANK: Record<PlanTier, number> = {
  free: 0,
  pro: 1,
  business: 2,
};

export const DEFAULT_GLOBAL_SETTINGS: GlobalAppSettings = {
  freeDailyLimit: 10,
  proDailyLimit: 150,
  businessDailyLimit: 1000,
  disabledToolIds: [],
  allowGuestAccess: false,
  maintenanceMode: false,
  announcement: '',
  upiId: '',
  upiPayeeName: 'AI Growth Toolkit',
  upiNote: 'AI Growth Toolkit Plan',
  proMonthlyInr: 199,
  proYearlyInr: 1599,
  businessMonthlyInr: 499,
  businessYearlyInr: 3999,
  upiEnabledApps: DEFAULT_ENABLED_UPI_APPS,
  upiCustomApps: [],
};

export function hasTierAccess(
  userPlan: PlanTier | undefined,
  requiredTier: PlanTier,
  isAdmin: boolean,
): boolean {
  if (isAdmin) return true;
  if (requiredTier === 'free') return true;
  const current = userPlan ?? 'free';
  return TIER_RANK[current] >= TIER_RANK[requiredTier];
}

export function getEffectiveDailyLimit(
  profile: UserProfile | null,
  settings: GlobalAppSettings,
  isAdmin: boolean,
): number {
  if (isAdmin) return Number.POSITIVE_INFINITY;
  if (!profile) return settings.freeDailyLimit;
  if (profile.plan === 'free') {
    return Math.min(profile.dailyLimit || settings.freeDailyLimit, settings.freeDailyLimit);
  }
  if (profile.plan === 'pro') {
    return Math.max(profile.dailyLimit || settings.proDailyLimit, 1);
  }
  return Math.max(profile.dailyLimit || settings.businessDailyLimit, 1);
}

export function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function toMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number') return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function toOptionalMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'number') return val;
  if (typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return null;
}

function mapUserDoc(data: Record<string, unknown>, fallbackUid: string): UserProfile {
  return {
    uid: (data.uid as string) || fallbackUid,
    displayName: (data.displayName as string) || 'Creator',
    email: (data.email as string) || '',
    photoURL: data.photoURL as string | undefined,
    plan: ((data.plan as PlanTier) || 'free'),
    billingCycle: ((data.billingCycle as BillingCycle) || 'monthly'),
    dailyLimit: typeof data.dailyLimit === 'number' ? data.dailyLimit : PLAN_LIMITS.free,
    dailyUsed: typeof data.dailyUsed === 'number' ? data.dailyUsed : 0,
    lastUsageDate: (data.lastUsageDate as string) || todayDateString(),
    totalGenerations: typeof data.totalGenerations === 'number' ? data.totalGenerations : 0,
    preferredLanguage: (data.preferredLanguage as AppLanguage) || 'en',
    theme: (data.theme as AppTheme) || 'light',
    favoriteToolIds: Array.isArray(data.favoriteToolIds) ? (data.favoriteToolIds as string[]) : [],
    recentToolIds: Array.isArray(data.recentToolIds) ? (data.recentToolIds as string[]) : [],
    isSuspended: Boolean(data.isSuspended),
    lastLoginAtMs: toOptionalMs(data.lastLoginAt),
    lastLogoutAtMs: toOptionalMs(data.lastLogoutAt),
    createdAtMs: toMs(data.createdAt),
  };
}

function isMissingIndexError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return code === 'failed-precondition' || msg.includes('requires an index');
}

export async function checkIsAdminUser(
  _uid: string,
  email: string | null,
  emailVerified: boolean,
  signInProvider?: string | null,
): Promise<boolean> {
  if (!emailVerified || !email) return false;
  const normalized = email.trim().toLowerCase();
  if (signInProvider === 'google.com') {
    return normalized === ADMIN_GOOGLE_EMAIL.toLowerCase();
  }
  if (signInProvider === 'password') {
    return normalized === ADMIN_PASSWORD_EMAIL.toLowerCase();
  }
  return false;
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const mapped = mapUserDoc(snap.data() as Record<string, unknown>, params.uid);
      const today = todayDateString();
      if (mapped.lastUsageDate !== today) {
        await updateDoc(ref, {
          dailyUsed: 0,
          lastUsageDate: today,
          totalGenerations: mapped.totalGenerations,
          recentToolIds: mapped.recentToolIds.slice(0, 20),
          updatedAt: serverTimestamp(),
        });
        return { ...mapped, dailyUsed: 0, lastUsageDate: today };
      }
      return mapped;
    }

    const today = todayDateString();
    const safeName = (params.displayName || 'Creator').trim().slice(0, 120) || 'Creator';
    const safeEmail = (params.email || 'user@example.com').trim().slice(0, 200);
    const payload: Record<string, unknown> = {
      uid: params.uid,
      displayName: safeName,
      email: safeEmail,
      plan: 'free',
      billingCycle: 'monthly',
      dailyLimit: PLAN_LIMITS.free,
      dailyUsed: 0,
      lastUsageDate: today,
      totalGenerations: 0,
      preferredLanguage: 'en',
      theme: 'light',
      favoriteToolIds: [],
      recentToolIds: [],
      isSuspended: false,
      lastLoginAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.photoURL) {
      payload.photoURL = params.photoURL.slice(0, 500);
    }

    await setDoc(ref, payload);
    return {
      uid: params.uid,
      displayName: safeName,
      email: safeEmail,
      photoURL: params.photoURL?.slice(0, 500),
      plan: 'free',
      billingCycle: 'monthly',
      dailyLimit: PLAN_LIMITS.free,
      dailyUsed: 0,
      lastUsageDate: today,
      totalGenerations: 0,
      preferredLanguage: 'en',
      theme: 'light',
      favoriteToolIds: [],
      recentToolIds: [],
      isSuspended: false,
      lastLoginAtMs: Date.now(),
      lastLogoutAtMs: null,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordAuthActivity(params: {
  uid: string;
  userName: string;
  userEmail: string;
  action: 'login' | 'logout';
}): Promise<void> {
  const logId = makeDocId(params.action);
  const logPath = `authLogs/${logId}`;
  try {
    await setDoc(doc(db, 'authLogs', logId), {
      userId: params.uid,
      userName: (params.userName || 'Creator').trim().slice(0, 120) || 'Creator',
      userEmail: (params.userEmail || 'user@example.com').trim().slice(0, 200),
      action: params.action,
      createdAt: serverTimestamp(),
    });
    const tsField = params.action === 'login' ? 'lastLoginAt' : 'lastLogoutAt';
    await updateDoc(doc(db, 'users', params.uid), {
      [tsField]: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.error(`Auth log (${logPath}) failed:`, error);
  }
}

export async function updateUserSettingsInFirestore(
  uid: string,
  updates: {
    displayName?: string;
    photoURL?: string;
    preferredLanguage?: AppLanguage;
    theme?: AppTheme;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) {
      payload.displayName = updates.displayName.trim().slice(0, 120) || 'Creator';
    }
    if (updates.photoURL !== undefined) {
      payload.photoURL = updates.photoURL.slice(0, 500);
    }
    if (updates.preferredLanguage !== undefined) {
      payload.preferredLanguage = updates.preferredLanguage;
    }
    if (updates.theme !== undefined) {
      payload.theme = updates.theme;
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateFavoriteAndRecentTools(
  uid: string,
  favoriteToolIds: string[],
  recentToolIds: string[],
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      favoriteToolIds: favoriteToolIds.slice(0, 50),
      recentToolIds: recentToolIds.slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordGenerationInFirestore(
  profile: UserProfile,
  item: {
    toolId: string;
    toolName: string;
    category: string;
    promptSummary: string;
    output: string;
    tone: string;
    language: string;
  },
): Promise<GenerationRecord> {
  const genId = makeDocId('gen');
  const genPath = `users/${profile.uid}/generations/${genId}`;
  const today = todayDateString();
  const nextDailyUsed = profile.lastUsageDate === today ? profile.dailyUsed + 1 : 1;
  const nextRecent = [item.toolId, ...profile.recentToolIds.filter((id) => id !== item.toolId)].slice(0, 20);

  try {
    await setDoc(doc(db, 'users', profile.uid, 'generations', genId), {
      userId: profile.uid,
      toolId: item.toolId.slice(0, 80),
      toolName: item.toolName.slice(0, 140),
      category: item.category.slice(0, 60),
      promptSummary: (item.promptSummary || 'AI Generation').slice(0, 1000),
      output: item.output.slice(0, 50000),
      tone: item.tone.slice(0, 60),
      language: item.language.slice(0, 50),
      isSaved: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'users', profile.uid), {
      dailyUsed: nextDailyUsed,
      lastUsageDate: today,
      totalGenerations: profile.totalGenerations + 1,
      recentToolIds: nextRecent,
      updatedAt: serverTimestamp(),
    });

    return {
      id: genId,
      userId: profile.uid,
      toolId: item.toolId,
      toolName: item.toolName,
      category: item.category,
      promptSummary: item.promptSummary,
      output: item.output,
      tone: item.tone,
      language: item.language,
      isSaved: false,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, genPath);
  }
}

export async function fetchUserGenerations(uid: string): Promise<GenerationRecord[]> {
  const path = `users/${uid}/generations`;
  const mapSnap = (snap: Awaited<ReturnType<typeof getDocs>>) =>
    snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        userId: String(data.userId || uid),
        toolId: String(data.toolId || ''),
        toolName: String(data.toolName || ''),
        category: String(data.category || ''),
        promptSummary: String(data.promptSummary || ''),
        output: String(data.output || ''),
        tone: String(data.tone || ''),
        language: String(data.language || ''),
        isSaved: Boolean(data.isSaved),
        createdAtMs: toMs(data.createdAt),
      };
    });
  try {
    const q = query(
      collection(db, 'users', uid, 'generations'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return mapSnap(snap);
  } catch (error) {
    if (isMissingIndexError(error)) {
      try {
        const fallbackQ = query(
          collection(db, 'users', uid, 'generations'),
          where('userId', '==', uid),
          limit(50),
        );
        const snap = await getDocs(fallbackQ);
        return mapSnap(snap).sort((a, b) => b.createdAtMs - a.createdAtMs);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleGenerationSaved(
  uid: string,
  generationId: string,
  isSaved: boolean,
): Promise<void> {
  const path = `users/${uid}/generations/${generationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'generations', generationId), {
      isSaved,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGenerationItem(uid: string, generationId: string): Promise<void> {
  const path = `users/${uid}/generations/${generationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'generations', generationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSavedProject(
  uid: string,
  project: {
    title: string;
    description: string;
    category: string;
    content: string;
    toolId: string;
  },
): Promise<SavedProjectRecord> {
  const projectId = makeDocId('proj');
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'projects', projectId), {
      userId: uid,
      title: project.title.trim().slice(0, 160) || 'Untitled Project',
      description: project.description.trim().slice(0, 1000),
      category: project.category.slice(0, 60),
      content: project.content.slice(0, 50000),
      toolId: project.toolId.slice(0, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: projectId,
      userId: uid,
      title: project.title.trim().slice(0, 160) || 'Untitled Project',
      description: project.description.trim().slice(0, 1000),
      category: project.category,
      content: project.content,
      toolId: project.toolId,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserProjects(uid: string): Promise<SavedProjectRecord[]> {
  const path = `users/${uid}/projects`;
  const mapSnap = (snap: Awaited<ReturnType<typeof getDocs>>) =>
    snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        userId: String(data.userId || uid),
        title: String(data.title || 'Untitled Project'),
        description: String(data.description || ''),
        category: String(data.category || ''),
        content: String(data.content || ''),
        toolId: String(data.toolId || ''),
        createdAtMs: toMs(data.createdAt),
      };
    });
  try {
    const q = query(
      collection(db, 'users', uid, 'projects'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return mapSnap(snap);
  } catch (error) {
    if (isMissingIndexError(error)) {
      try {
        const fallbackQ = query(
          collection(db, 'users', uid, 'projects'),
          where('userId', '==', uid),
          limit(50),
        );
        const snap = await getDocs(fallbackQ);
        return mapSnap(snap).sort((a, b) => b.createdAtMs - a.createdAtMs);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteSavedProject(uid: string, projectId: string): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Subscription Verification Requests (User submit, Admin approve/reject) ---

export async function submitSubscriptionRequest(params: {
  uid: string;
  userName: string;
  userEmail: string;
  requestedPlan: 'pro' | 'business';
  billingCycle: BillingCycle;
  referenceNote: string;
}): Promise<SubscriptionRequestRecord> {
  const reqId = makeDocId('subreq');
  const path = `subscriptionRequests/${reqId}`;
  const cleanNote = params.referenceNote.trim().slice(0, 500);
  try {
    await setDoc(doc(db, 'subscriptionRequests', reqId), {
      userId: params.uid,
      userName: (params.userName || 'Creator').trim().slice(0, 120),
      userEmail: params.userEmail.trim().slice(0, 200),
      requestedPlan: params.requestedPlan,
      billingCycle: params.billingCycle,
      referenceNote: cleanNote,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: reqId,
      userId: params.uid,
      userName: (params.userName || 'Creator').trim().slice(0, 120),
      userEmail: params.userEmail.trim().slice(0, 200),
      requestedPlan: params.requestedPlan,
      billingCycle: params.billingCycle,
      referenceNote: cleanNote,
      status: 'pending',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMySubscriptionRequests(uid: string): Promise<SubscriptionRequestRecord[]> {
  const path = 'subscriptionRequests';
  const mapSnap = (snap: Awaited<ReturnType<typeof getDocs>>) =>
    snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        userId: String(data.userId || uid),
        userName: String(data.userName || 'Creator'),
        userEmail: String(data.userEmail || ''),
        requestedPlan: (data.requestedPlan === 'business' ? 'business' : 'pro') as 'pro' | 'business',
        billingCycle: (data.billingCycle === 'yearly' ? 'yearly' : 'monthly') as BillingCycle,
        referenceNote: String(data.referenceNote || ''),
        status: (data.status === 'approved' || data.status === 'rejected'
          ? data.status
          : 'pending') as SubscriptionRequestRecord['status'],
        adminNote: typeof data.adminNote === 'string' ? data.adminNote : undefined,
        reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
        createdAtMs: toMs(data.createdAt),
        updatedAtMs: toMs(data.updatedAt),
      };
    });
  try {
    const q = query(
      collection(db, 'subscriptionRequests'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    return mapSnap(snap);
  } catch (error) {
    if (isMissingIndexError(error)) {
      try {
        const fallbackQ = query(
          collection(db, 'subscriptionRequests'),
          where('userId', '==', uid),
          limit(20),
        );
        const snap = await getDocs(fallbackQ);
        return mapSnap(snap).sort((a, b) => b.createdAtMs - a.createdAtMs);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllSubscriptionRequests(): Promise<SubscriptionRequestRecord[]> {
  const path = 'subscriptionRequests';
  try {
    const q = query(
      collection(db, 'subscriptionRequests'),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        userName: data.userName,
        userEmail: data.userEmail,
        requestedPlan: data.requestedPlan,
        billingCycle: data.billingCycle,
        referenceNote: data.referenceNote,
        status: data.status,
        adminNote: data.adminNote,
        reviewedBy: data.reviewedBy,
        createdAtMs: toMs(data.createdAt),
        updatedAtMs: toMs(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function reviewSubscriptionRequest(params: {
  request: SubscriptionRequestRecord;
  decision: 'approved' | 'rejected';
  adminEmail: string;
  adminNote: string;
  globalSettings: GlobalAppSettings;
}): Promise<void> {
  const path = `subscriptionRequests/${params.request.id}`;
  try {
    const batch = writeBatch(db);
    const reqRef = doc(db, 'subscriptionRequests', params.request.id);
    batch.update(reqRef, {
      status: params.decision,
      adminNote: params.adminNote.trim().slice(0, 500),
      reviewedBy: params.adminEmail.trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    });

    if (params.decision === 'approved') {
      const newLimit =
        params.request.requestedPlan === 'business'
          ? params.globalSettings.businessDailyLimit
          : params.globalSettings.proDailyLimit;
      const userRef = doc(db, 'users', params.request.userId);
      batch.update(userRef, {
        plan: params.request.requestedPlan,
        billingCycle: params.request.billingCycle,
        dailyLimit: newLimit,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Admin Management Queries ---

export async function fetchAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapUserDoc(d.data() as Record<string, unknown>, d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUser(
  targetUid: string,
  updates: {
    plan?: PlanTier;
    billingCycle?: BillingCycle;
    dailyLimit?: number;
    dailyUsed?: number;
    lastUsageDate?: string;
    isSuspended?: boolean;
  },
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.plan !== undefined) payload.plan = updates.plan;
    if (updates.billingCycle !== undefined) payload.billingCycle = updates.billingCycle;
    if (updates.dailyLimit !== undefined) {
      const parsedLimit = Number(updates.dailyLimit);
      payload.dailyLimit = Math.max(
        1,
        Math.min(100000, Math.round(Number.isFinite(parsedLimit) ? parsedLimit : PLAN_LIMITS.free)),
      );
    }
    if (updates.dailyUsed !== undefined) {
      const parsedUsed = Number(updates.dailyUsed);
      payload.dailyUsed = Math.max(
        0,
        Math.min(100000, Math.round(Number.isFinite(parsedUsed) ? parsedUsed : 0)),
      );
    }
    if (updates.lastUsageDate !== undefined) payload.lastUsageDate = updates.lastUsageDate;
    if (updates.isSuspended !== undefined) payload.isSuspended = updates.isSuspended;
    await updateDoc(doc(db, 'users', targetUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAuthLogs(): Promise<AuthActivityLogRecord[]> {
  const path = 'authLogs';
  try {
    const q = query(collection(db, 'authLogs'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        userName: data.userName,
        userEmail: data.userEmail,
        action: data.action === 'logout' ? 'logout' : 'login',
        createdAtMs: toMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchGlobalSettings(): Promise<GlobalAppSettings> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'global'));
    if (!snap.exists()) return DEFAULT_GLOBAL_SETTINGS;
    const data = snap.data();
    return {
      freeDailyLimit: typeof data.freeDailyLimit === 'number' ? data.freeDailyLimit : 10,
      proDailyLimit: typeof data.proDailyLimit === 'number' ? data.proDailyLimit : 150,
      businessDailyLimit: typeof data.businessDailyLimit === 'number' ? data.businessDailyLimit : 1000,
      disabledToolIds: Array.isArray(data.disabledToolIds) ? data.disabledToolIds.slice(0, 50) : [],
      allowGuestAccess: false,
      maintenanceMode: Boolean(data.maintenanceMode),
      announcement: typeof data.announcement === 'string' ? data.announcement.slice(0, 300) : '',
      upiId: typeof data.upiId === 'string' ? data.upiId.trim().slice(0, 120) : '',
      upiPayeeName:
        typeof data.upiPayeeName === 'string' && data.upiPayeeName.trim()
          ? data.upiPayeeName.trim().slice(0, 120)
          : DEFAULT_GLOBAL_SETTINGS.upiPayeeName,
      upiNote:
        typeof data.upiNote === 'string' && data.upiNote.trim()
          ? data.upiNote.trim().slice(0, 140)
          : DEFAULT_GLOBAL_SETTINGS.upiNote,
      proMonthlyInr:
        typeof data.proMonthlyInr === 'number' && data.proMonthlyInr >= 1
          ? Math.round(data.proMonthlyInr)
          : DEFAULT_GLOBAL_SETTINGS.proMonthlyInr,
      proYearlyInr:
        typeof data.proYearlyInr === 'number' && data.proYearlyInr >= 1
          ? Math.round(data.proYearlyInr)
          : DEFAULT_GLOBAL_SETTINGS.proYearlyInr,
      businessMonthlyInr:
        typeof data.businessMonthlyInr === 'number' && data.businessMonthlyInr >= 1
          ? Math.round(data.businessMonthlyInr)
          : DEFAULT_GLOBAL_SETTINGS.businessMonthlyInr,
      businessYearlyInr:
        typeof data.businessYearlyInr === 'number' && data.businessYearlyInr >= 1
          ? Math.round(data.businessYearlyInr)
          : DEFAULT_GLOBAL_SETTINGS.businessYearlyInr,
      upiEnabledApps: Array.isArray(data.upiEnabledApps)
        ? (data.upiEnabledApps as string[]).slice(0, 12)
        : DEFAULT_ENABLED_UPI_APPS,
      upiCustomApps: Array.isArray(data.upiCustomApps)
        ? (data.upiCustomApps as string[]).slice(0, 10)
        : [],
    };
  } catch {
    return DEFAULT_GLOBAL_SETTINGS;
  }
}

export async function saveGlobalSettings(settings: GlobalAppSettings): Promise<void> {
  const path = 'appSettings/global';
  const trimmedUpi = settings.upiId.trim().slice(0, 120);
  if (trimmedUpi && !isValidUpiId(trimmedUpi)) {
    throw new Error('Please enter a valid UPI ID (for example: yourname@okaxis).');
  }
  try {
    await setDoc(doc(db, 'appSettings', 'global'), {
      freeDailyLimit: Math.max(1, Math.min(1000, Math.round(Number(settings.freeDailyLimit) || 10))),
      proDailyLimit: Math.max(1, Math.min(10000, Math.round(Number(settings.proDailyLimit) || 150))),
      businessDailyLimit: Math.max(1, Math.min(100000, Math.round(Number(settings.businessDailyLimit) || 1000))),
      disabledToolIds: settings.disabledToolIds.slice(0, 50),
      allowGuestAccess: false,
      maintenanceMode: Boolean(settings.maintenanceMode),
      announcement: settings.announcement.trim().slice(0, 300),
      upiId: trimmedUpi,
      upiPayeeName: settings.upiPayeeName.trim().slice(0, 120) || DEFAULT_GLOBAL_SETTINGS.upiPayeeName,
      upiNote: settings.upiNote.trim().slice(0, 140) || DEFAULT_GLOBAL_SETTINGS.upiNote,
      proMonthlyInr: Math.max(1, Math.min(1000000, Math.round(Number(settings.proMonthlyInr) || 199))),
      proYearlyInr: Math.max(1, Math.min(1000000, Math.round(Number(settings.proYearlyInr) || 1599))),
      businessMonthlyInr: Math.max(1, Math.min(1000000, Math.round(Number(settings.businessMonthlyInr) || 499))),
      businessYearlyInr: Math.max(1, Math.min(1000000, Math.round(Number(settings.businessYearlyInr) || 3999))),
      upiEnabledApps: settings.upiEnabledApps.slice(0, 12),
      upiCustomApps: settings.upiCustomApps.slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchContactMessages(): Promise<ContactMessageRecord[]> {
  const path = 'contactMessages';
  try {
    const q = query(collection(db, 'contactMessages'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name,
        email: data.email,
        subject: data.subject,
        message: data.message,
        createdAtMs: toMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteContactMessage(id: string): Promise<void> {
  const path = `contactMessages/${id}`;
  try {
    await deleteDoc(doc(db, 'contactMessages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchNewsletterSubscribers(): Promise<NewsletterSubscriberRecord[]> {
  const path = 'newsletterSubscribers';
  try {
    const q = query(collection(db, 'newsletterSubscribers'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        email: data.email,
        createdAtMs: toMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteNewsletterSubscriber(id: string): Promise<void> {
  const path = `newsletterSubscribers/${id}`;
  try {
    await deleteDoc(doc(db, 'newsletterSubscribers', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitContactMessage(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<void> {
  const id = makeDocId('msg');
  const path = `contactMessages/${id}`;
  try {
    await setDoc(doc(db, 'contactMessages', id), {
      name: params.name.trim().slice(0, 120),
      email: params.email.trim().slice(0, 200),
      subject: params.subject.trim().slice(0, 200),
      message: params.message.trim().slice(0, 5000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function subscribeNewsletter(email: string): Promise<void> {
  const id = makeDocId('sub');
  const path = `newsletterSubscribers/${id}`;
  try {
    await setDoc(doc(db, 'newsletterSubscribers', id), {
      email: email.trim().slice(0, 200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
