import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Globe,
  Layers,
  Lock,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TRANSLATIONS } from '../data/i18n';
import { AI_TOOLS, CATEGORY_META } from '../data/tools';
import { subscribeNewsletter } from '../lib/firestoreRepo';
import { ToolIcon } from '../components/ToolIcon';
import { InstantAskPanel } from '../components/InstantAskPanel';
import type { AppRoute, BillingCycle, ToolCategoryId } from '../types';

const FAQ_ITEMS = [
  {
    q: 'What is included in the AI Website & Business Growth Toolkit?',
    a: 'You get instant access to 50 specialized AI tools organized across AI Writing, Business Growth Strategy, Technical SEO, Social Media Content, and Creative Marketing workflows, plus a personal dashboard with history, saved outputs, and PDF/TXT exports.',
  },
  {
    q: 'How does the Free plan work?',
    a: 'The Free plan gives you 10 daily AI generations across our standard tools with zero credit card required. You can upgrade to Pro or Business anytime when your team needs higher daily capacity.',
  },
  {
    q: 'Are outputs generated cleanly without messy formatting symbols?',
    a: 'Yes. Every response runs through a strict formatting pipeline that eliminates markdown clutter like raw hash symbols, triple asterisks, pipes, and backslashes so you can copy-paste straight into documents, emails, and social posts.',
  },
  {
    q: 'Can I switch between English and Hindi?',
    a: 'Yes. Both the platform interface and every AI tool support English and Hindi (plus Hinglish and international languages for generated content).',
  },
  {
    q: 'How is my workspace history and account data secured?',
    a: 'User accounts and saved projects use Firebase Authentication and strict owner-isolated Cloud Firestore security rules so only you can access your generation history and saved work.',
  },
];

export function HomePage({ navigate }: { navigate: (route: AppRoute) => void }) {
  const {
    language,
    setLanguage,
    theme,
    setTheme,
    isFavorite,
    toggleFavoriteTool,
    firebaseUser,
    globalSettings,
  } = useAuth();
  const { showToast } = useToast();
  const t = TRANSLATIONS[language];

  const [quickSearch, setQuickSearch] = useState('');
  const [previewCategory, setPreviewCategory] = useState<ToolCategoryId>('writing');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  const popularTools = useMemo(() => AI_TOOLS.filter((tool) => tool.popular).slice(0, 8), []);
  const previewTools = useMemo(
    () => AI_TOOLS.filter((tool) => tool.category === previewCategory).slice(0, 4),
    [previewCategory],
  );

  const handleOpenTool = (toolId: string) => {
    if (!firebaseUser) {
      try {
        sessionStorage.setItem('ai_toolkit_post_login_hash', `#/tool/${toolId}`);
      } catch {
        // Ignore storage restrictions.
      }
      showToast('Please login first to open AI tools.', 'info');
      navigate({ page: 'auth', mode: 'login' });
      return;
    }
    navigate({ page: 'tool', toolId });
  };

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickSearch.trim()) {
      try {
        sessionStorage.setItem('ai_toolkit_pending_search', quickSearch.trim());
      } catch {
        // Ignore storage restrictions.
      }
    }
    navigate({ page: 'tools', category: 'all' });
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newsletterEmail.trim();
    if (!trimmed || !trimmed.includes('@') || !trimmed.includes('.')) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    setSubscribing(true);
    try {
      await subscribeNewsletter(trimmed);
      setNewsletterEmail('');
      showToast('Subscribed! Weekly AI growth guides will arrive in your inbox.', 'success');
    } catch {
      showToast('Could not complete subscription right now. Please try again.', 'error');
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <div className="w-full overflow-x-clip">
      {/* 1. HERO SECTION */}
      <section className="relative pt-8 pb-16 sm:pt-14 sm:pb-24 border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-b from-white via-violet-50/40 to-cyan-50/30 dark:from-slate-950 dark:via-violet-950/20 dark:to-slate-950">
        {/* Ambient rainbow prism gradients */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-28 left-1/4 h-72 w-72 sm:h-96 sm:w-96 rounded-full bg-gradient-to-tr from-violet-500/20 via-fuchsia-500/15 to-transparent blur-2xl sm:blur-3xl" />
          <div className="absolute top-12 right-1/5 h-64 w-64 sm:h-80 sm:w-80 rounded-full bg-gradient-to-bl from-cyan-400/20 via-emerald-400/15 to-transparent blur-2xl sm:blur-3xl" />
          <div className="hidden sm:block absolute -bottom-24 left-1/2 h-72 w-72 rounded-full bg-gradient-to-r from-amber-400/15 via-rose-500/15 to-transparent blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Sub-hero Workspace Controls Bar */}
          <div className="mb-8 sm:mb-10 flex flex-wrap items-center justify-between gap-3 sm:gap-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-900/75 backdrop-blur-md px-3.5 sm:px-4 py-2.5 shadow-xs">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>50 Live AI Tools</span>
              <span aria-hidden="true">·</span>
              <span>5 Growth Suites</span>
              <span aria-hidden="true">·</span>
              <span>English &amp; Hindi</span>
            </div>

            <div className="flex items-center gap-2">
              <form onSubmit={handleQuickSearchSubmit} className="hidden md:flex items-center relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3" />
                <input
                  type="text"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Jump to a tool..."
                  className="w-52 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                />
              </form>
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Globe className="h-3.5 w-3.5 text-cyan-500" />
                {language === 'en' ? 'हिंदी' : 'English'}
              </button>
              <button
                type="button"
                onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                aria-label="Toggle theme"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {theme === 'light' ? (
                  <>
                    <Moon className="h-3.5 w-3.5 text-violet-600" />
                    Dark
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                    Light
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 2-Column Hero Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 min-w-0 flex flex-col justify-center">
              <p className="text-xs sm:text-sm font-bold tracking-wide text-violet-700 dark:text-violet-300 mb-3">
                All-in-One AI SaaS Suite for Founders, Marketers &amp; Agencies
              </p>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight leading-[1.08] text-slate-950 dark:text-white [text-wrap:balance] break-words">
                {t.heroTitle}
              </h1>

              <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                {t.heroSubtitle}
              </p>

              <div className="mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      firebaseUser
                        ? { page: 'dashboard', tab: 'overview' }
                        : { page: 'auth', mode: 'register' },
                    )
                  }
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-6 py-3.5 text-sm sm:text-base font-bold text-white shadow-md hover:opacity-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.getStartedFree}
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate({ page: 'tools', category: 'all' })}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 px-6 py-3.5 text-sm sm:text-base font-semibold text-slate-900 dark:text-white hover:border-cyan-500 dark:hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.exploreAiTools}
                </button>
              </div>

              {/* Claim-to-proof 3-metric bar */}
              <div className="mt-8 sm:mt-10 pt-6 sm:pt-8 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-3 gap-3 sm:gap-6">
                <div className="min-w-0">
                  <div className="font-display text-xl sm:text-3xl font-extrabold tabular-nums bg-gradient-to-r from-violet-600 to-blue-600 bg-clip-text text-transparent">
                    50+
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                    Dedicated AI Workflows
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="font-display text-xl sm:text-3xl font-extrabold tabular-nums bg-gradient-to-r from-emerald-600 to-cyan-500 bg-clip-text text-transparent">
                    5 Suites
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                    Writing to SEO &amp; Strategy
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="font-display text-xl sm:text-3xl font-extrabold tabular-nums bg-gradient-to-r from-pink-600 to-amber-500 bg-clip-text text-transparent">
                    TXT &amp; PDF
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                    One-Click Clean Exports
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Animated AI Dashboard Preview */}
            <div className="lg:col-span-6 min-w-0 flex flex-col">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="flex-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl shadow-xl overflow-hidden flex flex-col"
              >
                {/* Studio Visual Banner */}
                <div className="relative h-44 sm:h-52 overflow-hidden bg-gradient-to-br from-violet-600 via-cyan-600 to-pink-600">
                  <img
                    src="/src/assets/images/hero_ai_workspace_1797005911330.jpg"
                    alt="AI Website and Business Growth Toolkit Studio Workspace"
                    referrerPolicy="no-referrer"
                    decoding="async"
                    fetchPriority="high"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 sm:left-5 sm:right-5 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-cyan-300">Interactive Workspace Preview</p>
                      <h2 className="font-display text-base sm:text-xl font-bold text-white leading-snug">
                        Command Center for 50 AI Generators
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'tools', category: previewCategory })}
                      className="rounded-lg bg-white/95 text-slate-900 px-3 py-1.5 text-xs font-bold hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open Suite
                    </button>
                  </div>
                </div>

                {/* Live Category Tabs inside Preview */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                    {(Object.keys(CATEGORY_META) as ToolCategoryId[]).map((catId) => {
                      const active = previewCategory === catId;
                      return (
                        <button
                          key={catId}
                          type="button"
                          onClick={() => setPreviewCategory(catId)}
                          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                          }`}
                        >
                          {CATEGORY_META[catId].label.replace(' Tools', '')}
                        </button>
                      );
                    })}
                  </div>

                  {/* Interactive Tool Preview Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {previewTools.map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => handleOpenTool(tool.id)}
                        className={`text-left rounded-xl border p-3.5 transition-all bg-slate-50/70 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 ${tool.palette.border} ${tool.palette.hoverRing} cursor-pointer group`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${tool.palette.iconBg} ${tool.palette.iconText}`}>
                            <ToolIcon name={tool.iconName} className="h-4 w-4" />
                          </div>
                          <span className="font-mono text-[11px] tabular-nums text-slate-400">
                            #{String(tool.number).padStart(2, '0')}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                          {language === 'hi' ? tool.nameHi : tool.name}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                          {language === 'hi' ? tool.shortDescHi : tool.shortDesc}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* INSTANT AI ASK ANYTHING STREAMING SECTION */}
      <InstantAskPanel navigate={navigate} />

      {/* 2. POPULAR AI TOOLS SECTION */}
      <section className="py-16 sm:py-20 bg-white dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                {t.popularToolsTitle}
              </h2>
              <p className="mt-2 text-base text-slate-600 dark:text-slate-400 max-w-2xl">
                {t.popularToolsSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate({ page: 'tools', category: 'all' })}
              className="inline-flex items-center gap-2 text-sm font-bold text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Browse All 50 Tools
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {popularTools.map((tool) => {
              const fav = isFavorite(tool.id);
              return (
                <div
                  key={tool.id}
                  className={`rounded-2xl border bg-slate-50/50 dark:bg-slate-900/60 p-5 transition-all hover:shadow-md flex flex-col justify-between ${tool.palette.border} ${tool.palette.hoverRing}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${tool.palette.iconBg} ${tool.palette.iconText}`}>
                        <ToolIcon name={tool.iconName} className="h-5 w-5" />
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFavoriteTool(tool.id)}
                        aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-amber-500 transition-colors cursor-pointer"
                      >
                        <Star className={`h-4 w-4 ${fav ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                    </div>

                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {language === 'hi' ? tool.categoryLabelHi : tool.categoryLabel}
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {language === 'hi' ? tool.nameHi : tool.name}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {language === 'hi' ? tool.shortDescHi : tool.shortDesc}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenTool(tool.id)}
                    className={`mt-5 w-full rounded-xl bg-gradient-to-r ${tool.palette.gradient} px-4 py-2.5 text-xs font-bold text-white hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-1.5 cursor-pointer`}
                  >
                    {firebaseUser ? 'Launch Tool' : 'Login to Open'}
                    {firebaseUser ? (
                      <ArrowRight className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. WHY CHOOSE US + HOW IT WORKS */}
      <section className="defer-section py-16 sm:py-20 border-y border-slate-200/70 dark:border-slate-800/70 bg-slate-50 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 relative min-h-[260px]">
              <img
                src="/src/assets/images/feature_growth_prism_1797005912562.jpg"
                alt="Optical glass prisms refracting multi-color growth spectrum"
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 text-white">
                <p className="text-xs font-semibold text-amber-300">Purpose-Built Architecture</p>
                <h3 className="font-display text-2xl font-bold mt-1">
                  One Platform Instead of Ten Disconnected Subscriptions
                </h3>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                {t.whyChooseTitle}
              </h2>
              <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
                Every generator is crafted with dedicated prompt engineering, tone controls, clean plain-text output formatting, and real cloud persistence.
              </p>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/50 bg-white dark:bg-slate-900 p-5">
                  <Zap className="h-6 w-6 text-violet-600 dark:text-violet-400 mb-3" />
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Zero Formatting Clutter
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Clean, readable business outputs free of raw markdown hashes, asterisks, pipes, and symbol noise.
                  </p>
                </div>

                <div className="rounded-2xl border border-cyan-200/80 dark:border-cyan-800/50 bg-white dark:bg-slate-900 p-5">
                  <ShieldCheck className="h-6 w-6 text-cyan-600 dark:text-cyan-400 mb-3" />
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Private Cloud History
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Sign in with Google to sync favorite tools, generation logs, and saved projects securely in Firestore.
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/50 bg-white dark:bg-slate-900 p-5">
                  <Globe className="h-6 w-6 text-emerald-600 dark:text-emerald-400 mb-3" />
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Bilingual English &amp; Hindi
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Switch interface language anytime and generate outputs across English, Hindi, Hinglish, and more.
                  </p>
                </div>

                <div className="rounded-2xl border border-rose-200/80 dark:border-rose-800/50 bg-white dark:bg-slate-900 p-5">
                  <BarChart3 className="h-6 w-6 text-rose-600 dark:text-rose-400 mb-3" />
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Instant TXT &amp; PDF Export
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Copy to clipboard, download clean PDFs for clients, or export TXT drafts with a single click.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* How It Works */}
          <div className="mt-16 pt-14 border-t border-slate-200/80 dark:border-slate-800/80">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white text-center mb-10">
              {t.howItWorksTitle}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  step: '01. Select Your Growth Tool',
                  desc: 'Filter across 50 specialized tools by category or search for the exact writing, SEO, social, or strategy workflow you need.',
                  gradient: 'from-violet-600 to-blue-600',
                },
                {
                  step: '02. Tailor Context, Tone & Language',
                  desc: 'Fill in structured prompt fields, pick your desired voice tone, and select English, Hindi, or another output language.',
                  gradient: 'from-emerald-600 to-cyan-500',
                },
                {
                  step: '03. Generate, Save & Export',
                  desc: 'Receive structured, copy-ready output from Gemini AI, save it to your project library, or download as TXT or PDF.',
                  gradient: 'from-pink-600 to-amber-500',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6"
                >
                  <div className={`h-1.5 w-16 rounded-full bg-gradient-to-r ${item.gradient} mb-4`} />
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {item.step}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. FEATURES SHOWCASE (5 SUITES) */}
      <section id="features-showcase" className="py-16 sm:py-20 bg-white dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
              {t.featuresTitle}
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              Five tightly integrated AI suites covering every stage of launching, ranking, and scaling a modern digital business.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {(Object.keys(CATEGORY_META) as ToolCategoryId[]).map((catId, idx) => {
              const cat = CATEGORY_META[catId];
              const count = AI_TOOLS.filter((tool) => tool.category === catId).length;
              return (
                <div
                  key={cat.id}
                  className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-6 flex flex-col justify-between ${
                    idx === 0 ? 'lg:col-span-2' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <span className={`font-display text-xs font-bold uppercase tracking-wider ${cat.badgeText}`}>
                        {count} Specialized Tools
                      </span>
                      <Layers className="h-5 w-5 text-slate-400" />
                    </div>
                    <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {language === 'hi' ? cat.labelHi : cat.label}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {cat.description}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
                    <div className={`h-2 w-24 rounded-full bg-gradient-to-r ${cat.gradient}`} />
                    <button
                      type="button"
                      onClick={() => navigate({ page: 'tools', category: cat.id })}
                      className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white hover:text-violet-600 dark:hover:text-violet-400 transition-colors cursor-pointer"
                    >
                      Explore Suite
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. PRICING PREVIEW */}
      <section className="py-16 sm:py-20 border-y border-slate-200/70 dark:border-slate-800/70 bg-slate-50 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
              {t.pricingTitle}
            </h2>
            <p className="mt-2 text-base text-slate-600 dark:text-slate-400">
              Start free and upgrade seamlessly as your publishing velocity scales.
            </p>

            <div className="mt-6 inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.monthly}
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  billingCycle === 'yearly'
                    ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.yearly} · {t.save20}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                name: 'Free Plan',
                audience: 'For solo explorers',
                priceMonthly: '₹0',
                priceYearly: '₹0',
                gradient: 'from-slate-700 to-slate-900',
                features: [
                  `${globalSettings.freeDailyLimit} daily AI generations`,
                  'Access to standard writing & SEO tools',
                  'TXT & PDF instant downloads',
                  'Standard community support',
                ],
                cta: 'Start Free',
              },
              {
                name: 'Pro Plan',
                audience: 'For creators & marketers',
                priceMonthly: `₹${globalSettings.proMonthlyInr.toLocaleString('en-IN')}`,
                priceYearly: `₹${globalSettings.proYearlyInr.toLocaleString('en-IN')}`,
                gradient: 'from-violet-600 via-fuchsia-600 to-pink-600',
                highlighted: true,
                features: [
                  `${globalSettings.proDailyLimit.toLocaleString('en-IN')} daily AI generations`,
                  'All 50 specialized AI growth tools',
                  'Cloud generation history & saved projects',
                  'Manual UPI payment & Admin verification',
                ],
                cta: 'Explore Pro Plan',
              },
              {
                name: 'Business Plan',
                audience: 'For scaling agencies & teams',
                priceMonthly: `₹${globalSettings.businessMonthlyInr.toLocaleString('en-IN')}`,
                priceYearly: `₹${globalSettings.businessYearlyInr.toLocaleString('en-IN')}`,
                gradient: 'from-cyan-600 via-blue-600 to-indigo-600',
                features: [
                  `${globalSettings.businessDailyLimit.toLocaleString('en-IN')} daily AI generations`,
                  'Full Business Plans, SWOT & Competitor suites',
                  'Advanced analytics dashboard & project library',
                  'Manual UPI payment & Admin verification',
                ],
                cta: 'Explore Business',
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className={`rounded-2xl border bg-white dark:bg-slate-900 p-7 flex flex-col justify-between ${
                  plan.highlighted
                    ? 'border-violet-400 dark:border-violet-500 shadow-lg'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {plan.audience}
                  </div>
                  <h3 className="font-display text-2xl font-bold text-slate-950 dark:text-white mt-1">
                    {plan.name}
                  </h3>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="font-display text-4xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                      {billingCycle === 'monthly' ? plan.priceMonthly : plan.priceYearly}
                    </span>
                    <span className="text-sm text-slate-500">
                      {plan.name === 'Free Plan'
                        ? '/ forever'
                        : billingCycle === 'monthly'
                          ? '/ month'
                          : '/ year'}
                    </span>
                  </div>

                  <ul className="mt-6 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5">
                        <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => navigate({ page: 'pricing' })}
                  className={`mt-8 w-full rounded-xl bg-gradient-to-r ${plan.gradient} px-5 py-3 text-sm font-bold text-white hover:opacity-95 transition-opacity cursor-pointer`}
                >
                  {plan.cta}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. TESTIMONIALS & ABOUT DEVELOPER SPOTLIGHT */}
      <section className="defer-section py-16 sm:py-20 bg-white dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white text-center mb-12">
            {t.testimonialsTitle}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                name: 'Priya Nair',
                role: 'Director of Digital Growth, Kaveri Retail',
                avatar: '/src/assets/images/avatar_testimonial_priya_1797005909825.jpg',
                quote:
                  'We replaced four separate copywriting subscriptions with this toolkit. Our organic blog impressions grew 140% in four months using the SEO Outline and Meta generators.',
              },
              {
                name: 'Elena Rostova',
                role: 'Co-Founder & CEO, Northstar Commerce',
                avatar: '/src/assets/images/avatar_testimonial_marcus_1797005912740.jpg',
                quote:
                  'Having clean, symbol-free outputs means our marketing coordinators can paste landing page sections and emails directly into production without manual cleanup.',
              },
              {
                name: 'Arjun Kapoor',
                role: 'Principal Consultant, ScaleBridge Advisory',
                avatar: '',
                quote:
                  'The Business Plan, SWOT Analysis, and Competitor Intelligence tools cut our client discovery turnaround from three days to under two hours.',
              },
            ].map((item) => (
              <div
                key={item.name}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-6 flex flex-col justify-between"
              >
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  &ldquo;{item.quote}&rdquo;
                </p>
                <div className="mt-6 flex items-center gap-3 pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
                  {item.avatar ? (
                    <img
                      src={item.avatar}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="h-11 w-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="h-11 w-11 rounded-full bg-gradient-to-br from-violet-600 to-cyan-500 text-white font-bold text-sm flex items-center justify-center shrink-0">
                      AK
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{item.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{item.role}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* About / Creator Spotlight */}
          <div className="mt-14 rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-r from-violet-50/70 via-cyan-50/50 to-amber-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-6 sm:p-10 flex flex-col md:flex-row items-center gap-8">
            <img
              src="/src/assets/images/avatar_abhishek_founder_1797005911044.jpg"
              alt="Abhishek Kumar"
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              className="h-28 w-28 sm:h-32 sm:w-32 rounded-2xl object-cover border-2 border-white dark:border-slate-800 shadow-md shrink-0"
            />
            <div className="flex-1 text-center md:text-left">
              <div className="rainbow-developer-credit text-base sm:text-lg mb-2">
                DEVELOPER BY ABHISHEK KUMAR
              </div>
              <h3 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                Engineered for Practical Business Growth
              </h3>
              <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                Built to give entrepreneurs, small businesses, creators, and marketing teams worldwide fast, structured, bilingual AI workflows without bloated complexity.
              </p>
              <button
                type="button"
                onClick={() => navigate({ page: 'about' })}
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer"
              >
                Read Our Story
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 7. FAQ SECTION */}
      <section className="defer-section py-16 sm:py-20 border-t border-slate-200/70 dark:border-slate-800/70 bg-slate-50 dark:bg-slate-900/40">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-950 dark:text-white text-center mb-10">
            {t.faqTitle}
          </h2>

          <div className="space-y-3">
            {FAQ_ITEMS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 px-6 py-4 text-left text-sm sm:text-base font-semibold text-slate-900 dark:text-white cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. NEWSLETTER SUBSCRIPTION */}
      <section className="py-16 bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
          <Sparkles className="h-8 w-8 mx-auto mb-3 text-amber-200" />
          <h2 className="font-display text-2xl sm:text-3xl font-bold">
            {t.newsletterTitle}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-white/90 max-w-xl mx-auto">
            {t.newsletterSubtitle}
          </p>

          <form
            onSubmit={handleNewsletterSubmit}
            className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3 max-w-lg mx-auto"
          >
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your work or personal email"
              className="w-full sm:flex-1 rounded-xl bg-white/95 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-white"
            />
            <button
              type="submit"
              disabled={subscribing}
              className="w-full sm:w-auto rounded-xl bg-slate-950 px-6 py-3 text-sm font-bold text-white hover:bg-slate-900 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {subscribing ? 'Subscribing...' : t.subscribeBtn}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
