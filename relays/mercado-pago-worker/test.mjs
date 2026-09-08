// Local integration test for the Mercado Pago relay.
// Registers a throwaway customer, creates a pending deposit, fakes the MP
// payments API for that payment id, runs the worker's event handler and
// asserts the deposit was credited through the REAL /api/pix/webhook.
// Run: PIX_WEBHOOK_URL=http://localhost:8090/api/pix/webhook \
//      PIX_WEBHOOK_SECRET=testsecret123 node test.mjs
import { handleMpEvent } from "./src/worker.mjs";

const BASE = "http://localhost:8090";
const SECRET = process.env.PIX_WEBHOOK_SECRET || "testsecret123";
const WEBHOOK_URL = process.env.PIX_WEBHOOK_URL || `${BASE}/api/pix/webhook`;
const AMOUNT = 123.45;

let passed = 0, failed = 0;
const assert = (cond, label) => {
  if (cond) { console.log(`  ✅ ${label}`); passed++; }
  else { console.error(`  ❌ ${label}`); failed++; }
};

async function post(path, body, token) {
  const h = { "Content-Type": "application/json" };
  if (token) h["Authorization"] = `Bearer ${token}`;
  const r = await fetch(`${BASE}${path}`, { method: "POST", headers: h, body: JSON.stringify(body) });
  const t = await r.text();
  let d; try { d = JSON.parse(t); } catch { d = { raw: t }; }
  return { status: r.status, data: d };
}

// ── setup: admin (mint invite & enable auto confirm) ──
const admin = await post("/api/admin/login/request", { email: "admin@shopmarket.com", password: "Adm1nShop2026!" });
assert(!!admin.data?.token, "admin login");
await post("/api/admin/settings", { pixAutoConfirm: true }, admin.data.token);
const inv = await post("/api/admin/invitations", { code: `MPR_${Date.now()}` }, admin.data.token);
assert(inv.status === 200 && !!inv.data?.code, `invite minted (${inv.data?.code})`);

// ── setup: throwaway customer ──
const user = `mprelay_${Date.now()}`;
const reg = await post("/api/collections/users/records", {
  username: user, email: `${user}@e2etest.com`, password: "Test1234!",
  passwordConfirm: "Test1234!", payPassword: "Pay1234!", inviteCode: inv.data.code,
});
assert(reg.status === 200 && !!reg.data?.id, `customer registered (${reg.data?.id || reg.status})`);
const login = await post("/api/collections/users/auth-with-password", { identity: `${user}@e2etest.com`, password: "Test1234!" });
const token = login.data?.token;
assert(!!token, "customer login");

// ── pending deposit (gets a payment id when Asaas is configured) ──
const dep = await post("/api/deposit", { amount: AMOUNT, method: "PIX" }, token);
assert(dep.status === 200 && !!dep.data?.id, `deposit created (${dep.status})`);
const paymentId = dep.data?.paymentId;
assert(!!paymentId && paymentId !== "n/a", `deposit has payment id (${paymentId || "n/a"})`);
if (!paymentId || paymentId === "n/a") {
  console.log("\n❌ Asaas not configured — cannot test the relay. Start PocketBase with PIX_ASAAS_API_KEY + PIX_ASAAS_BASE_URL.");
  process.exit(1);
}

// ── stub MP API: only /v1/payments/{id} is faked; everything else is real ──
const realFetch = globalThis.fetch;
const mpPayment = { id: paymentId, status: "approved", transaction_amount: AMOUNT, payment_method_id: "pix" };
globalThis.fetch = async (url, opts) => {
  if (String(url).includes("/v1/payments/")) {
    return new Response(JSON.stringify(mpPayment), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  return realFetch(url, opts);
};

// ── run the worker's handler as MP would call it ──
const out = await handleMpEvent(
  { action: "payment.updated", type: "payment", data: { id: paymentId } },
  { MP_ACCESS_TOKEN: "TEST_MP_TOKEN", PIX_WEBHOOK_SECRET: SECRET, PIX_WEBHOOK_URL: WEBHOOK_URL, MP_API_BASE: "https://api.mercadopago.com" }
);
globalThis.fetch = realFetch;

assert(out.handled !== false, `event handled (${JSON.stringify(out).slice(0, 120)})`);
assert(out.forwarded === true && out.status === 200, `forwarded, store answered 200 (got ${out.status})`);

// ── verify the credit landed ──
const bal = (await (await fetch(`${BASE}/api/collections/users/records/${reg.data.id}`, { headers: { Authorization: `Bearer ${token}` } })).json()).balance;
const rec = await (await fetch(`${BASE}/api/collections/deposits/records/${dep.data.id}`, { headers: { Authorization: `Bearer ${token}` } })).json();
assert(rec?.status === "approved", `deposit status → approved (got ${rec?.status})`);
assert(Math.abs((bal ?? 0) - AMOUNT) < 0.001, `balance credited R$${AMOUNT} (got R$${bal})`);

// ── non-payment events are ignored; non-approved payments are not forwarded ──
const ignored = await handleMpEvent({ action: "subscription.created", data: { id: "x" } }, { MP_ACCESS_TOKEN: "t", PIX_WEBHOOK_SECRET: SECRET, PIX_WEBHOOK_URL: WEBHOOK_URL });
assert(ignored.handled === false, "non-payment event ignored");
globalThis.fetch = async (url) => new Response(JSON.stringify({ id: "y", status: "pending", transaction_amount: 1 }), { status: 200 });
const pending = await handleMpEvent({ action: "payment.updated", data: { id: "y" } }, { MP_ACCESS_TOKEN: "t", PIX_WEBHOOK_SECRET: SECRET, PIX_WEBHOOK_URL: WEBHOOK_URL });
globalThis.fetch = realFetch;
assert(pending.forwarded === false && pending.reason === "not-approved", "pending MP payment not forwarded");

console.log(`\n📊 Relay test: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);