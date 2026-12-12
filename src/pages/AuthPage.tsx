import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ADMIN_GOOGLE_EMAIL, ADMIN_PASSWORD_EMAIL } from '../lib/firestoreRepo';
import type { AppRoute } from '../types';

type AuthMode = 'login' | 'register' | 'forgot' | 'admin';

const POST_LOGIN_HASH_KEY = 'ai_toolkit_post_login_hash';

function consumePostLoginHash(): string | null {
  try {
    const pendingHash = sessionStorage.getItem(POST_LOGIN_HASH_KEY);
    if (
      pendingHash &&
      (pendingHash.startsWith('#/tool/') ||
        pendingHash === '#/tools' ||
        pendingHash.startsWith('#/tools/') ||
        pendingHash === '#/pricing')
    ) {
      sessionStorage.removeItem(POST_LOGIN_HASH_KEY);
      return pendingHash;
    }
    if (pendingHash) {
      sessionStorage.removeItem(POST_LOGIN_HASH_KEY);
    }
  } catch {
    // Ignore storage restrictions.
  }
  return null;
}

interface AuthPageProps {
  initialMode?: AuthMode;
  navigate: (route: AppRoute) => void;
}

export function AuthPage({ initialMode = 'login', navigate }: AuthPageProps) {
  const {
    authReady,
    firebaseUser,
    isAdmin,
    loadingData,
    signInWithGoogle,
    loginWithEmail,
    registerWithEmail,
    requestPasswordReset,
    resendVerification,
    refreshAuthSession,
    logout,
  } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [infoText, setInfoText] = useState<string | null>(null);
  const [needsAdminVerification, setNeedsAdminVerification] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setNeedsAdminVerification(false);
  }, [initialMode]);

  useEffect(() => {
    if (!authReady || !firebaseUser || busy || loadingData) return;
    if (mode === 'admin') {
      if (isAdmin) {
        try {
          sessionStorage.removeItem('ai_toolkit_admin_redirect');
        } catch {
          // Ignore storage restrictions.
        }
        consumePostLoginHash();
        navigate({ page: 'admin', tab: 'requests' });
        return;
      }
      let fromAdminRedirect = false;
      try {
        fromAdminRedirect = sessionStorage.getItem('ai_toolkit_admin_redirect') === '1';
        if (fromAdminRedirect) {
          sessionStorage.removeItem('ai_toolkit_admin_redirect');
        }
      } catch {
        // Ignore storage restrictions.
      }
      if (fromAdminRedirect) {
        void logout().then(() => {
          setErrorText('Invalid admin credentials. Please try again.');
        });
      }
      return;
    }
    const pendingHash = consumePostLoginHash();
    if (pendingHash) {
      window.location.hash = pendingHash;
      return;
    }
    navigate({ page: 'dashboard', tab: 'overview' });
  }, [authReady, busy, firebaseUser, isAdmin, loadingData, logout, mode, navigate]);

  const routeAfterSignIn = async (userIsAdmin: boolean, needsEmailVerification = false) => {
    if (mode === 'admin') {
      if (userIsAdmin) {
        setNeedsAdminVerification(false);
        consumePostLoginHash();
        showToast('Welcome Admin! Full control panel unlocked.', 'success');
        navigate({ page: 'admin', tab: 'requests' });
        return;
      }
      if (needsEmailVerification) {
        setNeedsAdminVerification(true);
        setErrorText(
          'Your Admin email is not yet verified in Firebase Authentication. Click "Send Verification Email" below, open the link in your inbox, then click "I Verified — Continue".',
        );
        return;
      }
      await logout();
      setNeedsAdminVerification(false);
      setErrorText('Invalid admin credentials. Please try again.');
      return;
    }
    showToast('Signed in successfully!', 'success');
    const pendingHash = consumePostLoginHash();
    if (pendingHash) {
      window.location.hash = pendingHash;
      return;
    }
    navigate({ page: 'dashboard', tab: 'overview' });
  };

  const handleGoogle = async () => {
    setBusy(true);
    setErrorText(null);
    setInfoText(null);
    setNeedsAdminVerification(false);
    try {
      const res = await signInWithGoogle();
      if (!res.ok) {
        setErrorText(res.message || 'Google sign-in failed.');
        return;
      }
      await routeAfterSignIn(Boolean(res.isAdmin), Boolean(res.needsEmailVerification));
    } catch {
      setErrorText('Google sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    setInfoText(null);
    setNeedsAdminVerification(false);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorText('Please enter your email address.');
      return;
    }

    if (mode === 'admin' && normalizedEmail !== ADMIN_PASSWORD_EMAIL.toLowerCase()) {
      setErrorText('Invalid admin credentials. Please try again.');
      return;
    }

    if (
      mode === 'register' &&
      (normalizedEmail === ADMIN_GOOGLE_EMAIL.toLowerCase() ||
        normalizedEmail === ADMIN_PASSWORD_EMAIL.toLowerCase())
    ) {
      setErrorText('Unable to register with this email address.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'forgot') {
        const res = await requestPasswordReset(email);
        if (res.ok) {
          setInfoText(res.message || 'Password reset email sent.');
          showToast('Password reset email sent.', 'success');
        } else {
          setErrorText(res.message || 'Failed to send password reset email.');
        }
        return;
      }

      if (password.length < 6) {
        setErrorText('Password must be at least 6 characters.');
        return;
      }

      if (mode === 'register') {
        if (!name.trim()) {
          setErrorText('Please enter your full name.');
          return;
        }
        const res = await registerWithEmail(name, email, password);
        if (res.ok) {
          setInfoText(res.message || 'Account created.');
          showToast('Account created!', 'success');
        } else {
          setErrorText(res.message || 'Registration failed.');
        }
        return;
      }

      const res = await loginWithEmail(email, password);
      if (res.ok) {
        await routeAfterSignIn(Boolean(res.isAdmin), Boolean(res.needsEmailVerification));
      } else if (
        mode === 'admin' &&
        (res.code === 'auth/invalid-credential' ||
          res.code === 'auth/wrong-password' ||
          res.code === 'auth/user-not-found' ||
          res.code === 'auth/invalid-email')
      ) {
        setErrorText('Invalid admin credentials. Please try again.');
      } else {
        setErrorText(res.message || 'Sign-in failed.');
      }
    } catch {
      setErrorText(
        mode === 'admin'
          ? 'Invalid admin credentials. Please try again.'
          : 'Sign-in failed. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSendAdminVerification = async () => {
    setBusy(true);
    setErrorText(null);
    setInfoText(null);
    try {
      const res = await resendVerification();
      if (res.ok) {
        setInfoText(
          'Verification email sent! Open the link in your inbox, then click "I Verified — Continue".',
        );
        showToast('Verification email sent!', 'success');
      } else {
        setErrorText(res.message || 'Could not send verification email.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckAdminVerification = async () => {
    setBusy(true);
    setErrorText(null);
    setInfoText(null);
    try {
      const res = await refreshAuthSession();
      if (!res.ok) {
        setErrorText(res.message || 'Could not refresh verification status.');
        return;
      }
      if (res.isAdmin) {
        await routeAfterSignIn(true, false);
        return;
      }
      setErrorText(
        'Email is still not verified yet. Please click the verification link in your inbox first, then try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const isAdminMode = mode === 'admin';
  const signedInAsRegularOnAdmin =
    authReady &&
    !loadingData &&
    !busy &&
    Boolean(firebaseUser) &&
    !isAdmin &&
    isAdminMode &&
    !needsAdminVerification;

  return (
    <div className="min-h-[82vh] flex items-center justify-center bg-gradient-to-br from-slate-50 via-violet-50/40 to-cyan-50/40 dark:from-slate-950 dark:via-violet-950/15 dark:to-slate-950 px-4 py-12">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 shadow-lg">
        {/* Clean User Login | Admin Login Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorText(null);
              setInfoText(null);
              setNeedsAdminVerification(false);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
              !isAdminMode
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <UserIcon className="h-3.5 w-3.5" />
            User Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('admin');
              setErrorText(null);
              setInfoText(null);
              setNeedsAdminVerification(false);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
              isAdminMode
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin Login
          </button>
        </div>

        <div className="text-center mb-6">
          <div className="font-display text-lg font-extrabold bg-gradient-to-r from-violet-600 via-fuchsia-600 to-cyan-500 bg-clip-text text-transparent">
            AI Growth Toolkit
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white mt-2">
            {mode === 'login' && 'Sign In to Your Workspace'}
            {mode === 'register' && 'Create Your Free Account'}
            {mode === 'forgot' && 'Reset Your Password'}
            {mode === 'admin' && 'Administrator Sign In'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'forgot'
              ? 'Enter your email to receive a password reset link.'
              : mode === 'admin'
                ? 'Restricted to the single authorized Admin User ID & password.'
                : 'Sign in once to unlock all 50 AI tools, favorites, history, and saved projects.'}
          </p>
        </div>

        {signedInAsRegularOnAdmin && (
          <div className="mb-5 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-3">
            <p className="leading-relaxed">
              You are currently signed in as a regular user (
              <span className="font-bold break-all">{firebaseUser?.email}</span>). Please logout
              first to sign in with the single authorized Admin account.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  setBusy(true);
                  await logout();
                  setBusy(false);
                  showToast('Logged out. You can now sign in as Admin.', 'info');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-1.5 font-bold cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout First
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'dashboard', tab: 'overview' })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 dark:border-amber-700 px-3 py-1.5 font-bold cursor-pointer"
              >
                Go to Dashboard
              </button>
            </div>
          </div>
        )}

        {/* Google Sign-In */}
        <button
          type="button"
          disabled={busy}
          onClick={handleGoogle}
          className="w-full flex items-center justify-center gap-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm font-bold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700/70 transition-colors cursor-pointer disabled:opacity-60"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          {isAdminMode ? 'Continue as Admin with Google' : 'Continue with Google'}
        </button>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          <span className="text-xs font-medium text-slate-400">or with email</span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>

        <form
          onSubmit={handleSubmit}
          className={
            isAdminMode
              ? 'space-y-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4'
              : 'space-y-4'
          }
        >
          {isAdminMode && (
            <div className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
              Admin User ID &amp; Password Login
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Abhishek Kumar"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              {isAdminMode ? 'Admin User ID (Email)' : 'Email Address'}
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isAdminMode ? 'Enter admin email ID' : 'you@company.com'}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isAdminMode ? 'Admin Password' : 'Password'}
                </label>
                {(mode === 'login' || mode === 'admin') && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setErrorText(null);
                    }}
                    className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-10 pr-11 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {errorText && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300 leading-relaxed space-y-2.5">
              <div>{errorText}</div>
              {isAdminMode && needsAdminVerification && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSendAdminVerification}
                    className="rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    Send Verification Email
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCheckAdminVerification}
                    className="rounded-lg border border-rose-300 dark:border-rose-700 px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    I Verified — Continue
                  </button>
                </div>
              )}
            </div>
          )}

          {infoText && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed space-y-2">
              <div>{infoText}</div>
              {isAdminMode && needsAdminVerification && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckAdminVerification}
                  className="rounded-lg bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                >
                  I Verified — Continue
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity disabled:opacity-60 cursor-pointer ${
              isAdminMode
                ? 'bg-slate-900 dark:bg-white dark:text-slate-900'
                : 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500'
            }`}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : mode === 'forgot' ? (
              <KeyRound className="h-4 w-4" />
            ) : isAdminMode ? (
              <ShieldCheck className="h-4 w-4" />
            ) : (
              <ArrowRight className="h-4 w-4" />
            )}
            {mode === 'login' && 'Sign In'}
            {mode === 'register' && 'Create Free Account'}
            {mode === 'forgot' && 'Send Password Reset Link'}
            {mode === 'admin' && 'Sign In to Admin Panel'}
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-slate-600 dark:text-slate-400">
          {mode === 'login' && (
            <>
              New to the platform?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorText(null);
                }}
                className="font-bold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
              >
                Create free account
              </button>
            </>
          )}
          {(mode === 'register' || mode === 'forgot') && (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorText(null);
                }}
                className="font-bold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
