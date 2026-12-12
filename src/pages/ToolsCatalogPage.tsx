import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  LayoutGrid,
  Lock,
  MessageSquareText,
  PenTool,
  Search,
  Share2,
  Sparkles,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TRANSLATIONS } from '../data/i18n';
import { AI_TOOLS, CATEGORY_META } from '../data/tools';
import { hasTierAccess } from '../lib/firestoreRepo';
import { ToolIcon } from '../components/ToolIcon';
import type { AppRoute, ToolCategoryId } from '../types';

const PAGE_SIZE = 12;

const CATEGORY_ORDER = Object.keys(CATEGORY_META) as ToolCategoryId[];

const CATEGORY_COUNTS: Record<ToolCategoryId, number> = CATEGORY_ORDER.reduce(
  (acc, catId) => {
    acc[catId] = AI_TOOLS.filter((item) => item.category === catId).length;
    return acc;
  },
  {} as Record<ToolCategoryId, number>,
);

const CATEGORY_ICONS: Record<ToolCategoryId, typeof PenTool> = {
  writing: PenTool,
  business: TrendingUp,
  seo: Globe,
  social: Share2,
  creative: Sparkles,
};

interface ToolsCatalogPageProps {
  initialCategory?: ToolCategoryId | 'all';
  navigate: (route: AppRoute) => void;
}

export function ToolsCatalogPage({ initialCategory = 'all', navigate }: ToolsCatalogPageProps) {
  const { language, firebaseUser, profile, isAdmin, globalSettings, isFavorite, toggleFavoriteTool } = useAuth();
  const { showToast } = useToast();
  const t = TRANSLATIONS[language];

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

  const [selectedCategory, setSelectedCategory] = useState<ToolCategoryId | 'all'>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setSelectedCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, searchQuery, favoritesOnly]);

  useEffect(() => {
    const pending = sessionStorage.getItem('ai_toolkit_pending_search');
    if (pending) {
      setSearchQuery(pending);
      sessionStorage.removeItem('ai_toolkit_pending_search');
    }
  }, []);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return AI_TOOLS.filter((tool) => {
      if (selectedCategory !== 'all' && tool.category !== selectedCategory) return false;
      if (favoritesOnly && !isFavorite(tool.id)) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.nameHi.toLowerCase().includes(q) ||
        tool.shortDesc.toLowerCase().includes(q) ||
        tool.categoryLabel.toLowerCase().includes(q) ||
        String(tool.number) === q
      );
    });
  }, [favoritesOnly, isFavorite, searchQuery, selectedCategory]);

  const totalPages = Math.max(1, Math.ceil(filteredTools.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const displayedTools = showAll
    ? filteredTools
    : filteredTools.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
              Complete 50-Tool Suite
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white mt-1">
              {t.allTools}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
              Every tool includes voice input, tailored prompt fields, tone &amp; language controls, TXT/PDF export, and cloud history sync.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold tabular-nums text-slate-500 dark:text-slate-400">
              Showing {displayedTools.length} of {filteredTools.length} tools
            </span>
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 cursor-pointer whitespace-nowrap shrink-0"
            >
              {showAll ? 'Paginate (12 / page)' : `Show All ${filteredTools.length}`}
            </button>
            <button
              type="button"
              onClick={() => {
                navigate({ page: 'home' });
                setTimeout(() => {
                  document.getElementById('instant-ask-section')?.scrollIntoView({ behavior: 'smooth' });
                }, 80);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              {language === 'hi' ? 'कोई भी सवाल पूछें' : 'Ask Any Question'}
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 mb-8 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-10 pr-9 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setFavoritesOnly((prev) => !prev)}
              className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                favoritesOnly
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-amber-400'
              }`}
            >
              <Star className={`h-4 w-4 ${favoritesOnly ? 'fill-amber-400 text-amber-400' : ''}`} />
              Favourites Only
            </button>
          </div>

          {/* Category Filter Boxes — Large, High-Visibility Responsive Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 pt-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              aria-pressed={selectedCategory === 'all'}
              className={`group min-h-[96px] sm:min-h-[108px] lg:min-h-[116px] w-full rounded-2xl p-3.5 sm:p-4 flex flex-col items-start justify-between gap-2.5 text-left border-2 transition-all duration-150 cursor-pointer min-w-0 ${
                selectedCategory === 'all'
                  ? 'border-transparent bg-gradient-to-br from-violet-600 via-fuchsia-600 to-orange-500 text-white shadow-lg ring-4 ring-violet-500/20 -translate-y-0.5'
                  : 'border-violet-200/90 dark:border-slate-700 bg-violet-50/55 dark:bg-slate-800/80 text-slate-900 dark:text-white hover:border-violet-400 dark:hover:border-violet-500 hover:bg-white dark:hover:bg-slate-800 hover:shadow-md'
              }`}
            >
              <div className="w-full flex items-center justify-between gap-2">
                <span
                  className={`h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center shrink-0 ${
                    selectedCategory === 'all'
                      ? 'bg-white/20 text-white'
                      : 'bg-gradient-to-br from-violet-600 via-fuchsia-600 to-orange-500 text-white shadow-xs'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4 sm:h-5 sm:w-5" />
                </span>
                <span
                  className={`font-display text-xl sm:text-2xl font-black tabular-nums leading-none ${
                    selectedCategory === 'all'
                      ? 'text-white'
                      : 'text-violet-700 dark:text-violet-300'
                  }`}
                >
                  {AI_TOOLS.length}
                </span>
              </div>
              <span className="font-display text-sm sm:text-[15px] font-extrabold leading-tight break-words w-full">
                {language === 'hi' ? `सभी टूल्स (${AI_TOOLS.length})` : `All Tools (${AI_TOOLS.length})`}
              </span>
            </button>

            {CATEGORY_ORDER.map((catId) => {
              const cat = CATEGORY_META[catId];
              const count = CATEGORY_COUNTS[catId];
              const Icon = CATEGORY_ICONS[catId];
              const active = selectedCategory === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => setSelectedCategory(catId)}
                  aria-pressed={active}
                  className={`group min-h-[96px] sm:min-h-[108px] lg:min-h-[116px] w-full rounded-2xl p-3.5 sm:p-4 flex flex-col items-start justify-between gap-2.5 text-left border-2 transition-all duration-150 cursor-pointer min-w-0 ${
                    active
                      ? `border-transparent bg-gradient-to-br ${cat.gradient} text-white shadow-lg ring-4 ${cat.ring} -translate-y-0.5`
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 text-slate-900 dark:text-white hover:border-violet-400 dark:hover:border-violet-500 hover:bg-white dark:hover:bg-slate-800 hover:shadow-md'
                  }`}
                >
                  <div className="w-full flex items-center justify-between gap-2">
                    <span
                      className={`h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-white/20 text-white'
                          : `bg-gradient-to-br ${cat.gradient} text-white shadow-xs`
                      }`}
                    >
                      <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </span>
                    <span
                      className={`font-display text-xl sm:text-2xl font-black tabular-nums leading-none ${
                        active ? 'text-white' : cat.badgeText
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                  <span className="font-display text-sm sm:text-[15px] font-extrabold leading-tight break-words w-full">
                    {language === 'hi' ? cat.labelHi : cat.label} ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tools Grid or Empty State */}
        {displayedTools.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              No matching AI tools found
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Try clearing your search filter or switching back to all categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setFavoritesOnly(false);
              }}
              className="mt-5 rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-900 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {displayedTools.map((tool) => {
                const fav = isFavorite(tool.id);
                const unlocked = hasTierAccess(profile?.plan, tool.tierRequired, isAdmin);
                const disabled = !isAdmin && globalSettings.disabledToolIds.includes(tool.id);
                return (
                  <div
                    key={tool.id}
                    className={`min-w-0 rounded-2xl border bg-white dark:bg-slate-900 p-5 transition-all hover:shadow-md flex flex-col justify-between ${tool.palette.border} ${tool.palette.hoverRing}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${tool.palette.iconBg} ${tool.palette.iconText}`}>
                          <ToolIcon name={tool.iconName} className="h-5 w-5" />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs tabular-nums text-slate-400">
                            {String(tool.number).padStart(2, '0')}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleFavoriteTool(tool.id)}
                            aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
                            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-amber-500 transition-colors cursor-pointer"
                          >
                            <Star className={`h-4 w-4 ${fav ? 'fill-amber-400 text-amber-400' : ''}`} />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1">
                        <span>{language === 'hi' ? tool.categoryLabelHi : tool.categoryLabel}</span>
                        {disabled ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              Disabled
                            </span>
                          </>
                        ) : !unlocked ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 capitalize font-semibold text-amber-600 dark:text-amber-400">
                              <Lock className="h-3 w-3" />
                              Locked · {tool.tierRequired}
                            </span>
                          </>
                        ) : tool.tierRequired !== 'free' ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize font-semibold text-emerald-600 dark:text-emerald-400">
                              {tool.tierRequired}
                            </span>
                          </>
                        ) : null}
                      </div>

                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {language === 'hi' ? tool.nameHi : tool.name}
                      </h2>
                      <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {language === 'hi' ? tool.shortDescHi : tool.shortDesc}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenTool(tool.id)}
                      className={`mt-5 w-full rounded-xl px-4 py-2.5 text-xs font-bold transition-opacity inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        !firebaseUser || !unlocked || disabled
                          ? 'border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-violet-400'
                          : `bg-gradient-to-r ${tool.palette.gradient} text-white hover:opacity-95`
                      }`}
                    >
                      {!firebaseUser
                        ? 'Login to Open'
                        : disabled
                          ? 'Paused'
                          : !unlocked
                            ? `Unlock ${tool.tierRequired.toUpperCase()}`
                            : 'Open Tool'}
                      {!firebaseUser || !unlocked ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Step-by-Step Pagination Controls */}
            {!showAll && totalPages > 1 && (
              <div className="mt-8 flex flex-wrap items-center justify-center sm:justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-5 py-3.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => {
                    setCurrentPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-violet-400 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Previous Page
                </button>

                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => {
                        setCurrentPage(pageNum);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`h-9 w-9 rounded-xl text-xs font-bold tabular-nums cursor-pointer ${
                        pageNum === safePage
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
                  disabled={safePage >= totalPages}
                  onClick={() => {
                    setCurrentPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-violet-400 disabled:opacity-40 cursor-pointer"
                >
                  Next Page
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
