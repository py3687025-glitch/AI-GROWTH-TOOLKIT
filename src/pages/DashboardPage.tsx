import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Ban,
  Bookmark,
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  Globe,
  History,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  LogOut,
  MailCheck,
  Moon,
  PenTool,
  Plus,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Trash2,
  TrendingUp,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TRANSLATIONS } from '../data/i18n';
import { AI_TOOLS, CATEGORY_META, getToolById } from '../data/tools';
import { hasTierAccess } from '../lib/firestoreRepo';
import { copyTextSafely, downloadAsPdf, downloadAsTxt, formatFriendlyError } from '../lib/exportUtils';
import { ToolIcon } from '../components/ToolIcon';
import type { AppRoute, ToolCategoryId } from '../types';

type DashTab = 'overview' | 'tools' | 'history' | 'saved' | 'projects' | 'settings';

const TOOLS_PER_PAGE = 12;

const DASH_CATEGORY_ORDER = Object.keys(CATEGORY_META) as ToolCategoryId[];

const DASH_CATEGORY_COUNTS: Record<ToolCategoryId, number> = DASH_CATEGORY_ORDER.reduce(
  (acc, catId) => {
    acc[catId] = AI_TOOLS.filter((item) => item.category === catId).length;
    return acc;
  },
  {} as Record<ToolCategoryId, number>,
);

const DASH_CATEGORY_ICONS: Record<ToolCategoryId, typeof PenTool> = {
  writing: PenTool,
  business: TrendingUp,
  seo: Globe,
  social: Share2,
  creative: Sparkles,
};

interface DashboardPageProps {
  initialTab?: DashTab;
  navigate: (route: AppRoute) => void;
}

export function DashboardPage({ initialTab = 'overview', navigate }: DashboardPageProps) {
  const {
    authReady,
    firebaseUser,
    profile,
    isAdmin,
    globalSettings,
    mySubRequests,
    effectiveDailyLimit,
    generations,
    projects,
    loadingData,
    theme,
    language,
    setTheme,
    setLanguage,
    logout,
    resendVerification,
    refreshUserData,
    updateProfileInfo,
    changePassword,
    toggleSavedGeneration,
    removeGeneration,
    addProject,
    removeProject,
    isFavorite,
    toggleFavoriteTool,
  } = useAuth();
  const { showToast } = useToast();
  const t = TRANSLATIONS[language];

  const [activeTab, setActiveTab] = useState<DashTab>(initialTab);
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [photoInput, setPhotoInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjDesc, setNewProjDesc] = useState('');
  const [newProjContent, setNewProjContent] = useState('');
  const [creatingProject, setCreatingProject] = useState(false);

  // Dashboard All 50 Tools filters & pagination
  const [toolSearch, setToolSearch] = useState('');
  const [toolCategory, setToolCategory] = useState<ToolCategoryId | 'all'>('all');
  const [toolFavsOnly, setToolFavsOnly] = useState(false);
  const [toolPage, setToolPage] = useState(1);
  const [showAllTools, setShowAllTools] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (profile) {
      setDisplayNameInput(profile.displayName || '');
      setPhotoInput(profile.photoURL || '');
    }
  }, [profile]);

  useEffect(() => {
    setToolPage(1);
  }, [toolSearch, toolCategory, toolFavsOnly]);

  const savedOutputs = useMemo(() => generations.filter((g) => g.isSaved), [generations]);

  const filteredTools = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    return AI_TOOLS.filter((tool) => {
      if (toolCategory !== 'all' && tool.category !== toolCategory) return false;
      if (toolFavsOnly && !isFavorite(tool.id)) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.nameHi.toLowerCase().includes(q) ||
        tool.shortDesc.toLowerCase().includes(q) ||
        tool.categoryLabel.toLowerCase().includes(q) ||
        String(tool.number) === q
      );
    });
  }, [isFavorite, toolCategory, toolFavsOnly, toolSearch]);

  const totalToolPages = Math.max(1, Math.ceil(filteredTools.length / TOOLS_PER_PAGE));
  const safeToolPage = Math.min(toolPage, totalToolPages);
  const visibleTools = showAllTools
    ? filteredTools
    : filteredTools.slice((safeToolPage - 1) * TOOLS_PER_PAGE, safeToolPage * TOOLS_PER_PAGE);

  const categoryBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    generations.forEach((g) => {
      counts[g.category] = (counts[g.category] || 0) + 1;
    });
    const max = Math.max(1, ...Object.values(counts));
    return [
      { label: 'AI Writing Tools', color: 'from-violet-600 to-fuchsia-600', count: counts['AI Writing Tools'] || 0, max },
      { label: 'Business Growth Tools', color: 'from-blue-600 to-cyan-500', count: counts['Business Growth Tools'] || 0, max },
      { label: 'SEO Tools', color: 'from-emerald-600 to-teal-500', count: counts['SEO Tools'] || 0, max },
      { label: 'Social Media Tools', color: 'from-pink-600 to-rose-500', count: counts['Social Media Tools'] || 0, max },
      { label: 'Creative & Marketing Tools', color: 'from-amber-500 to-orange-600', count: counts['Creative & Marketing Tools'] || 0, max },
      { label: 'General Q&A', color: 'from-indigo-500 to-sky-500', count: counts['General Q&A'] || 0, max },
    ];
  }, [generations]);

  if (!authReady) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-4 border-violet-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-14 bg-slate-50 dark:bg-slate-950">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <LayoutDashboard className="h-10 w-10 text-violet-600 mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
            Sign in to Access Your Dashboard
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Access all 50 AI tools, track your daily AI usage, generation history, favourite tools, and saved business projects in one secure cloud workspace.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => navigate({ page: 'auth', mode: 'login' })}
              className="rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-6 py-3 text-sm font-bold text-white cursor-pointer"
            >
              Sign In / Continue with Google
            </button>
          </div>
        </div>
      </div>
    );
  }

  const recentTools = (profile?.recentToolIds || [])
    .map((id) => getToolById(id))
    .filter(Boolean);

  const favTools = (profile?.favoriteToolIds || [])
    .map((id) => getToolById(id))
    .filter(Boolean);

  const dailyPct = isAdmin
    ? 100
    : profile
      ? Math.min(100, Math.round((profile.dailyUsed / Math.max(1, effectiveDailyLimit)) * 100))
      : 0;

  const welcomeUpperName = (profile?.displayName || firebaseUser.displayName || 'CREATOR')
    .trim()
    .toUpperCase();

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPassword = newPassword.trim();
    if (trimmedPassword && trimmedPassword.length < 6) {
      showToast('New password must be at least 6 characters long.', 'error');
      return;
    }
    setSavingSettings(true);
    try {
      await updateProfileInfo(displayNameInput, photoInput);
      if (trimmedPassword) {
        const res = await changePassword(trimmedPassword);
        if (!res.ok) {
          showToast(res.message || 'Password update failed.', 'error');
        } else {
          setNewPassword('');
          showToast('Profile and password updated!', 'success');
        }
      } else {
        showToast('Account settings saved!', 'success');
      }
    } catch (err) {
      showToast(formatFriendlyError(err, 'Could not update profile settings.'), 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateManualProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjTitle.trim() || !newProjContent.trim()) {
      showToast('Please enter a project title and content.', 'error');
      return;
    }
    setCreatingProject(true);
    try {
      await addProject({
        title: newProjTitle.trim(),
        description: newProjDesc.trim() || 'Custom workspace project',
        category: 'Business Growth Tools',
        content: newProjContent.trim(),
        toolId: 'ai-business-plan',
      });
      setNewProjTitle('');
      setNewProjDesc('');
      setNewProjContent('');
      showToast('Project created in cloud workspace!', 'success');
    } catch {
      showToast('Could not save project.', 'error');
    } finally {
      setCreatingProject(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 sm:py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Email verification notice if unverified */}
        {!firebaseUser.emailVerified && (
          <div className="mb-6 rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 text-sm text-amber-950 dark:text-amber-200">
              <MailCheck className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Verify your email</strong> ({firebaseUser.email}) to activate Firestore cloud history, saved projects, and plan verification requests.
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const res = await resendVerification();
                  showToast(res.message || 'Verification sent.', res.ok ? 'success' : 'error');
                }}
                className="rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-bold text-amber-900 dark:text-amber-200 cursor-pointer"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={async () => {
                  await firebaseUser.reload();
                  await refreshUserData();
                }}
                className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Refresh Status
              </button>
            </div>
          </div>
        )}

        {/* Suspension banner */}
        {!isAdmin && profile?.isSuspended && (
          <div className="mb-6 rounded-2xl border border-rose-300 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-center gap-3 text-sm text-rose-800 dark:text-rose-200">
            <Ban className="h-5 w-5 text-rose-600 shrink-0" />
            <span>
              Your account is currently suspended by the administrator. Tool generation is paused until reactivated.
            </span>
          </div>
        )}

        {/* Top Welcome Header with Uppercase Animated Rainbow Greeting */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="h-14 w-14 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-orange-500 text-white font-display text-xl font-extrabold flex items-center justify-center shrink-0">
                {welcomeUpperName.slice(0, 2)}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-3xl font-black uppercase tracking-wide rainbow-developer-credit truncate">
                WELCOME {welcomeUpperName}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
                <span className="break-all sm:break-normal">{profile?.email}</span>
                <span aria-hidden="true">·</span>
                <span className="uppercase font-bold text-violet-600 dark:text-violet-400">
                  {isAdmin ? 'ADMIN · ALL UNLOCKED (FREE)' : `${profile?.plan || 'free'} plan`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-cyan-500" />
              {language === 'en' ? 'हिंदी' : 'English'}
            </button>

            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {theme === 'light' ? <Moon className="h-3.5 w-3.5 text-violet-600" /> : <Sun className="h-3.5 w-3.5 text-amber-400" />}
              {theme === 'light' ? 'Dark' : 'Light'}
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => navigate({ page: 'admin', tab: 'requests' })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white px-4 py-2 text-xs font-bold text-white dark:text-slate-900 cursor-pointer hover:opacity-90"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Panel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate({ page: 'pricing' })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-bold text-white cursor-pointer hover:opacity-95"
              >
                <Crown className="h-3.5 w-3.5" />
                {t.upgradePlan}
              </button>
            )}

            <button
              type="button"
              onClick={async () => {
                const wasAdmin = isAdmin;
                await logout();
                showToast(wasAdmin ? 'Admin signed out.' : 'Signed out.', 'info');
                navigate({ page: 'home' });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              {isAdmin ? 'Admin Logout' : 'User Logout'}
            </button>
          </div>
        </div>

        {/* Workspace Layout: Sidebar + Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <aside className="lg:col-span-3 min-w-0 space-y-1.5">
            {(
              [
                { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
                { id: 'tools', label: `All 50 AI Tools (${AI_TOOLS.length})`, icon: Wrench },
                { id: 'history', label: `${t.generationHistory} (${generations.length})`, icon: History },
                { id: 'saved', label: `${t.savedOutputs} (${savedOutputs.length})`, icon: Bookmark },
                { id: 'projects', label: `${t.savedProjects} (${projects.length})`, icon: FolderKanban },
                { id: 'settings', label: t.accountSettings, icon: Settings },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 text-slate-700 dark:text-slate-300 hover:border-violet-400'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            {isAdmin && (
              <div className="pt-3">
                <button
                  type="button"
                  onClick={() => navigate({ page: 'admin', tab: 'requests' })}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-white px-4 py-3 text-sm font-bold text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Open Admin Control Panel
                </button>
              </div>
            )}
          </aside>

          <main className="lg:col-span-9 min-w-0 space-y-6">
            {activeTab === 'overview' && (
              <>
                {/* 4 KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/50 bg-white dark:bg-slate-900 p-5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span>{t.totalGenerations}</span>
                      <Activity className="h-4 w-4 text-violet-600" />
                    </div>
                    <div className="mt-2 font-display text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                      {profile?.totalGenerations ?? 0}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-cyan-200/80 dark:border-cyan-800/50 bg-white dark:bg-slate-900 p-5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span>{t.dailyUsage}</span>
                      <Clock className="h-4 w-4 text-cyan-600" />
                    </div>
                    <div className="mt-2 font-display text-2xl sm:text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                      {isAdmin ? 'Unlimited' : `${profile?.dailyUsed ?? 0} / ${effectiveDailyLimit}`}
                    </div>
                    <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-600"
                        style={{ width: `${dailyPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/50 bg-white dark:bg-slate-900 p-5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span>{t.subscriptionStatus}</span>
                      <Crown className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="mt-2 font-display text-2xl font-extrabold uppercase text-slate-950 dark:text-white">
                      {isAdmin ? 'Admin' : profile?.plan || 'free'}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 capitalize">
                      {isAdmin ? 'No payment required' : `${profile?.billingCycle || 'monthly'} billing`}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-white dark:bg-slate-900 p-5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span>{t.savedProjects}</span>
                      <FolderKanban className="h-4 w-4 text-amber-600" />
                    </div>
                    <div className="mt-2 font-display text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                      {projects.length}
                    </div>
                  </div>
                </div>

                {/* Quick Jump Banner to In-Dashboard All 50 AI Tools */}
                <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/50 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                      All 50 AI Tools Inside Your Dashboard
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                      Browse, search, favourite, and launch every tool directly without leaving your workspace.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tools')}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-5 py-2.5 text-xs font-bold text-white hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Open 50 Tools Grid
                  </button>
                </div>

                {/* Subscription Verification Requests Status (if any) */}
                {mySubRequests.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                    <h2 className="font-display text-base font-bold text-slate-950 dark:text-white mb-4">
                      My Subscription Verification Requests
                    </h2>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {mySubRequests.slice(0, 5).map((req) => (
                        <div key={req.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                          <div>
                            <span className="font-bold uppercase text-slate-900 dark:text-white">
                              {req.requestedPlan}
                            </span>
                            <span className="mx-1.5 text-slate-400" aria-hidden="true">·</span>
                            <span className="capitalize text-slate-600 dark:text-slate-300">{req.billingCycle}</span>
                            <span className="mx-1.5 text-slate-400" aria-hidden="true">·</span>
                            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                              {new Date(req.createdAtMs).toLocaleDateString()}
                            </span>
                            {req.adminNote && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                Admin note: {req.adminNote}
                              </p>
                            )}
                          </div>
                          <span
                            className={`text-xs font-bold uppercase ${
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
                      ))}
                    </div>
                  </div>
                )}

                {/* Usage Statistics Chart */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                  <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white mb-5">
                    Usage Statistics by AI Suite
                  </h2>
                  <div className="space-y-4">
                    {categoryBreakdown.map((row) => {
                      const pct = row.count === 0 ? 4 : Math.max(8, Math.round((row.count / row.max) * 100));
                      return (
                        <div key={row.label} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-slate-700 dark:text-slate-200">{row.label}</span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {row.count} runs
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${row.color} transition-all duration-500`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent & Favourite Tools */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                    <h2 className="font-display text-base font-bold text-slate-950 dark:text-white mb-4">
                      {t.recentlyUsed}
                    </h2>
                    {recentTools.length === 0 ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Tools you open and generate with will appear here for quick access.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {recentTools.slice(0, 5).map((tool) =>
                          tool ? (
                            <button
                              key={tool.id}
                              type="button"
                              onClick={() => navigate({ page: 'tool', toolId: tool.id })}
                              className="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 hover:border-violet-400 transition-colors cursor-pointer text-left"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${tool.palette.iconBg} ${tool.palette.iconText}`}>
                                  <ToolIcon name={tool.iconName} className="h-4 w-4" />
                                </div>
                                <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {tool.name}
                                </span>
                              </div>
                              <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                            </button>
                          ) : null,
                        )}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                    <h2 className="font-display text-base font-bold text-slate-950 dark:text-white mb-4">
                      {t.favoriteTools}
                    </h2>
                    {favTools.length === 0 ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Click the star icon on any of the 50 tools to pin your favourites here.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {favTools.slice(0, 5).map((tool) =>
                          tool ? (
                            <button
                              key={tool.id}
                              type="button"
                              onClick={() => navigate({ page: 'tool', toolId: tool.id })}
                              className="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 hover:border-amber-400 transition-colors cursor-pointer text-left"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <Star className="h-4 w-4 fill-amber-400 text-amber-400 shrink-0" />
                                <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {tool.name}
                                </span>
                              </div>
                              <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                            </button>
                          ) : null,
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'tools' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                        All 50 AI Tools
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        Showing {visibleTools.length} of {filteredTools.length} matching tools
                        {isAdmin ? ' · All unlocked free for Admin' : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAllTools((prev) => !prev)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 cursor-pointer"
                    >
                      {showAllTools ? 'Paginate (12 / page)' : `Show All ${filteredTools.length}`}
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={toolSearch}
                        onChange={(e) => setToolSearch(e.target.value)}
                        placeholder={t.searchPlaceholder}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-10 pr-9 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                      />
                      {toolSearch && (
                        <button
                          type="button"
                          onClick={() => setToolSearch('')}
                          aria-label="Clear search"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setToolFavsOnly((prev) => !prev)}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        toolFavsOnly
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${toolFavsOnly ? 'fill-amber-400 text-amber-400' : ''}`} />
                      Favourites
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setToolCategory('all')}
                      aria-pressed={toolCategory === 'all'}
                      className={`min-h-[86px] sm:min-h-[96px] w-full rounded-2xl p-3.5 sm:p-4 flex flex-col items-start justify-between gap-2 text-left border-2 transition-all duration-150 cursor-pointer min-w-0 ${
                        toolCategory === 'all'
                          ? 'border-transparent bg-gradient-to-br from-violet-600 via-fuchsia-600 to-orange-500 text-white shadow-lg ring-4 ring-violet-500/20 -translate-y-0.5'
                          : 'border-violet-200/90 dark:border-slate-700 bg-violet-50/55 dark:bg-slate-800/80 text-slate-900 dark:text-white hover:border-violet-400 dark:hover:border-violet-500 hover:bg-white dark:hover:bg-slate-800 hover:shadow-md'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between gap-2">
                        <span
                          className={`h-8 w-8 sm:h-9 sm:w-9 rounded-xl flex items-center justify-center shrink-0 ${
                            toolCategory === 'all'
                              ? 'bg-white/20 text-white'
                              : 'bg-gradient-to-br from-violet-600 via-fuchsia-600 to-orange-500 text-white shadow-xs'
                          }`}
                        >
                          <LayoutGrid className="h-4 w-4" />
                        </span>
                        <span
                          className={`font-display text-lg sm:text-xl font-black tabular-nums leading-none ${
                            toolCategory === 'all'
                              ? 'text-white'
                              : 'text-violet-700 dark:text-violet-300'
                          }`}
                        >
                          {AI_TOOLS.length}
                        </span>
                      </div>
                      <span className="font-display text-sm font-extrabold leading-tight break-words w-full">
                        {language === 'hi' ? `सभी टूल्स (${AI_TOOLS.length})` : `All Tools (${AI_TOOLS.length})`}
                      </span>
                    </button>

                    {DASH_CATEGORY_ORDER.map((catId) => {
                      const cat = CATEGORY_META[catId];
                      const count = DASH_CATEGORY_COUNTS[catId];
                      const Icon = DASH_CATEGORY_ICONS[catId];
                      const active = toolCategory === catId;
                      return (
                        <button
                          key={catId}
                          type="button"
                          onClick={() => setToolCategory(catId)}
                          aria-pressed={active}
                          className={`min-h-[86px] sm:min-h-[96px] w-full rounded-2xl p-3.5 sm:p-4 flex flex-col items-start justify-between gap-2 text-left border-2 transition-all duration-150 cursor-pointer min-w-0 ${
                            active
                              ? `border-transparent bg-gradient-to-br ${cat.gradient} text-white shadow-lg ring-4 ${cat.ring} -translate-y-0.5`
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 text-slate-900 dark:text-white hover:border-violet-400 dark:hover:border-violet-500 hover:bg-white dark:hover:bg-slate-800 hover:shadow-md'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between gap-2">
                            <span
                              className={`h-8 w-8 sm:h-9 sm:w-9 rounded-xl flex items-center justify-center shrink-0 ${
                                active
                                  ? 'bg-white/20 text-white'
                                  : `bg-gradient-to-br ${cat.gradient} text-white shadow-xs`
                              }`}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <span
                              className={`font-display text-lg sm:text-xl font-black tabular-nums leading-none ${
                                active ? 'text-white' : cat.badgeText
                              }`}
                            >
                              {count}
                            </span>
                          </div>
                          <span className="font-display text-sm font-extrabold leading-tight break-words w-full">
                            {language === 'hi' ? cat.labelHi : cat.label} ({count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {visibleTools.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      No tools matched your filters.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setToolSearch('');
                        setToolCategory('all');
                        setToolFavsOnly(false);
                      }}
                      className="mt-4 rounded-xl bg-slate-900 dark:bg-white px-4 py-2 text-xs font-bold text-white dark:text-slate-900 cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {visibleTools.map((tool) => {
                      const fav = isFavorite(tool.id);
                      const unlocked = hasTierAccess(profile?.plan, tool.tierRequired, isAdmin);
                      const disabled = !isAdmin && globalSettings.disabledToolIds.includes(tool.id);
                      return (
                        <div
                          key={tool.id}
                          className={`rounded-2xl border bg-white dark:bg-slate-900 p-5 flex flex-col justify-between transition-shadow hover:shadow-md ${tool.palette.border}`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-3">
                              <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${tool.palette.iconBg} ${tool.palette.iconText}`}>
                                <ToolIcon name={tool.iconName} className="h-5 w-5" />
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs tabular-nums text-slate-400">
                                  {String(tool.number).padStart(2, '0')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleFavoriteTool(tool.id)}
                                  aria-label={fav ? 'Remove favourite' : 'Add favourite'}
                                  className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-amber-500 cursor-pointer"
                                >
                                  <Star className={`h-4 w-4 ${fav ? 'fill-amber-400 text-amber-400' : ''}`} />
                                </button>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                              <span>{language === 'hi' ? tool.categoryLabelHi : tool.categoryLabel}</span>
                              {disabled ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-rose-600 dark:text-rose-400">Paused</span>
                                </>
                              ) : !unlocked ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 font-semibold capitalize text-amber-600 dark:text-amber-400">
                                    <Lock className="h-3 w-3" />
                                    Locked · {tool.tierRequired}
                                  </span>
                                </>
                              ) : tool.tierRequired !== 'free' ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold capitalize text-emerald-600 dark:text-emerald-400">
                                    {tool.tierRequired} Unlocked
                                  </span>
                                </>
                              ) : null}
                            </div>

                            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                              {language === 'hi' ? tool.nameHi : tool.name}
                            </h3>
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                              {language === 'hi' ? tool.shortDescHi : tool.shortDesc}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => navigate({ page: 'tool', toolId: tool.id })}
                            className={`mt-4 w-full rounded-xl px-4 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity ${
                              !unlocked || disabled
                                ? 'border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-violet-400'
                                : `bg-gradient-to-r ${tool.palette.gradient} text-white hover:opacity-95`
                            }`}
                          >
                            {disabled ? 'Paused' : !unlocked ? 'Unlock Plan' : 'Open Tool'}
                            {!unlocked ? <Lock className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Previous / Page Numbers / Next Controls */}
                {!showAllTools && totalToolPages > 1 && (
                  <div className="flex flex-wrap items-center justify-center sm:justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
                    <button
                      type="button"
                      disabled={safeToolPage <= 1}
                      onClick={() => setToolPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Previous
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {Array.from({ length: totalToolPages }, (_, idx) => idx + 1).map((pageNum) => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setToolPage(pageNum)}
                          className={`h-8 w-8 rounded-lg text-xs font-bold tabular-nums cursor-pointer ${
                            pageNum === safeToolPage
                              ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                              : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-violet-400'
                          }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={safeToolPage >= totalToolPages}
                      onClick={() => setToolPage((p) => Math.min(totalToolPages, p + 1))}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {(activeTab === 'history' || activeTab === 'saved') && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white mb-5">
                  {activeTab === 'history' ? t.generationHistory : t.savedOutputs}
                </h2>

                {loadingData ? (
                  <div className="space-y-3 animate-pulse">
                    <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800" />
                    <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800" />
                  </div>
                ) : (activeTab === 'history' ? generations : savedOutputs).length === 0 ? (
                  <div className="text-center py-12">
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                      {activeTab === 'history'
                        ? 'No AI generations recorded yet.'
                        : 'No saved outputs yet. Bookmark any generation from your history.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tools')}
                      className="rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-900 cursor-pointer"
                    >
                      Launch an AI Tool
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {(activeTab === 'history' ? generations : savedOutputs).map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {item.toolName}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {item.category} · {item.tone} · {item.language} ·{' '}
                              {new Date(item.createdAtMs).toLocaleString()}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const nextSaved = !item.isSaved;
                                  await toggleSavedGeneration(item.id, nextSaved);
                                  showToast(
                                    nextSaved ? 'Bookmarked to Saved Outputs!' : 'Removed from saved.',
                                    'success',
                                  );
                                } catch (err) {
                                  showToast(formatFriendlyError(err, 'Could not update saved state.'), 'error');
                                  refreshUserData().catch(() => {});
                                }
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                                item.isSaved
                                  ? 'border-violet-400 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <Bookmark className="h-3.5 w-3.5" />
                              {item.isSaved ? 'Saved' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await copyTextSafely(item.output);
                                if (!ok) {
                                  showToast('Could not copy automatically. Please select and copy the text.', 'error');
                                  return;
                                }
                                showToast('Copied!', 'success');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              Copy
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadAsTxt(item.toolId, item.toolName, item.output)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              TXT
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadAsPdf(item.toolId, item.toolName, item.output)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await removeGeneration(item.id);
                                  showToast('Deleted from history.', 'info');
                                } catch (err) {
                                  showToast(formatFriendlyError(err, 'Could not delete item.'), 'error');
                                  refreshUserData().catch(() => {});
                                }
                              }}
                              aria-label="Delete item"
                              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Prompt: {item.promptSummary}
                        </div>
                        <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap line-clamp-6 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4">
                          {item.output}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'projects' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleCreateManualProject}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
                >
                  <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2">
                    <Plus className="h-5 w-5 text-violet-600" />
                    Create Saved Project
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      value={newProjTitle}
                      onChange={(e) => setNewProjTitle(e.target.value)}
                      placeholder="Project title (e.g. Q3 Launch Campaign)"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={newProjDesc}
                      onChange={(e) => setNewProjDesc(e.target.value)}
                      placeholder="Short note or client name"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={newProjContent}
                    onChange={(e) => setNewProjContent(e.target.value)}
                    placeholder="Paste or write project notes, copy, or growth strategy..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={creatingProject}
                    className="rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    {creatingProject ? 'Saving...' : 'Save Project'}
                  </button>
                </form>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                  <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white mb-5">
                    {t.savedProjects} ({projects.length})
                  </h2>

                  {projects.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No saved projects yet. Generate content in any AI tool and click Save Project, or create one above.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {projects.map((proj) => (
                        <div
                          key={proj.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                                {proj.title}
                              </h3>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {proj.category} · {proj.description}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => downloadAsTxt(proj.title, proj.title, proj.content)}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                TXT
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadAsPdf(proj.title, proj.title, proj.content)}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                PDF
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await removeProject(proj.id);
                                    showToast('Project removed.', 'info');
                                  } catch (err) {
                                    showToast(formatFriendlyError(err, 'Could not remove project.'), 'error');
                                    refreshUserData().catch(() => {});
                                  }
                                }}
                                aria-label="Delete project"
                                className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4">
                            {proj.content}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'settings' && (
              <form
                onSubmit={handleSaveSettings}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
              >
                <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                  {t.accountSettings}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={displayNameInput}
                      onChange={(e) => setDisplayNameInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      Avatar Photo URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={photoInput}
                      onChange={(e) => setPhotoInput(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Update Password (Email/Password accounts)
                  </label>
                  <div className="relative max-w-md">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Leave blank to keep current password"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-3.5 pr-11 py-2.5 text-sm text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />
                    {savingSettings ? 'Saving...' : 'Save Settings'}
                  </button>
                </div>
              </form>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
