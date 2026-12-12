import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  BookmarkPlus,
  Check,
  Copy,
  Crown,
  Download,
  FileText,
  Info,
  Loader2,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TRANSLATIONS } from '../data/i18n';
import {
  AI_TOOLS,
  ANSWER_STYLE_OPTIONS,
  getToolById,
  LANGUAGE_OPTIONS,
  TONE_OPTIONS,
} from '../data/tools';
import {
  checkAiHealth,
  streamAiContent,
  type AiProviderId,
  type ProviderInfo,
} from '../lib/aiService';
import { hasTierAccess } from '../lib/firestoreRepo';
import { copyTextSafely, downloadAsPdf, downloadAsTxt } from '../lib/exportUtils';
import { ToolIcon } from '../components/ToolIcon';
import { VoiceInputButton } from '../components/VoiceInputButton';
import type { AppRoute } from '../types';

interface ToolWorkspacePageProps {
  toolId: string;
  navigate: (route: AppRoute) => void;
}

function outputCacheKey(id: string): string {
  return `ai_toolkit_out_${id}`;
}

export function ToolWorkspacePage({ toolId, navigate }: ToolWorkspacePageProps) {
  const tool = useMemo(() => getToolById(toolId), [toolId]);
  const {
    authReady,
    language,
    firebaseUser,
    profile,
    isAdmin,
    globalSettings,
    guestDailyUsed,
    incrementGuestUsage,
    effectiveDailyLimit,
    isFavorite,
    toggleFavoriteTool,
    markToolVisited,
    saveGeneration,
    addProject,
  } = useAuth();
  const { showToast } = useToast();
  const t = TRANSLATIONS[language];

  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [tone, setTone] = useState(TONE_OPTIONS[2]);
  const [outputLanguage, setOutputLanguage] = useState(
    language === 'hi' ? 'Hindi' : 'Auto (Match Question)',
  );
  const [answerStyle, setAnswerStyle] = useState(ANSWER_STYLE_OPTIONS[0]);
  const [provider, setProvider] = useState<AiProviderId>('auto');
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [activeProviderName, setActiveProviderName] = useState('Google Gemini');

  const [output, setOutput] = useState('');
  const [isSampleOutput, setIsSampleOutput] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [waitingFirstToken, setWaitingFirstToken] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiNotConfigured, setAiNotConfigured] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savingProject, setSavingProject] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const streamedTextRef = useRef<string>('');
  const markToolVisitedRef = useRef(markToolVisited);
  const visitedToolIdRef = useRef<string | null>(null);

  useEffect(() => {
    markToolVisitedRef.current = markToolVisited;
  }, [markToolVisited]);

  const userUid = firebaseUser?.uid || null;

  // Reset workspace inputs strictly when switching toolId so profile updates never clear the generated answer.
  useEffect(() => {
    abortRef.current?.abort();
    setStreaming(false);
    setWaitingFirstToken(false);
    setErrorMsg(null);
    setIsSampleOutput(false);

    const current = getToolById(toolId);
    if (!current) {
      streamedTextRef.current = '';
      setOutput('');
      return;
    }

    const defaults: Record<string, string> = {};
    current.fields.forEach((f) => {
      defaults[f.key] = f.defaultValue || '';
    });
    setInputs(defaults);

    if (!userUid) {
      streamedTextRef.current = '';
      setOutput('');
      return;
    }

    let cached = '';
    try {
      cached = sessionStorage.getItem(outputCacheKey(toolId)) || '';
    } catch {
      cached = '';
    }
    streamedTextRef.current = cached;
    setOutput(cached);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolId]);

  // Sync cached output and visited tracking strictly on sign-in / sign-out transitions.
  useEffect(() => {
    if (!userUid) {
      abortRef.current?.abort();
      setStreaming(false);
      setWaitingFirstToken(false);
      streamedTextRef.current = '';
      setOutput('');
      visitedToolIdRef.current = null;
      return;
    }
    const current = getToolById(toolId);
    if (!current) return;
    if (!streamedTextRef.current) {
      try {
        const cached = sessionStorage.getItem(outputCacheKey(toolId)) || '';
        if (cached) {
          streamedTextRef.current = cached;
          setOutput(cached);
        }
      } catch {
        // Ignore storage errors.
      }
    }
    if (visitedToolIdRef.current !== current.id) {
      visitedToolIdRef.current = current.id;
      markToolVisitedRef.current(current.id).catch(() => {});
    }
  }, [toolId, userUid]);

  useEffect(() => {
    checkAiHealth().then((health) => {
      setAiNotConfigured(!health.aiConfigured);
      setProviders(health.providers);
      const active = health.providers.find((p) => p.configured);
      if (active) {
        setActiveProviderName(active.name);
      }
    });
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!tool) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Tool not found
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            The requested AI tool could not be located in the 50-tool suite.
          </p>
          <button
            type="button"
            onClick={() => navigate({ page: 'tools', category: 'all' })}
            className="mt-5 rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-900 cursor-pointer"
          >
            Browse All 50 Tools
          </button>
        </div>
      </div>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="flex items-center gap-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
          Checking sign-in status...
        </div>
      </div>
    );
  }

  const goToAuthForTool = (mode: 'login' | 'register') => {
    try {
      sessionStorage.setItem('ai_toolkit_post_login_hash', `#/tool/${tool.id}`);
    } catch {
      // Ignore storage restrictions.
    }
    navigate({ page: 'auth', mode });
  };

  if (!firebaseUser) {
    return (
      <div className="min-h-[72vh] flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-12">
        <div className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10 text-center shadow-sm">
          <div className="h-14 w-14 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center mx-auto mb-4">
            <Lock className="h-7 w-7" />
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
            Login Required · Tool #{String(tool.number).padStart(2, '0')}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white mt-1.5">
            {language === 'hi' ? tool.nameHi : tool.name}
          </h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {language === 'hi'
              ? 'कोई भी AI टूल खोलने के लिए पहले लॉगिन करना ज़रूरी है। लॉगिन करने के बाद आप सीधे इसी टूल पर वापस आ जाएंगे।'
              : 'Please sign in first to open and use any AI tool. You will be redirected right back to this tool after signing in.'}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => goToAuthForTool('login')}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-6 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
            >
              Sign In to Open Tool
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => goToAuthForTool('register')}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Create Free Account
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate({ page: 'tools', category: 'all' })}
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-violet-600 dark:text-slate-400 dark:hover:text-violet-300 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to All 50 Tools
          </button>
        </div>
      </div>
    );
  }

  const toolIndex = AI_TOOLS.findIndex((item) => item.id === tool.id);
  const prevTool = AI_TOOLS[(toolIndex - 1 + AI_TOOLS.length) % AI_TOOLS.length];
  const nextTool = AI_TOOLS[(toolIndex + 1) % AI_TOOLS.length];

  const fav = isFavorite(tool.id);
  const inMaintenance = !isAdmin && globalSettings.maintenanceMode;
  const isDisabledByAdmin = !isAdmin && globalSettings.disabledToolIds.includes(tool.id);
  const isSuspended = !isAdmin && Boolean(profile?.isSuspended);
  const hasAccess = hasTierAccess(profile?.plan, tool.tierRequired, isAdmin);
  const guestBlocked = false;
  const usedToday = profile ? profile.dailyUsed : guestDailyUsed;
  const quotaReached = !isAdmin && usedToday >= effectiveDailyLimit;

  const isLockedOrBlocked =
    inMaintenance || isDisabledByAdmin || isSuspended || !hasAccess || guestBlocked;

  const runGeneration = async () => {
    setErrorMsg(null);

    if (!firebaseUser) {
      const msg = 'Please sign in first to use AI tools.';
      setErrorMsg(msg);
      showToast(msg, 'info');
      goToAuthForTool('login');
      return;
    }

    if (inMaintenance) {
      const msg = 'Platform is temporarily in maintenance mode.';
      setErrorMsg(msg);
      showToast(msg, 'info');
      return;
    }

    if (isDisabledByAdmin) {
      const msg = 'This AI tool is currently disabled by the administrator.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (isSuspended) {
      const msg = 'Your account is currently suspended by the administrator.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (!hasAccess) {
      const msg = `${tool.name} requires an Admin-verified ${tool.tierRequired.toUpperCase()} subscription plan.`;
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    for (const field of tool.fields) {
      if (field.required && !(inputs[field.key] || '').trim()) {
        const msg = `Please fill in "${field.label}" before generating.`;
        setErrorMsg(msg);
        showToast(msg, 'error');
        return;
      }
    }

    if (quotaReached) {
      const msg = profile
        ? `Daily limit reached (${usedToday}/${effectiveDailyLimit} on ${profile.plan.toUpperCase()} plan). Request a plan upgrade for higher daily capacity.`
        : `Guest daily limit reached (${usedToday}/${effectiveDailyLimit}). Sign in or upgrade your plan for more generations.`;
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    streamedTextRef.current = '';
    setOutput('');
    setIsSampleOutput(false);
    setStreaming(true);
    setWaitingFirstToken(true);

    const activeToolId = tool.id;
    const activeToolName = tool.name;
    const activeCategoryLabel = tool.categoryLabel;
    const prompt = tool.buildPrompt(inputs);

    const res = await streamAiContent(
      {
        toolId: activeToolId,
        toolName: activeToolName,
        category: activeCategoryLabel,
        prompt,
        tone,
        language: outputLanguage,
        answerStyle,
        provider,
      },
      (partialText, providerLabel) => {
        setWaitingFirstToken(false);
        setActiveProviderName(providerLabel);
        if (partialText) {
          streamedTextRef.current = partialText;
          setOutput(partialText);
        }
      },
      controller.signal,
    );

    setStreaming(false);
    setWaitingFirstToken(false);
    abortRef.current = null;

    if (!res.ok) {
      if (res.code === 'AUTH_REQUIRED') {
        showToast('Please sign in again to continue using AI tools.', 'info');
        goToAuthForTool('login');
        return;
      }
      if (res.code === 'AI_NOT_CONFIGURED') {
        setAiNotConfigured(true);
      }
      setErrorMsg(res.message);
      showToast(res.message, 'error');
      if (streamedTextRef.current) {
        setOutput(streamedTextRef.current);
      }
      return;
    }

    setActiveProviderName(res.providerName);
    const finalText = (res.output || streamedTextRef.current || '').trim();
    if (finalText) {
      streamedTextRef.current = finalText;
      setOutput(finalText);
      try {
        sessionStorage.setItem(outputCacheKey(activeToolId), finalText);
      } catch {
        // Ignore sessionStorage write failure.
      }
    }

    if (res.aborted) {
      showToast('Generation stopped.', 'info');
      return;
    }

    showToast('Generated successfully!', 'success');

    const firstVal = Object.values(inputs).find((v) => v.trim().length > 0) || activeToolName;
    if (finalText) {
      if (firebaseUser && firebaseUser.emailVerified) {
        saveGeneration({
          toolId: activeToolId,
          toolName: activeToolName,
          category: activeCategoryLabel,
          promptSummary: firstVal,
          output: finalText,
          tone,
          language: outputLanguage,
        }).catch((err) => {
          console.error('Failed to persist generation:', err);
        });
      } else if (!isAdmin) {
        incrementGuestUsage();
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runGeneration();
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleCopy = async () => {
    if (!output) return;
    const ok = await copyTextSafely(output);
    if (!ok) {
      showToast('Could not copy automatically. Please select and copy the text.', 'error');
      return;
    }
    setCopied(true);
    showToast('Copied to clipboard.', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setWaitingFirstToken(false);
    const cleared: Record<string, string> = {};
    tool.fields.forEach((f) => {
      cleared[f.key] = f.defaultValue || '';
    });
    streamedTextRef.current = '';
    setInputs(cleared);
    setOutput('');
    setIsSampleOutput(false);
    setErrorMsg(null);
    try {
      sessionStorage.removeItem(outputCacheKey(tool.id));
    } catch {
      // Ignore storage errors.
    }
  };

  const handleSaveProject = async () => {
    if (!output) return;
    if (!firebaseUser) {
      showToast('Please sign in to save projects to your cloud dashboard.', 'info');
      navigate({ page: 'auth', mode: 'login' });
      return;
    }
    if (!firebaseUser.emailVerified) {
      showToast('Please verify your email address to save cloud projects.', 'info');
      return;
    }

    setSavingProject(true);
    try {
      const firstInput = Object.values(inputs).find((v) => v.trim().length > 0) || tool.name;
      await addProject({
        title: `${tool.name} - ${firstInput.slice(0, 60)}`,
        description: `Style: ${answerStyle} | Tone: ${tone} | Language: ${outputLanguage}`,
        category: tool.categoryLabel,
        content: output,
        toolId: tool.id,
      });
      showToast('Saved to your Dashboard Projects!', 'success');
    } catch {
      showToast('Could not save project. Please try again.', 'error');
    } finally {
      setSavingProject(false);
    }
  };

  const handlePreviewSample = () => {
    setErrorMsg(null);
    setIsSampleOutput(true);
    streamedTextRef.current = tool.sampleOutput;
    setOutput(tool.sampleOutput);
    showToast('Loaded sample preview (demo preview only — not live AI).', 'info');
  };

  const appendFieldVoice = (fieldKey: string, spoken: string) => {
    setInputs((prev) => {
      const existing = (prev[fieldKey] || '').trim();
      return {
        ...prev,
        [fieldKey]: existing ? `${existing} ${spoken}` : spoken,
      };
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 sm:py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Top Context & Sequential Tool Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate({ page: 'tools', category: tool.category })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-400 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Tools
            </button>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => navigate({ page: 'tool', toolId: prevTool.id })}
                title={`Previous: ${prevTool.name}`}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Prev #{String(prevTool.number).padStart(2, '0')}
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'tool', toolId: nextTool.id })}
                title={`Next: ${nextTool.name}`}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors cursor-pointer"
              >
                Next #{String(nextTool.number).padStart(2, '0')}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="hidden md:block text-xs text-slate-500 dark:text-slate-400">
              <span>{language === 'hi' ? tool.categoryLabelHi : tool.categoryLabel}</span>
              <span className="mx-1.5" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                {String(tool.number).padStart(2, '0')} of {AI_TOOLS.length}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto min-w-0">
            <select
              aria-label="Switch AI tool"
              value={tool.id}
              onChange={(e) => navigate({ page: 'tool', toolId: e.target.value })}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-violet-500/40 min-w-0 flex-1 sm:flex-initial w-full sm:w-auto sm:max-w-[230px]"
            >
              {AI_TOOLS.map((item) => (
                <option key={item.id} value={item.id}>
                  {String(item.number).padStart(2, '0')} · {item.name}
                  {item.tierRequired !== 'free' && !hasTierAccess(profile?.plan, item.tierRequired, isAdmin)
                    ? ` (${item.tierRequired.toUpperCase()})`
                    : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => toggleFavoriteTool(tool.id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                fav
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${fav ? 'fill-amber-400 text-amber-400' : ''}`} />
              {fav ? 'Saved' : 'Favourite'}
            </button>
          </div>
        </div>

        {/* Tool Header */}
        <div className={`rounded-2xl border bg-white dark:bg-slate-900 p-6 mb-6 ${tool.palette.border}`}>
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className={`h-14 w-14 rounded-2xl flex items-center justify-center shrink-0 ${tool.palette.iconBg} ${tool.palette.iconText}`}>
              <ToolIcon name={tool.iconName} className="h-7 w-7" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                <span className="font-mono tabular-nums">Tool {String(tool.number).padStart(2, '0')}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize font-semibold text-violet-700 dark:text-violet-300">
                  {tool.tierRequired} tier
                </span>
                {isAdmin && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Admin Free Access
                    </span>
                  </>
                )}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white">
                {language === 'hi' ? tool.nameHi : tool.name}
              </h1>
              <p className="mt-1 text-sm sm:text-base text-slate-600 dark:text-slate-400">
                {language === 'hi' ? tool.shortDescHi : tool.shortDesc}
              </p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <div className="text-xs text-slate-500 dark:text-slate-400">Daily Quota</div>
              <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {isAdmin ? 'Unlimited (Admin)' : `${usedToday} / ${effectiveDailyLimit}`}
              </div>
            </div>
          </div>
        </div>

        {/* Access / Status Gate Cards */}
        {inMaintenance ? (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-white dark:bg-slate-900 p-10 text-center max-w-2xl mx-auto">
            <Wrench className="h-10 w-10 text-amber-600 dark:text-amber-400 mx-auto mb-3" />
            <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
              Scheduled Maintenance in Progress
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              The administrator has temporarily enabled maintenance mode across AI tools. Please check back in a little while.
            </p>
          </div>
        ) : isDisabledByAdmin ? (
          <div className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center max-w-2xl mx-auto">
            <Ban className="h-10 w-10 text-slate-500 mx-auto mb-3" />
            <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
              This Tool Is Currently Paused
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {tool.name} has been temporarily disabled by the administrator. You can try another active tool using Previous or Next below.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate({ page: 'tools', category: 'all' })}
                className="rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-900 cursor-pointer"
              >
                Browse Active Tools
              </button>
            </div>
          </div>
        ) : isSuspended ? (
          <div className="rounded-2xl border border-rose-300 dark:border-rose-800/70 bg-white dark:bg-slate-900 p-10 text-center max-w-2xl mx-auto">
            <Ban className="h-10 w-10 text-rose-600 mx-auto mb-3" />
            <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
              Account Access Restricted
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Your account is currently suspended by the administrator. Please reach out via the Contact page if you believe this is a mistake.
            </p>
            <button
              type="button"
              onClick={() => navigate({ page: 'contact' })}
              className="mt-6 rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-900 cursor-pointer"
            >
              Contact Support
            </button>
          </div>
        ) : !hasAccess ? (
          <div className="rounded-2xl border border-violet-300 dark:border-violet-800/70 bg-white dark:bg-slate-900 p-10 text-center max-w-2xl mx-auto shadow-sm">
            <div className="h-14 w-14 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center mx-auto mb-4">
              <Lock className="h-7 w-7" />
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
              Verified {tool.tierRequired.toUpperCase()} Plan Required
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white mt-1.5">
              Unlock {tool.name}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
              For security, premium {tool.tierRequired.toUpperCase()} tools stay locked until your subscription request is manually verified and approved by the Admin.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate({ page: 'pricing' })}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-6 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
              >
                <Crown className="h-4 w-4" />
                Request {tool.tierRequired.toUpperCase()} Verification
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'tools', category: 'all' })}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Explore Free Tools
              </button>
            </div>
          </div>
        ) : guestBlocked ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center max-w-2xl mx-auto">
            <Lock className="h-10 w-10 text-violet-600 mx-auto mb-3" />
            <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
              Sign In Required
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Please sign in to your account to run AI tools and track your daily quota.
            </p>
            <button
              type="button"
              onClick={() => navigate({ page: 'auth', mode: 'login' })}
              className="mt-6 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-6 py-3 text-sm font-bold text-white cursor-pointer"
            >
              Sign In Now
            </button>
          </div>
        ) : (
          <>
            {/* AI Setup Banner if no server key configured */}
            {aiNotConfigured && (
              <div className="mb-6 rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Info className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm text-amber-950 dark:text-amber-200">
                    Live AI service is currently unavailable. You can view a clearly labeled static sample preview below.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handlePreviewSample}
                  className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Preview Sample Output
                </button>
              </div>
            )}

            {/* Workspace Split: Inputs (Left) + Streaming Output (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Input Panel */}
              <form
                onSubmit={handleSubmit}
                className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
              >
                {tool.fields.map((field) => (
                  <div key={field.key}>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                        {language === 'hi' ? field.labelHi : field.label}
                        {field.required && <span className="text-rose-500 ml-1">*</span>}
                      </label>
                      {(field.type === 'text' || field.type === 'textarea') && (
                        <VoiceInputButton
                          languageHint={outputLanguage}
                          onTranscript={(spoken) => appendFieldVoice(field.key, spoken)}
                          disabled={streaming}
                          compact
                          label={language === 'hi' ? 'बोलें' : 'Speak'}
                        />
                      )}
                    </div>

                    {field.type === 'text' && (
                      <input
                        type="text"
                        value={inputs[field.key] || ''}
                        onChange={(e) => setInputs((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        placeholder={field.placeholder}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                      />
                    )}

                    {field.type === 'textarea' && (
                      <textarea
                        rows={4}
                        value={inputs[field.key] || ''}
                        onChange={(e) => setInputs((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        placeholder={field.placeholder}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40 resize-y"
                      />
                    )}

                    {field.type === 'select' && (
                      <select
                        value={inputs[field.key] || field.defaultValue || ''}
                        onChange={(e) => setInputs((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                      >
                        {field.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ))}

                {/* Tone, Language, Answer Style & AI Engine */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      {t.languageLabel}
                    </label>
                    <select
                      value={outputLanguage}
                      onChange={(e) => setOutputLanguage(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    >
                      {LANGUAGE_OPTIONS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      Answer Format
                    </label>
                    <select
                      value={answerStyle}
                      onChange={(e) => setAnswerStyle(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    >
                      {ANSWER_STYLE_OPTIONS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      {t.toneLabel}
                    </label>
                    <select
                      value={tone}
                      onChange={(e) => setTone(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    >
                      {TONE_OPTIONS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      AI Engine
                    </label>
                    <select
                      value={provider}
                      onChange={(e) => setProvider(e.target.value as AiProviderId)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    >
                      <option value="auto">Auto (Fastest Active)</option>
                      {providers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.configured ? `${p.name} (Ready)` : `${p.name} (Not configured)`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-3 space-y-2 text-xs text-rose-700 dark:text-rose-300">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                    {quotaReached && (
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'pricing' })}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        Request Higher Quota Plan
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-3 pt-1">
                  {streaming ? (
                    <button
                      type="button"
                      onClick={handleStop}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-rose-700 transition-colors cursor-pointer"
                    >
                      <Square className="h-4 w-4 fill-current" />
                      Stop Generating
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={isLockedOrBlocked}
                      className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r ${tool.palette.gradient} px-5 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer`}
                    >
                      <Sparkles className="h-4 w-4" />
                      {t.generateBtn}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleClear}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t.clearBtn}
                  </button>
                </div>
              </form>

              {/* Output Panel */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col min-h-[520px]">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {t.outputTitle}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {isSampleOutput
                        ? 'Demo Preview Mode (Static Sample Output)'
                        : streaming
                          ? `${activeProviderName} · Streaming natural answer live...`
                          : `${activeProviderName} · 100% natural, simple step-by-step text`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!output}
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? t.copied : t.copyBtn}
                    </button>

                    <button
                      type="button"
                      disabled={!output}
                      onClick={() => output && downloadAsTxt(tool.id, tool.name, output)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5 text-blue-500" />
                      {t.downloadTxt}
                    </button>

                    <button
                      type="button"
                      disabled={!output}
                      onClick={() => output && downloadAsPdf(tool.id, tool.name, output)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5 text-rose-500" />
                      {t.downloadPdf}
                    </button>

                    <button
                      type="button"
                      disabled={streaming || !output}
                      onClick={runGeneration}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-violet-500" />
                      {t.regenerateBtn}
                    </button>

                    <button
                      type="button"
                      disabled={streaming || !output || savingProject || isSampleOutput}
                      onClick={handleSaveProject}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      {savingProject ? 'Saving...' : t.saveToProject}
                    </button>
                  </div>
                </div>

                <div className="flex-1 pt-5">
                  {waitingFirstToken ? (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-sm font-medium text-violet-700 dark:text-violet-300">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Starting live detailed response...</span>
                      </div>
                      <div className="space-y-3 animate-pulse">
                        <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                        <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
                        <div className="h-4 w-11/12 rounded bg-slate-100 dark:bg-slate-800/70" />
                        <div className="h-4 w-4/5 rounded bg-slate-100 dark:bg-slate-800/70" />
                      </div>
                    </div>
                  ) : output ? (
                    <div className="whitespace-pre-wrap text-sm sm:text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 font-normal">
                      {output}
                      {streaming && (
                        <span
                          aria-hidden="true"
                          className="inline-block w-2 h-4 ml-1 align-middle bg-violet-600 dark:bg-violet-400 animate-pulse"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center px-6">
                      <div className={`h-14 w-14 rounded-2xl flex items-center justify-center mb-4 ${tool.palette.iconBg} ${tool.palette.iconText}`}>
                        <ToolIcon name={tool.iconName} className="h-6 w-6" />
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Ready for fast, natural, step-by-step answers
                      </h3>
                      <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md">
                        Type or tap <strong>Speak</strong> on any field on the left, choose Hindi, English, Hinglish, or Auto-Match, and click <strong>{t.generateBtn}</strong>. Your full answer stays on screen until you click Clear.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Bottom Sequential Previous / Next Tool Navigation */}
        <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate({ page: 'tool', toolId: prevTool.id })}
            className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 text-left hover:border-violet-400 transition-colors cursor-pointer sm:max-w-xs"
          >
            <ArrowLeft className="h-4 w-4 text-slate-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Previous Tool · #{String(prevTool.number).padStart(2, '0')}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {language === 'hi' ? prevTool.nameHi : prevTool.name}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate({ page: 'tools', category: 'all' })}
            className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-violet-700 dark:hover:text-violet-300 text-center cursor-pointer py-2"
          >
            View All {AI_TOOLS.length} Tools
          </button>

          <button
            type="button"
            onClick={() => navigate({ page: 'tool', toolId: nextTool.id })}
            className="flex items-center justify-end gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 text-right hover:border-violet-400 transition-colors cursor-pointer sm:max-w-xs"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Next Tool · #{String(nextTool.number).padStart(2, '0')}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {language === 'hi' ? nextTool.nameHi : nextTool.name}
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
