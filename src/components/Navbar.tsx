import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TRANSLATIONS } from '../data/i18n';
import type { AppRoute } from '../types';

interface NavbarProps {
  currentRoute: AppRoute;
  navigate: (route: AppRoute) => void;
}

export function Navbar({ currentRoute, navigate }: NavbarProps) {
  const { firebaseUser, isAdmin, logout, language, theme, setLanguage, setTheme } = useAuth();
  const { showToast } = useToast();
  const t = TRANSLATIONS[language];
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { label: string; action: () => void; active: boolean }[] = [
    {
      label: t.navHome,
      action: () => navigate({ page: 'home' }),
      active: currentRoute.page === 'home',
    },
    {
      label: t.navTools,
      action: () => navigate({ page: 'tools', category: 'all' }),
      active: currentRoute.page === 'tools' || currentRoute.page === 'tool',
    },
    {
      label: t.navFeatures,
      action: () => {
        navigate({ page: 'home' });
        setTimeout(() => {
          document.getElementById('features-showcase')?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      },
      active: false,
    },
    {
      label: t.navPricing,
      action: () => navigate({ page: 'pricing' }),
      active: currentRoute.page === 'pricing',
    },
    {
      label: t.navAbout,
      action: () => navigate({ page: 'about' }),
      active: currentRoute.page === 'about',
    },
    {
      label: t.navContact,
      action: () => navigate({ page: 'contact' }),
      active: currentRoute.page === 'contact',
    },
  ];

  const handlePrimaryAction = () => {
    setMobileOpen(false);
    if (firebaseUser) {
      navigate({ page: 'dashboard', tab: 'overview' });
    } else {
      navigate({ page: 'auth', mode: 'login' });
    }
  };

  const handleLogout = async () => {
    setMobileOpen(false);
    const wasAdmin = isAdmin;
    await logout();
    showToast(wasAdmin ? 'Admin signed out.' : 'Signed out.', 'info');
    navigate({ page: 'home' });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            navigate({ page: 'home' });
            setMobileOpen(false);
          }}
          className="font-display text-base sm:text-xl font-extrabold tracking-tight whitespace-nowrap truncate min-w-0 bg-gradient-to-r from-violet-600 via-fuchsia-600 to-cyan-500 bg-clip-text text-transparent"
        >
          {t.brandName}
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                item.active
                  ? 'border-violet-600 text-slate-950 dark:text-white dark:border-violet-400'
                  : 'border-transparent hover:text-slate-950 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single Primary Action (+ Mobile Menu Button on small screens) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrimaryAction}
            className="hidden sm:inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            {firebaseUser ? t.navDashboard : t.navLogin}
          </button>

          {firebaseUser && (
            <button
              type="button"
              onClick={handleLogout}
              title={isAdmin ? 'Admin Logout' : 'User Logout'}
              aria-label={isAdmin ? 'Admin Logout' : 'User Logout'}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800/70 px-3 py-2.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden inline-flex items-center justify-center h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                item.action();
                setMobileOpen(false);
              }}
              className="block w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
            >
              {item.label}
            </button>
          ))}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {language === 'en' ? 'Switch to हिंदी' : 'Switch to English'}
            </button>
            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            </button>
          </div>

          <button
            type="button"
            onClick={handlePrimaryAction}
            className="w-full mt-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-5 py-3 text-sm font-semibold text-white cursor-pointer"
          >
            {firebaseUser ? t.navDashboard : t.navLogin}
          </button>

          {firebaseUser && (
            <button
              type="button"
              onClick={handleLogout}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 dark:border-rose-800 px-5 py-2.5 text-sm font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              {isAdmin ? 'Admin Logout' : 'User Logout'}
            </button>
          )}
        </div>
      )}
    </header>
  );
}
