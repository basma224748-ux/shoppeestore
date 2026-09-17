// Real-user journey test against the LIVE deployment — v2 (fixed shapes/timing)
const BASE = "https://shoppeestore-production.up.railway.app";
const ORIGIN = "https://shoppeestore-web.vercel.app";
const ADMIN_EMAIL = "admin@shopmarket.com";
const ADMIN_PASSWORD = "Adm1nShop2026!";
const H = { "Content-Type": "application/json", Origin: ORIGIN };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

let passed = 0, failed = 0;
function assert(cond, label) {
  if (cond) { console.log(`  ✅ ${label}`); passed++; }
  else { console.error(`  ❌ ${label}`); failed++; }
}
async function post(path, body, token) {
  const h = { ...H };
  if (token) h["Authorization"] = `Bearer ${token}`;
  const r = await fetch(`${BASE}${path}`, { method: "POST", headers: h, body: JSON.stringify(body) });
  const t = await r.text();
  let d; try { d = JSON.parse(t); } catch { d = { raw: t.slice(0, 200) }; }
  return { status: r.status, data: d };
}
async function get(path, token) {
  const h = { Origin: ORIGIN };
  if (token) h["Authorization"] = `Bearer ${token}`;
  const r = await fetch(`${BASE}${path}`, { headers: h });
  const t = await r.text();
  let d; try { d = JSON.parse(t); } catch { d = { raw: t.slice(0, 200) }; }
  return { status: r.status, data: d };
}
async function myBalance(T) {
  const rec = (await post("/api/collections/users/auth-refresh", null, T)).data?.record
    ?? (await get("/api/collections/users/auth-refresh", T)).data?.record
    ?? (await get("/api/collections/users/auth-refresh", T)).data ?? {};
  return Number(rec.balance ?? 0);
}

const stamp = Date.now().toString(36);
const EMAIL = `liveuser_${stamp}@e2etest.com`;
const PASSWORD = "Test1234!";

console.log("═══ LIVE REAL-USER JOURNEY v2 ═══");
console.log(`User: ${EMAIL}\n`);

// 0. Admin creates fresh invite
console.log("── Step 0: Admin creates fresh invite code ──");
const al = await post("/api/admin/login/request", { email: "admin@shopmarket.com", password: "Adm1nShop2026!" });
assert(al.status === 200 && !!al.data.token, "Admin login");
const AT = al.data.token;
const inviteCode = `LIVE_${stamp.toUpperCase()}`;
const inv = await post("/api/admin/invitations", { code: inviteCode }, AT);
assert(inv.status === 200 || inv.status === 201, `Invite code created: ${inviteCode}`);

// 1. Validate invite
console.log("\n── Step 1: Invite validation (register page) ──");
const val = await post("/api/validate-invite", { code: inviteCode });
assert(val.status === 200 && val.data.valid === true, `Code valid`);
const bad = await post("/api/validate-invite", { code: "FAKE_CODE_123" });
assert(bad.status === 200 && bad.data.valid === false, "Fake code rejected");

// 2. Register
console.log("\n── Step 2: Register customer ──");
const reg = await post("/api/collections/users/records", {
  username: `live_${stamp}`, email: EMAIL,
  password: PASSWORD, passwordConfirm: PASSWORD,
  payPassword: "Pay1234!", inviteCode,
});
assert((reg.status === 200 || reg.status === 201) && !!reg.data.id, `Registered (id: ${reg.data.id})`);
const userId = reg.data.id;

// 3. Login
console.log("\n── Step 3: Login ──");
const login = await post("/api/collections/users/auth-with-password", { identity: EMAIL, password: PASSWORD });
assert(login.status === 200 && !!login.data.token, "Login OK");
const T = login.data.token;
const balStart = await myBalance(T);
console.log(`  💰 Starting balance: R$${balStart}, signup points: ${login.data.record?.points ?? "?"}`);

// 4. Browse products
console.log("\n── Step 4: Browse products (storefront) ──");
const prods = await get("/api/products?page=1&perPage=10");
assert(prods.status === 200 && (prods.data.items?.length || 0) > 0, `Products listed: ${prods.data.items?.length}`);
const product = (prods.data.items || []).slice().sort((a, b) => a.price - b.price)[0];
assert(!!product, `Cheapest: "${product?.title?.slice(0, 40)}" R$${product?.price}`);

// 5. Favorite
console.log("\n── Step 5: Favorite a product ──");
const fav1 = await post("/api/favorites/toggle", { productId: product.id }, T);
assert(fav1.status === 200, "Favorited");
await sleep(300);
const favList = await get("/api/favorites", T);
const favIds = Array.isArray(favList.data) ? favList.data : (favList.data?.items || []);
assert(favIds.includes(product.id), `Favorites contains product (${favIds.length} total)`);

// 6. Admin credits balance
console.log("\n── Step 6: Admin credits balance (skip PIX) ──");
const balBefore = await myBalance(T);
const credit = await post("/api/admin/balance-adjust", { userId, change: 5000, reason: "Live journey v2" }, AT);
let creditOk = credit.status === 200;
if (!creditOk) {
  const credit2 = await post("/api/admin/balance", { userId, change: 5000, reason: "Live journey v2" }, AT);
  creditOk = credit2.status === 200;
}
assert(creditOk, "Admin credit accepted");
let balAfterCredit = 0;
for (let i = 0; i < 5; i++) {
  await sleep(500);
  balAfterCredit = await myBalance(T);
  if (balAfterCredit === balBefore + 5000) break;
}
assert(balAfterCredit === balBefore + 5000, `Balance R$${balBefore} → R$${balAfterCredit} (+R$5000)`);

// 7. Checkout
console.log("\n── Step 7: Checkout (real purchase) ──");
const checkout = await post("/api/commerce/checkout", { items: [{ productId: product.id, qty: 1 }] }, T);
assert(checkout.status === 200, `Checkout OK (total R$${checkout.data?.total ?? product.price})`);
assert(!!checkout.data?.transactionId, `Transaction ID: ${checkout.data?.transactionId?.slice(0, 12)}…`);
const balAfterBuy = await myBalance(T);
const spent = balAfterCredit - balAfterBuy;
assert(spent === Number(product.price), `Money deducted: R$${spent} (expected R$${product.price})`);

// 8. Points from purchase (rate vem das settings da loja — o teste não assume valor fixo)
console.log("\n── Step 8: Points from purchase ──");
const pts = Number((await post("/api/collections/users/auth-refresh", null, T)).data?.record?.points ?? 0);
const adminLogin = await post("/api/admin/login/request", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
const settings = await get("/api/admin/settings", adminLogin.data?.token);
const rate = Number(settings.data?.pointsPerReais) || 1;
const expectedPts = Number(login.data.record?.points ?? 0) + Math.floor(Number(product.price) / rate);
assert(pts === expectedPts, `Points: ${pts} (signup ${login.data.record?.points} + floor(R$${product.price}/${rate}) = ${expectedPts})`);

// 9. Order history
console.log("\n── Step 9: Order history ──");
const ords = await get(`/api/collections/orders/records?filter=owner="${userId}"&sort=-created&limit=5`, T);
const order = ords.data?.items?.[0];
assert(!!order, "Order appears in Purchases page");
assert(order?.titleSnapshot === product.title || order?.transactionId === checkout.data?.transactionId, "Order matches purchase");

// 10. Transaction history
console.log("\n── Step 10: Transaction history ──");
const txs = await get(`/api/collections/transactions/records?filter=owner="${userId}"&sort=-created&limit=5`, T);
assert((txs.data?.items || []).length >= 2, `Transactions logged: ${txs.data?.items?.length} (purchase + points)`);

// 11. Admin sees everything
console.log("\n── Step 11: Admin panel sees everything ──");
const aUsers = await get("/api/admin/users", AT);
assert((aUsers.data?.items || []).some(u => u.id === userId), "Admin > Clients shows new customer");
const aOrds = await get("/api/admin/orders", AT);
assert(aOrds.status === 200, "Admin > Purchases loads");
const aInv2 = await get("/api/admin/invitations", AT);
const usedCode = (aInv2.data?.items || []).find(c => c.code === inviteCode);
assert(usedCode?.used === true && !!usedCode?.usedAt, `Admin > Invitations: code marked used at ${usedCode?.usedAt?.slice(11, 19)}Z`);

// 12. Unfavorite (cleanup)
console.log("\n── Step 12: Unfavorite (cleanup) ──");
const unfav = await post("/api/favorites/toggle", { productId: product.id }, T);
assert(unfav.status === 200, "Unfavorited OK");

console.log("\n════════════════════════════════════════════");
console.log(`RESULTS: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
