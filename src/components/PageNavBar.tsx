import { ArrowLeft, ArrowRight, Home, LayoutDashboard, LogOut, Megaphone, ShieldCheck, Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getToolById } from '../data/tools';
import type { AppRoute } from '../types';

interface PageNavBarProps {
  currentRoute: AppRoute;
  navigate: (route: AppRoute) => void;
}

function getRouteLabel(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return 'Home';
    case 'tools':
      return route.category && route.category !== 'all'
        ? `AI Tools / ${route.category.toUpperCase()}`
        : 'All 50 AI Tools';
    case 'tool': {
      const tool = getToolById(route.toolId);
      return tool ? `Tool #${String(tool.number).padStart(2, '0')} · ${tool.name}` : 'AI Tool';
    }
    case 'dashboard':
      return 'User Dashboard';
    case 'admin':
      return 'Admin Control Panel';
    case 'pricing':
      return 'Plans & Verification';
    case 'about':
      return 'About';
    case 'contact':
      return 'Contact';
    case 'faq':
      return 'FAQ';
    case 'privacy':
      return 'Privacy Policy';
    case 'terms':
      return 'Terms of Service';
    case 'auth':
      return route.mode === 'admin' ? 'Admin Sign In' : 'Account Sign In';
    default:
      return 'Page Not Found';
  }
}

export function PageNavBar({ currentRoute, navigate }: PageNavBarProps) {
  const { isAdmin, firebaseUser, logout, globalSettings } = useAuth();
  const { showToast } = useToast();
  const hasAnnouncement = globalSettings.announcement.trim().length > 0;
  const showSubBar = currentRoute.page !== 'home';

  if (!hasAnnouncement && !showSubBar) {
    return null;
  }

  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate({ page: 'home' });
    }
  };

  const handleForward = () => {
    window.history.forward();
  };

  return (
    <div className="w-full">
      {hasAnnouncement && (
        <div className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 text-white px-4 py-2 text-center text-xs sm:text-sm font-semibold">
          <div className="mx-auto max-w-7xl flex items-center justify-center gap-2">
            <Megaphone className="h-3.5 w-3.5 shrink-0" />
            <span>{globalSettings.announcement}</span>
          </div>
        </div>
      )}

      {showSubBar && (
        <div className="border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm overflow-x-clip">
          <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 min-h-11 py-1.5 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 sm:px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
              <button
                type="button"
                onClick={handleForward}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 sm:px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors cursor-pointer shrink-0"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                |
              </span>
              <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                {getRouteLabel(currentRoute)}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate({ page: 'home' })}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Home</span>
              </button>
              {currentRoute.page !== 'tools' && (
                <button
                  type="button"
                  onClick={() => navigate({ page: 'tools', category: 'all' })}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">All 50 Tools</span>
                </button>
              )}
              {firebaseUser && currentRoute.page !== 'dashboard' && (
                <button
                  type="button"
                  onClick={() => navigate({ page: 'dashboard', tab: 'overview' })}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Dashboard</span>
                </button>
              )}
              {isAdmin && currentRoute.page !== 'admin' && (
                <button
                  type="button"
                  onClick={() => navigate({ page: 'admin', tab: 'requests' })}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-2.5 py-1 text-xs font-bold text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin Panel
                </button>
              )}
              {firebaseUser && (
                <button
                  type="button"
                  onClick={async () => {
                    const wasAdmin = isAdmin;
                    await logout();
                    showToast(wasAdmin ? 'Admin signed out.' : 'Signed out.', 'info');
                    navigate({ page: 'home' });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/70 px-2 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{isAdmin ? 'Admin Logout' : 'Logout'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
