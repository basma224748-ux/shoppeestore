// Seeds the two invite codes the E2E regression suite expects (E2ERUN1, E2ERUN2).
// Idempotent — skips a code if it already exists.
// Usage (run after PocketBase is up):
//   node scripts/seed-e2e-invites.mjs          # → http://localhost:8090
//   E2E_BASE=https://host node scripts/seed-e2e-invites.mjs
const BASE = process.env.E2E_BASE || "http://localhost:8090";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@shopmarket.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Adm1nShop2026!";
const CODES = ["E2ERUN1", "E2ERUN2"];

async function post(path, body, token) {
  const h = { "Content-Type": "application/json" };
  if (token) h["Authorization"] = `Bearer ${token}`;
  const r = await fetch(`${BASE}${path}`, { method: "POST", headers: h, body: JSON.stringify(body) });
  let d; try { d = await r.json(); } catch { d = {}; }
  return { status: r.status, data: d };
}
async function get(path, token) {
  const h = token ? { "Authorization": `Bearer ${token}` } : {};
  const r = await fetch(`${BASE}${path}`, { headers: h });
  let d; try { d = await r.json(); } catch { d = {}; }
  return { status: r.status, data: d };
}

async function main() {
  console.log(`Seeding invite codes against ${BASE} ...`);
  const admin = await post("/api/admin/login/request", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  const token = admin.data?.token;
  if (!token) throw new Error(`Admin login failed (HTTP ${admin.status})`);
  console.log("  ✔ admin authenticated");

  // Fresh, unused codes every run — a used code is rejected at registration.
  // Delete-then-recreate gives us a guaranteed-clean single-use code.
  const list = await get("/api/admin/invitations", token);
  const items = list.data?.items || [];

  for (const code of CODES) {
    const existing = items.find((i) => i.code === code);
    if (existing) {
      const del = await post("/api/admin/invitations/delete", { inviteId: existing.id }, token);
      if (del.status !== 200) throw new Error(`Failed to delete stale ${code} (HTTP ${del.status}): ${JSON.stringify(del.data)}`);
      console.log(`  ✔ removed stale ${code}`);
    }
    const r = await post("/api/admin/invitations", { code, expiresInDays: 30 }, token);
    if (r.status !== 200) throw new Error(`Failed to create ${code} (HTTP ${r.status}): ${JSON.stringify(r.data)}`);
    console.log(`  ✔ created fresh ${code}`);
  }
  console.log("Seed complete.");
}

main().catch((e) => { console.error("Seed failed:", e.message); process.exit(1); });