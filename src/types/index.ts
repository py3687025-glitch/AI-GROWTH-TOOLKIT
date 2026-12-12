export type ToolCategoryId =
  | 'writing'
  | 'business'
  | 'seo'
  | 'social'
  | 'creative';

export type AppLanguage = 'en' | 'hi';
export type AppTheme = 'light' | 'dark';
export type PlanTier = 'free' | 'pro' | 'business';
export type BillingCycle = 'monthly' | 'yearly';

export interface ToolFieldOption {
  value: string;
  label: string;
}

export interface ToolField {
  key: string;
  label: string;
  labelHi: string;
  type: 'text' | 'textarea' | 'select';
  placeholder?: string;
  placeholderHi?: string;
  required?: boolean;
  defaultValue?: string;
  options?: ToolFieldOption[];
}

export interface ToolPalette {
  gradient: string;
  iconBg: string;
  iconText: string;
  border: string;
  hoverRing: string;
  accentHex: string;
}

export interface AiToolDefinition {
  id: string;
  number: number;
  name: string;
  nameHi: string;
  category: ToolCategoryId;
  categoryLabel: string;
  categoryLabelHi: string;
  shortDesc: string;
  shortDescHi: string;
  iconName: string;
  popular?: boolean;
  tierRequired: PlanTier;
  palette: ToolPalette;
  fields: ToolField[];
  sampleOutput: string;
  buildPrompt: (inputs: Record<string, string>) => string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  plan: PlanTier;
  billingCycle: BillingCycle;
  dailyLimit: number;
  dailyUsed: number;
  lastUsageDate: string;
  totalGenerations: number;
  preferredLanguage: AppLanguage;
  theme: AppTheme;
  favoriteToolIds: string[];
  recentToolIds: string[];
  isSuspended?: boolean;
  lastLoginAtMs?: number | null;
  lastLogoutAtMs?: number | null;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtMs?: number;
}

export interface GenerationRecord {
  id: string;
  userId: string;
  toolId: string;
  toolName: string;
  category: string;
  promptSummary: string;
  output: string;
  tone: string;
  language: string;
  isSaved: boolean;
  createdAtMs: number;
}

export interface SavedProjectRecord {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  content: string;
  toolId: string;
  createdAtMs: number;
}

export interface SubscriptionRequestRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  requestedPlan: 'pro' | 'business';
  billingCycle: BillingCycle;
  referenceNote: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  reviewedBy?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AuthActivityLogRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  action: 'login' | 'logout';
  createdAtMs: number;
}

export interface GlobalAppSettings {
  freeDailyLimit: number;
  proDailyLimit: number;
  businessDailyLimit: number;
  disabledToolIds: string[];
  allowGuestAccess: boolean;
  maintenanceMode: boolean;
  announcement: string;
  upiId: string;
  upiPayeeName: string;
  upiNote: string;
  proMonthlyInr: number;
  proYearlyInr: number;
  businessMonthlyInr: number;
  businessYearlyInr: number;
  upiEnabledApps: string[];
  upiCustomApps: string[];
}

export interface ContactMessageRecord {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAtMs: number;
}

export interface NewsletterSubscriberRecord {
  id: string;
  email: string;
  createdAtMs: number;
}

export type AppRoute =
  | { page: 'home' }
  | { page: 'tools'; category?: ToolCategoryId | 'all' }
  | { page: 'tool'; toolId: string }
  | { page: 'dashboard'; tab?: 'overview' | 'tools' | 'history' | 'saved' | 'projects' | 'settings' }
  | { page: 'admin'; tab?: 'requests' | 'upi' | 'users' | 'logs' | 'tools' | 'controls' | 'inbox' }
  | { page: 'pricing' }
  | { page: 'about' }
  | { page: 'contact' }
  | { page: 'faq' }
  | { page: 'privacy' }
  | { page: 'terms' }
  | { page: 'auth'; mode?: 'login' | 'register' | 'forgot' | 'admin' }
  | { page: 'not-found' };
