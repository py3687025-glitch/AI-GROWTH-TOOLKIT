/**
 * Security Rules Verification Specification for AI Website & Business Growth Toolkit
 * Covers the "Dirty Dozen" adversarial payloads defined in security_spec.md.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Cross-Tenant User Profile Read',
    operation: 'get',
    path: '/users/userA',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity Spoofing on Profile Create',
    operation: 'create',
    path: '/users/userB',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    payload: { uid: 'userA', displayName: 'Spoof', email: 'b@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Profile',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { uid: 'userA', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Write',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: false },
    payload: { uid: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { uid: 'userA', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Immutable createdAt Tampering',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { createdAt: '2025-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unbounded Array Exhaustion',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { favoriteToolIds: Array.from({ length: 51 }, (_, i) => `tool_${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid Plan Enum Injection',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { plan: 'enterprise_free_hack' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Path Variable Poisoning',
    operation: 'create',
    path: '/users/userA/generations/invalid$id!',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { userId: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Orphaned Generation Write',
    operation: 'create',
    path: '/users/userMissing/generations/gen1',
    auth: { uid: 'userMissing', email: 'm@example.com', email_verified: true },
    payload: { userId: 'userMissing' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Public Contact Message Scraping',
    operation: 'list',
    path: '/contactMessages',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Generation Output Size Exhaustion',
    operation: 'create',
    path: '/users/userA/generations/gen1',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { userId: 'userA', output: 'x'.repeat(60000) },
    expected: 'PERMISSION_DENIED',
  },
];
