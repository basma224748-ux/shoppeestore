# Shopee Marketplace

E-commerce platform with customer storefront, admin panel, and PocketBase backend.

## Project Structure

```
├── apps/
│   ├── web/          # Customer storefront (React + Vite)
│   ├── admin/        # Admin panel (React + Vite)
│   └── pocketbase/   # Backend (PocketBase + JS hooks)
├── dist/             # Build output (gitignored)
└── package.json      # Root workspace
```

## Tech Stack

- **Frontend:** React 18, Vite 7, Tailwind CSS, React Router
- **Backend:** PocketBase 0.39.8 (Go + JavaScript hooks)
- **Database:** SQLite (bundled with PocketBase)

## Features

- Customer registration with invite codes
- Product browsing with categories
- Shopping cart and checkout
- Repurchase system
- Balance and points system
- Withdrawal requests with payment password
- Transaction history
- Customer care (Telegram integration)
- Admin panel with user/product/order management
- Multi-admin with role-based access
- 2FA admin login
- CSV export
- Audit logs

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

The PocketBase binary is not in the repository. Download it from [pocketbase.io](https://pocketbase.io/docs/).

Place the binary in `apps/pocketbase/`:
- Windows: `pocketbase.exe`
- Linux: `pocketbase` (chmod +x)
- macOS: `pocketbase` (chmod +x)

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

## Production Deployment

### Environment Variables

| Variable | Location | Value |
|---|---|---|
| `VITE_API_URL` | apps/web/.env.local | `https://api.yourdomain.com` |
| `VITE_API_URL` | apps/admin/.env.local | `https://api.yourdomain.com` |
| `PB_ENCRYPTION_KEY` | PocketBase runtime | 32-char hex string |
| `NODE_ENV` | PocketBase runtime | `production` |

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

---

## Default Admin Account

Created automatically on first run:

- **Email:** admin@shopmarket.com
- **Password:** Adm1nShop2026!
- **Role:** MAIN_ADMIN

> ⚠️ Change this password immediately after first login.

## Default Invitation Code

- **Code:** SHOPE2026

Customers need this code to register.

---

## License

Private — All rights reserved.
