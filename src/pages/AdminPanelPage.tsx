import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Inbox,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AI_TOOLS } from '../data/tools';
import {
  adminUpdateUser,
  deleteContactMessage,
  deleteNewsletterSubscriber,
  fetchAllSubscriptionRequests,
  fetchAllUsers,
  fetchAuthLogs,
  fetchContactMessages,
  fetchGlobalSettings,
  fetchNewsletterSubscribers,
  ADMIN_GOOGLE_EMAIL,
  ADMIN_PASSWORD_EMAIL,
  reviewSubscriptionRequest,
  saveGlobalSettings,
  todayDateString,
} from '../lib/firestoreRepo';
import { formatFriendlyError } from '../lib/exportUtils';
import {
  ALLOWED_UPI_BASE_URIS,
  buildUpiPaymentLink,
  isValidUpiId,
  parseCustomUpiApp,
  serializeCustomUpiApp,
  UPI_PRESET_APPS,
  type AllowedUpiBaseUri,
} from '../lib/upiUtils';
import { ToolIcon } from '../components/ToolIcon';
import type {
  AppRoute,
  AuthActivityLogRecord,
  ContactMessageRecord,
  GlobalAppSettings,
  NewsletterSubscriberRecord,
  PlanTier,
  SubscriptionRequestRecord,
  UserProfile,
} from '../types';

type AdminTab = 'requests' | 'upi' | 'users' | 'logs' | 'tools' | 'controls' | 'inbox';

interface AdminPanelPageProps {
  initialTab?: AdminTab;
  navigate: (route: AppRoute) => void;
}

function formatDateTime(ms: number | null | undefined): string {
  if (!ms) return '—';
  const d = new Date(ms);
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })}`;
}

export function AdminPanelPage({ initialTab = 'requests', navigate }: AdminPanelPageProps) {
  const {
    authReady,
    firebaseUser,
    isAdmin,
    loadingData,
    globalSettings,
    refreshGlobalSettings,
    logout,
    changePassword,
    requestPasswordReset,
  } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [requests, setRequests] = useState<SubscriptionRequestRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [authLogs, setAuthLogs] = useState<AuthActivityLogRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessageRecord[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriberRecord[]>([]);
  const [draftSettings, setDraftSettings] = useState<GlobalAppSettings>(globalSettings);

  // Filters & inline edit states
  const [reqFilter, setReqFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [userSearch, setUserSearch] = useState('');
  const [planDrafts, setPlanDrafts] = useState<Record<string, PlanTier>>({});
  const [logSearch, setLogSearch] = useState('');
  const [logFilter, setLogFilter] = useState<'all' | 'login' | 'logout'>('all');
  const [toolSearch, setToolSearch] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // UPI custom app draft inputs
  const [customAppName, setCustomAppName] = useState('');
  const [customAppUri, setCustomAppUri] = useState<AllowedUpiBaseUri>('upi://pay');

  // Admin password change states
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [changingPwd, setChangingPwd] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadAllAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [reqs, allUsers, logs, settings, msgs, subs] = await Promise.all([
        fetchAllSubscriptionRequests(),
        fetchAllUsers(),
        fetchAuthLogs(),
        fetchGlobalSettings(),
        fetchContactMessages(),
        fetchNewsletterSubscribers(),
      ]);
      setRequests(reqs);
      setUsers(allUsers);
      setAuthLogs(logs);
      setDraftSettings(settings);
      setMessages(msgs);
      setSubscribers(subs);

      const initialPlans: Record<string, PlanTier> = {};
      allUsers.forEach((u) => {
        initialPlans[u.uid] = u.plan;
      });
      setPlanDrafts(initialPlans);
    } catch (err) {
      showToast(formatFriendlyError(err, 'Failed to load admin records.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (authReady && firebaseUser && isAdmin) {
      loadAllAdminData();
    } else if (authReady) {
      setLoading(false);
    }
  }, [authReady, firebaseUser, isAdmin, loadAllAdminData]);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests],
  );

  const filteredRequests = useMemo(
    () => (reqFilter === 'all' ? requests : requests.filter((r) => r.status === reqFilter)),
    [reqFilter, requests],
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.plan.toLowerCase().includes(q),
    );
  }, [userSearch, users]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return authLogs.filter((l) => {
      if (logFilter !== 'all' && l.action !== logFilter) return false;
      if (!q) return true;
      return (
        l.userName.toLowerCase().includes(q) ||
        l.userEmail.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q)
      );
    });
  }, [authLogs, logFilter, logSearch]);

  const filteredTools = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    if (!q) return AI_TOOLS;
    return AI_TOOLS.filter(
      (tool) =>
        tool.name.toLowerCase().includes(q) ||
        tool.categoryLabel.toLowerCase().includes(q) ||
        String(tool.number) === q,
    );
  }, [toolSearch]);

  if (!authReady || (firebaseUser && loadingData && !isAdmin)) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-violet-600" />
      </div>
    );
  }

  if (!firebaseUser || !isAdmin) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-14 bg-slate-50 dark:bg-slate-950">
        <div className="max-w-md w-full rounded-2xl border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-slate-900 p-8 text-center shadow-sm">
          <ShieldAlert className="h-11 w-11 text-rose-600 dark:text-rose-400 mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
            Admin Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            This control panel is protected by Firebase security rules and restricted strictly to authorized administrator accounts.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => navigate({ page: 'auth', mode: 'admin' })}
              className="rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-sm font-bold text-white dark:text-slate-900 cursor-pointer"
            >
              Admin Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: firebaseUser ? 'dashboard' : 'home' })}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {firebaseUser ? 'Go to Dashboard' : 'Back Home'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleReviewRequest = async (
    req: SubscriptionRequestRecord,
    decision: 'approved' | 'rejected',
  ) => {
    setBusyId(req.id);
    try {
      const note = reviewNotes[req.id] || '';
      await reviewSubscriptionRequest({
        request: req,
        decision,
        adminEmail: firebaseUser.email || 'admin',
        adminNote: note,
        globalSettings: draftSettings,
      });
      setRequests((prev) =>
        prev.map((item) =>
          item.id === req.id
            ? { ...item, status: decision, adminNote: note, reviewedBy: firebaseUser.email || 'admin' }
            : item,
        ),
      );
      if (decision === 'approved') {
        const nextLimit =
          req.requestedPlan === 'business'
            ? draftSettings.businessDailyLimit
            : draftSettings.proDailyLimit;
        setUsers((prev) =>
          prev.map((u) =>
            u.uid === req.userId
              ? { ...u, plan: req.requestedPlan, billingCycle: req.billingCycle, dailyLimit: nextLimit }
              : u,
          ),
        );
        setPlanDrafts((prev) => ({ ...prev, [req.userId]: req.requestedPlan }));
      }
      showToast(
        decision === 'approved'
          ? `Approved ${req.requestedPlan.toUpperCase()} for ${req.userName}.`
          : `Rejected request from ${req.userName}.`,
        decision === 'approved' ? 'success' : 'info',
      );
    } catch {
      showToast('Failed to process verification request.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyUserPlan = async (user: UserProfile) => {
    const nextPlan = planDrafts[user.uid] || user.plan;
    const nextLimit =
      nextPlan === 'business'
        ? draftSettings.businessDailyLimit
        : nextPlan === 'pro'
          ? draftSettings.proDailyLimit
          : draftSettings.freeDailyLimit;
    setBusyId(`plan_${user.uid}`);
    try {
      await adminUpdateUser(user.uid, { plan: nextPlan, dailyLimit: nextLimit });
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, plan: nextPlan, dailyLimit: nextLimit } : u)),
      );
      showToast(`Updated ${user.displayName} to ${nextPlan.toUpperCase()} (${nextLimit}/day).`, 'success');
    } catch {
      showToast('Could not update user plan.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetQuota = async (user: UserProfile) => {
    setBusyId(`quota_${user.uid}`);
    try {
      const today = todayDateString();
      await adminUpdateUser(user.uid, { dailyUsed: 0, lastUsageDate: today });
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, dailyUsed: 0, lastUsageDate: today } : u)),
      );
      showToast(`Reset daily quota for ${user.displayName}.`, 'success');
    } catch {
      showToast('Could not reset quota.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSuspend = async (user: UserProfile) => {
    if (user.uid === firebaseUser.uid) {
      showToast('You cannot suspend your own active Admin account.', 'error');
      return;
    }
    const nextSuspended = !user.isSuspended;
    setBusyId(`susp_${user.uid}`);
    try {
      await adminUpdateUser(user.uid, { isSuspended: nextSuspended });
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, isSuspended: nextSuspended } : u)),
      );
      showToast(
        nextSuspended ? `Suspended ${user.displayName}.` : `Reactivated ${user.displayName}.`,
        'info',
      );
    } catch {
      showToast('Could not change suspension status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleToolEnabled = async (toolId: string) => {
    const isCurrentlyDisabled = draftSettings.disabledToolIds.includes(toolId);
    const nextDisabled = isCurrentlyDisabled
      ? draftSettings.disabledToolIds.filter((id) => id !== toolId)
      : [...draftSettings.disabledToolIds, toolId];
    const nextSettings: GlobalAppSettings = { ...draftSettings, disabledToolIds: nextDisabled };
    setDraftSettings(nextSettings);
    setBusyId(`tool_${toolId}`);
    try {
      await saveGlobalSettings(nextSettings);
      await refreshGlobalSettings();
      showToast(isCurrentlyDisabled ? 'Tool enabled globally.' : 'Tool paused globally.', 'success');
    } catch {
      setDraftSettings(draftSettings);
      showToast('Could not update tool state.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveGlobalControls = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftSettings.upiId.trim() && !isValidUpiId(draftSettings.upiId)) {
      showToast('Please enter a valid UPI ID (e.g. yourname@okaxis).', 'error');
      return;
    }
    setSavingSettings(true);
    try {
      await saveGlobalSettings(draftSettings);
      await refreshGlobalSettings();
      showToast('Settings saved successfully!', 'success');
    } catch (err) {
      showToast(formatFriendlyError(err, 'Failed to save settings.'), 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleUpiPreset = (appId: string) => {
    setDraftSettings((prev) => {
      const exists = prev.upiEnabledApps.includes(appId);
      const next = exists
        ? prev.upiEnabledApps.filter((id) => id !== appId)
        : [...prev.upiEnabledApps, appId];
      return { ...prev, upiEnabledApps: next };
    });
  };

  const handleAddCustomUpiApp = () => {
    const clean = customAppName.trim();
    if (clean.length < 2) {
      showToast('Enter a UPI app name (at least 2 characters).', 'error');
      return;
    }
    if (draftSettings.upiCustomApps.length >= 10) {
      showToast('You can add up to 10 custom UPI apps.', 'error');
      return;
    }
    const serialized = serializeCustomUpiApp(clean, customAppUri);
    setDraftSettings((prev) => ({
      ...prev,
      upiCustomApps: [...prev.upiCustomApps, serialized],
    }));
    setCustomAppName('');
    showToast(`Added ${clean}. Click Save UPI Settings to publish.`, 'info');
  };

  const handleRemoveCustomUpiApp = (index: number) => {
    setDraftSettings((prev) => ({
      ...prev,
      upiCustomApps: prev.upiCustomApps.filter((_, idx) => idx !== index),
    }));
  };

  const hasPasswordProvider = firebaseUser.providerData.some((p) => p.providerId === 'password');

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasPasswordProvider && !currentPwd) {
      showToast('Please enter your current password.', 'error');
      return;
    }
    if (newPwd.length < 6) {
      showToast('New password must be at least 6 characters long.', 'error');
      return;
    }
    if (newPwd !== confirmPwd) {
      showToast('New password and confirm password do not match.', 'error');
      return;
    }
    setChangingPwd(true);
    const res = await changePassword(newPwd, currentPwd || undefined);
    setChangingPwd(false);
    if (res.ok) {
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      showToast(res.message || 'Admin password updated!', 'success');
    } else {
      showToast(res.message || 'Could not update password.', 'error');
    }
  };

  const handleSendAdminResetEmail = async () => {
    if (!firebaseUser.email) return;
    setSendingReset(true);
    const res = await requestPasswordReset(firebaseUser.email);
    setSendingReset(false);
    showToast(res.message || 'Password reset email sent.', res.ok ? 'success' : 'error');
  };

  const handleAdminLogout = async () => {
    await logout();
    showToast('Admin logged out successfully.', 'info');
    navigate({ page: 'auth', mode: 'admin' });
  };

  const activeToolsCount = AI_TOOLS.length - draftSettings.disabledToolIds.length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 sm:py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="h-12 w-12 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-950 dark:text-white">
                Admin Control Panel
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 break-words">
                Signed in as {firebaseUser.email} · Full platform control · Unlimited free access to all 50 AI tools
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={loadAllAdminData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('controls');
                setTimeout(() => {
                  document.getElementById('admin-password-card')?.scrollIntoView({ behavior: 'smooth' });
                }, 60);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              Change Password
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard', tab: 'overview' })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              My Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-800 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Admin Logout
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-white dark:bg-slate-900 p-5">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pending Verifications
            </div>
            <div className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
              {pendingCount}
            </div>
          </div>
          <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/50 bg-white dark:bg-slate-900 p-5">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Registered Users
            </div>
            <div className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
              {users.length}
            </div>
          </div>
          <div className="rounded-2xl border border-cyan-200/80 dark:border-cyan-800/50 bg-white dark:bg-slate-900 p-5">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Login / Logout Logs
            </div>
            <div className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
              {authLogs.length}
            </div>
          </div>
          <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/50 bg-white dark:bg-slate-900 p-5">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Active AI Tools
            </div>
            <div className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
              {activeToolsCount} / {AI_TOOLS.length}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          {(
            [
              { id: 'requests', label: `Verification (${pendingCount})`, icon: ClipboardCheck },
              { id: 'upi', label: 'UPI Payments', icon: Smartphone },
              { id: 'users', label: `Users & Plans (${users.length})`, icon: Users },
              { id: 'logs', label: `Login / Logout Logs (${authLogs.length})`, icon: Clock },
              { id: 'tools', label: `50 Tools Control`, icon: Wrench },
              { id: 'controls', label: `Settings & Password`, icon: Settings },
              { id: 'inbox', label: `Inbox (${messages.length + subscribers.length})`, icon: Inbox },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 sm:gap-2 rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-bold transition-colors whitespace-normal sm:whitespace-nowrap text-left cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-violet-400'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-14 flex items-center justify-center gap-3 text-sm font-medium text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
            Loading platform data...
          </div>
        ) : (
          <>
            {/* Tab 1: Subscription Verification Queue */}
            {activeTab === 'requests' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                      Subscription Verification Queue
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Approve requests to atomically unlock Pro or Business access and raise the user daily quota.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['pending', 'approved', 'rejected', 'all'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setReqFilter(status)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize cursor-pointer ${
                          reqFilter === status
                            ? 'bg-violet-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredRequests.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    No {reqFilter === 'all' ? '' : reqFilter} subscription requests found.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {req.userName}{' '}
                              <span className="font-normal text-slate-500 dark:text-slate-400">
                                ({req.userEmail})
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              Requested: <strong className="uppercase text-violet-700 dark:text-violet-300">{req.requestedPlan}</strong> ·{' '}
                              <span className="capitalize">{req.billingCycle}</span> ·{' '}
                              {formatDateTime(req.createdAtMs)}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-extrabold uppercase ${
                              req.status === 'approved'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : req.status === 'rejected'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>

                        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                          <span className="font-semibold text-slate-500 dark:text-slate-400">Reference Note: </span>
                          {req.referenceNote || 'No note provided.'}
                        </div>

                        {req.status === 'pending' ? (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                            <input
                              type="text"
                              value={reviewNotes[req.id] || ''}
                              onChange={(e) =>
                                setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                              }
                              placeholder="Optional verification / rejection note..."
                              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => handleReviewRequest(req, 'approved')}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer shrink-0"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve &amp; Unlock
                            </button>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => handleReviewRequest(req, 'rejected')}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer shrink-0"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Reviewed by {req.reviewedBy || 'Admin'}
                            {req.adminNote ? ` · Note: ${req.adminNote}` : ''}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 1B: Manual UPI Payment & UPI App Configuration */}
            {activeTab === 'upi' && (
              <form
                onSubmit={handleSaveGlobalControls}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 max-w-4xl"
              >
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2">
                    <Smartphone className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                    Manual UPI Payment Setup
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Add your UPI ID, set INR plan amounts, and choose which UPI apps appear on the Pricing page. Users tap an app to pay directly, enter their UTR number, and wait for your approval in the Verification tab.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      Admin UPI ID
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={draftSettings.upiId}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({ ...prev, upiId: e.target.value.trim() }))
                      }
                      placeholder="yourname@okaxis"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    />
                    {draftSettings.upiId && (
                      <p
                        className={`mt-1 text-[11px] font-semibold ${
                          isValidUpiId(draftSettings.upiId)
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isValidUpiId(draftSettings.upiId)
                          ? 'Valid UPI ID format'
                          : 'Use format like name@okaxis or 9876543210@ybl'}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      Payee / Receiver Name
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={draftSettings.upiPayeeName}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({ ...prev, upiPayeeName: e.target.value }))
                      }
                      placeholder="Abhishek Kumar"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      Payment Note
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={draftSettings.upiNote}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({ ...prev, upiNote: e.target.value }))
                      }
                      placeholder="AI Growth Toolkit Plan"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    />
                  </div>
                </div>

                {/* INR Plan Amounts */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    Subscription Plan Prices (INR ₹)
                  </h3>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Pro Monthly (₹)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1000000}
                        value={draftSettings.proMonthlyInr}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            proMonthlyInr: Number(e.target.value) || 1,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Pro Yearly (₹)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1000000}
                        value={draftSettings.proYearlyInr}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            proYearlyInr: Number(e.target.value) || 1,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Business Monthly (₹)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1000000}
                        value={draftSettings.businessMonthlyInr}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            businessMonthlyInr: Number(e.target.value) || 1,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Business Yearly (₹)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1000000}
                        value={draftSettings.businessYearlyInr}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            businessYearlyInr: Number(e.target.value) || 1,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Built-in UPI Apps Selection */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    Enabled Redirect UPI Apps
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {UPI_PRESET_APPS.map((app) => {
                      const enabled = draftSettings.upiEnabledApps.includes(app.id);
                      return (
                        <button
                          key={app.id}
                          type="button"
                          onClick={() => handleToggleUpiPreset(app.id)}
                          className={`rounded-xl border p-3 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                            enabled
                              ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/30 text-slate-950 dark:text-white'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`h-8 w-8 rounded-lg bg-gradient-to-r ${app.accent} text-white text-[11px] font-extrabold flex items-center justify-center shrink-0`}
                            >
                              {app.shortCode}
                            </span>
                            <span className="text-xs font-bold truncate">{app.name}</span>
                          </div>
                          <span
                            className={`text-[11px] font-bold shrink-0 ${
                              enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                            }`}
                          >
                            {enabled ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Add Custom UPI App */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    Add Extra UPI App (Optional)
                  </h3>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      maxLength={32}
                      value={customAppName}
                      onChange={(e) => setCustomAppName(e.target.value)}
                      placeholder="App name (e.g. Amazon Pay, MobiKwik)"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
                    />
                    <select
                      aria-label="UPI app intent protocol"
                      value={customAppUri}
                      onChange={(e) => setCustomAppUri(e.target.value as AllowedUpiBaseUri)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    >
                      {ALLOWED_UPI_BASE_URIS.map((uri) => (
                        <option key={uri} value={uri}>
                          {uri}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddCustomUpiApp}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-400 bg-violet-50 dark:bg-violet-950/40 px-4 py-2 text-xs font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-950/70 cursor-pointer shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add App
                    </button>
                  </div>

                  {draftSettings.upiCustomApps.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {draftSettings.upiCustomApps.map((entry, idx) => {
                        const parsed = parseCustomUpiApp(entry, idx);
                        if (!parsed) return null;
                        return (
                          <div
                            key={`${entry}_${idx}`}
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                          >
                            <span>{parsed.name}</span>
                            <span className="font-mono text-[10px] text-slate-500">{parsed.baseUri}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomUpiApp(idx)}
                              aria-label={`Remove ${parsed.name}`}
                              className="text-rose-500 hover:text-rose-700 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Live UPI Intent Link Preview */}
                {isValidUpiId(draftSettings.upiId) && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3.5 text-xs text-emerald-900 dark:text-emerald-200">
                    <div className="font-bold mb-1">Live UPI Payment Link Preview (Pro Monthly):</div>
                    <div className="font-mono break-all text-[11px] opacity-90">
                      {buildUpiPaymentLink({
                        baseUri: 'upi://pay',
                        upiId: draftSettings.upiId,
                        payeeName: draftSettings.upiPayeeName,
                        amountInr: draftSettings.proMonthlyInr,
                        note: `${draftSettings.upiNote} - PRO monthly`,
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-6 py-3 text-sm font-bold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  {savingSettings ? 'Saving UPI Settings...' : 'Save UPI Settings'}
                </button>
              </form>
            )}

            {/* Tab 2: Users & Plan Assignment */}
            {activeTab === 'users' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                      All Registered Users
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Assign or revoke Pro/Business plans directly, reset daily quota to 0, or suspend access.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search name, email, or plan..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase">
                        <th className="py-3 px-4">User</th>
                        <th className="py-3 px-4">Quota Today</th>
                        <th className="py-3 px-4">Total Runs</th>
                        <th className="py-3 px-4">Last Login</th>
                        <th className="py-3 px-4">Last Logout</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Plan &amp; Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {filteredUsers.map((u) => (
                        <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900 dark:text-white">{u.displayName}</div>
                            <div className="text-slate-500 dark:text-slate-400">{u.email}</div>
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                            {u.dailyUsed} / {u.dailyLimit}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                            {u.totalGenerations}
                          </td>
                          <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatDateTime(u.lastLoginAtMs)}
                          </td>
                          <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatDateTime(u.lastLogoutAtMs)}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-bold ${
                                u.isSuspended
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {u.isSuspended ? 'Suspended' : 'Active'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                aria-label={`Plan for ${u.displayName}`}
                                value={planDrafts[u.uid] || u.plan}
                                onChange={(e) =>
                                  setPlanDrafts((prev) => ({
                                    ...prev,
                                    [u.uid]: e.target.value as PlanTier,
                                  }))
                                }
                                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-semibold text-slate-900 dark:text-white uppercase"
                              >
                                <option value="free">Free</option>
                                <option value="pro">Pro</option>
                                <option value="business">Business</option>
                              </select>
                              <button
                                type="button"
                                disabled={busyId === `plan_${u.uid}`}
                                onClick={() => handleApplyUserPlan(u)}
                                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-50 cursor-pointer"
                              >
                                <Check className="h-3 w-3" />
                                Apply
                              </button>
                              <button
                                type="button"
                                disabled={busyId === `quota_${u.uid}`}
                                onClick={() => handleResetQuota(u)}
                                title="Reset daily quota to 0"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-400 cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Reset
                              </button>
                              <button
                                type="button"
                                disabled={busyId === `susp_${u.uid}` || u.uid === firebaseUser.uid}
                                onClick={() => handleToggleSuspend(u)}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                                  u.isSuspended
                                    ? 'border-emerald-400 text-emerald-700 dark:text-emerald-300'
                                    : 'border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                <Ban className="h-3 w-3" />
                                {u.isSuspended ? 'Activate' : 'Suspend'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredUsers.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-500">
                            No users match your search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 3: Chronological Login & Logout Activity Logs */}
            {activeTab === 'logs' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                      User Login &amp; Logout History
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Exact date and time recorded for every verified user sign-in and sign-out.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder="Search user or email..."
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    {(['all', 'login', 'logout'] as const).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => setLogFilter(kind)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-bold capitalize cursor-pointer ${
                          logFilter === kind
                            ? 'bg-violet-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {kind}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase">
                        <th className="py-3 px-5">User Name</th>
                        <th className="py-3 px-5">Email</th>
                        <th className="py-3 px-5">Action</th>
                        <th className="py-3 px-5">Date</th>
                        <th className="py-3 px-5">Exact Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {filteredLogs.map((log) => {
                        const dt = new Date(log.createdAtMs);
                        return (
                          <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                            <td className="py-3 px-5 font-bold text-slate-900 dark:text-white">
                              {log.userName}
                            </td>
                            <td className="py-3 px-5 text-slate-600 dark:text-slate-300">
                              {log.userEmail}
                            </td>
                            <td className="py-3 px-5">
                              <span
                                className={`font-bold uppercase ${
                                  log.action === 'login'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {log.action}
                              </span>
                            </td>
                            <td className="py-3 px-5 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {dt.toLocaleDateString()}
                            </td>
                            <td className="py-3 px-5 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {dt.toLocaleTimeString()}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredLogs.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-500">
                            No login or logout events recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 4: Enable / Disable Any of the 50 AI Tools Globally */}
            {activeTab === 'tools' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                      50 AI Tools Master Switch
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Enable or pause any tool globally for non-admin visitors. Admins always retain free access.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={toolSearch}
                      onChange={(e) => setToolSearch(e.target.value)}
                      placeholder="Filter 50 tools..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredTools.map((tool) => {
                    const isDisabled = draftSettings.disabledToolIds.includes(tool.id);
                    return (
                      <div
                        key={tool.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${tool.palette.iconBg} ${tool.palette.iconText}`}>
                            <ToolIcon name={tool.iconName} className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                              {String(tool.number).padStart(2, '0')} · {tool.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                              {tool.categoryLabel} · {tool.tierRequired} tier
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => navigate({ page: 'tool', toolId: tool.id })}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 cursor-pointer"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `tool_${tool.id}`}
                            onClick={() => handleToggleToolEnabled(tool.id)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50 ${
                              isDisabled
                                ? 'bg-rose-600 text-white hover:bg-rose-700'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {isDisabled ? 'Paused' : 'Active'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tab 5: Global Quotas, Controls & Admin Password Change */}
            {activeTab === 'controls' && (
              <div className="space-y-6 max-w-3xl">
                <form
                  onSubmit={handleSaveGlobalControls}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6"
                >
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                      Global Quota &amp; Platform Controls
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Changes take effect across Instant AI Ask, AI Creator Doubt, all 50 tool workspaces, and newly approved plans.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        Free Daily Limit
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={draftSettings.freeDailyLimit}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            freeDailyLimit: Number(e.target.value) || 10,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        Pro Daily Limit
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={draftSettings.proDailyLimit}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            proDailyLimit: Number(e.target.value) || 150,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        Business Daily Limit
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100000}
                        value={draftSettings.businessDailyLimit}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            businessDailyLimit: Number(e.target.value) || 1000,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      Site-Wide Announcement Banner (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={draftSettings.announcement}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({ ...prev, announcement: e.target.value }))
                      }
                      placeholder="Leave blank to hide announcement bar..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-start gap-3 opacity-85">
                      <input
                        type="checkbox"
                        checked={false}
                        disabled
                        readOnly
                        aria-label="Guest access locked off"
                        className="mt-1 h-4 w-4 rounded accent-violet-600 cursor-not-allowed"
                      />
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          Strict Login Required on All AI Tools (Always Active)
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Guest access is permanently disabled. Visitors must sign in before opening any of the 50 tools, Instant Ask, or AI Creator Doubt.
                        </div>
                      </div>
                    </div>

                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftSettings.maintenanceMode}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({ ...prev, maintenanceMode: e.target.checked }))
                        }
                        className="mt-1 h-4 w-4 rounded accent-rose-600"
                      />
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          Maintenance Mode
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Temporarily pauses AI generation for all standard users while keeping Admin access active.
                        </div>
                      </div>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-3 text-sm font-bold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    {savingSettings ? 'Saving...' : 'Save Global Controls'}
                  </button>
                </form>

                {/* Admin Password Change / Setup Card */}
                <form
                  id="admin-password-card"
                  onSubmit={handleChangeAdminPassword}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
                >
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2">
                      <KeyRound className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                      {hasPasswordProvider ? 'Change Admin Password' : 'Set Admin Email Password'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {hasPasswordProvider
                        ? `Update the login password for ${firebaseUser.email}.`
                        : `You are signed in via locked Google Admin (${firebaseUser.email}). To use the Email/Password Admin login box, sign in with ${ADMIN_PASSWORD_EMAIL} (managed in Firebase Authentication).`}
                    </p>
                    <div className="mt-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                      <div>
                        <span className="font-bold">Locked Google Admin:</span>{' '}
                        <span className="font-mono">{ADMIN_GOOGLE_EMAIL}</span>
                      </div>
                      <div>
                        <span className="font-bold">Locked Password Admin ID:</span>{' '}
                        <span className="font-mono">{ADMIN_PASSWORD_EMAIL}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Only these locked, verified accounts can access the Admin Control Panel via their assigned sign-in method.
                      </div>
                    </div>
                  </div>

                  {hasPasswordProvider && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        Current Password
                      </label>
                      <div className="relative max-w-md">
                        <input
                          type={showCurrentPwd ? 'text' : 'password'}
                          required
                          value={currentPwd}
                          onChange={(e) => setCurrentPwd(e.target.value)}
                          placeholder="Enter current password"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-3.5 pr-11 py-2.5 text-sm text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPwd((p) => !p)}
                          aria-label={showCurrentPwd ? 'Hide current password' : 'Show current password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                        >
                          {showCurrentPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        New Password
                      </label>
                      <div className="relative">
                        <input
                          type={showNewPwd ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={newPwd}
                          onChange={(e) => setNewPwd(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-3.5 pr-11 py-2.5 text-sm text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPwd((p) => !p)}
                          aria-label={showNewPwd ? 'Hide new password' : 'Show new password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                        >
                          {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirmPwd ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPwd}
                          onChange={(e) => setConfirmPwd(e.target.value)}
                          placeholder="Re-enter new password"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-3.5 pr-11 py-2.5 text-sm text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPwd((p) => !p)}
                          aria-label={showConfirmPwd ? 'Hide confirm password' : 'Show confirm password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                        >
                          {showConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={changingPwd}
                      className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-xs sm:text-sm font-bold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <KeyRound className="h-4 w-4" />
                      {changingPwd
                        ? 'Updating...'
                        : hasPasswordProvider
                          ? 'Update Admin Password'
                          : 'Set Admin Password'}
                    </button>

                    <button
                      type="button"
                      disabled={sendingReset}
                      onClick={handleSendAdminResetEmail}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 disabled:opacity-50 cursor-pointer"
                    >
                      {sendingReset ? 'Sending...' : 'Send Password Reset Email'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Tab 6: Inbox (Contact Messages & Newsletter Subscribers) */}
            {activeTab === 'inbox' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                    Contact Messages ({messages.length})
                  </h2>
                  {messages.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No contact messages received yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-bold text-slate-900 dark:text-white">
                                {msg.subject}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {msg.name} ({msg.email}) · {formatDateTime(msg.createdAtMs)}
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label="Delete message"
                              onClick={async () => {
                                try {
                                  await deleteContactMessage(msg.id);
                                  setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                                  showToast('Message deleted.', 'info');
                                } catch (err) {
                                  showToast(formatFriendlyError(err, 'Could not delete message.'), 'error');
                                }
                              }}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                            {msg.message}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                    Newsletter Subscribers ({subscribers.length})
                  </h2>
                  {subscribers.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No newsletter subscribers yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {subscribers.map((sub) => (
                        <div key={sub.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {sub.email}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatDateTime(sub.createdAtMs)}
                            </div>
                          </div>
                          <button
                            type="button"
                            aria-label="Remove subscriber"
                            onClick={async () => {
                              try {
                                await deleteNewsletterSubscriber(sub.id);
                                setSubscribers((prev) => prev.filter((s) => s.id !== sub.id));
                                showToast('Subscriber removed.', 'info');
                              } catch (err) {
                                showToast(formatFriendlyError(err, 'Could not remove subscriber.'), 'error');
                              }
                            }}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-rose-500 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
