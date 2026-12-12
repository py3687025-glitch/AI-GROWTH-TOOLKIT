import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { PageNavBar } from './components/PageNavBar';
import { Footer } from './components/Footer';
import { AiCreatorDoubtBox } from './components/AiCreatorDoubtBox';
import { HomePage } from './pages/HomePage';
import type { AppRoute, ToolCategoryId } from './types';

const ToolsCatalogPage = lazy(() =>
  import('./pages/ToolsCatalogPage').then((m) => ({ default: m.ToolsCatalogPage })),
);
const ToolWorkspacePage = lazy(() =>
  import('./pages/ToolWorkspacePage').then((m) => ({ default: m.ToolWorkspacePage })),
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const AdminPanelPage = lazy(() =>
  import('./pages/AdminPanelPage').then((m) => ({ default: m.AdminPanelPage })),
);
const PricingPage = lazy(() =>
  import('./pages/PricingPage').then((m) => ({ default: m.PricingPage })),
);
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const AboutPage = lazy(() =>
  import('./pages/StaticPages').then((m) => ({ default: m.AboutPage })),
);
const ContactPage = lazy(() =>
  import('./pages/StaticPages').then((m) => ({ default: m.ContactPage })),
);
const FaqPage = lazy(() =>
  import('./pages/StaticPages').then((m) => ({ default: m.FaqPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/StaticPages').then((m) => ({ default: m.NotFoundPage })),
);
const PrivacyPage = lazy(() =>
  import('./pages/StaticPages').then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import('./pages/StaticPages').then((m) => ({ default: m.TermsPage })),
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <div className="h-8 w-8 rounded-full border-4 border-violet-600 border-t-transparent animate-spin" aria-label="Loading page" />
    </div>
  );
}

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function parseHashRoute(hash: string): AppRoute {
  const clean = hash.replace(/^#/, '') || '/';
  const parts = clean.split('/').filter(Boolean);

  if (parts.length === 0) return { page: 'home' };
  if (parts[0] === 'tools') {
    const cat = (parts[1] || 'all') as ToolCategoryId | 'all';
    const validCats = ['all', 'writing', 'business', 'seo', 'social', 'creative'];
    if (validCats.includes(cat)) return { page: 'tools', category: cat };
    return { page: 'not-found' };
  }
  if (parts[0] === 'tool' && parts[1]) {
    return { page: 'tool', toolId: safeDecodeSegment(parts[1]) };
  }
  if (parts[0] === 'dashboard') {
    const rawTab = parts[1] || 'overview';
    const validTabs = ['overview', 'tools', 'history', 'saved', 'projects', 'settings'];
    const tab = (validTabs.includes(rawTab) ? rawTab : 'overview') as
      | 'overview'
      | 'tools'
      | 'history'
      | 'saved'
      | 'projects'
      | 'settings';
    return { page: 'dashboard', tab };
  }
  if (parts[0] === 'admin') {
    const rawTab = parts[1] || 'requests';
    const validTabs = ['requests', 'upi', 'users', 'logs', 'tools', 'controls', 'inbox'];
    const tab = (validTabs.includes(rawTab) ? rawTab : 'requests') as
      | 'requests'
      | 'upi'
      | 'users'
      | 'logs'
      | 'tools'
      | 'controls'
      | 'inbox';
    return { page: 'admin', tab };
  }
  if (parts[0] === 'pricing') return { page: 'pricing' };
  if (parts[0] === 'about') return { page: 'about' };
  if (parts[0] === 'contact') return { page: 'contact' };
  if (parts[0] === 'faq') return { page: 'faq' };
  if (parts[0] === 'privacy') return { page: 'privacy' };
  if (parts[0] === 'terms') return { page: 'terms' };
  if (parts[0] === 'auth') {
    const rawMode = parts[1] || 'login';
    const validModes = ['login', 'register', 'forgot', 'admin'];
    const mode = (validModes.includes(rawMode) ? rawMode : 'login') as
      | 'login'
      | 'register'
      | 'forgot'
      | 'admin';
    return { page: 'auth', mode };
  }
  return { page: 'not-found' };
}

function routeToHash(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return '#/';
    case 'tools':
      return route.category && route.category !== 'all' ? `#/tools/${route.category}` : '#/tools';
    case 'tool':
      return `#/tool/${route.toolId}`;
    case 'dashboard':
      return route.tab && route.tab !== 'overview' ? `#/dashboard/${route.tab}` : '#/dashboard';
    case 'admin':
      return route.tab && route.tab !== 'requests' ? `#/admin/${route.tab}` : '#/admin';
    case 'pricing':
      return '#/pricing';
    case 'about':
      return '#/about';
    case 'contact':
      return '#/contact';
    case 'faq':
      return '#/faq';
    case 'privacy':
      return '#/privacy';
    case 'terms':
      return '#/terms';
    case 'auth':
      return route.mode && route.mode !== 'login' ? `#/auth/${route.mode}` : '#/auth';
    default:
      return '#/404';
  }
}

function AppShell() {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute(window.location.hash));

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const targetHash = routeToHash(next);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      setRoute(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar currentRoute={route} navigate={navigate} />
      <PageNavBar currentRoute={route} navigate={navigate} />
      <div className="flex-1 w-full min-w-0">
        <Suspense fallback={<RouteLoadingFallback />}>
          {route.page === 'home' && <HomePage navigate={navigate} />}
          {route.page === 'tools' && (
            <ToolsCatalogPage initialCategory={route.category || 'all'} navigate={navigate} />
          )}
          {route.page === 'tool' && <ToolWorkspacePage toolId={route.toolId} navigate={navigate} />}
          {route.page === 'dashboard' && (
            <DashboardPage initialTab={route.tab || 'overview'} navigate={navigate} />
          )}
          {route.page === 'admin' && (
            <AdminPanelPage initialTab={route.tab || 'requests'} navigate={navigate} />
          )}
          {route.page === 'pricing' && <PricingPage navigate={navigate} />}
          {route.page === 'auth' && <AuthPage initialMode={route.mode || 'login'} navigate={navigate} />}
          {route.page === 'about' && <AboutPage navigate={navigate} />}
          {route.page === 'contact' && <ContactPage />}
          {route.page === 'faq' && <FaqPage navigate={navigate} />}
          {route.page === 'privacy' && <PrivacyPage />}
          {route.page === 'terms' && <TermsPage />}
          {route.page === 'not-found' && <NotFoundPage navigate={navigate} />}
        </Suspense>
      </div>
      <Footer navigate={navigate} />
      <AiCreatorDoubtBox navigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
