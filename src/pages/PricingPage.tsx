import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Info, Lock, ShieldCheck, Smartphone, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TRANSLATIONS } from '../data/i18n';
import { copyTextSafely } from '../lib/exportUtils';
import { buildUpiPaymentLink, getActiveUpiApps, isValidUpiId } from '../lib/upiUtils';
import type { AppRoute, BillingCycle, PlanTier } from '../types';

export function PricingPage({ navigate }: { navigate: (route: AppRoute) => void }) {
  const {
    language,
    firebaseUser,
    profile,
    isAdmin,
    globalSettings,
    mySubRequests,
    requestPlanUpgrade,
  } = useAuth();
  const { showToast } = useToast();
  const t = TRANSLATIONS[language];

  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [selectedPlan, setSelectedPlan] = useState<'pro' | 'business' | null>(null);
  const [selectedAppName, setSelectedAppName] = useState<string>('');
  const [utrId, setUtrId] = useState('');
  const [referenceNote, setReferenceNote] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const freeLimit = globalSettings.freeDailyLimit;
  const proLimit = globalSettings.proDailyLimit;
  const businessLimit = globalSettings.businessDailyLimit;

  const hasValidUpi = isValidUpiId(globalSettings.upiId);
  const activeUpiApps = getActiveUpiApps(
    globalSettings.upiEnabledApps,
    globalSettings.upiCustomApps,
  );

  const hasPendingForPlan = (planId: 'pro' | 'business') =>
    mySubRequests.some((r) => r.requestedPlan === planId && r.status === 'pending');

  const getPlanInrAmount = (planId: 'pro' | 'business', cycle: BillingCycle): number => {
    if (planId === 'pro') {
      return cycle === 'yearly' ? globalSettings.proYearlyInr : globalSettings.proMonthlyInr;
    }
    return cycle === 'yearly' ? globalSettings.businessYearlyInr : globalSettings.businessMonthlyInr;
  };

  const plans: {
    id: PlanTier;
    name: string;
    audience: string;
    monthlyInr: number;
    yearlyInr: number;
    dailyLimit: string;
    gradient: string;
    highlighted?: boolean;
    features: string[];
  }[] = [
    {
      id: 'free',
      name: 'Free Plan',
      audience: 'For individuals testing AI workflows',
      monthlyInr: 0,
      yearlyInr: 0,
      dailyLimit: `${freeLimit} generations / day`,
      gradient: 'from-slate-700 to-slate-900',
      features: [
        `${freeLimit} daily AI generations`,
        'Access to standard writing & SEO tools',
        'Voice input, English, Hindi & Hinglish answers',
        'Copy, TXT & PDF downloads',
        'Standard community support',
      ],
    },
    {
      id: 'pro',
      name: 'Pro Plan',
      audience: 'For creators, founders & marketers',
      monthlyInr: globalSettings.proMonthlyInr,
      yearlyInr: globalSettings.proYearlyInr,
      dailyLimit: `${proLimit} generations / day`,
      gradient: 'from-violet-600 via-fuchsia-600 to-pink-600',
      highlighted: true,
      features: [
        `${proLimit} daily AI generations`,
        'Unlocks Pro AI growth & social media tools',
        'Full cloud generation history & saved outputs',
        'Saved projects library in Firestore',
        'Manual UPI payment + Admin verification unlock',
      ],
    },
    {
      id: 'business',
      name: 'Business Plan',
      audience: 'For scaling agencies & growth teams',
      monthlyInr: globalSettings.businessMonthlyInr,
      yearlyInr: globalSettings.businessYearlyInr,
      dailyLimit: `${businessLimit.toLocaleString()} generations / day`,
      gradient: 'from-cyan-600 via-blue-600 to-indigo-600',
      features: [
        `${businessLimit.toLocaleString()} daily AI generations`,
        'All 50 tools including Business Plan & SWOT suite',
        'Advanced dashboard analytics & exports',
        'Team-ready workspace architecture',
        'Priority UPI verification & Admin support',
      ],
    },
  ];

  const handleSelectPlan = (planId: PlanTier) => {
    if (isAdmin) {
      showToast('Admin accounts already have unlimited free access to every tool.', 'info');
      return;
    }
    if (planId === 'free') {
      if (!firebaseUser) {
        navigate({ page: 'auth', mode: 'register' });
      } else {
        navigate({ page: 'dashboard', tab: 'tools' });
      }
      return;
    }
    if (!firebaseUser) {
      showToast('Please sign in first to pay via UPI and request verification.', 'info');
      navigate({ page: 'auth', mode: 'register' });
      return;
    }
    if (!firebaseUser.emailVerified) {
      showToast('Please verify your email address before requesting a plan upgrade.', 'error');
      return;
    }
    setSelectedAppName('');
    setUtrId('');
    setReferenceNote('');
    setSelectedPlan(planId);
  };

  const handleCopyUpi = async () => {
    if (!globalSettings.upiId) return;
    const ok = await copyTextSafely(globalSettings.upiId);
    if (!ok) {
      showToast('Could not copy automatically. Please select and copy the UPI ID.', 'error');
      return;
    }
    setCopiedUpi(true);
    showToast('UPI ID copied! Open your UPI app to pay.', 'success');
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    const cleanUtr = utrId.trim();
    const cleanExtra = referenceNote.trim();
    const combinedParts: string[] = [];
    if (hasValidUpi) {
      const amount = getPlanInrAmount(selectedPlan, billingCycle);
      combinedParts.push(`Amount: Rs.${amount}`);
      combinedParts.push(`UPI: ${globalSettings.upiId}`);
    }
    if (selectedAppName) {
      combinedParts.push(`App: ${selectedAppName}`);
    }
    if (cleanUtr) {
      combinedParts.push(`UTR/Ref: ${cleanUtr}`);
    }
    if (cleanExtra) {
      combinedParts.push(cleanExtra);
    }

    if (!cleanUtr && cleanExtra.length < 4) {
      showToast(
        hasValidUpi
          ? 'Please enter your UPI UTR / Transaction ID after completing payment.'
          : 'Please include a short payment reference or approval request note.',
        'error',
      );
      return;
    }

    const finalNote = combinedParts.join(' | ').slice(0, 500);
    setSubmitting(true);
    try {
      await requestPlanUpgrade(selectedPlan, billingCycle, finalNote);
      showToast(
        `Submitted for Admin verification! Your ${selectedPlan.toUpperCase()} plan unlocks once approved.`,
        'success',
      );
      setSelectedPlan(null);
      setUtrId('');
      setReferenceNote('');
      setSelectedAppName('');
    } catch {
      showToast('Could not submit verification request. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedAmountInr = selectedPlan ? getPlanInrAmount(selectedPlan, billingCycle) : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {isAdmin && (
          <div className="mb-8 rounded-2xl border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 text-sm text-emerald-950 dark:text-emerald-200">
              <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong>Admin Account Active:</strong> You have unlimited daily quota and full access to all 50 AI tools with zero payment required.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate({ page: 'admin', tab: 'upi' })}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap cursor-pointer"
              >
                Manage UPI Setup
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'admin', tab: 'requests' })}
                className="rounded-xl bg-slate-900 dark:bg-white px-4 py-2 text-xs font-bold text-white dark:text-slate-900 whitespace-nowrap cursor-pointer"
              >
                Review Requests
              </button>
            </div>
          </div>
        )}

        <div className="text-center max-w-2xl mx-auto mb-12">
          <p className="text-xs font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
            Manual UPI Payment · Admin-Verified Access
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-950 dark:text-white mt-2 [text-wrap:balance]">
            {t.pricingTitle}
          </h1>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            Start free with {freeLimit} daily generations. Pay directly via your preferred UPI app and submit your UTR / Transaction ID — Pro and Business tools unlock right after Admin verification.
          </p>

          <div className="mt-7 inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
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
          {plans.map((plan) => {
            const isCurrent = !isAdmin && profile?.plan === plan.id;
            const isPending = plan.id !== 'free' && hasPendingForPlan(plan.id);
            const price = billingCycle === 'monthly' ? plan.monthlyInr : plan.yearlyInr;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl border bg-white dark:bg-slate-900 p-7 flex flex-col justify-between ${
                  plan.highlighted
                    ? 'border-violet-500 shadow-xl'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {plan.audience}
                    </span>
                    {isAdmin ? (
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        Included Free
                      </span>
                    ) : isCurrent ? (
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        Current Plan
                      </span>
                    ) : isPending ? (
                      <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                        Pending Review
                      </span>
                    ) : null}
                  </div>

                  <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white mt-2">
                    {plan.name}
                  </h2>

                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                      ₹{isAdmin ? 0 : price.toLocaleString('en-IN')}
                    </span>
                    <span className="text-sm text-slate-500">
                      {price === 0 || isAdmin
                        ? '/ forever'
                        : billingCycle === 'yearly'
                          ? '/ year'
                          : '/ month'}
                    </span>
                  </div>

                  <div className="mt-2 font-mono text-xs font-semibold text-violet-700 dark:text-violet-300 tabular-nums">
                    {isAdmin ? 'Unlimited (Admin)' : plan.dailyLimit}
                  </div>

                  <ul className="mt-6 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isAdmin || isCurrent || isPending}
                  onClick={() => handleSelectPlan(plan.id)}
                  className={`mt-8 w-full rounded-xl bg-gradient-to-r ${plan.gradient} px-5 py-3 text-sm font-bold text-white hover:opacity-95 transition-opacity disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer`}
                >
                  {isAdmin ? (
                    'Unlocked for Admin'
                  ) : isCurrent ? (
                    'Active on Your Account'
                  ) : isPending ? (
                    'Awaiting Admin Verification'
                  ) : plan.id === 'free' ? (
                    firebaseUser ? 'Use Free Tools' : 'Get Started Free'
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      {hasValidUpi ? `Pay via UPI & Unlock ${plan.name}` : `Request ${plan.name} Verification`}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* User's Submitted Verification Requests */}
        {firebaseUser && mySubRequests.length > 0 && (
          <div className="mt-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Your Subscription Verification Requests
              </h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {mySubRequests.map((req) => (
                <div
                  key={req.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      <span className="uppercase">{req.requestedPlan}</span> Plan ·{' '}
                      <span className="capitalize font-medium text-slate-600 dark:text-slate-300">
                        {req.billingCycle}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Reference: {req.referenceNote} · Submitted{' '}
                      {new Date(req.createdAtMs).toLocaleString()}
                    </div>
                    {req.adminNote && (
                      <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        Admin Note: {req.adminNote}
                      </div>
                    )}
                  </div>
                  <span
                    className={`text-xs font-extrabold uppercase shrink-0 ${
                      req.status === 'approved'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : req.status === 'rejected'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Comparison Table */}
        <div className="mt-16 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
              Plan Limits Comparison
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-6">Capability</th>
                  <th className="py-3.5 px-6">Free</th>
                  <th className="py-3.5 px-6">Pro</th>
                  <th className="py-3.5 px-6">Business</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                <tr>
                  <td className="py-3.5 px-6 font-medium">Daily AI Generations</td>
                  <td className="py-3.5 px-6 tabular-nums">{freeLimit} / day</td>
                  <td className="py-3.5 px-6 tabular-nums font-semibold">{proLimit} / day</td>
                  <td className="py-3.5 px-6 tabular-nums font-semibold">
                    {businessLimit.toLocaleString()} / day
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-6 font-medium">Available Tools</td>
                  <td className="py-3.5 px-6">Standard Free Tools</td>
                  <td className="py-3.5 px-6">Free + Pro Tools</td>
                  <td className="py-3.5 px-6">All 50 Tools + Strategy Suite</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-6 font-medium">Activation Method</td>
                  <td className="py-3.5 px-6">Instant</td>
                  <td className="py-3.5 px-6">UPI + Admin Verified</td>
                  <td className="py-3.5 px-6">UPI + Admin Verified</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-6 font-medium">Export Formats</td>
                  <td className="py-3.5 px-6">Copy, TXT, PDF</td>
                  <td className="py-3.5 px-6">Copy, TXT, PDF</td>
                  <td className="py-3.5 px-6">Copy, TXT, PDF</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Manual UPI Payment & Verification Request Modal */}
      {selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs px-4 py-6 overflow-y-auto">
          <form
            onSubmit={handleSubmitVerification}
            className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  {hasValidUpi ? 'Pay via UPI & Verify Plan' : `Request ${selectedPlan.toUpperCase()} Verification`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="uppercase font-bold text-violet-700 dark:text-violet-300">
                    {selectedPlan}
                  </span>{' '}
                  · <span className="capitalize">{billingCycle}</span> ·{' '}
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    ₹{selectedAmountInr.toLocaleString('en-IN')}
                  </span>{' '}
                  ({selectedPlan === 'business' ? businessLimit.toLocaleString() : proLimit} / day)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {hasValidUpi ? (
              <div className="rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/60 dark:bg-violet-950/25 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
                    <Smartphone className="h-3.5 w-3.5" />
                    Step 1: Pay ₹{selectedAmountInr.toLocaleString('en-IN')} to UPI
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {globalSettings.upiPayeeName}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">UPI ID</div>
                    <div className="font-mono text-sm font-bold text-slate-950 dark:text-white truncate">
                      {globalSettings.upiId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-violet-400 cursor-pointer shrink-0"
                  >
                    {copiedUpi ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUpi ? 'Copied' : 'Copy'}
                  </button>
                </div>

                {activeUpiApps.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Tap a UPI app below to open and pay directly:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {activeUpiApps.map((app) => {
                        const href = buildUpiPaymentLink({
                          baseUri: app.baseUri,
                          upiId: globalSettings.upiId,
                          payeeName: globalSettings.upiPayeeName,
                          amountInr: selectedAmountInr,
                          note: `${globalSettings.upiNote} - ${selectedPlan.toUpperCase()} ${billingCycle}`,
                        });
                        if (!href) return null;
                        return (
                          <a
                            key={app.id}
                            href={href}
                            onClick={() => {
                              setSelectedAppName(app.name);
                              showToast(
                                `Opening ${app.name}... After paying, enter your UTR / Transaction ID below.`,
                                'info',
                              );
                            }}
                            className={`flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r ${app.accent} px-3 py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95 transition-opacity`}
                          >
                            <span className="truncate">{app.name}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  On mobile phones, tapping any button launches the installed UPI app pre-filled with amount and UPI ID. On desktop, copy the UPI ID above and pay from your phone.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  Admin has not configured a UPI ID yet. You can still submit your request note below, and Admin will verify and activate your subscription manually.
                </span>
              </div>
            )}

            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                {hasValidUpi ? 'Step 2: Enter UTR / Transaction ID for Admin Verification' : 'Approval Request Details'}
              </div>

              {hasValidUpi && (
                <div>
                  <label
                    htmlFor="sub-utr-id"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    UPI UTR / Transaction Reference Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="sub-utr-id"
                    type="text"
                    required
                    maxLength={80}
                    value={utrId}
                    onChange={(e) => setUtrId(e.target.value)}
                    placeholder="e.g. 412345678901"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="sub-ref-note"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                >
                  {hasValidUpi ? 'Additional Note (Optional — sender name / phone)' : 'Reference or Request Note *'}
                </label>
                <textarea
                  id="sub-ref-note"
                  rows={2}
                  required={!hasValidUpi}
                  maxLength={300}
                  value={referenceNote}
                  onChange={(e) => setReferenceNote(e.target.value)}
                  placeholder={
                    hasValidUpi
                      ? 'Optional: payer name on UPI or contact number...'
                      : 'Enter your contact details or approval note for Admin...'
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                />
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Your plan stays locked until the Admin verifies your payment receipt in the Admin Panel and clicks Approve.
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-bold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit for Verification'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
