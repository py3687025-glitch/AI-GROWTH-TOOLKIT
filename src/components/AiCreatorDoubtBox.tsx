import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  Lock,
  MessageSquareText,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { streamAiContent } from '../lib/aiService';
import { copyTextSafely } from '../lib/exportUtils';
import { VoiceInputButton } from './VoiceInputButton';
import type { AppRoute } from '../types';

interface DoubtMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  providerName?: string;
}

const DOUBT_STORAGE_KEY = 'ai_creator_doubt_messages';

const DOUBT_LANGUAGES = [
  'Auto (Match Question)',
  'Hinglish (Hindi + English)',
  'Hindi',
  'English',
  'Hindi + English + Hinglish',
];

const STARTER_DOUBTS = [
  'YouTube Shorts viral karne ke best natural tips?',
  'Apni website se paise kaise kamayein step by step?',
  'Explain coding beginners roadmap in simple Hinglish',
  'Instagram reach fast boost karne ka simple plan',
];

interface AiCreatorDoubtBoxProps {
  navigate: (route: AppRoute) => void;
}

export function AiCreatorDoubtBox({ navigate }: AiCreatorDoubtBoxProps) {
  const {
    firebaseUser,
    profile,
    isAdmin,
    globalSettings,
    guestDailyUsed,
    incrementGuestUsage,
    effectiveDailyLimit,
    saveGeneration,
  } = useAuth();
  const { showToast } = useToast();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [outputLanguage, setOutputLanguage] = useState<string>('Auto (Match Question)');
  const [messages, setMessages] = useState<DoubtMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [waitingFirstToken, setWaitingFirstToken] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const latestAssistantTextRef = useRef<string>('');
  const userUid = firebaseUser?.uid || null;

  useEffect(() => {
    if (!userUid) {
      abortRef.current?.abort();
      setStreaming(false);
      setWaitingFirstToken(false);
      latestAssistantTextRef.current = '';
      setMessages([]);
      setInput('');
      setErrorMsg(null);
      return;
    }
    try {
      const raw = sessionStorage.getItem(DOUBT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as DoubtMessage[];
      if (Array.isArray(parsed)) {
        setMessages(parsed.slice(-20));
      }
    } catch {
      // Ignore malformed session data.
    }
  }, [userUid]);

  useEffect(() => {
    if (!userUid) return;
    try {
      sessionStorage.setItem(DOUBT_STORAGE_KEY, JSON.stringify(messages.slice(-20)));
    } catch {
      // Ignore storage quota issues.
    }
  }, [messages, userUid]);

  useEffect(() => {
    if (open && userUid) {
      setTimeout(() => {
        inputRef.current?.focus();
        scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  }, [open, userUid]);

  useEffect(() => {
    if (open && (messages.length > 0 || waitingFirstToken)) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [messages, open, waitingFirstToken]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const usedToday = profile ? profile.dailyUsed : guestDailyUsed;
  const remainingToday = isAdmin
    ? Number.POSITIVE_INFINITY
    : Math.max(0, effectiveDailyLimit - usedToday);

  const handleAsk = async (overrideText?: string) => {
    const q = (overrideText ?? input).trim();
    setErrorMsg(null);

    if (!firebaseUser) {
      setErrorMsg('Please sign in first to ask AI Creator Doubt.');
      setOpen(false);
      showToast('Please login first to use AI Creator Doubt.', 'info');
      navigate({ page: 'auth', mode: 'login' });
      return;
    }
    if (!isAdmin && globalSettings.maintenanceMode) {
      setErrorMsg('Platform is currently in maintenance mode.');
      return;
    }
    if (!isAdmin && profile?.isSuspended) {
      setErrorMsg('Your account is currently suspended by the administrator.');
      return;
    }
    if (!q) {
      setErrorMsg('Type or tap Speak to ask your question.');
      return;
    }
    if (!isAdmin && usedToday >= effectiveDailyLimit) {
      setErrorMsg(`Daily quota reached (${usedToday}/${effectiveDailyLimit}). View Plans to request more.`);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const userMsgId = `u_${Date.now()}`;
    const assistantMsgId = `a_${Date.now() + 1}`;
    latestAssistantTextRef.current = '';

    setInput('');
    setMessages((prev) => [
      ...prev.slice(-18),
      { id: userMsgId, role: 'user', text: q },
      { id: assistantMsgId, role: 'assistant', text: '' },
    ]);
    setStreaming(true);
    setWaitingFirstToken(true);

    const recentContext = messages
      .slice(-4)
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text.slice(0, 400)}`)
      .join('\n');

    const promptWithContext = recentContext
      ? `Previous brief context:\n${recentContext}\n\nNew all-rounder question from user (answer naturally, simply, clearly, step by step with helpful examples, and do not use cluttered formatting symbols):\n${q}`
      : `All-rounder question from user (answer naturally, simply, clearly, step by step with helpful examples, and do not use cluttered formatting symbols):\n${q}`;

    const res = await streamAiContent(
      {
        toolId: 'ai-creator-doubt',
        toolName: 'AI Creator Doubt',
        category: 'General Q&A',
        prompt: promptWithContext,
        tone: 'Warm, Friendly, Human & Clear',
        language: outputLanguage,
        answerStyle: 'Step-by-Step Detailed Guide',
        provider: 'auto',
      },
      (partialText, providerName) => {
        setWaitingFirstToken(false);
        if (partialText) {
          latestAssistantTextRef.current = partialText;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, text: partialText, providerName } : m,
            ),
          );
        }
      },
      controller.signal,
    );

    setStreaming(false);
    setWaitingFirstToken(false);
    abortRef.current = null;

    if (!res.ok) {
      setMessages((prev) =>
        prev.filter((m) => !(m.id === assistantMsgId && !m.text.trim())),
      );
      if (res.code === 'AUTH_REQUIRED') {
        setOpen(false);
        showToast('Please login first to use AI Creator Doubt.', 'info');
        navigate({ page: 'auth', mode: 'login' });
        return;
      }
      setErrorMsg(res.message);
      return;
    }

    const finalText = (res.output || latestAssistantTextRef.current || '').trim();
    if (finalText) {
      latestAssistantTextRef.current = finalText;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? { ...m, text: finalText, providerName: res.providerName }
            : m,
        ),
      );

      if (!res.aborted) {
        if (firebaseUser && firebaseUser.emailVerified) {
          saveGeneration({
            toolId: 'ai-creator-doubt',
            toolName: 'AI Creator Doubt',
            category: 'General Q&A',
            promptSummary: q.slice(0, 1000),
            output: finalText,
            tone: 'Natural All-Rounder',
            language: outputLanguage,
          }).catch(() => {});
        } else if (!isAdmin) {
          incrementGuestUsage();
        }
      }
    }
  };

  const handleCopy = async (id: string, text: string) => {
    const ok = await copyTextSafely(text);
    if (!ok) {
      showToast('Could not copy automatically. Please select and copy the text.', 'error');
      return;
    }
    setCopiedId(id);
    showToast('Answer copied!', 'success');
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setWaitingFirstToken(false);
    latestAssistantTextRef.current = '';
    setMessages([]);
    setErrorMsg(null);
    try {
      sessionStorage.removeItem(DOUBT_STORAGE_KEY);
    } catch {
      // Ignore storage failure.
    }
  };

  return (
    <div className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-50 max-w-[calc(100vw-1.5rem)]">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open AI Creator Doubt all-rounder box"
          title="AI Creator Doubt — Type or Speak any question"
          className="group h-20 w-20 sm:h-24 sm:w-24 rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-orange-500 p-[2.5px] shadow-2xl hover:scale-[1.04] active:scale-[0.98] transition-transform cursor-pointer"
        >
          <div className="h-full w-full rounded-[13.5px] bg-white dark:bg-slate-950 flex flex-col items-center justify-center gap-1 px-1.5 text-center">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-orange-500 text-white flex items-center justify-center shadow-xs">
              <MessageSquareText className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <span className="font-display text-[10px] sm:text-[11px] font-extrabold leading-tight text-slate-950 dark:text-white">
              AI Creator Doubt
            </span>
          </div>
        </button>
      ) : (
        <div className="w-[min(calc(100vw-1.5rem),430px)] h-[min(calc(100dvh-5rem),560px)] max-h-[calc(100vh-5rem)] rounded-2xl border border-violet-300 dark:border-violet-800/80 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-4 py-3 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-extrabold leading-tight truncate">
                  AI Creator Doubt
                </div>
                <div className="text-[11px] text-white/90 truncate">
                  All-Rounder · Type or Speak · Fast Natural AI
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {firebaseUser && messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  title="Clear chat"
                  aria-label="Clear chat"
                  className="h-8 w-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Minimize AI Creator Doubt"
                aria-label="Close AI Creator Doubt"
                className="h-8 w-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!firebaseUser ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="h-14 w-14 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center">
                <Lock className="h-7 w-7" />
              </div>
              <div>
                <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
                  Login Required
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  AI Creator Doubt use karne ke liye pehle login karein. Sign in ke baad aap type ya bol kar koi bhi sawaal pooch sakte hain.
                </p>
              </div>
              <div className="w-full space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate({ page: 'auth', mode: 'login' });
                  }}
                  className="w-full rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate({ page: 'auth', mode: 'register' });
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Create Free Account
                </button>
              </div>
            </div>
          ) : (
            <>
          {/* Language & Quota Bar */}
          <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-2 shrink-0">
            <select
              aria-label="Doubt answer language"
              value={outputLanguage}
              onChange={(e) => setOutputLanguage(e.target.value)}
              className="min-w-0 flex-1 max-w-[65%] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
            >
              {DOUBT_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
            <span className="text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {isAdmin ? 'Unlimited · Admin' : `${remainingToday} / ${effectiveDailyLimit} left`}
            </span>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-3 py-4 space-y-4">
                <div className="h-12 w-12 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center">
                  <MessageSquareText className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                    Koi bhi sawaal likhein ya bol kar puchein
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    YouTube, business, SEO, coding, padhai, ya daily growth — simple natural Hindi, English, ya Hinglish mein instant answer payein.
                  </p>
                </div>
                <div className="w-full space-y-1.5">
                  {STARTER_DOUBTS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      disabled={streaming}
                      onClick={() => handleAsk(starter)}
                      className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors cursor-pointer"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isLastAssistant =
                  msg.role === 'assistant' && idx === messages.length - 1;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                        msg.role === 'user'
                          ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white rounded-br-sm'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm border border-slate-200/70 dark:border-slate-700/70'
                      }`}
                    >
                      {isLastAssistant && waitingFirstToken && !msg.text ? (
                        <span className="inline-flex items-center gap-2 text-violet-700 dark:text-violet-300 font-medium">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Instant answer starting...
                        </span>
                      ) : (
                        <>
                          {msg.text}
                          {isLastAssistant && streaming && (
                            <span
                              aria-hidden="true"
                              className="inline-block w-1.5 h-3.5 ml-1 align-middle bg-violet-600 dark:bg-violet-400 animate-pulse"
                            />
                          )}
                        </>
                      )}
                    </div>

                    {msg.role === 'assistant' && msg.text && !(isLastAssistant && streaming) && (
                      <div className="mt-1 flex items-center gap-2 px-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-violet-600 dark:text-slate-400 dark:hover:text-violet-300 cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {copiedId === msg.id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={scrollEndRef} />
          </div>

          {errorMsg && (
            <div className="mx-3.5 mb-2 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-rose-700 dark:text-rose-300 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{errorMsg}</span>
              </div>
              {!isAdmin && usedToday >= effectiveDailyLimit && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate({ page: 'pricing' });
                  }}
                  className="font-bold underline shrink-0 cursor-pointer"
                >
                  Plans
                </button>
              )}
            </div>
          )}

          {/* Input & Voice Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 shrink-0"
          >
            <textarea
              ref={inputRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !streaming) {
                  e.preventDefault();
                  handleAsk();
                }
              }}
              placeholder="Apna doubt likhein ya Speak dabakar bolein..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40 resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <VoiceInputButton
                languageHint={outputLanguage}
                onTranscript={(spoken) =>
                  setInput((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken))
                }
                disabled={streaming}
                compact
                label="Speak / बोलें"
              />
              {streaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-4 py-1.5 text-xs font-bold text-white hover:opacity-95 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Ask AI
                </button>
              )}
            </div>
          </form>
            </>
          )}
        </div>
      )}
    </div>
  );
}
