const https = require('https');

const API = 'https://shoppeestore-production.up.railway.app';
let passed = 0, failed = 0;

function req(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const url = new URL(API + path);
    const opts = {
      hostname: url.hostname, port: 443,
      path: url.pathname + url.search, method,
      headers: { 'Content-Type': 'application/json' }
    };
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    const r = https.request(opts, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    r.on('error', reject);
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
}

function assert(cond, msg) {
  if (cond) { passed++; console.log(`  ✅ ${msg}`); }
  else { failed++; console.log(`  ❌ FAIL: ${msg}`); }
}

async function main() {
  console.log('═══════════════════════════════════════════');
  console.log(' LIVE SITE E2E TEST — zyaco.shop');
  console.log('═══════════════════════════════════════════\n');

  // 1. Frontend
  console.log('1. Frontend (zyaco.shop)');
  const html = await new Promise((resolve, reject) => {
    https.get('https://zyaco.shop/', res => {
      let d = ''; res.on('data', c => d += c); res.on('end', () => resolve({ status: res.statusCode, body: d }));
    }).on('error', reject);
  });
  assert(html.status === 200, `Homepage HTTP 200`);
  assert(html.body.includes('root'), 'HTML contains app root');

  // 2. Backend health
  console.log('\n2. Backend health');
  const health = await req('GET', '/api/health');
  assert(health.status === 200, `Health HTTP 200`);

  // 3. Products
  console.log('\n3. Products');
  const prods = await req('GET', '/api/products');
  assert(prods.status === 200, `Products API HTTP 200`);
  const products = prods.body.items || [];
  assert(products.length >= 6, `Found ${products.length} products (≥6)`);
  const testProduct = products.find(p => p.active !== false && p.price < 500);
  assert(!!testProduct, `Selected test product: R$${testProduct?.price}`);

  // 4. Store settings
  console.log('\n4. Store settings');
  const settings = await req('GET', '/api/store/status');
  assert(settings.status === 200, `Store status HTTP 200`);
  assert(settings.body.withdrawalsEnabled === true, `Withdrawals enabled`);

  // 5. Admin login + create invite
  console.log('\n5. Registration flow');
  const ts = Date.now();
  const inviteCode = `E2E${ts}`;
  const adminLogin = await req('POST', '/api/admin/login/request', { email: 'admin@shopmarket.com', password: 'Adm1nShop2026!' });
  assert(adminLogin.status === 200 && !!adminLogin.body.token, 'Admin login OK');
  const AT = adminLogin.body.token;

  const inv = await req('POST', '/api/admin/invitations', { code: inviteCode }, AT);
  assert(inv.status === 200, `Invite created: ${inviteCode}`);

  const reg = await req('POST', '/api/register', {
    email: `e2e${ts}@test.com`, password: 'Test1234!', passwordConfirm: 'Test1234!',
    username: `e2euser${ts}`, inviteCode
  });
  assert(reg.status === 200, `Registration succeeded (HTTP ${reg.status})`);
  const userId = reg.body.record?.id;
  assert(!!userId, `User ID: ${userId}`);

  // 6. Login via PocketBase native auth
  console.log('\n6. Login');
  const login = await req('POST', '/api/collections/users/auth-with-password', { identity: `e2e${ts}@test.com`, password: 'Test1234!' });
  assert(login.status === 200, `Login succeeded (HTTP ${login.status})`);
  const UT = login.body.token;
  assert(!!UT, 'Got auth token');

  // 7. Initial balance
  console.log('\n7. Initial balance & points');
  const me = await req('POST', '/api/collections/users/auth-refresh', {}, UT);
  assert(me.status === 200, `Auth refresh succeeded`);
  const initPts = me.body.record?.points ?? 0;
  assert(initPts === 10, `Default points: ${initPts} (expected 10)`);

  // 8. Set pay password
  console.log('\n8. Payment password');
  const pp = await req('POST', '/api/customer/change-pay-password', { userId, newPayPassword: 'Pay1234!' }, UT);
  assert(pp.status === 200, `Pay password set (HTTP ${pp.status})`);

  // 9. Credit account
  console.log('\n9. Credit R$1000');
  const credit = await req('POST', '/api/admin/balance', { userId, change: 1000 }, AT);
  assert(credit.status === 200, `Credited R$1000`);
  const me2 = await req('POST', '/api/collections/users/auth-refresh', {}, UT);
  const bal = me2.body.record?.balance ?? 0;
  assert(bal === 1000, `Balance: R$${bal} (expected 1000)`);

  // 10. Purchase
  console.log('\n10. Purchase product');
  const buy = await req('POST', '/api/commerce/checkout', {
    items: [{ productId: testProduct.id, qty: 1 }], payPassword: 'Pay1234!'
  }, UT);
  assert(buy.status === 200, `Purchase OK (HTTP ${buy.status})`);
  assert(buy.body.total === testProduct.price, `Charged R$${buy.body.total} (expected R$${testProduct.price})`);
  const me3 = await req('POST', '/api/collections/users/auth-refresh', {}, UT);
  const afterBuy = me3.body.record?.balance ?? 0;
  const expected = 1000 - testProduct.price;
  assert(afterBuy === expected, `Balance: R$${afterBuy} (expected ${expected})`);

  // 11. Duplicate blocked
  console.log('\n11. Duplicate purchase blocked');
  const dup = await req('POST', '/api/commerce/checkout', {
    items: [{ productId: testProduct.id, qty: 1 }], payPassword: 'Pay1234!'
  }, UT);
  assert(dup.status >= 400, `Duplicate blocked (HTTP ${dup.status})`);

  // 12. Withdrawal
  console.log('\n12. Withdrawal');
  const avail = afterBuy;
  if (avail >= 10) {
    const wdAmt = Math.min(avail, 50);
    const wd = await req('POST', '/api/withdrawal', {
      amount: wdAmt, fullName: 'E2E Test', pixKey: 'e2e@test.com', payPassword: 'Pay1234!'
    }, UT);
    assert(wd.status === 200, `Withdrawal R$${wdAmt} submitted`);
    const me4 = await req('POST', '/api/collections/users/auth-refresh', {}, UT);
    const afterWd = me4.body.record?.balance ?? 0;
    assert(afterWd === avail - wdAmt, `Balance: R$${afterWd} (expected ${avail - wdAmt})`);
  }

  // 13. Admin data
  console.log('\n13. Admin panel data');
  const aUsers = await req('GET', '/api/admin/users', null, AT);
  assert(aUsers.status === 200, `Admin users: ${aUsers.body.items?.length}`);
  const aProds = await req('GET', '/api/admin/products', null, AT);
  assert(aProds.status === 200, `Admin products: ${aProds.body.items?.length}`);
  const aOrders = await req('GET', '/api/admin/orders', null, AT);
  assert(aOrders.status === 200, `Admin orders: ${aOrders.body.items?.length}`);
  const aWds = await req('GET', '/api/admin/withdrawals', null, AT);
  assert(aWds.status === 200, `Admin withdrawals: ${aWds.body.items?.length}`);

  // 14. Auth guards
  console.log('\n14. Auth guards');
  const noAuth = await req('GET', '/api/admin/users');
  assert(noAuth.status === 403, `No-auth blocked (HTTP ${noAuth.status})`);
  const custBlocked = await req('GET', '/api/admin/users', null, UT);
  assert(custBlocked.status === 403, `Customer blocked from admin (HTTP ${custBlocked.status})`);

  // 15. Duplicate registration blocked
  console.log('\n15. Duplicate registration blocked');
  const dupReg = await req('POST', '/api/register', {
    email: `e2e${ts}@test.com`, password: 'Test1234!', passwordConfirm: 'Test1234!',
    username: `e2euser${ts}`, inviteCode
  });
  assert(dupReg.status >= 400, `Duplicate email blocked (HTTP ${dupReg.status})`);

  // Summary
  console.log('\n═══════════════════════════════════════════');
  console.log(` RESULTS: ${passed} passed, ${failed} failed`);
  console.log('═══════════════════════════════════════════');
  if (failed > 0) process.exit(1);
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
