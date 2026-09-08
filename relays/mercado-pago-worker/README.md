# Mercado Pago → PIX webhook relay (Cloudflare Worker)

Mercado Pago webhooks deliver only `{ action, data: { id } }` — no payment details.
This worker fetches the payment from the Mercado Pago API and forwards an
Asaas-style payload to the store's `POST /api/pix/webhook`, signed with the
canonical-JSON HMAC that endpoint verifies.

## Flow

```
Mercado Pago ── payment.updated ──▶ this Worker ── GET /v1/payments/{id} ──▶ MP API
                                     │
                                     └── POST /api/pix/webhook (x-asaas-signature) ──▶ PocketBase
```

## Deploy

```bash
cd relays/mercado-pago-worker
npx wrangler deploy

# configure the secrets
npx wrangler secret put MP_ACCESS_TOKEN       # Mercado Pago access token
npx wrangler secret put PIX_WEBHOOK_SECRET    # same value as the PocketBase PIX_WEBHOOK_SECRET

# set the webhook URL var (or edit wrangler.toml first)
npx wrangler secret put PIX_WEBHOOK_URL       # https://<your-app>.up.railway.app/api/pix/webhook
```

Then in the **Mercado Pago dashboard** (Developers → Webhooks): register the
worker's URL (`https://mercado-pago-pix-relay.<your-subdomain>.workers.dev`) with
the events **`payment.created`** and **`payment.updated`**.

## Behavior

- Only `payment.created` / `payment.updated` events are processed.
- The payment is forwarded only when MP reports `status: "approved"`.
- The signature is HMAC-SHA256 over **canonical JSON (recursively sorted keys)** —
  the same canonicalization the PocketBase webhook verifies.
- MP API failures answer 502 so Mercado Pago retries; everything handled answers 200.
- The store endpoint is idempotent, so MP's at-least-once redeliveries never
  double-credit a deposit.

## Test locally against the store API

```bash
cd relays/mercado-pago-worker
PIX_WEBHOOK_URL=http://localhost:8090/api/pix/webhook \
PIX_WEBHOOK_SECRET=testsecret123 \
node test.mjs
```

The test registers a throwaway customer, creates a pending deposit, fakes a
Mercado Pago payment fetch for that payment id, runs the worker's event handler,
and asserts the deposit was credited via the real `/api/pix/webhook`.