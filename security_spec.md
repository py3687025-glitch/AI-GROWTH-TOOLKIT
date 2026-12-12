# Security Specification: AI Website & Business Growth Toolkit

## 1. Data Invariants
1. **Strict Owner Isolation (PII Protection)**: A user document at `/users/{userId}` and its subcollections (`/generations/{generationId}`, `/projects/{projectId}`) may only be read, created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Identity Integrity**: Every document created under `/users/{userId}` must enforce `uid == userId`, and every subcollection document must enforce `userId == userId` and check `exists(/databases/$(database)/documents/users/$(userId))` on create.
3. **Immutable Audit Fields**: `uid`, `userId`, and `createdAt` are immutable once created. `createdAt` and `updatedAt` must equal `request.time`.
4. **Bounded Arrays & Strings**: `favoriteToolIds` is capped at 50 items; `recentToolIds` is capped at 20 items; all string fields enforce exact `minLength`/`maxLength` boundaries matching `firebase-blueprint.json`.
5. **Action-Based Updates & No Shadow Fields**: Updates strictly allowlist changed keys via `affectedKeys().hasOnly(...)` and validate every field via `isValidUserProfile`, `isValidGenerationItem`, and `isValidSavedProject`.
6. **Public Form Isolation**: `/contactMessages/{messageId}` and `/newsletterSubscribers/{subscriberId}` allow validated `create` only and deny all public `read`, `update`, and `delete` operations.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant User Profile Read**: User B (`uid: "userB"`) attempts `get(/users/userA)` -> `PERMISSION_DENIED`.
2. **Identity Spoofing on Profile Create**: User B attempts `create(/users/userB)` with `{ uid: "userA", ... }` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile**: User A attempts `create(/users/userA)` with extra key `{ isAdmin: true }` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: User A with `email_verified: false` attempts `create(/users/userA)` -> `PERMISSION_DENIED`.
5. **Client Timestamp Forgery**: User A attempts `create(/users/userA)` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
6. **Immutable `createdAt` Tampering**: User A attempts `update(/users/userA)` modifying `createdAt` -> `PERMISSION_DENIED`.
7. **Unbounded Array Exhaustion**: User A attempts `update(/users/userA)` with `favoriteToolIds` containing 51 items -> `PERMISSION_DENIED`.
8. **Invalid Plan Enum Injection**: User A attempts `update(/users/userA)` with `plan: "enterprise_free_hack"` -> `PERMISSION_DENIED`.
9. **Path Variable Poisoning**: User A attempts `create(/users/userA/generations/invalid$id!)` -> `PERMISSION_DENIED`.
10. **Orphaned Generation Write**: User A attempts `create(/users/userA/generations/gen1)` when `/users/userA` does not exist -> `PERMISSION_DENIED`.
11. **Public Contact Message Scraping**: Authenticated User A attempts `list(/contactMessages)` -> `PERMISSION_DENIED`.
12. **Generation Output Size Exhaustion**: User A attempts `create(/users/userA/generations/gen1)` with a 100KB `output` string -> `PERMISSION_DENIED`.
