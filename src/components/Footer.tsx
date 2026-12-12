import { Globe, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TRANSLATIONS } from '../data/i18n';
import type { AppRoute } from '../types';

export function Footer({ navigate }: { navigate: (route: AppRoute) => void }) {
  const { language, setLanguage, theme, setTheme } = useAuth();
  const t = TRANSLATIONS[language];

  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <div className="font-display text-xl font-extrabold bg-gradient-to-r from-violet-600 via-fuchsia-600 to-cyan-500 bg-clip-text text-transparent">
              AI Website &amp; Business Growth Toolkit
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              50 specialized AI tools engineered for writers, entrepreneurs, marketers, SEO teams, and digital agencies.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer"
              >
                <Globe className="h-3.5 w-3.5 text-cyan-500" />
                {language === 'en' ? 'English / हिंदी' : 'हिंदी / English'}
              </button>
              <button
                type="button"
                onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                aria-label="Toggle color theme"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer"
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

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Tool Suites</h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => navigate({ page: 'tools', category: 'writing' })} className="hover:text-violet-600 dark:hover:text-violet-400 transition-colors cursor-pointer">
                  AI Writing Tools (12)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'tools', category: 'business' })} className="hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors cursor-pointer">
                  Business Growth Tools (10)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'tools', category: 'seo' })} className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer">
                  SEO Optimization Tools (8)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'tools', category: 'social' })} className="hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer">
                  Social Media Tools (10)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'tools', category: 'creative' })} className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer">
                  Creative &amp; Marketing (10)
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Platform</h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => navigate({ page: 'dashboard', tab: 'overview' })} className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer">
                  User Dashboard
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'pricing' })} className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer">
                  Pricing &amp; Plans
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'about' })} className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer">
                  About Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'faq' })} className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer">
                  FAQ
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'contact' })} className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer">
                  Contact Support
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Legal &amp; Account</h3>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => navigate({ page: 'privacy' })} className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'terms' })} className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer">
                  Terms &amp; Conditions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'auth', mode: 'login' })} className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer">
                  Sign In
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate({ page: 'auth', mode: 'register' })} className="hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer">
                  Create Free Account
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            © {new Date().getFullYear()} AI Website &amp; Business Growth Toolkit. All rights reserved.
          </p>
          <p className="rainbow-developer-credit text-sm sm:text-base tracking-widest">
            {t.developerCredit}
          </p>
        </div>
      </div>
    </footer>
  );
}
