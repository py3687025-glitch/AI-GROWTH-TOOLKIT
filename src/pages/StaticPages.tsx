import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, HelpCircle, Mail, Send, Shield, Sparkles } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { submitContactMessage } from '../lib/firestoreRepo';
import type { AppRoute } from '../types';

export function AboutPage({ navigate }: { navigate: (route: AppRoute) => void }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-14 sm:py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-12">
          <p className="text-xs font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
            About the Platform
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-950 dark:text-white mt-2 [text-wrap:balance]">
            AI Website &amp; Business Growth Toolkit
          </h1>
          <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
            Built to unify 50 practical AI workflows across content writing, business strategy, technical SEO, social media publishing, and conversion marketing into a single fast workspace.
          </p>

          <div className="mt-8 pt-8 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-6">
            <img
              src="/src/assets/images/avatar_abhishek_founder_1797005911044.jpg"
              alt="Abhishek Kumar"
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              className="h-28 w-28 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <div>
              <div className="rainbow-developer-credit text-lg sm:text-xl mb-1.5">
                DEVELOPER BY ABHISHEK KUMAR
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Designed and engineered with a focus on clean plain-text AI responses, bilingual English &amp; Hindi usability, cloud-synced project management, and vibrant human-centered design.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              title: '50 Purpose-Built Tools',
              desc: 'No generic blank chat boxes—each tool asks structured business questions to generate ready-to-publish deliverables.',
              gradient: 'from-violet-600 to-indigo-600',
            },
            {
              title: 'Clean Output Pipeline',
              desc: 'Every AI output automatically avoids raw markdown hashes, asterisks, pipes, and decorative symbol noise.',
              gradient: 'from-emerald-600 to-cyan-500',
            },
            {
              title: 'Cloud Security First',
              desc: 'Powered by Firebase Authentication, owner-isolated Firestore rules, and server-side Gemini API integration.',
              gradient: 'from-pink-600 to-orange-500',
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6"
            >
              <div className={`h-1.5 w-14 rounded-full bg-gradient-to-r ${card.gradient} mb-4`} />
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                {card.title}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {card.desc}
              </p>
            </div>
          ))}
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={() => navigate({ page: 'tools', category: 'all' })}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-6 py-3.5 text-sm font-bold text-white cursor-pointer"
          >
            Explore All 50 Tools
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || !email.includes('@') || subject.trim().length < 2 || message.trim().length < 5) {
      showToast('Please complete all fields with valid details.', 'error');
      return;
    }
    setSending(true);
    try {
      await submitContactMessage({ name, email, subject, message });
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      showToast('Message sent successfully!', 'success');
    } catch {
      showToast('Could not submit contact message. Please try again.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-14 sm:py-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-10">
          <Mail className="h-9 w-9 text-violet-600 mx-auto mb-3" />
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-950 dark:text-white">
            Contact Support &amp; Inquiries
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Have questions about team onboarding, custom workflows, or feedback? Send us a message directly.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-10">
          {sent ? (
            <div className="text-center py-8 space-y-3">
              <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
              <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                Thank you for reaching out
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Your inquiry has been recorded securely. Our team will respond to your email shortly.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="mt-4 rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-900 cursor-pointer"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  Subject
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="How can we help?"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  Message
                </label>
                <textarea
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write your message..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 px-6 py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {sending ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export function FaqPage({ navigate }: { navigate: (route: AppRoute) => void }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const items = [
    {
      q: 'How many AI tools are available in the toolkit?',
      a: 'All 50 tools across AI Writing (12), Business Growth (10), SEO (8), Social Media (10), and Creative & Marketing (10) are live and accessible.',
    },
    {
      q: 'Can I download generated outputs as PDF or TXT?',
      a: 'Yes. Every tool workspace and dashboard history item includes one-click Copy, Download TXT, and Download PDF buttons.',
    },
    {
      q: 'How does authentication work?',
      a: 'Authentication is powered by Firebase Authentication with one-click Google Sign-In as well as email/password registration and password reset.',
    },
    {
      q: 'What happens if the Gemini API key is not configured yet?',
      a: 'The platform displays a clear setup notice pointing to Settings > Secrets and lets you test a clearly labeled static sample preview without ever pretending it is live AI.',
    },
    {
      q: 'Is payment processing live on the Pricing page?',
      a: 'The Pricing page clearly marks the checkout flow as Demo Evaluation Mode so you can test Free, Pro, and Business quota limits without real credit card charges.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-14 sm:py-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-10">
          <HelpCircle className="h-9 w-9 text-cyan-600 mx-auto mb-3" />
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-950 dark:text-white">
            Frequently Asked Questions
          </h1>
        </div>

        <div className="space-y-3">
          {items.map((item, idx) => {
            const open = openIdx === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(open ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 px-6 py-4 text-left text-sm sm:text-base font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-10 text-center">
          <button
            type="button"
            onClick={() => navigate({ page: 'contact' })}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            Still have questions? Contact Us
          </button>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-14 sm:py-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-12 space-y-6">
          <div className="flex items-center gap-3">
            <Shield className="h-7 w-7 text-emerald-600" />
            <h1 className="font-display text-3xl font-extrabold text-slate-950 dark:text-white">
              Privacy Policy
            </h1>
          </div>
          <p className="text-xs text-slate-500">Last updated: December 2026</p>
          <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              AI Website &amp; Business Growth Toolkit respects your privacy. User profile details, generation history, and saved projects are stored exclusively under your authenticated Firebase account with owner-isolated Cloud Firestore security rules.
            </p>
            <p>
              Prompts submitted to AI tools are routed through our secure server-side API endpoint to Google Gemini models. API credentials remain strictly on the server and are never exposed in browser code.
            </p>
            <p>
              We do not store plain-text passwords. All password authentication is handled securely by Firebase Authentication. You may delete saved history items, projects, or sign out at any time from your Dashboard.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-14 sm:py-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-12 space-y-6">
          <div className="flex items-center gap-3">
            <Sparkles className="h-7 w-7 text-violet-600" />
            <h1 className="font-display text-3xl font-extrabold text-slate-950 dark:text-white">
              Terms &amp; Conditions
            </h1>
          </div>
          <p className="text-xs text-slate-500">Last updated: December 2026</p>
          <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              By using AI Website &amp; Business Growth Toolkit, you agree to use generated content responsibly and comply with applicable laws and intellectual property standards.
            </p>
            <p>
              You retain full rights to review, edit, export, and publish outputs generated within your workspace. Always verify factual, legal, and financial claims before publishing business plans or press releases.
            </p>
            <p>
              Subscription tiers shown during demo mode illustrate daily quota limits without live billing charges unless an external payment processor is explicitly connected.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NotFoundPage({ navigate }: { navigate: (route: AppRoute) => void }) {
  return (
    <div className="min-h-[75vh] flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
      <div className="text-center max-w-md">
        <div className="font-display text-6xl font-extrabold bg-gradient-to-r from-violet-600 via-fuchsia-600 to-orange-500 bg-clip-text text-transparent">
          404
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white mt-3">
          Page Not Found
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          The page you requested does not exist or may have moved. Explore our 50 AI growth tools or return to the homepage.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            className="rounded-xl bg-slate-900 dark:bg-white px-5 py-2.5 text-sm font-semibold text-white dark:text-slate-900 cursor-pointer"
          >
            Back to Home
          </button>
          <button
            type="button"
            onClick={() => navigate({ page: 'tools', category: 'all' })}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Explore 50 Tools
          </button>
        </div>
      </div>
    </div>
  );
}
