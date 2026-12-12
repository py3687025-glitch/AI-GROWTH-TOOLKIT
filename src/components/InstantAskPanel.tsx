import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Lock,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  checkAiHealth,
  streamAiContent,
  type AiProviderId,
  type ProviderInfo,
} from '../lib/aiService';
import { copyTextSafely, downloadAsPdf, downloadAsTxt } from '../lib/exportUtils';
import { VoiceInputButton } from './VoiceInputButton';
import type { AppRoute } from '../types';

const ASK_LANGUAGES = [
  'Auto (Match Question)',
  'Hinglish (Hindi + English)',
  'Hindi',
  'English',
  'Hindi + English + Hinglish',
  'Spanish',
  'French',
  'German',
];

const ASK_STYLES = [
  'Step-by-Step Detailed Guide',
  'Long In-Depth Explanation',
  'Simple Beginner Friendly',
  'Checklist with Examples',
  'Match My Exact Prompt Format',
];

const QUICK_QUESTIONS = [
  {
    label: 'Online business step by step (Hinglish)',
    prompt: 'Apna online business zero se step by step kaise shuru kare? Saral Hinglish mein poora detail guide aur real example do.',
    lang: 'Hinglish (Hindi + English)',
  },
  {
    label: 'SEO saral Hindi mein samjhao',
    prompt: 'SEO kya hota hai aur apni website ko Google par number 1 rank kaise kare? Saral Hindi mein step by step aur vistar se bataiye.',
    lang: 'Hindi',
  },
  {
    label: 'Grow Instagram 0 to 10K (English)',
    prompt: 'Give me a long, detailed, step-by-step beginner guide to growing a new Instagram business page from 0 to 10,000 targeted followers.',
    lang: 'English',
  },
  {
    label: '30-day YouTube plan (All 3 languages)',
    prompt: 'Explain how to start a YouTube channel and get the first 1,000 subscribers step by step in simple words.',
    lang: 'Hindi + English + Hinglish',
  },
];

const SS_INSTANT_ANSWER_KEY = 'ai_toolkit_instant_answer';

interface InstantAskPanelProps {
  navigate: (route: AppRoute) => void;
}

export function InstantAskPanel({ navigate }: InstantAskPanelProps) {
  const {
    language,
    firebaseUser,
    profile,
    isAdmin,
    globalSettings,
    guestDailyUsed,
    incrementGuestUsage,
    effectiveDailyLimit,
    saveGeneration,
    addProject,
  } = useAuth();
  const { showToast } = useToast();

  const [question, setQuestion] = useState('');
  const [outputLanguage, setOutputLanguage] = useState<string>('Auto (Match Question)');
  const [answerStyle, setAnswerStyle] = useState<string>(ASK_STYLES[0]);
  const [provider, setProvider] = useState<AiProviderId>('auto');
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [activeProviderLabel, setActiveProviderLabel] = useState('Google Gemini');

  const [answer, setAnswer] = useState<string>('');
  const [streaming, setStreaming] = useState(false);
  const [waitingFirstToken, setWaitingFirstToken] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [savingProject, setSavingProject] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const streamedRef = useRef<string>('');
  const userUid = firebaseUser?.uid || null;

  useEffect(() => {
    if (!userUid) {
      abortRef.current?.abort();
      setStreaming(false);
      setWaitingFirstToken(false);
      streamedRef.current = '';
      setAnswer('');
      setErrorMsg(null);
      return;
    }
    if (!streamedRef.current) {
      try {
        const cached = sessionStorage.getItem(SS_INSTANT_ANSWER_KEY) || '';
        if (cached) {
          streamedRef.current = cached;
          setAnswer(cached);
        }
      } catch {
        // Ignore storage restrictions.
      }
    }
  }, [userUid]);

  useEffect(() => {
    checkAiHealth().then((health) => {
      setProviders(health.providers);
      const active = health.providers.find((p) => p.configured);
      if (active) {
        setActiveProviderLabel(active.name);
      }
    });
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const usedToday = profile ? profile.dailyUsed : guestDailyUsed;
  const remainingToday = isAdmin
    ? Number.POSITIVE_INFINITY
    : Math.max(0, effectiveDailyLimit - usedToday);

  const runAsk = async (overrideQuestion?: string, overrideLang?: string) => {
    const q = (overrideQuestion ?? question).trim();
    const lang = overrideLang ?? outputLanguage;
    setErrorMsg(null);

    if (!firebaseUser) {
      const msg = 'Please login first to use AI Ask.';
      setErrorMsg(msg);
      showToast(msg, 'info');
      navigate({ page: 'auth', mode: 'login' });
      return;
    }

    if (!isAdmin && globalSettings.maintenanceMode) {
      const msg = 'Platform is currently in maintenance mode. Please check back shortly.';
      setErrorMsg(msg);
      showToast(msg, 'info');
      return;
    }

    if (!isAdmin && profile?.isSuspended) {
      const msg = 'Your account is currently suspended by the administrator.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (!q) {
      const msg =
        language === 'hi'
          ? 'कृपया उत्तर पाने के लिए अपना प्रश्न लिखें या बोलें।'
          : 'Please type or speak a question to get an instant answer.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (!isAdmin && usedToday >= effectiveDailyLimit) {
      const msg = profile
        ? `Daily limit reached (${usedToday}/${effectiveDailyLimit} on ${profile.plan.toUpperCase()} plan). Request a plan upgrade for higher daily quota.`
        : `Free guest daily limit reached (${usedToday}/${effectiveDailyLimit}). Sign in or upgrade your plan to continue.`;
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    streamedRef.current = '';
    setAnswer('');
    setStreaming(true);
    setWaitingFirstToken(true);

    const res = await streamAiContent(
      {
        toolId: 'instant-ai-ask',
        toolName: 'Instant AI Answer Assistant',
        category: 'General Q&A',
        prompt: q,
        tone: 'Friendly, Simple & Detailed',
        language: lang,
        answerStyle,
        provider,
      },
      (partialText, providerName) => {
        setWaitingFirstToken(false);
        setActiveProviderLabel(providerName);
        if (partialText) {
          streamedRef.current = partialText;
          setAnswer(partialText);
        }
      },
      controller.signal,
    );

    setStreaming(false);
    setWaitingFirstToken(false);
    abortRef.current = null;

    if (!res.ok) {
      if (res.code === 'AUTH_REQUIRED') {
        showToast('Please login first to use AI Ask.', 'info');
        navigate({ page: 'auth', mode: 'login' });
        return;
      }
      setErrorMsg(res.message);
      showToast(res.message, 'error');
      if (streamedRef.current) {
        setAnswer(streamedRef.current);
      }
      return;
    }

    setActiveProviderLabel(res.providerName);
    const finalText = (res.output || streamedRef.current || '').trim();
    if (finalText) {
      streamedRef.current = finalText;
      setAnswer(finalText);
      try {
        sessionStorage.setItem(SS_INSTANT_ANSWER_KEY, finalText);
      } catch {
        // Ignore storage quota restrictions.
      }
    }

    if (res.aborted) {
      showToast('Response stopped.', 'info');
      return;
    }

    if (finalText) {
      if (firebaseUser && firebaseUser.emailVerified) {
        saveGeneration({
          toolId: 'instant-ai-ask',
          toolName: 'Instant AI Answer Assistant',
          category: 'General Q&A',
          promptSummary: q.slice(0, 1000),
          output: finalText,
          tone: answerStyle,
          language: lang,
        }).catch((err) => console.error('Failed to save instant ask history:', err));
      } else if (!isAdmin) {
        incrementGuestUsage();
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAsk();
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleCopy = async () => {
    if (!answer) return;
    const ok = await copyTextSafely(answer);
    if (!ok) {
      showToast('Could not copy automatically. Please select and copy the text.', 'error');
      return;
    }
    setCopied(true);
    showToast('Answer copied to clipboard.', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveProject = async () => {
    if (!answer) return;
    if (!firebaseUser) {
      showToast('Sign in to save answers to your Dashboard Projects.', 'info');
      navigate({ page: 'auth', mode: 'login' });
      return;
    }
    if (!firebaseUser.emailVerified) {
      showToast('Please verify your email address to save cloud projects.', 'info');
      return;
    }
    setSavingProject(true);
    try {
      await addProject({
        title: question.trim().slice(0, 80) || 'Instant AI Answer',
        description: `Style: ${answerStyle} | Language: ${outputLanguage}`,
        category: 'General Q&A',
        content: answer,
        toolId: 'instant-ai-ask',
      });
      showToast('Saved to your Dashboard Projects.', 'success');
    } catch {
      showToast('Could not save project right now.', 'error');
    } finally {
      setSavingProject(false);
    }
  };

  const handleAppendVoice = (spoken: string) => {
    setQuestion((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
  };

  return (
    <section
      id="instant-ask-section"
      className="py-14 sm:py-16 border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-b from-slate-50 to-white dark:from-slate-900/50 dark:to-slate-950"
    >
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-8">
          <p className="text-xs font-bold tracking-wide text-violet-700 dark:text-violet-300">
            {language === 'hi'
              ? 'लाइव स्ट्रीमिंग · बोलकर पूछें · हिंदी, अंग्रेज़ी और हिंग्लिश · सरल और प्राकृतिक उत्तर'
              : 'Live Fast Streaming · Voice Input · Hindi, English & Hinglish · Natural Step-by-Step Answers'}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white mt-2 [text-wrap:balance]">
            {language === 'hi'
              ? 'कुछ भी पूछें — तुरंत स्टेप-बाय-स्टेप AI उत्तर पाएं'
              : 'Ask Anything — Get Instant Step-by-Step AI Answers'}
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
            {language === 'hi'
              ? 'कोई भी सवाल लिखें या माइक से बोलें — सरल भाषा में लंबा, विस्तृत, प्राकृतिक जवाब तुरंत लाइव पढ़ते जाएं।'
              : 'Type or speak any question in Hindi, English, or Hinglish. Natural, human-like, step-by-step plain text answers stream immediately.'}
          </p>
        </div>

        <div className="rounded-2xl border border-violet-200/90 dark:border-violet-800/60 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-lg">
          {!firebaseUser && (
            <div className="mb-4 rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/80 dark:bg-violet-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-violet-950 dark:text-violet-200">
                <Lock className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
                <span>
                  {language === 'hi'
                    ? 'AI से सवाल पूछने के लिए पहले लॉगिन करें।'
                    : 'Please sign in first to ask AI questions and unlock live answers.'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate({ page: 'auth', mode: 'login' })}
                  className="rounded-lg bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'auth', mode: 'register' })}
                  className="rounded-lg border border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-violet-800 dark:text-violet-200 cursor-pointer"
                >
                  Register
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="instant-ai-question" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {language === 'hi' ? 'अपना प्रश्न लिखें या बोलें' : 'Ask Your Question'}
              </label>
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {!firebaseUser
                    ? 'Login required'
                    : isAdmin
                      ? 'Unlimited · Admin'
                      : `${remainingToday} / ${effectiveDailyLimit} left today`}
                </span>
                <VoiceInputButton
                  languageHint={outputLanguage}
                  onTranscript={handleAppendVoice}
                  disabled={!firebaseUser || streaming}
                  compact
                  label={language === 'hi' ? 'बोलें' : 'Speak'}
                />
              </div>
            </div>

            <textarea
              id="instant-ai-question"
              rows={3}
              disabled={!firebaseUser || streaming}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !streaming && firebaseUser) {
                  e.preventDefault();
                  runAsk();
                }
              }}
              placeholder={
                !firebaseUser
                  ? language === 'hi'
                    ? 'प्रश्न पूछने के लिए कृपया पहले ऊपर Sign In बटन से लॉगिन करें...'
                    : 'Sign in first to type or speak any question...'
                  : language === 'hi'
                    ? 'अपना कोई भी सवाल लिखें या Speak बटन दबाकर बोलें... जैसे: ऑनलाइन बिज़नेस स्टेप-बाय-स्टेप कैसे शुरू करें?'
                    : 'Ask any question in Hindi, English, or Hinglish — or tap Speak to ask by voice...'
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-4 py-3.5 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40 resize-y disabled:opacity-60 disabled:cursor-not-allowed"
            />

            {/* Quick Starter Buttons */}
            <div className="flex flex-wrap gap-2">
              {QUICK_QUESTIONS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={!firebaseUser || streaming}
                  onClick={() => {
                    setQuestion(item.prompt);
                    setOutputLanguage(item.lang);
                    runAsk(item.prompt, item.lang);
                  }}
                  className="text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-400 dark:hover:border-violet-500 hover:text-violet-700 dark:hover:text-violet-300 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Settings Row + Action Button */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Language / भाषा
                </label>
                <select
                  disabled={!firebaseUser || streaming}
                  value={outputLanguage}
                  onChange={(e) => setOutputLanguage(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40 disabled:opacity-60"
                >
                  {ASK_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Answer Format
                </label>
                <select
                  disabled={!firebaseUser || streaming}
                  value={answerStyle}
                  onChange={(e) => setAnswerStyle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40 disabled:opacity-60"
                >
                  {ASK_STYLES.map((style) => (
                    <option key={style} value={style}>
                      {style}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  AI Engine
                </label>
                <select
                  disabled={!firebaseUser || streaming}
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as AiProviderId)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40 disabled:opacity-60"
                >
                  <option value="auto">Auto (Fastest Active)</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.configured ? `${p.name} (Ready)` : `${p.name} (Not configured)`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                {!firebaseUser ? (
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'auth', mode: 'login' })}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    <Lock className="h-4 w-4" />
                    Sign In to Ask AI
                  </button>
                ) : streaming ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    <Send className="h-4 w-4" />
                    {language === 'hi' ? 'तुरंत उत्तर पाएं' : 'Instant Answer'}
                  </button>
                )}
              </div>
            </div>
          </form>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {!isAdmin && usedToday >= effectiveDailyLimit && (
                <button
                  type="button"
                  onClick={() => navigate({ page: 'pricing' })}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer shrink-0"
                >
                  View Plans
                </button>
              )}
            </div>
          )}

          {/* Live Output Stream Area */}
          {(waitingFirstToken || answer) && (
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  <span>{activeProviderLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{streaming ? 'Writing live...' : answerStyle}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!answer}
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    disabled={!answer}
                    onClick={() => answer && downloadAsTxt('instant-ai-answer', question || 'AI Answer', answer)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-blue-500" />
                    TXT
                  </button>
                  <button
                    type="button"
                    disabled={!answer}
                    onClick={() => answer && downloadAsPdf('instant-ai-answer', question || 'AI Answer', answer)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-rose-500" />
                    PDF
                  </button>
                  <button
                    type="button"
                    disabled={streaming || !question.trim()}
                    onClick={() => runAsk()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-violet-500" />
                    Regenerate
                  </button>
                  <button
                    type="button"
                    disabled={streaming || !answer || savingProject}
                    onClick={handleSaveProject}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-2.5 py-1.5 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    {savingProject ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    type="button"
                    disabled={streaming}
                    onClick={() => {
                      streamedRef.current = '';
                      setQuestion('');
                      setAnswer('');
                      setErrorMsg(null);
                      try {
                        sessionStorage.removeItem(SS_INSTANT_ANSWER_KEY);
                      } catch {
                        // Ignore storage errors.
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear
                  </button>
                </div>
              </div>

              {waitingFirstToken ? (
                <div className="flex items-center gap-2.5 py-6 text-sm font-medium text-violet-700 dark:text-violet-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Starting instant detailed response...</span>
                </div>
              ) : (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 p-4 sm:p-6 max-h-[540px] overflow-y-auto whitespace-pre-wrap break-words text-sm sm:text-[15px] leading-relaxed text-slate-800 dark:text-slate-100">
                  {answer}
                  {streaming && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-2 h-4 ml-1 align-middle bg-violet-600 dark:bg-violet-400 animate-pulse"
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
