// Mercado Pago → Shopee PIX webhook relay (Cloudflare Worker)
//
// Mercado Pago webhooks only deliver { action, data: { id } } with no payment
// details, so this worker:
//   1. receives the MP `payment.created` / `payment.updated` event;
//   2. fetches the payment from the Mercado Pago API;
//   3. forwards an Asaas-style payload to the store's /api/pix/webhook,
//      signed with the canonical-JSON HMAC the endpoint verifies.
//
// Env vars (wrangler):
//   MP_ACCESS_TOKEN    — Mercado Pago access token (BEARER_TOKEN)
//   PIX_WEBHOOK_SECRET — same value as the PocketBase PIX_WEBHOOK_SECRET
//   PIX_WEBHOOK_URL    — e.g. https://<your-app>.up.railway.app/api/pix/webhook
//   MP_API_BASE        — optional, default https://api.mercadopago.com
//
// Deploy: npx wrangler deploy   (see README.md in this directory)

export function canonicalize(v) {
  if (Array.isArray(v)) return "[" + v.map(canonicalize).join(",") + "]";
  if (v && typeof v === "object") {
    return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonicalize(v[k])).join(",") + "}";
  }
  return JSON.stringify(v);
}

export function sign(payload, secret) {
  // HMAC-SHA256 hex over canonical JSON — must match the server's verification
  // (PocketBase cannot reliably reproduce the raw request body, so both sides
  // agree on the deterministic sorted-keys form).
  const enc = new TextEncoder();
  const key = crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return key.then((k) =>
    crypto.subtle.sign("HMAC", k, enc.encode(canonicalize(payload))).then((buf) => {
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    })
  );
}

// Fetches a payment from MP and forwards it when approved. Exported for tests.
export async function processPayment(payment, env) {
  if (!payment || String(payment.status).toLowerCase() !== "approved") {
    return { forwarded: false, reason: "not-approved" };
  }
  const payload = {
    event: "PAYMENT_RECEIVED",
    payment: {
      id: String(payment.id),
      value: Number(payment.transaction_amount ?? payment.amount ?? 0),
      status: "approved",
    },
  };
  const sig = await sign(payload, env.PIX_WEBHOOK_SECRET);
  const r = await fetch(env.PIX_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-asaas-signature": sig },
    body: JSON.stringify(payload),
  });
  const body = await r.text().catch(() => "");
  return { forwarded: true, status: r.status, body };
}

export async function handleMpEvent(body, env) {
  const paymentId = body?.data?.id ?? body?.data?.payment_id ?? body?.payment?.id;
  const action = String(body?.action || body?.type || "");
  if (!paymentId || !/^payment\.(created|updated)$/.test(action)) {
    return { handled: false, reason: "not-a-payment-event" };
  }
  const base = (env.MP_API_BASE || "https://api.mercadopago.com").replace(/\/+$/, "");
  const r = await fetch(`${base}/v1/payments/${paymentId}`, {
    headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}` },
  });
  if (!r.ok) return { handled: false, fetchError: r.status };
  const payment = await r.json();
  return processPayment(payment, env);
}

export default {
  async fetch(request, env) {
    if (request.method !== "POST") {
      return new Response(JSON.stringify({ ok: false, reason: "POST only" }), {
        status: 405, headers: { "Content-Type": "application/json" },
      });
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return new Response(JSON.stringify({ ok: false, reason: "invalid JSON" }), {
        status: 400, headers: { "Content-Type": "application/json" },
      });
    }
    try {
      const out = await handleMpEvent(body, env);
      // Transient MP API failures → 502 so MP retries; everything else is
      // handled and answers 200 (MP retries on non-2xx).
      return new Response(JSON.stringify({ ok: true, ...out }), {
        status: out.fetchError ? 502 : 200, headers: { "Content-Type": "application/json" },
      });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: String(e?.message || e) }), {
        status: 500, headers: { "Content-Type": "application/json" },
      });
    }
  },
};