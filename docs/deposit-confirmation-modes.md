# Deposit confirmation: Automatic webhook vs Manual approval

How customer bank/PIX deposits get confirmed and credited, the two ways the store
currently supports, and the tradeoffs of each.

## Quick summary

| | Manual approval | Automatic webhook |
|---|---|---|
| What the customer does | PIX/TED/deposit to the store key, then submits a request | Pays a gateway-generated PIX QR (Asaas/Mercado Pago) |
| Who confirms | Store owner in **Admin → Deposits** | The payment gateway itself |
| Speed | Delayed until an admin checks it | Instant (webhook fires on payment) |
| Accounts needed | Just your own bank + a PIX key | Asaas (or Mercado Pago) account + API key |
| Failure handling | Human eyeball catches errors | Webhook retries + signed messages |
| Best for | Small volume, no gateway yet, manual trust | Higher volume, fully hands-off |

## Path 1 — Manual approval (default, no gateway)

Flow:

1. Customer opens **Depositar**, sees the **store's PIX key** (QR + copy button),
   types an amount, picks PIX / TED / Depósito em conta, and submits.
2. A `deposits` record is created with status **Pendente**; nothing is credited.
3. The owner opens **Admin → Deposits**, sees the pending request, and clicks
   **Approve & Credit** or **Reject**.
   - **Approve** credits the customer's balance **transactionally**, records a
     `deposit` transaction (`R$0.00 → R$120.00`), and flips status to **Aprovado**.
   - **Reject** requires a reason, stores it, and leaves the balance untouched.
4. The customer sees the status (**Aprovado** or **Rejeitado** + Motivo) in their
   deposit history, and the credited money in Transaction History.

Why this exists: it needs **zero payment-gateway accounts** — only your own bank and
a store PIX key. You confirm that the money actually arrived before crediting.

## Path 2 — Automatic webhook (Asaas, or Mercado Pago via relay)

Flow:

1. Customer requests a deposit. The server creates a **PIX charge at the gateway**
   (Asaas) and returns a gateway QR. The deposit stores the gateway's **payment id**.
2. Customer pays; the bank moves the money to your account instantly.
3. The gateway sends a webhook (`PAYMENT_RECEIVED`) with the payment id.
   - Asaas authenticates with the **`asaas-access-token`** header (value = the
     `PIX_WEBHOOK_SECRET` you set when creating the webhook). An HMAC signature
     (`x-asaas-signature`) is also accepted, verified over **canonical JSON**.
   - Mercado Pago sends no payment details, so a small Cloudflare Worker relay
     fetches the payment from MP and forwards an Asaas-style signed payload.
4. The server verifies the sender, **matches the deposit by payment id**, and
   credits the balance **transactionally**. Replays are idempotent (credited once).

Why it's safe:
- **Exact match** by the stored payment id — no guessing by amount.
- **Authenticated** (secret token or HMAC), so fake/duplicate messages are rejected.
- **Idempotent** — a deposit can only be credited once.
- Same transactional guarantee as manual approval (balance + status + ledger are
  atomic).

## Tradeoffs

### Manual approval
Pros:
- No gateway account, API keys, or webhook setup.
- Full human control — you catch mis-payments, chargebacks, or suspicious activity.
- Works for every method (PIX, TED, deposit), not just PIX.
- No merchant fees beyond your normal bank.

Cons:
- Labour: someone must check each request.
- Customer waits for funds.
- Doesn't scale past low volume; risk of human error.
- Forgetting to confirm frustrates customers.

### Automatic webhook
Pros:
- Instant credit, no admin action, scales to any volume.
- Exact, non-replayable matching by payment id.
- Less manual error.

Cons:
- Needs an Asaas (or Mercado Pago) account + API key, and you pay their fees.
- Requires configuration: `PIX_ASAAS_API_KEY`, `PIX_ASAAS_BASE_URL`,
  `PIX_WEBHOOK_SECRET`, and a **public webhook URL** (ngrok/cloudflared tunnel to
  the API, or the Railway URL).
- Depends on webhook delivery (gateways retry, but you must keep the endpoint up).
- More moving parts to configure and monitor.

## Recommendation

- **Start manual.** It works today with only your bank + PIX key (set in
  Admin → Settings → Deposits). Keep **PIX Auto-Confirm OFF** until you've wired a
  gateway.
- **Move to automatic** once deposit volume justifies the gateway fees and setup.
  Enable it in Admin → Settings → Deposits **only after** you've verified the webhook
  end to end (see README "Production webhook configuration").
- Hybrid is normal: leave manual on as a fallback while automatic handles PIX.