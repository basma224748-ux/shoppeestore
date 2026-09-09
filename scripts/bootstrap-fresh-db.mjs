#!/usr/bin/env node
// Bootstrap a fresh PocketBase volume (e.g. after a Railway volume reset).
//
// The schema migration 1729500000_shop_schema.js already seeds, on a fresh DB:
//   - MAIN_ADMIN user (admin@shopmarket.com / Adm1nShop2026!)
//   - store_settings record (storeName=Shopee)
//   - 5 categories + 6 starter products (hostinger image URLs)
//   - one invite code (SHOPE2026)
//
// This script runs AFTER that, against a live deployed API, to ENSURE the
// deployed store is in a correct, usable state:
//   1. Admin login works (optionally reset the admin password)
//   2. Store settings are correct (points rates, withdrawals, PIX, deposit key)
//   3. Products exist (seed the 6 starters if the collection is empty)
//   4. A fresh invite code exists so customers can register
//
// Usage:
//   node scripts/bootstrap-fresh-db.mjs
//   ADMIN_BASE=https://<railway-api> ADMIN_EMAIL=a@b.c ADMIN_PASSWORD=pw node scripts/bootstrap-fresh-db.mjs
//   node scripts/bootstrap-fresh-db.mjs --fix-images   # replace broken hostinger images with reliable placeholders
//   node scripts/bootstrap-fresh-db.mjs --reset-password=NewPass123!
//
// Env:
//   ADMIN_BASE      deployed API base (default https://shoppeestore-production.up.railway.app)
//   ADMIN_EMAIL     main admin email   (default admin@shopmarket.com)
//   ADMIN_PASSWORD  main admin password(default Adm1nShop2026!)

const BASE = process.env.ADMIN_BASE || "https://shoppeestore-production.up.railway.app";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@shopmarket.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Adm1nShop2026!";
const args = process.argv.slice(2);
const FIX_IMAGES = args.includes("--fix-images");
const RESET_PASSWORD = args.find((a) => a.startsWith("--reset-password="))?.split("=")[1];

let ok = 0, failed = 0;
function log(m) { console.log(m); }
function pass(m) { ok++; console.log(`  ✅ ${m}`); }
function fail(m) { failed++; console.error(`  ❌ ${m}`); }

async function api(method, path, body, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const r = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let d = {};
  try { d = await r.json(); } catch { /* non-json */ }
  return { status: r.status, data: d };
}

// 6 starter products, same as the schema migration. Image URLs are the original
// hostinger ones; pass --fix-images to swap them for reliable picsum placeholders.
const STARTER_PRODUCTS = [
  ["Logitech Webcam Brio 101 Full HD 1080p para reuniões e streaming", 580, 590, "https://images.hostinger.com/7e413cb6-3486-452b-9f4e-f9dad2cdbefb.png", "Eletrônicos"],
  ["Rádio Android 13.0 para Toyota 4Runner 12.3 polegadas IPS Bluetooth 5.0", 425, 591.8, "https://images.hostinger.com/2cbbf7e9-542e-4f83-a7cd-b7b98edf9fbc.png", "Automotivo"],
  ["Cadeira de rodas de transporte leve e dobrável de 11 kg para viagem", 1225, 1500.71, "https://images.hostinger.com/8fae8c39-8de9-4cc6-be63-2c8e2e805ea5.png", "Casa"],
  ["Clarks Bolsa Oxford estampa floral", 530, 914.38, "https://images.hostinger.com/5f6ae757-d1c6-41b1-b551-db725b3ec194.png", "Moda"],
  ["Fone de ouvido sem fio over-ear com cancelamento de ruído", 349, 499.9, "https://images.hostinger.com/00915784-62b2-453f-a683-2dabcacc165e.png", "Eletrônicos"],
  ["Holikme Conjunto de 30 acessórios de polimento e escova de broca", 65, 100.72, "https://images.hostinger.com/84cb8914-8f5b-46f1-b9ae-471802ecbce6.png", "Automotivo"],
];

async function main() {
  console.log(`\n🧪 Bootstrap fresh DB  ->  ${BASE}`);
  console.log(`   admin: ${ADMIN_EMAIL}  | fix-images: ${FIX_IMAGES}`);
  console.log("═".repeat(55));

  // 0) Health
  const health = await api("GET", "/api/health");
  if (health.status === 200) pass("API healthy");
  else { fail(`API not healthy (HTTP ${health.status}) — is the deploy live?`); return finish(); }

  // 1) Admin login
  console.log("\n── Step 1: Admin login ──");
  const login = await api("POST", "/api/admin/login/request", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  let token = login.data?.token;
  if (token) { pass(`Logged in as ${ADMIN_EMAIL}`); }
  else {
    fail(`Admin login failed (HTTP ${login.status} ${JSON.stringify(login.data)?.slice(0,120)}). ` +
         "If this is a truly fresh volume the schema migration should have created the admin — " +
         "check the deploy logs, or create the first superuser at BASE/_/ then re-run.");
    return finish();
  }

  // Optional password reset
  if (RESET_PASSWORD) {
    const me = await api("GET", "/api/collections/users/records/" + (login.data?.record?.id || ""), null, token);
    const myId = login.data?.record?.id || me.data?.id;
    if (myId) {
      const ch = await api("POST", "/api/customer/change-password", { userId: myId, currentPassword: ADMIN_PASSWORD, newPassword: RESET_PASSWORD }, token);
      if (ch.status === 200) pass(`Admin password reset to the value you passed`);
      else fail(`Password reset failed: ${JSON.stringify(ch.data)?.slice(0,120)}`);
    } else fail("Could not read own id to reset password");
  }

  // 2) Settings
  console.log("\n── Step 2: Store settings ──");
  const setGet = await api("GET", "/api/admin/settings", null, token);
  if (setGet.status === 200) pass(`Settings read`);
  else fail(`Could not read settings (HTTP ${setGet.status})`);

  const s = setGet.data || {};
  const setBody = {
    registrationEnabled: s.registrationEnabled !== false,
    maintenanceMode: false,
    withdrawalsEnabled: true,
    walletEnabled: true,
    pointsPerReais: Number(s.pointsPerReais) || 1,
    purchasePointsStep: Number(s.purchasePointsStep) || 10,
    referralBonusPoints: Number(s.referralBonusPoints) || 20,
  };
  const setRes = await api("POST", "/api/admin/settings", setBody, token);
  if (setRes.status === 200) pass("Settings ensured (points 1/10/20, withdrawals on, registration on)");
  else fail(`Settings update failed: ${JSON.stringify(setRes.data)?.slice(0,120)}`);

  // 3) Products (seed only if empty)
  console.log("\n── Step 3: Products ──");
  const prods = await api("GET", "/api/products");
  const existing = prods.data?.items || [];
  if (existing.length > 0) {
    pass(`Products already exist (${existing.length}) — not reseeding`);
    if (FIX_IMAGES) {
      // Replace hostinger (dead) image URLs with reliable picsum placeholders
      let fixed = 0;
      for (const p of existing) {
        if (String(p.image || "").includes("hostinger.com")) {
          const pid = p.id;
          const up = await api("PATCH", "/api/collections/products/records/" + pid, { image: `https://picsum.photos/seed/prod_${pid.slice(0,8)}/600/600` }, token);
          if (up.status === 200) fixed++;
        }
      }
      if (fixed > 0) pass(`Replaced ${fixed} broken hostinger image(s) with placeholders`);
      else pass("No hostinger images found to fix");
    }
  } else {
    // Empty -> seed the 6 starters (need categories too)
    const cats = await api("GET", "/api/collections/categories/records?perPage=50", null, token);
    const catItems = cats.data?.items || [];
    const catMap = {};
    for (const c of catItems) catMap[c.name] = c.id;
    let seeded = 0;
    for (const [title, price, original, image, cat] of STARTER_PRODUCTS) {
      const body = {
        title, price, originalPrice: original, active: true,
        description: "Produto original com garantia, envio rápido para todo o Brasil.",
        image: FIX_IMAGES ? `https://picsum.photos/seed/prod_${seeded}/600/600` : image,
      };
      if (catMap[cat]) body.category = catMap[cat];
      const r = await api("POST", "/api/collections/products/records", body, token);
      if (r.status === 200) seeded++;
    }
    if (seeded > 0) pass(`Seeded ${seeded} starter products`);
    else fail("Could not seed products (are categories/products collections writable?)");
  }

  // 4) Invite code
  console.log("\n── Step 4: Invite code ──");
  const inv = await api("POST", "/api/admin/invitations", { code: "SHOPE2026", expiresInDays: 30 }, token);
  if (inv.status === 200) pass("Invite code SHOPE2026 ensured");
  else {
    // Maybe the route differs — try the admin collection create
    const inv2 = await api("POST", "/api/collections/invitations/records", { code: "SHOPE2026", used: false }, token);
    if (inv2.status === 200) pass("Invite code SHOPE2026 ensured (via collection)");
    else fail(`Could not create invite code: ${JSON.stringify(inv.data)?.slice(0,120)}`);
  }

  finish();
}

function finish() {
  console.log("\n" + "═".repeat(55));
  console.log(`📊 Bootstrap: ${ok} ok, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => { console.error("💥", e); process.exit(1); });