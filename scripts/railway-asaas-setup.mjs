#!/usr/bin/env node
// One-command Railway setup: provision the Asaas PIX webhook and enable
// PIX Auto-Confirm, then print the exact env block to paste into Railway.
//
// Usage:
//   ADMIN_PASSWORD=... PUBLIC_WEBHOOK_URL=https://your-app.up.railway.app/api/pix/webhook \
//     ASAAS_API_KEY=$aact_... node scripts/railway-asaas-setup.mjs
//
// Env:
//   ASAAS_API_KEY        (required) Asaas access token ($aact_...)
//   ASAAS_BASE_URL       default https://sandbox.asaas.com/api/v3 (prod: https://www.asaas.com/api/v3)
//   PUBLIC_WEBHOOK_URL   (required) public URL that reaches your PocketBase /api/pix/webhook
//   ADMIN_BASE           default http://localhost:8090  (point at your deployed API in prod)
//   ADMIN_EMAIL          default admin@shopmarket.com
//   ADMIN_PASSWORD       (required) main admin password (used once to flip the setting)
//   PIX_WEBHOOK_SECRET   optional; if empty a random one is generated and printed once
//   PIX_ASAAS_BASE_URL   optional override for the app env block (defaults to ASAAS_BASE_URL)

const BASE = (process.env.ASAAS_BASE_URL || "https://sandbox.asaas.com/api/v3").replace(/\/+$/, "");
const KEY = process.env.ASAAS_API_KEY || process.env.ASAAS_SANDBOX_API_KEY || "";
const WEBHOOK_URL = (process.env.PUBLIC_WEBHOOK_URL || "").replace(/\/+$/, "");
const ADMIN_BASE = (process.env.ADMIN_BASE || "http://localhost:8090").replace(/\/+$/, "");
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@shopmarket.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const PIX_ASAAS_BASE_URL = (process.env.PIX_ASAAS_BASE_URL || BASE);
const AUTO_CONFIRM = process.env.AUTO_CONFIRM !== "false";
const CHECK = process.argv.includes("--check");

if (CHECK || !KEY || !ADMIN_PASSWORD || !WEBHOOK_URL) {
  console.log("Railway Asaas PIX setup — usage:");
  console.log("  ADMIN_PASSWORD=... PUBLIC_WEBHOOK_URL=https://<app>.up.railway.app/api/pix/webhook \\");
  console.log("    ASAAS_API_KEY=<asaas-token> node scripts/railway-asaas-setup.mjs");
  console.log("  It will (1) register the Asaas webhook, (2) flip PIX Auto-Confirm ON,");
  console.log("  (3) print the Railway env block. Requires ASAAS_API_KEY, ADMIN_PASSWORD,");
  console.log("  PUBLIC_WEBHOOK_URL.");
  process.exit(CHECK ? 0 : 1);
}

console.log(`🔑 Asaas: ${BASE}`);
console.log(`🔗 Webhook URL: ${WEBHOOK_URL}`);
if (KEY.length < 8) { console.error("❌ Asaas API key looks too short."); process.exit(1); }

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

// 1. Provision the webhook (reuse an existing registration for the same URL)
let authToken = process.env.PIX_WEBHOOK_SECRET || $makeSecret();
async function ensureWebhook() {
  let list = [];
  try { const existing = await api("/webhooks"); list = Array.isArray(existing.data?.data) ? existing.data.data : (Array.isArray(existing.data) ? existing.data : []); } catch {}
  const already = list.find((w) => w.url === WEBHOOK_URL);
  if (already?.id) { console.log(`♻️  Webhook already registered (${already.id}) — reusing.`); return; }
  const created = await api("/webhooks", "POST", {
    url: WEBHOOK_URL,
    authToken,
    sendType: "SEQUENTIALLY",
    events: ["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED", "PAYMENT_REFUNDED"],
  });
  if (created.status >= 400) throw new Error("Asaas webhook create failed: " + JSON.stringify(created.data));
  console.log(`✅ Webhook created: ${WEBHOOK_URL}`);
}

function $makeSecret() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < 24; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

// 2. Flip PIX Auto-Confirm on via the admin settings API
async function enableAutoConfirm() {
  const login = await fetch(`${ADMIN_BASE}/api/admin/login/request`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const lj = await login.json().catch(() => ({}));
  const token = lj.token;
  if (!token) throw new Error("Admin login failed: " + JSON.stringify(lj).slice(0, 200));
  const upd = await fetch(`${ADMIN_BASE}/api/admin/settings`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: token },
    body: JSON.stringify({ pixAutoConfirm: AUTO_CONFIRM }),
  });
  const uj = await upd.json().catch(() => ({}));
  if (upd.status >= 400) throw new Error("Settings update failed: " + JSON.stringify(uj).slice(0, 200));
  console.log(`✅ PIX Auto-Confirm is now ${AUTO_CONFIRM ? "ON" : "OFF"} on ${ADMIN_BASE}`);
}

try {
  await ensureWebhook();
  await enableAutoConfirm();
  console.log("\n📋 Paste into Railway → Variables:");
  console.log(`   PIX_ASAAS_API_KEY=${KEY}`);
  console.log(`   PIX_ASAAS_BASE_URL=${PIX_ASAAS_BASE_URL}`);
  console.log(`   PIX_WEBHOOK_SECRET=${authToken}`);
  console.log("\n⚠️  Store PIX_WEBHOOK_SECRET exactly as shown (Asaas only returns the token at webhook creation).");
  console.log(`ℹ️  Keep AUTO_CONFIRM on only after confirming the webhook loop works.`);
} catch (err) {
  console.error("❌ " + (err.message || String(err)));
  process.exit(1);
}