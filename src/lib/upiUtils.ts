export interface UpiAppDefinition {
  id: string;
  name: string;
  shortCode: string;
  baseUri: string;
  accent: string;
}

export const ALLOWED_UPI_BASE_URIS = [
  'upi://pay',
  'tez://upi/pay',
  'phonepe://pay',
  'paytmmp://pay',
  'bhim://upi/pay',
  'credpay://upi/pay',
  'mobikwik://upi/pay',
  'freecharge://upi/pay',
] as const;

export type AllowedUpiBaseUri = (typeof ALLOWED_UPI_BASE_URIS)[number];

export const UPI_PRESET_APPS: UpiAppDefinition[] = [
  {
    id: 'gpay',
    name: 'Google Pay',
    shortCode: 'GP',
    baseUri: 'tez://upi/pay',
    accent: 'from-blue-600 to-emerald-500',
  },
  {
    id: 'phonepe',
    name: 'PhonePe',
    shortCode: 'PP',
    baseUri: 'phonepe://pay',
    accent: 'from-purple-700 to-violet-600',
  },
  {
    id: 'paytm',
    name: 'Paytm',
    shortCode: 'PT',
    baseUri: 'paytmmp://pay',
    accent: 'from-sky-500 to-blue-700',
  },
  {
    id: 'bhim',
    name: 'BHIM UPI',
    shortCode: 'BH',
    baseUri: 'bhim://upi/pay',
    accent: 'from-orange-500 to-emerald-600',
  },
  {
    id: 'cred',
    name: 'CRED UPI',
    shortCode: 'CR',
    baseUri: 'credpay://upi/pay',
    accent: 'from-slate-800 to-slate-950',
  },
  {
    id: 'upi',
    name: 'Other UPI App',
    shortCode: 'UP',
    baseUri: 'upi://pay',
    accent: 'from-violet-600 to-fuchsia-600',
  },
];

export const DEFAULT_ENABLED_UPI_APPS = ['gpay', 'phonepe', 'paytm', 'bhim', 'upi'];

const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,100}@[a-zA-Z0-9]{2,40}$/;

export function isValidUpiId(raw: string): boolean {
  const cleaned = raw.trim();
  return cleaned.length > 0 && cleaned.length <= 120 && UPI_ID_REGEX.test(cleaned);
}

export function isAllowedUpiBaseUri(uri: string): uri is AllowedUpiBaseUri {
  return (ALLOWED_UPI_BASE_URIS as readonly string[]).includes(uri);
}

export function serializeCustomUpiApp(label: string, baseUri: AllowedUpiBaseUri): string {
  const cleanLabel = label.replace(/::/g, ' ').trim().slice(0, 32);
  return `${cleanLabel}::${baseUri}`.slice(0, 80);
}

export function parseCustomUpiApp(entry: string, index: number): UpiAppDefinition | null {
  const sep = entry.indexOf('::');
  if (sep <= 0) return null;
  const name = entry.slice(0, sep).trim();
  const baseUri = entry.slice(sep + 2).trim();
  if (!name || !isAllowedUpiBaseUri(baseUri)) return null;
  const shortCode = name
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'UP';
  return {
    id: `custom_${index}_${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    name,
    shortCode,
    baseUri,
    accent: 'from-indigo-600 to-cyan-600',
  };
}

export function getActiveUpiApps(
  enabledIds: string[],
  customEntries: string[],
): UpiAppDefinition[] {
  const presets = UPI_PRESET_APPS.filter((app) => enabledIds.includes(app.id));
  const customs = customEntries
    .map((entry, idx) => parseCustomUpiApp(entry, idx))
    .filter((item): item is UpiAppDefinition => item !== null);
  return [...presets, ...customs];
}

export function buildUpiPaymentLink(params: {
  baseUri: string;
  upiId: string;
  payeeName: string;
  amountInr: number;
  note: string;
}): string | null {
  const cleanUpi = params.upiId.trim();
  if (!isValidUpiId(cleanUpi)) return null;
  const safeBase = isAllowedUpiBaseUri(params.baseUri) ? params.baseUri : 'upi://pay';
  const safeAmount = Math.max(1, Math.min(1000000, Math.round(params.amountInr)));
  const query = new URLSearchParams({
    pa: cleanUpi,
    pn: (params.payeeName || 'AI Growth Toolkit').trim().slice(0, 80),
    am: safeAmount.toFixed(2),
    cu: 'INR',
    tn: (params.note || 'Subscription Payment').trim().slice(0, 100),
  });
  return `${safeBase}?${query.toString()}`;
}
