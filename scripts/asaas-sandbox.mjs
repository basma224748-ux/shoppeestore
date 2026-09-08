// Asaas Sandbox integration helper.
//
// Provisions the PIX webhook on Asaas (POST /v3/webhooks), creates a test
// PIX charge, and prints the exact env config for the PocketBase server.
// The webhook authToken is generated here and printed ONCE — store it as
// PIX_WEBHOOK_SECRET (Asaas only returns the token at creation time).
//
// Usage:
//   ASAAS_SANDBOX_API_KEY=... node scripts/asaas-sandbox.mjs --check
//   ASAAS_SANDBOX_API_KEY=... PUBLIC_WEBHOOK_URL=https://<tunnel-or-app>/api/pix/webhook \
//       node scripts/asaas-sandbox.mjs
//
// Env vars:
//   ASAAS_SANDBOX_API_KEY  (required) — key from https://sandbox.asaas.com → API Key
//   ASAAS_BASE_URL         (optional) — default https://sandbox.asaas.com/api/v3
//   PUBLIC_WEBHOOK_URL     (optional) — public URL of /api/pix/webhook (tunnel or Railway)
//   PIX_WEBHOOK_SECRET     (optional) — reuse a previously generated token instead of minting one

import crypto from "node:crypto";

const BASE = (process.env.ASAAS_BASE_URL || "https://sandbox.asaas.com/api/v3").replace(/\/+$/, "");
const KEY = process.env.ASAAS_SANDBOX_API_KEY || "";
const WEBHOOK_URL = process.env.PUBLIC_WEBHOOK_URL || "";
const CHECK = process.argv.includes("--check");

const api = async (path, method = "GET", body) => {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { access_token: KEY, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = { raw: text }; }
  return { status: r.status, data };
};

if (CHECK || !KEY) {
  console.log("Asaas Sandbox setup — usage:");
  console.log("  1. Create a free sandbox account at https://sandbox.asaas.com");
  console.log("     (Menu: Integrações → Chave de API → generate; keep it secret).");
  console.log("  2. Set ASAAS_SANDBOX_API_KEY and run:");
  console.log("       ASAAS_SANDBOX_API_KEY=<key> node scripts/asaas-sandbox.mjs");
  console.log("  3. The webhook half needs a PUBLIC_WEBHOOK_URL pointing at");
  console.log("     /api/pix/webhook (ngrok/cloudflared tunnel to localhost:8090,");
  console.log("     or the Railway URL). Without it, only the charge-creation");
  console.log("     half runs and manual approval is used.");
  process.exit(KEY ? 0 : 1);
}

console.log(`🔑 Asaas sandbox at ${BASE}`);
if (KEY.length < 8) { console.error("❌ API key looks too short — double-check it."); process.exit(1); }

// ── 1. Webhook provisioning ──
let authToken = process.env.PIX_WEBHOOK_SECRET || "";
if (WEBHOOK_URL) {
  const existing = await api("/webhooks");
  const list = Array.isArray(existing.data?.data) ? existing.data.data : (Array.isArray(existing.data) ? existing.data : []);
  const already = list.find((w) => w.url === WEBHOOK_URL);
  if (already?.id) {
    console.log(`♻️  Webhook already registered (${already.id}) — reusing.`);
    authToken = authToken || already.authToken || "";
  } else {
    authToken = authToken || crypto.randomBytes(24).toString("hex"); // 48 chars, safe
    const wh = await api("/webhooks", "POST", {
      name: "Shopee PIX deposits",
      url: WEBHOOK_URL,
      enabled: true,
      sendType: "SEQUENTIALLY",
      authToken,
      events: ["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED", "PAYMENT_REFUNDED"],
    });
    if (wh.status >= 400) {
      console.error(`❌ Webhook creation failed (${wh.status}):`, JSON.stringify(wh.data).slice(0, 300));
      process.exit(1);
    }
    console.log(`✅ Webhook created: ${WEBHOOK_URL}`);
    console.log(`   id=${wh.data?.id} events=PAYMENT_RECEIVED/PAYMENT_CONFIRMED/PAYMENT_REFUNDED`);
    console.log("⚠️  Store this authToken as PIX_WEBHOOK_SECRET — Asaas only shows it once:");
    console.log(`   PIX_WEBHOOK_SECRET=${authToken}`);
  }
}

// ── 2. Test charge ──
const amount = Number(process.argv[process.argv.indexOf("--amount") + 1]) || 10.0;
const ref = `shopee_sandbox_${Date.now()}`;
const cus = await api(`/customers?externalReference=${encodeURIComponent(ref)}&limit=1`);
let customerId = cus.data?.data?.[0]?.id || cus.data?.id || "";
if (!customerId) {
  const created = await api("/customers", "POST", { name: "Shopee Sandbox Test", email: "sandbox@shopee.local", externalReference: ref });
  customerId = created.data?.id || "";
  if (!customerId) { console.error("❌ Customer creation failed:", JSON.stringify(created.data).slice(0, 300)); process.exit(1); }
}
const due = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
const pay = await api("/payments", "POST", {
  customer: customerId, billingType: "PIX", value: amount, dueDate: due, description: "Depósito teste Shopee sandbox",
});
if (pay.status >= 400 || !pay.data?.id) {
  console.error(`❌ PIX charge creation failed (${pay.status}):`, JSON.stringify(pay.data).slice(0, 300));
  process.exit(1);
}
const qr = pay.data?.pixQrCode?.payload || pay.data?.pixCopyPaste || "";
console.log(`💰 Test PIX charge created: id=${pay.data.id} value=R$${amount.toFixed(2)}`);
console.log(`   copy-paste: ${qr ? qr.slice(0, 60) + "…" : "(none returned)"}`);

// ── 3. App env config ──
console.log("\n📋 PocketBase env config (Railway → Variables):");
console.log(`   PIX_ASAAS_API_KEY=${KEY}`);
console.log(`   PIX_ASAAS_BASE_URL=${BASE}`);
if (authToken) console.log(`   PIX_WEBHOOK_SECRET=${authToken}`);
console.log(`   (then enable PIX Auto-Confirm in Admin → Settings → Deposits)`);

const isRealAsaas = BASE.includes("asaas.com");
if (WEBHOOK_URL && isRealAsaas) {
  console.log(`\n⏳ Paying the charge in the sandbox dashboard (Payments → ${pay.data.id} → pay with sandbox PIX)`);
  console.log("   will fire PAYMENT_RECEIVED to your webhook and credit the deposit automatically.");
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const st = await api(`/payments/${pay.data.id}`);
    const status = String(st.data?.status || "");
    console.log(`   poll ${i + 1}/10: ${status}`);
    if (["RECEIVED", "CONFIRMED"].includes(status)) {
      console.log("🎉 Payment confirmed — check the admin Deposits page!");
      process.exit(0);
    }
  }
  console.log("⏭️  Timeout polling — the charge stays valid; confirm it in the sandbox dashboard when ready.");
} else if (WEBHOOK_URL) {
  console.log(`\nℹ️  Non-Asaas base (${BASE}) — payment polling skipped (use the mock/tests for the full loop).`);
} else {
  console.log("\nℹ️  No PUBLIC_WEBHOOK_URL set — webhook skipped. Either approve the deposit manually");
  console.log("   (Admin → Deposits) or re-run with a tunnel URL for automatic confirmation.");
}