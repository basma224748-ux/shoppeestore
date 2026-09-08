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

## Admin Panel URL

- **Customer storefront** (`apps/web`, port 3000): its `/admin` route redirects to the main admin panel —
  point `VITE_ADMIN_URL` at the deployed admin origin (dev default `http://localhost:3001`, see `apps/web/.env.example`).
- **Main admin panel** (`apps/admin`, port 3001): the single admin surface — dashboard, clients, products,
  categories, purchases/repurchases, withdrawals, balance/points, invitation codes, login requests,
  transaction history, audit logs, and settings.

---

## Bank Deposits (PIX)

Customers can deposit money into their wallet using a Brazilian bank account / PIX:

- **Customer** — storefront → Account → Depositar: pick the amount and method (PIX / TED / bank
deposit), pay using the store's PIX key (shown as a QR code with copy fallback), then submit the request.
- **Store owner** — register a free "chave PIX" in any Brazilian bank app (CPF, e-mail or phone)
and paste it into **Admin → Settings → Deposits → Store PIX Key**; customers see it on the deposit form.
- **Manual flow (default)** — admin verifies the payment in the bank statement and approves/rejects
in **Admin → Deposits** (approve credits the balance transactionally).
- **Automatic flow (optional)** — enable **PIX Auto-Confirm** in Settings and point a webhook at
`POST /api/pix/webhook`. Protect it with the `PIX_WEBHOOK_SECRET` env var, accepted via `?token=`,
the `x-webhook-token` header, Asaas's `asaas-access-token` header, or HMAC-SHA256 in
`x-asaas-signature`/`x-hub-signature`. Payments are matched to pending deposits (by payment id
when a charge exists, else by amount) and credited transactionally; duplicate webhooks are
idempotent. See **Production webhook configuration** below.
- **Asaas charge creation (optional)** — set `PIX_ASAAS_API_KEY` and `PIX_ASAAS_BASE_URL` on the
PocketBase server. Each deposit request then creates a real Asaas PIX charge (customer
auto-provisioned by user id); the returned QR/payload is shown to the customer and the webhook
matches the deposit by the unique `payment.id` — exact, not amount-based. If Asaas is not
configured, deposits fall back to the static PIX key flow with amount matching.

### Production webhook configuration

**1. Asaas (recommended — native PIX charges, exact matching)**

1. Create an account at [asaas.com](https://www.asaas.com) (works with just a CPF). Test
   everything first in the **Sandbox** environment (`sandbox.asaas.com`).
2. Set these env vars on the PocketBase server (Railway: Project → Variables):

   | Variable | Value |
   |---|---|
   | `PIX_ASAAS_API_KEY` | your Asaas API key (Sandbox key while testing, Production key to go live) |
   | `PIX_ASAAS_BASE_URL` | `https://sandbox.asaas.com/api/v3` or `https://api.asaas.com/api/v3` |
   | `PIX_WEBHOOK_SECRET` | random token, 32–255 chars, **different from your API key** — this is your Asaas webhook authToken |
3. In **Admin → Settings → Deposits**, enable **PIX Auto-Confirm**.
4. Register the webhook in Asaas (**Integrações → Webhooks → New webhook**):
   URL `https://<your-app>.up.railway.app/api/pix/webhook`, set the **authToken** to the same value
   as `PIX_WEBHOOK_SECRET`, and subscribe to the payment events (`PAYMENT_RECEIVED`).

Asaas authenticates webhook calls with the `asaas-access-token` header (the endpoint accepts that
header, or `?token=`, `x-webhook-token`, or an HMAC signature). Asaas delivers **at least once**
and retries on non-2xx — the endpoint is idempotent, so replays never double-credit. Real Asaas
events carry only `payment.id` (no amount): the endpoint matches the stored deposit by that id
and credits the deposit's own amount — never a webhook-supplied value.

**2. Mercado Pago (via the included relay worker)**

Mercado Pago webhooks only send `{ action, data: { id } }` with no payment details, so the endpoint
cannot confirm a payment from the webhook alone. A ready-to-deploy **Cloudflare Worker** lives in
[`relays/mercado-pago-worker/`](relays/mercado-pago-worker/): it receives the MP `payment.updated`
event, calls `GET https://api.mercadopago.com/v1/payments/{id}` with your access token, and
forwards an Asaas-style payload signed with the canonical-JSON HMAC:

```json
{ "event": "PAYMENT_RECEIVED", "payment": { "id": "<mp-payment-id>", "value": 123.45, "status": "approved" } }
```

Deploy with `npx wrangler deploy` (secrets: `MP_ACCESS_TOKEN`, `PIX_WEBHOOK_SECRET`;
var: `PIX_WEBHOOK_URL`), then register the worker's URL in the Mercado Pago dashboard for
`payment.created` / `payment.updated`. Only `status: "approved"` payments are forwarded; MP API
failures answer 502 so Mercado Pago retries; the store endpoint is idempotent.
Test locally against the real API: `node relays/mercado-pago-worker/test.mjs` (12 checks).

**3. HMAC signing requirement**

When using HMAC instead of the token, the signature must be computed over **canonical JSON —
recursively sorted keys** — because PocketBase cannot reliably reproduce the raw request body
byte-for-byte (Go map re-serialization reorders keys, which made raw-body signing intermittently
fail). Node example:

```js
const canonicalize = (v) => Array.isArray(v)
  ? "[" + v.map(canonicalize).join(",") + "]"
  : v && typeof v === "object"
    ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonicalize(v[k])).join(",") + "}"
    : JSON.stringify(v);
const sig = crypto.createHmac("sha256", process.env.PIX_WEBHOOK_SECRET)
  .update(canonicalize(payload)).digest("hex");
// send in header: x-asaas-signature   (x-hub-signature also accepted)
```

**4. Asaas sandbox (test against the real sandbox)**

Once you have a free sandbox key (sandbox.asaas.com → Chave de API), one command provisions the
webhook on Asaas, creates a test PIX charge, and prints the exact env config:

```bash
npm run asaas:sandbox -- --check                                        # usage
ASAAS_SANDBOX_API_KEY=<key> npm run asaas:sandbox                        # charge + webhook (needs PUBLIC_WEBHOOK_URL for the webhook half)
PUBLIC_WEBHOOK_URL=<public url of /api/pix/webhook> ASAAS_SANDBOX_API_KEY=<key> npm run asaas:sandbox
```

For a **one-command Railway setup** (provision the Asaas webhook, flip PIX Auto-Confirm ON, and
print the exact env block to paste into Railway):

```bash
ADMIN_PASSWORD=<main-admin-password> PUBLIC_WEBHOOK_URL=https://<app>.up.railway.app/api/pix/webhook \
  ASAAS_API_KEY=<asaas-token> npm run asaas:railway
```

It logs in as the main admin, registers/ reuses the Asaas webhook, enables auto-confirm, and prints
`PIX_ASAAS_API_KEY`, `PIX_ASAAS_BASE_URL`, `PIX_WEBHOOK_SECRET`.

The script generates the webhook `authToken` (48 hex chars) and prints it **once** — store it as
`PIX_WEBHOOK_SECRET`. The webhook URL must be publicly reachable (ngrok / cloudflared tunnel to
localhost:8090, or the Railway URL). The sandbox charge can be paid from the Asaas dashboard to
fire `PAYMENT_RECEIVED` and confirm the automatic credit end-to-end.

**5. Testing locally**

```bash
node .freebuff/mock-asaas.mjs      # Asaas-shaped mock on :8199 (serves /api/v3)
# then start PocketBase with:
#   PIX_ASAAS_API_KEY=mockkey PIX_ASAAS_BASE_URL=http://localhost:8199/api/v3 \
#   PIX_WEBHOOK_SECRET=testsecret123
node .freebuff/stress-webhook.mjs  # determinism + production-shape checks (value-less event, token header)
node .freebuff/test-e2e-local.mjs  # full regression suite (52 checks incl. webhook & points cases)
node relays/mercado-pago-worker/test.mjs  # relay integration (12 checks)
```

---

## Points (Rewards)

Customers earn and spend **points** entirely inside the store:

- **Earn on purchase** — automatic: +1 point per `purchasePointsStep` reais spent
  (default R$10, e.g. a R$65 order → +6 points). Logged as a `points_increase`.
- **Earn on referral** — when a new customer signs up with a shared invite code, the customer who
  holds that code (the inviter) gets `referralBonusPoints` (default 20). Logged as a
  `points_increase` with reason “Bônus por indicação”.
- **Registration bonus** — new customers start with `defaultPoints` (default 10).
- **Spend — redeem to balance** — customers convert points into wallet balance on the Account
  page (“Resgatar pontos”): `pointsPerReais` points = R$1 (default 1 point = R$1). Redemption is
  atomic and logs both a `points_decrease` and a `balance_increase`.

Owners tune the rates in **Admin → Settings → Points**: points-per-Real redeemed, reais-per-point
earned, and referral bonus. Admins can still grant/remove points manually via **Admin → Points**.

Reference implementation: checkout awards purchase points; `POST /api/points/redeem` converts
points to balance; the register route awards the referral bonus.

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
