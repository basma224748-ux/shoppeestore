// E2E Security Regression Tests — Shopee Store
// Run: node .freebuff/test-e2e-v2.mjs

const BASE = "http://localhost:8090";
const INVITE_REG = process.env.INVITE_REG || "E2ERUN1";
const INVITE_VAL = process.env.INVITE_VAL || "E2ERUN2";
let passed = 0, failed = 0;

function assert(cond, label) {
  if (cond) { console.log(`  ✅ ${label}`); passed++; }
  else { console.error(`  ❌ ${label}`); failed++; }
}

async function post(path, body, token) {
  const h = { "Content-Type": "application/json" };
  if (token) h["Authorization"] = `Bearer ${token}`;
  const r = await fetch(`${BASE}${path}`, { method: "POST", headers: h, body: JSON.stringify(body) });
  const t = await r.text();
  let d; try { d = JSON.parse(t); } catch { d = { raw: t }; }
  return { status: r.status, data: d };
}

async function get(path, token) {
  const h = token ? { "Authorization": `Bearer ${token}` } : {};
  const r = await fetch(`${BASE}${path}`, { headers: h });
  const t = await r.text();
  let d; try { d = JSON.parse(t); } catch { d = { raw: t }; }
  return { status: r.status, data: d };
}

async function setupUser(username) {
  const email = `${username}@e2etest.com`;
  console.log(`  📝 Registering ${username}...`);
  const reg = await post("/api/collections/users/records", {
    username, email, password: "Test1234!", passwordConfirm: "Test1234!",
    payPassword: "Pay1234!", inviteCode: INVITE_REG,
  });
  if (reg.status === 200 && reg.data?.id) console.log(`  👤 Registered (${reg.data.id})`);

  const login = await post("/api/collections/users/auth-with-password", { identity: email, password: "Test1234!" });
  if (login.data?.token && login.data?.record?.id) {
    return { token: login.data.token, id: login.data.record.id };
  }
  console.error(`  💥 Login failed`);
  return null;
}

async function adminLogin() {
  const r = await post("/api/admin/login/request", { email: "admin@shopmarket.com", password: "Adm1nShop2026!" });
  return r.data?.token || null;
}

// ═══════════════════════════════════════════════
// Tests
// ═══════════════════════════════════════════════

async function testPasswordHashing(userId, userToken) {
  console.log("\n── #3: Payment Password Hashing ──");
  const r = await get(`/api/collections/users/records/${userId}`, userToken);
  assert(r.status === 200, "User record fetched");
  const pp = r.data?.payPassword;
  assert(typeof pp === "string", `payPassword is string`);
  assert(pp?.length === 64, `payPassword is 64 hex chars (got ${pp?.length})`);
  assert(pp !== "Pay1234!", "payPassword is NOT plaintext");
}

async function testInviteValidation() {
  console.log("\n── #4: Invitation Validation ──");
  const v = await post("/api/validate-invite", { code: INVITE_VAL });
  assert(v.status === 200, "Endpoint returns 200");
  assert(v.data?.valid === true, "INVITE_VAL → valid");
  const i = await post("/api/validate-invite", { code: "NONEXISTENT" });
  assert(i.status === 200 && i.data?.valid === false, "NONEXISTENT → false");
  const e = await post("/api/validate-invite", { code: "" });
  assert(e.status === 200 && e.data?.valid === false, "Empty → false");
  assert(typeof v.data.valid === "boolean", "Response is boolean");
}

async function testInviteEnumeration() {
  console.log("\n── #5: Invitation Enumeration Prevention ──");
  const list = await get("/api/collections/invitations/records");
  const blocked = list.status >= 400 || (list.data?.items?.length === 0);
  assert(blocked, `Blocked (status=${list.status}, items=${list.data?.items?.length || 0})`);
}

async function testCheckout(userId, userToken) {
  console.log("\n── #1: Transactional Checkout ──");

  const admin = await adminLogin();
  assert(!!admin, "Admin login");

  const credit = await post("/api/admin/balance", { userId, change: 5000, reason: "E2E test" }, admin);
  assert(credit.status === 200, `Credited R$${credit.data?.change}`);

  const prods = await get("/api/collections/products/records?limit=5&sort=price");
  const product = prods.data?.items?.[0];
  assert(!!product, `Product: ${product?.title?.slice(0,30)} (R$${product?.price})`);
  if (!product) return { product: null, bal: 0 };

  const u1r = await get(`/api/collections/users/records/${userId}`, userToken);
  const balBefore = u1r.data?.balance;
  assert(typeof balBefore === "number", `Balance before: R$${balBefore}`);

  const co = await post("/api/commerce/checkout", {
    items: [{ productId: product.id, qty: 1 }],
  }, userToken);
  assert(co.status === 200, `Checkout OK (R$${co.data?.total})`);
  assert(!!co.data?.transactionId, "Transaction ID present");

  const u2r = await get(`/api/collections/users/records/${userId}`, userToken);
  const balAfter = u2r.data?.balance;
  const expected = balBefore - product.price;
  assert(balAfter === expected, `Balance: R$${balBefore} → R$${balAfter}`);

  const txs = await get(`/api/collections/transactions/records?filter=owner="${userId}"%20%26%26%20type="purchase"&sort=-created&limit=1`, userToken);
  const tx = txs.data?.items?.[0];
  assert(!!tx, "Transaction record exists");
  assert(tx?.type === "purchase", `Type: ${tx?.type}`);
  assert(tx?.status === "complete", `Status: ${tx?.status}`);
  assert(tx?.amount === product.price, `Amount: ${tx?.amount}`);
  assert(tx?.previousValue === balBefore, `previousValue: ${tx?.previousValue}`);
  assert(tx?.newValue === balAfter, `newValue: ${tx?.newValue}`);

  // Points are fixed at 10 for every account — a purchase must never award any
  const ptsAfter = (await get(`/api/collections/users/records/${userId}`, userToken)).data?.points;
  assert(ptsAfter === 10, `Points fixed at 10 after purchase (got ${ptsAfter})`);
  const ptsTx = (await get(`/api/collections/transactions/records?filter=owner="${userId}"%20%26%26%20type="points_increase"&sort=-created&limit=1`, userToken)).data?.items?.[0];
  assert(!ptsTx || ptsTx.created < tx.created, `No points_increase logged by this purchase (latest: ${ptsTx?.created ?? "none"})`);

  const ords = await get(`/api/collections/orders/records?filter=owner="${userId}"&sort=-created&limit=1`, userToken);
  const order = ords.data?.items?.[0];
  assert(!!order, "Order record exists");
  assert(order?.titleSnapshot === product.title, "titleSnapshot matches");
  assert(order?.transactionId === co.data.transactionId, "Linked to transaction");
  assert(order?.status === "pending", `Order status: ${order?.status}`);

  return { product, bal: balAfter };
}

async function testDuplicatePurchase(userToken, product) {
  console.log("\n── #1b: Duplicate Purchase Prevention ──");
  const dup = await post("/api/commerce/checkout", {
    items: [{ productId: product.id, qty: 1 }],
  }, userToken);
  assert(dup.status >= 400, `Rejected (${dup.status})`);
}

async function testInsufficientBalance(userToken) {
  console.log("\n── #1c: Insufficient Balance ──");
  const prods = await get("/api/collections/products/records?limit=5&sort=-price");
  const expensive = prods.data?.items?.[0];
  if (expensive) {
    const fail = await post("/api/commerce/checkout", {
      items: [{ productId: expensive.id, qty: 99 }],
    }, userToken);
    assert(fail.status >= 400, `Rejected (${fail.status})`);
  }
}

async function testRollback(userId, userToken, bal) {
  console.log("\n── #1d: Balance Rollback on Error ──");
  const fail = await post("/api/commerce/checkout", {
    items: [{ productId: "nonexistent", qty: 1 }],
  }, userToken);
  assert(fail.status >= 400, "Failed checkout rejected");
  const ur = await get(`/api/collections/users/records/${userId}`, userToken);
  assert(ur.data?.balance === bal, `Balance unchanged: R$${ur.data?.balance}`);
}

async function testHealth() {
  console.log("\n── #7: Health & Logs ──");
  const h = await get("/api/health");
  assert(h.status === 200, "Health 200");
}

async function testStoreStatus() {
  console.log("\n── #6: Store Status ──");
  const s = await get("/api/store/status");
  assert(s.status === 200, "200 OK");
  assert(typeof s.data?.withdrawalsEnabled === "boolean", `withdrawalsEnabled: ${s.data?.withdrawalsEnabled}`);
}

async function testAdminAuth(userToken) {
  console.log("\n── #8: Admin Authorization ──");
  const a = await post("/api/admin/withdrawals/approve", { withdrawalId: "x" }, userToken);
  assert(a.status === 403, `Approve → 403 (got ${a.status})`);
  const r = await post("/api/admin/withdrawals/reject", { withdrawalId: "x", reason: "test" }, userToken);
  assert(r.status === 403, `Reject → 403 (got ${r.status})`);
}

async function testDepositWebhook(userId, userToken) {
  console.log("\n── #9: Deposits & PIX Webhook ──");
  const crypto = await import("node:crypto");
  const secret = process.env.PIX_WEBHOOK_SECRET || "testsecret123";
  const webhook = async (body, sig, extraHeaders) => {
    const headers = { "Content-Type": "application/json", ...(extraHeaders || {}) };
    if (sig) headers["x-asaas-signature"] = sig;
    const raw = typeof body === "string" ? body : JSON.stringify(body);
    const r = await fetch(`${BASE}/api/pix/webhook`, { method: "POST", headers, body: raw });
    const d = await r.json().catch(() => ({}));
    return { status: r.status, data: d };
  };
  // Signing basis must match the server: deterministic canonical JSON
  // (recursively sorted keys), since PocketBase cannot reliably reproduce
  // the raw body byte-for-byte for JSON payloads.
  const canonicalize = (v) => {
    if (Array.isArray(v)) return "[" + v.map(canonicalize).join(",") + "]";
    if (v && typeof v === "object") {
      const keys = Object.keys(v).sort();
      return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalize(v[k])).join(",") + "}";
    }
    return JSON.stringify(v);
  };
  const sign = (payloadObj) => crypto.createHmac("sha256", secret).update(canonicalize(payloadObj)).digest("hex");

  // Deposit request
  const amount = 61.5;
  const dep = await post("/api/deposit", { amount, method: "PIX" }, userToken);
  assert(dep.status === 200 && dep.data?.id, `Deposit request created (${dep.status})`);
  const depId = dep.data?.id;

  // Signature enforcement
  const payload = { event: "PAYMENT_CONFIRMED", payment: { id: dep.data?.paymentId || "n/a", value: amount, status: "CONFIRMED", description: "" } };
  const raw = JSON.stringify(payload);
  const unsigned = await webhook(raw);
  assert(unsigned.status === 401, `Unsigned webhook → 401 (got ${unsigned.status})`);
  const bad = await webhook(raw, "deadbeef");
  assert(bad.status === 401, `Bad signature → 401 (got ${bad.status})`);

  // Auto-confirm off → no-op
  const admin = await adminLogin();
  const setAuto = async (v) => post("/api/admin/settings", { pixAutoConfirm: v }, admin);
  const before = await get("/api/admin/settings", admin);
  const prevAuto = before.data?.pixAutoConfirm === true;
  if (prevAuto) await setAuto(false);
  const off = await webhook(raw, sign(payload));
  if (!(off.status === 200 && off.data?.accepted === false)) console.error(`    [debug] auto-off webhook → ${off.status} ${JSON.stringify(off.data)}`);
  assert(off.status === 200 && off.data?.accepted === false, `Auto-confirm off → accepted:false`);

  // Signed webhook credits the deposit amount
  const balBefore = (await get(`/api/collections/users/records/${userId}`, userToken)).data?.balance;
  await setAuto(true);
  const ok = await webhook(raw, sign(payload));
  if (!(ok.status === 200 && ok.data?.status === "credited")) console.error(`    [debug] signed webhook → ${ok.status} ${JSON.stringify(ok.data)}`);
  assert(ok.status === 200 && ok.data?.status === "credited", `Signed webhook credited (${ok.status})`);
  const balAfter = (await get(`/api/collections/users/records/${userId}`, userToken)).data?.balance;
  assert(Math.abs(balAfter - balBefore - amount) < 0.001, `Balance +R$${amount}: R$${balBefore} → R$${balAfter}`);
  const depRec = await get(`/api/collections/deposits/records/${depId}`, userToken);
  assert(depRec.data?.status === "approved", `Deposit status → approved`);

  // Replay is idempotent
  const replay = await webhook(raw, sign(payload));
  const balReplay = (await get(`/api/collections/users/records/${userId}`, userToken)).data?.balance;
  assert(replay.status === 200 && balReplay === balAfter, `Replay idempotent (balance unchanged)`);

  // ── Real-Asaas shapes ──
  let balNow = balAfter;

  // 1) Value-less PAYMENT_RECEIVED event (payment.id only — no value/status):
  //    matched by the stored payment id, credited with the deposit's own amount.
  const hasCharge = !!dep.data?.paymentId && dep.data.paymentId !== "n/a";
  if (hasCharge) {
    const dep2 = await post("/api/deposit", { amount: 71.5, method: "PIX" }, userToken);
    const vlPayload = { event: "PAYMENT_RECEIVED", payment: { id: dep2.data?.paymentId } };
    const vl = await webhook(JSON.stringify(vlPayload), sign(vlPayload));
    if (!(vl.status === 200 && vl.data?.status === "credited")) console.error(`    [debug] value-less event → ${vl.status} ${JSON.stringify(vl.data)}`);
    assert(vl.status === 200 && vl.data?.status === "credited", `Value-less PAYMENT_RECEIVED credited by payment.id`);
    const balVl = (await get(`/api/collections/users/records/${userId}`, userToken)).data?.balance;
    assert(Math.abs(balVl - balNow - 71.5) < 0.001, `Value-less: balance +R$71.5 (R$${balNow} → R$${balVl})`);
    balNow = balVl;
  } else {
    console.log("  ⏭️  value-less event test skipped (no Asaas charge configured)");
  }

  // 2) Asaas authToken header (asaas-access-token) — no HMAC needed
  const dep3 = await post("/api/deposit", { amount: 81.5, method: "PIX" }, userToken);
  const tokPayload = { event: "PAYMENT_RECEIVED", payment: { id: dep3.data?.paymentId || "n/a", value: 81.5, status: "RECEIVED" } };
  const tok = await webhook(JSON.stringify(tokPayload), null, { "asaas-access-token": secret });
  if (!(tok.status === 200 && tok.data?.status === "credited")) console.error(`    [debug] token header → ${tok.status} ${JSON.stringify(tok.data)}`);
  assert(tok.status === 200 && tok.data?.status === "credited", `asaas-access-token header credited (${tok.status})`);
  const balTok = (await get(`/api/collections/users/records/${userId}`, userToken)).data?.balance;
  assert(Math.abs(balTok - balNow - 81.5) < 0.001, `asaas-access-token: balance +R$81.5 (R$${balNow} → R$${balTok})`);
  balNow = balTok;

  // 3) Wrong token → 401, no credit
  const dep4 = await post("/api/deposit", { amount: 91.5, method: "PIX" }, userToken);
  const badTokPayload = { event: "PAYMENT_RECEIVED", payment: { id: dep4.data?.paymentId || "n/a", value: 91.5, status: "RECEIVED" } };
  const badTok = await webhook(JSON.stringify(badTokPayload), null, { "asaas-access-token": "wrong-token-0123456789" });
  assert(badTok.status === 401, `Wrong asaas-access-token → 401 (got ${badTok.status})`);
  const balBad = (await get(`/api/collections/users/records/${userId}`, userToken)).data?.balance;
  assert(balBad === balNow, `Wrong token: balance unchanged`);

  // Restore previous auto-confirm state
  if (prevAuto) await setAuto(true);
  else await setAuto(false);
}

// ═══════════════════════════════════════════════
async function main() {
  const username = `e2e_${Date.now()}`;
  console.log(`\n🧪 Shopee Store — E2E Security Regression Tests`);
  console.log(`Target: ${BASE}  |  User: ${username}`);
  console.log("═".repeat(55));

  const user = await setupUser(username);
  assert(!!user?.id, `User ready (${user?.id || "FAILED"})`);
  if (!user?.id) { console.log(`\n📊 ${passed} passed, ${failed} failed`); process.exit(1); }

  await testPasswordHashing(user.id, user.token);
  await testInviteValidation();
  await testInviteEnumeration();
  const { product, bal } = await testCheckout(user.id, user.token);
  if (product) await testDuplicatePurchase(user.token, product);
  await testInsufficientBalance(user.token);
  if (typeof bal === "number") await testRollback(user.id, user.token, bal);
  await testHealth();
  await testStoreStatus();
  await testAdminAuth(user.token);
  await testDepositWebhook(user.id, user.token);

  console.log("\n" + "═".repeat(55));
  console.log(`📊 Results: ${passed} passed, ${failed} failed`);
  console.log("═".repeat(55));
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(e => { console.error("💥", e); process.exit(1); });
