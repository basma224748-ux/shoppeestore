# Shopee Marketplace

E-commerce platform with customer storefront, admin panel, and PocketBase backend.

## Project Structure

```
├── apps/
│   ├── web/          # Customer storefront (React + Vite)
│   ├── admin/        # Admin panel (React + Vite)
│   └── pocketbase/   # Backend (PocketBase + JS hooks)
│       ├── pb_hooks/       # Business logic hooks
│       ├── pb_migrations/  # Database migrations
│       └── pb_data/        # SQLite database (gitignored)
├── dist/             # Build output (gitignored)
├── CHANGELOG.md      # Security fixes and deployment history
├── Dockerfile        # Production container
├── railway.json      # Railway deployment config
└── package.json      # Root workspace
```

## Tech Stack

- **Frontend:** React 18, Vite 7, Tailwind CSS, React Router
- **Backend:** PocketBase 0.39.8 (Go + JavaScript hooks)
- **Database:** SQLite (bundled with PocketBase)
- **Deployment:** Railway (Docker), auto-deploy on push to `main`

## Features

- Customer registration with invite codes (30-day expiration)
- Product browsing with categories
- Shopping cart and checkout (transactional, double-spend protected)
- Repurchase system
- Balance and points system
- Withdrawal requests with hashed payment password
- Transaction history
- Customer care (Telegram integration)
- Admin panel with user/product/order management
- Multi-admin with role-based access (MAIN_ADMIN, assigned admin)
- 2FA admin login
- CSV export with bounded memory usage
- Audit logs (persisted to database in production)

---

## Security Fixes (August 2026)

All critical security issues have been fixed and deployed. See [CHANGELOG.md](CHANGELOG.md) for full details.

| # | Fix | Severity |
|---|-----|----------|
| 1 | **Transactional checkout** — `$app.runInTransaction()` prevents double-spend race conditions | Critical |
| 2 | **Transactional withdrawal processing** — atomic balance deduction with rollback | Critical |
| 3 | **Payment password hashing** — SHA-256 with auto-upgrade for legacy plaintext | High |
| 4 | **Invitation code expiration** — 30-day TTL on new codes | Medium |
| 5 | **Invitation enumeration prevention** — restricted listRule + safe `/api/validate-invite` endpoint | High |
| 6 | **Memory bomb fix** — `findRecordsByFilter` with 10K cap replaces `findAllRecords` | High |
| 7 | **Production log persistence** — `e.next()` ensures logs saved to database | Low |
| 8 | **Admin authorization checks** — secure approve/reject endpoints with role-based access | Medium |

---

## API Reference

### Public Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Server health check |
| `GET` | `/api/store/status` | Store settings (withdrawals enabled, limits, support link) |
| `POST` | `/api/validate-invite` | Validate invite code → `{valid: boolean}` |

### Customer Endpoints (require auth)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/commerce/checkout` | Purchase products `{items: [{productId, qty}]}` |
| `GET` | `/api/collections/users/records/{id}` | Get user profile |
| `GET` | `/api/collections/products/records` | List products |
| `GET` | `/api/collections/orders/records` | List orders (filtered by owner) |
| `GET` | `/api/collections/transactions/records` | List transactions |
| `GET` | `/api/collections/withdrawals/records` | List withdrawals |

### Admin Endpoints (require admin auth)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/admin/login/request` | Request 2FA code (MAIN_ADMIN bypasses 2FA) |
| `POST` | `/api/admin/login/approve` | Approve 2FA code |
| `POST` | `/api/admin/login/verify` | Verify 2FA code and get token |
| `POST` | `/api/admin/balance` | Adjust user balance `{userId, change, reason}` |
| `POST` | `/api/admin/points` | Adjust user points |
| `POST` | `/api/admin/manage` | Manage users (activate, deactivate, etc.) |
| `POST` | `/api/admin/withdrawals/approve` | Approve withdrawal `{withdrawalId}` |
| `POST` | `/api/admin/withdrawals/reject` | Reject withdrawal `{withdrawalId, reason}` |
| `POST` | `/api/admin/withdrawals/process` | Process approved withdrawal `{withdrawalId, pixKey}` |
| `POST` | `/api/admin/settings` | Update store settings `{registrationEnabled, ...}` |
| `POST` | `/api/admin/repurchase` | Repurchase for customer |

---

## Local Development

### Prerequisites

- Node.js 18+
- npm

### 1. Install dependencies

```bash
npm install
```

### 2. Set up PocketBase

Download the PocketBase binary from [pocketbase.io](https://pocketbase.io/docs/) and place it in `apps/pocketbase/`:
- Windows: `pocketbase.exe`
- Linux/macOS: `pocketbase` (chmod +x)

### 3. Start PocketBase

```bash
cd apps/pocketbase
node run-pocketbase.mjs serve --http=0.0.0.0:8090 --hooksWatch=false
```

This runs migrations automatically and creates the admin account:
- **Email:** admin@shopmarket.com
- **Password:** Adm1nShop2026!

### 4. Start frontend dev servers

In separate terminals:

```bash
# Customer storefront (port 3000)
cd apps/web && npm run dev

# Admin panel (port 5173)
cd apps/admin && npm run dev
```

### 5. Environment Variables

**apps/web/.env.local:**
```
VITE_API_URL=http://localhost:8090
```

**apps/admin/.env.local:**
```
VITE_API_URL=http://localhost:8090
```

---

## Testing

### E2E Regression Tests

Run the full security regression test suite against the production API:

```bash
node .freebuff/test-e2e-v2.mjs
```

This tests all 8 security fixes end-to-end:
- Payment password hashing (SHA-256 verification)
- Invitation validation and expiration
- Invitation enumeration prevention
- Transactional checkout (atomic balance deduction)
- Duplicate purchase prevention
- Insufficient balance rejection
- Balance rollback on error
- Health endpoint
- Store status
- Admin authorization checks

### Syntax Check

Verify PocketBase hook files parse correctly:

```bash
node -e "new Function(require('fs').readFileSync('apps/pocketbase/pb_hooks/commerce-routes.pb.js','utf8'))"
node -e "new Function(require('fs').readFileSync('apps/pocketbase/pb_hooks/commerce-hooks.pb.js','utf8'))"
```

---

## Production Deployment

The project deploys to **Railway** via Docker. Auto-deploys on push to `main`.

### Deployment Flow

1. Push to `main` → Railway triggers Docker build
2. PocketBase starts → runs pending migrations
3. JS hooks loaded (no compilation needed)
4. Frontend is pre-built in `dist/` (built locally before push)

### Environment Variables

| Variable | Location | Value |
|---|---|---|
| `VITE_API_URL` | apps/web/.env.local | `https://api.yourdomain.com` |
| `VITE_API_URL` | apps/admin/.env.local | `https://api.yourdomain.com` |
| `PB_ENCRYPTION_KEY` | Railway env | 32-char hex string |
| `NODE_ENV` | Railway env | `production` |

### Generate Encryption Key

```bash
node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
```

### Build Commands

```bash
# Build customer frontend
cd apps/web && npm run build

# Build admin frontend
cd apps/admin && npm run build

# Build everything
npm run build
```

### PocketBase Production Start

```bash
cd apps/pocketbase

PB_ENCRYPTION_KEY=<your-32-char-key> \
NODE_ENV=production \
node run-pocketbase.mjs serve \
  --http=0.0.0.0:8090 \
  --encryptionEnv=PB_ENCRYPTION_KEY \
  --dir=/data \
  --migrationsDir=./pb_migrations \
  --hooksDir=./pb_hooks \
  --hooksWatch=false \
  --origins=https://yourdomain.com,https://admin.yourdomain.com
```

### Migrations

Migrations run automatically on PocketBase startup. They are timestamped and idempotent. Never modify a migration that has already been deployed — create a new one with a higher timestamp.

Current migrations:
- `1787000000` — Add `expiresAt` to invitations (30-day TTL)
- `1787000001` — Restrict invitations `listRule` to authenticated users
- `1787000002` — Add `"processed"` to withdrawal status values
- `1787100000` — Fallback migration for withdrawal status (robustness)

---

## Default Accounts

### Admin

- **Email:** admin@shopmarket.com
- **Password:** Adm1nShop2026!
- **Role:** MAIN_ADMIN (bypasses 2FA)

> ⚠️ Change this password immediately after first login.

### Invitation Code

- **Code:** SHOPE2026
- **Expires:** 30 days from creation

---

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                        Railway (Docker)                       │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │  PocketBase   │  │   Web App    │  │    Admin Panel    │  │
│  │  (Go + JS)   │  │  (React/Vite)│  │   (React/Vite)   │  │
│  │  :8090       │  │  Static files│  │   Static files    │  │
│  └──────┬───────┘  └──────────────┘  └───────────────────┘  │
│         │                                                     │
│  ┌──────┴───────┐                                            │
│  │   SQLite DB  │                                            │
│  │  (pb_data/)  │                                            │
│  └──────────────┘                                            │
│                                                              │
│  ┌──────────────────────────────────────────────────────────┐│
│  │  JS Hooks (business logic)                               ││
│  │  ├── commerce-hooks.pb.js  (registration, withdrawal)   ││
│  │  ├── commerce-routes.pb.js (API endpoints)               ││
│  │  ├── logs-forwarder.pb.js  (production logging)          ││
│  │  └── builder-mailer.pb.js  (email notifications)        ││
│  └──────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────┘
```

---

## License

Private — All rights reserved.
