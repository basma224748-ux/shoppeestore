# Changelog

All notable security and infrastructure changes to the Shopee Store project are documented here.

---

## [Unreleased] — 2026-08-22

### 🔒 Security Fixes

#### 1. Double-Spend Race Condition Fix — Checkout Processing
**Severity:** Critical  
**Files:** `commerce-routes.pb.js`

The checkout endpoint (`/api/commerce/checkout`) previously read the user's balance, calculated the new total, and saved it back — all outside a transaction. Under concurrent requests, two checkouts could both read the same balance and deduct independently, resulting in negative balances (double-spend).

**Fix:** Wrapped the entire checkout flow in `$app.runInTransaction()`. The balance is now read *inside* the transaction, the deduction is applied atomically, and rollback logic deletes any partially-created orders on error.

#### 2. Double-Spend Race Condition Fix — Withdrawal Processing
**Severity:** Critical  
**Files:** `commerce-routes.pb.js`

The withdrawal processing endpoint had the same race condition: admin approval and balance deduction were not atomic. A user could submit multiple withdrawal requests that all read the same balance before any deduction committed.

**Fix:** Wrapped withdrawal processing in `$app.runInTransaction()` with the same atomic read-deduct-save pattern and rollback logic.

#### 3. Payment Password Hashing
**Severity:** High  
**Files:** `commerce-hooks.pb.js`, `commerce-routes.pb.js`, `pb_migrations/1787000000_invitation_expiration.js` (migration for field)

Payment passwords (`payPassword`) were stored in plaintext in the `users` collection. A database leak or unauthorized collection access would expose every user's payment password in cleartext.

**Fix:**
- **Registration hook** now hashes `payPassword` with `$security.sha256()` before storing.
- **Withdrawal creation hook** detects whether the stored value is a 64-character hex hash or plaintext. Plaintext values are matched directly and then auto-upgraded to their hash on the next successful withdrawal — ensuring a smooth migration for existing users with no re-registration required.
- New registrations are always stored as SHA-256 hashes from day one.

#### 4. Invitation Code Expiration
**Severity:** Medium  
**Files:** `pb_migrations/1787000000_invitation_expiration.js`, `commerce-routes.pb.js`

Invitation codes never expired. An invite code created months ago remained valid indefinitely, increasing the attack surface if codes leaked.

**Fix:**
- Added `expiresAt` field (date) to the `invitations` collection via migration.
- Migration sets `expiresAt` to 30 days from deploy time for all existing codes.
- New invitation codes created via `/api/admin/invitations/create` receive a 30-day TTL automatically.
- The `/api/validate-invite` endpoint checks expiration — expired codes return `{"valid": false}`.
- Legacy codes with no `expiresAt` are treated as non-expired for backward compatibility.

#### 5. Invitation Code Enumeration Prevention
**Severity:** High  
**Files:** `pb_migrations/1787000001_restrict_invitations_list.js`, `commerce-routes.pb.js`

The `invitations` collection had an open `listRule`, meaning any unauthenticated user could query `GET /api/collections/invitations/records` and enumerate every invite code in the system.

**Fix:**
- Migration restricts the `listRule` to `@request.auth.id != ''` — only authenticated users can list invitations, and further authorization checks in the admin endpoints ensure only MAIN_ADMIN or assigned admins see codes.
- Added a dedicated `/api/validate-invite` endpoint that accepts a code and returns only `{"valid": true|false}` — no code values are leaked in the response.

#### 6. Memory Bomb — Reports & Export Endpoints
**Severity:** High  
**Files:** `commerce-routes.pb.js`

The reports and export endpoints used `findAllRecords()` to load every matching record into memory at once. For a collection with tens of thousands of records, this would exhaust Node.js heap memory and crash the PocketBase process (OOM).

**Fix:** Replaced all `findAllRecords()` calls with `findRecordsByFilter()` using explicit filter clauses and a 10,000-record cap. This bounds memory usage regardless of collection size.

#### 7. Production Log Persistence
**Severity:** Low  
**Files:** `logs-forwarder.pb.js`

The logs forwarder hook was silently dropping logs in production. It echoed to stdout (visible in Railway logs) but never called `e.next()`, so logs were never persisted to the database. This made debugging production issues significantly harder.

**Fix:** Added `e.next()` call in the production code path so logs are both echoed to stdout *and* persisted to the `logs` collection in the database.

#### 8. Secure Admin Withdrawal Approve/Reject Endpoints
**Severity:** Medium  
**Files:** `commerce-routes.pb.js`, `apps/admin/src/pages/WithdrawalsPage.jsx`

The admin panel's "Approve" button used a raw PocketBase collection update (`collection('withdrawals').update(id, { status: 'approved' })`) with no server-side authorization check. Any authenticated admin could approve any withdrawal regardless of customer assignment.

**Fix:**
- Added `POST /api/admin/withdrawals/approve` endpoint with proper authorization:
  - Requires `isAdmin` flag
  - MAIN_ADMIN can approve any withdrawal
  - Regular admins can only approve withdrawals for customers assigned to them
- Added `POST /api/admin/withdrawals/reject` endpoint with the same authorization model and a required `reason` field.
- Updated `WithdrawalsPage.jsx` to call the new endpoints with loading states and error handling.
- Added `"processed"` to the withdrawal status select values via migration (`1787000002`/`1787100000`).

---

### 📦 Migrations

| Migration | Description |
|-----------|-------------|
| `1787000000_invitation_expiration.js` | Adds `expiresAt` field to `invitations` collection; sets 30-day TTL on all existing codes |
| `1787000001_restrict_invitations_list.js` | Restricts `invitations` listRule to authenticated users only |
| `1787000002_withdrawal_add_processed_status.js` | Adds `"processed"` to withdrawal status select values (with try/catch for robustness against prior broken state) |
| `1787100000_add_processed_status.js` | Fallback migration to add `"processed"` status field if the previous migration left the DB in an inconsistent state |

---

### 🎨 Frontend Changes

| File | Change |
|------|--------|
| `apps/web/src/pages/RegisterPage.jsx` | Tries `/api/validate-invite` endpoint first; falls back to direct collection query if endpoint returns 404 (pre-deploy compatibility) |
| `apps/admin/src/pages/WithdrawalsPage.jsx` | Approve/Reject buttons now call secure backend endpoints with loading states and error feedback |

---

### 🐛 Bug Fixes

- **Validate-invite null response:** Fixed endpoint to return `{"valid": false}` (boolean) instead of `{"valid": null}` when no matching invitation is found.
- **Withdrawal status select:** Added missing `"processed"` value to the `withdrawals.status` field select options — previously the process endpoint would fail PocketBase validation when trying to set status to `"processed"`.

---

### 📝 Deployment Notes

All changes were deployed to production via Railway auto-deploy on push to `main`. The deployment sequence was:

1. **Initial commit** (`ffb4b2d`) — All critical security fixes (items 1–7)
2. **Approve/reject endpoints** (`9a8fdda`) — Admin withdrawal flow (item 8)
3. **Migration fixes** (`02ce0f9` through `3a862d5`) — Robustness improvements for the status field migration after initial deployment broke the PocketBase startup

**Registration was temporarily disabled** in store settings during testing. Re-enabled via admin API (`registrationEnabled: true`).

---

*Generated with Codebuff 🤖*
