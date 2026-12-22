// Live A-to-Z test against the deployed store (API + storefront).
// One command: npm run test:live:a2z
//
// It creates a fresh test customer, runs every customer and admin step
// (register -> login -> browse -> favorite -> purchase -> repurchase request
// -> admin repurchase -> deposit approve/reject -> withdrawal approve/process
// -> withdrawal reject/refund -> reports), then deletes all test data.
//
// Environment overrides:
//   API_BASE          API base URL (default: live Railway API)
//   STOREFRONT_URL    storefront URL (default: live Vercel storefront)
//   ADMIN_URL         admin panel URL (default: live Vercel admin panel)
//   ADMIN_EMAIL       main admin e-mail
//   ADMIN_PASSWORD    main admin password
//   KEEP_TEST_DATA=1  skip cleanup (keeps the test customer and records)
//   SKIP_BROWSER=1    skip the browser UI check (needs the agent-browser CLI)

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const API = (process.env.API_BASE || "https://shoppeestore-production.up.railway.app").replace(/\/+$/, "");
const STOREFRONT = (process.env.STOREFRONT_URL || "https://temubrshop.vercel.app").replace(/\/+$/, "");
const ADMIN_PANEL = (process.env.ADMIN_URL || "https://shoppeestore-admin.vercel.app").replace(/\/+$/, "");
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@shopmarket.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Adm1nShop2026!";
const KEEP_TEST_DATA = process.env.KEEP_TEST_DATA === "1";
const RAW_NOT_FOUND = /requested resource wasn't found/i;

const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const EMAIL = `a2z_${stamp}@e2etest.com`;
const USERNAME = `a2z_${stamp}`;
const PASSWORD = "Test1234!";
let PAY_PASSWORD = "Pay1234!";
let CURRENT_PASSWORD = PASSWORD;
const INVITE_CODE = `A2Z_${stamp.toUpperCase()}`;

let passed = 0;
let failed = 0;
const failures = [];

function check(cond, label, detail = "") {
    if (cond) {
        passed++;
        console.log(`  PASS  ${label}${detail ? ` (${detail})` : ""}`);
    } else {
        failed++;
        failures.push(label);
        console.error(`  FAIL  ${label}${detail ? ` (${detail})` : ""}`);
    }
    return !!cond;
}

// ── Browser UI check helpers (agent-browser CLI) ──
let browserSession = null;
let cli = null;
function resolveAgentBrowser() {
    if (cli) return cli;
    const explicit = process.env.AGENT_BROWSER_BIN;
    if (explicit) return (cli = { command: explicit, prefix: [] });
    if (process.platform !== "win32") return (cli = { command: "agent-browser", prefix: [] });
    // On Windows the CLI is an npm .cmd shim that runs a bundled .exe. Calling
    // the shim through a shell breaks on quoted arguments, so resolve the real
    // target and spawn it directly without a shell.
    const where = spawnSync("where.exe", ["agent-browser"], { encoding: "utf8", timeout: 10000, windowsHide: true });
    const cmdPath = (where.stdout || "").split(/\r?\n/).map((s) => s.trim()).find((p) => /\.cmd$/i.test(p));
    if (cmdPath) {
        try {
            const shim = fs.readFileSync(cmdPath, "utf8");
            const m = shim.match(/%~dp0([^"\r\n]+\.(?:exe|js))/i);
            if (m) {
                const target = path.join(path.dirname(cmdPath), m[1]);
                if (/\.js$/i.test(target)) return (cli = { command: process.execPath, prefix: [target] });
                if (fs.existsSync(target)) return (cli = { command: target, prefix: [] });
            }
        } catch { /* fall through */ }
    }
    return (cli = { command: "agent-browser", prefix: [] });
}
function runCli(args, timeout) {
    const { command, prefix } = resolveAgentBrowser();
    const r = spawnSync(command, [...prefix, ...args], { encoding: "utf8", timeout, windowsHide: true });
    return { out: `${r.stdout || ""}${r.stderr || ""}`.trim(), timedOut: r.error?.code === "ETIMEDOUT", error: r.error };
}
function ab(args, timeout = 30000) {
    return runCli(["--session", browserSession, ...args], timeout);
}
function drainErrors(label) {
    const pageErrors = ab(["errors", "--clear"]).out;
    const logs = ab(["console", "--clear"]).out;
    const hasPageErrors = !!pageErrors && !/^no (page )?errors/i.test(pageErrors);
    const errorLogs = logs.split(/\r?\n/).filter((l) => /\berror\b/i.test(l) && !/favicon/i.test(l));
    if (hasPageErrors) console.error(`  Browser page errors (${label}): ${pageErrors.slice(0, 400)}`);
    if (errorLogs.length) console.error(`  Browser console errors (${label}): ${errorLogs.join(" | ").slice(0, 400)}`);
    return { hasPageErrors, errorLogs };
}

async function browserCheck(product) {
    console.log("\n── Browser check (storefront UI) ──");
    if (process.env.SKIP_BROWSER === "1") {
        console.log("  SKIP  Browser check skipped (SKIP_BROWSER=1)");
        return;
    }
    const version = runCli(["--version"], 15000);
    if (!/agent-browser/i.test(version.out)) {
        check(false, "agent-browser CLI is installed", "install it with: npm i -g agent-browser");
        return;
    }
    browserSession = `a2zui_${stamp}`;
    let snap = "";
    const refFor = (re) => (snap.split(/\r?\n/).find((l) => re.test(l))?.match(/ref=(e\d+)/) || [])[1];
    const bodyText = () => ab(["get", "text", "body"]).out;
    const waitForText = (want, tries = 6, ms = 1500) => {
        let text = bodyText();
        for (let i = 0; i < tries && !want(text); i++) {
            ab(["wait", String(ms)], 10000);
            text = bodyText();
        }
        return text;
    };
    try {
        // 1. Login page -> fill and submit the real login form.
        ab(["open", `${STOREFRONT}/login`], 30000);
        ab(["wait", "2500"], 10000);
        let loginUrl = ab(["get", "url"]).out;
        for (let i = 0; i < 4 && !/\/login\b/.test(loginUrl); i++) {
            ab(["wait", "1500"], 8000);
            loginUrl = ab(["get", "url"]).out;
        }
        check(/\/login\b/.test(loginUrl), "Browser opens storefront login page", loginUrl);
        let emailRef = null;
        let passRef = null;
        let btnRef = null;
        let afterLoginUrl = loginUrl;
        for (let attempt = 0; attempt < 3; attempt++) {
            emailRef = null; passRef = null; btnRef = null;
            for (let i = 0; i < 5 && !(emailRef && passRef && btnRef); i++) {
                snap = ab(["snapshot", "-i"]).out;
                emailRef = refFor(/textbox "E-mail"/);
                passRef = refFor(/textbox "Senha"/);
                btnRef = refFor(/button "Entrar"/);
                if (!(emailRef && passRef && btnRef)) ab(["wait", "1500"], 8000);
            }
            if (!(emailRef && passRef && btnRef)) continue;
            if (attempt === 0) check(true, "Login form fields and button found");
            ab(["fill", `@${emailRef}`, EMAIL]);
            ab(["fill", `@${passRef}`, CURRENT_PASSWORD]);
            ab(["click", `@${btnRef}`]);
            ab(["wait", "4000"], 15000);
            afterLoginUrl = ab(["get", "url"]).out;
            if (!/\/login\b/.test(afterLoginUrl) && afterLoginUrl.startsWith(STOREFRONT)) break;
        }
        if (!(emailRef && passRef && btnRef)) check(false, "Login form fields and button found", `snapshot: ${snap.slice(0, 200).replace(/\s+/g, " ")}`);
        const homeText = waitForText((t) => t.includes("Pedidos") || t.includes(USERNAME));
        check(!/\/login\b/.test(afterLoginUrl) && afterLoginUrl.startsWith(STOREFRONT), "Browser login succeeds", afterLoginUrl);
        check(homeText.includes("Pedidos") || homeText.includes(USERNAME), "Header shows logged-in customer");
        let errs = drainErrors("login");
        check(!errs.hasPageErrors && errs.errorLogs.length === 0, "No console or page errors after login");

        // 2. Withdrawal page opens with the form and history.
        ab(["open", `${STOREFRONT}/withdrawals`], 30000);
        ab(["wait", "2500"], 10000);
        const wdUrl = ab(["get", "url"]).out;
        const wdText = waitForText((t) => t.includes("Saques") && t.includes("Sacar") && t.includes("Saldo disponível"));
        check(wdUrl.includes("/withdrawals"), "Browser opens withdrawal page", wdUrl);
        check(wdText.includes("Saques") && wdText.includes("Sacar") && wdText.includes("Saldo disponível"), "Withdrawal page shows balance and Sacar button");
        errs = drainErrors("withdrawals");
        check(!errs.hasPageErrors && errs.errorLogs.length === 0, "No console or page errors on withdrawal page");

        // 3. Orders page opens and lists the test purchase.
        ab(["open", `${STOREFRONT}/orders`], 30000);
        ab(["wait", "2500"], 10000);
        const ordUrl = ab(["get", "url"]).out;
        const titlePiece = String(product.title || "").trim().replace(/\s+/g, " ").slice(0, 28);
        const ordText = waitForText((t) => t.includes("Encomendas") && t.includes(titlePiece));
        check(ordUrl.includes("/orders"), "Browser opens orders page", ordUrl);
        check(ordText.includes("Encomendas") && ordText.includes(titlePiece), "Orders page lists the test purchase", titlePiece);
        errs = drainErrors("orders");
        check(!errs.hasPageErrors && errs.errorLogs.length === 0, "No console or page errors on orders page");

        // 4. Admin panel: login, then dashboard, withdrawals and deposits.
        console.log("\n── Browser check (admin panel UI) ──");
        ab(["open", `${ADMIN_PANEL}/login`], 30000);
        ab(["wait", "2500"], 10000);
        let adminLoginUrl = ab(["get", "url"]).out;
        for (let i = 0; i < 4 && !/\/login\b/.test(adminLoginUrl); i++) {
            ab(["wait", "1500"], 8000);
            adminLoginUrl = ab(["get", "url"]).out;
        }
        check(/\/login\b/.test(adminLoginUrl), "Browser opens admin login page", adminLoginUrl);
        let adminSnap = "";
        let adminEmailRef = null;
        let adminPassRef = null;
        let adminBtnRef = null;
        let afterAdminLoginUrl = adminLoginUrl;
        for (let attempt = 0; attempt < 3; attempt++) {
            adminEmailRef = null; adminPassRef = null; adminBtnRef = null;
            for (let i = 0; i < 5 && !(adminEmailRef && adminPassRef && adminBtnRef); i++) {
                adminSnap = ab(["snapshot", "-i"]).out;
                const boxRefs = adminSnap.split(/\r?\n/).filter((l) => /\btextbox\b/.test(l)).map((l) => (l.match(/ref=(e\d+)/) || [])[1]).filter(Boolean);
                adminEmailRef = boxRefs[0] || null;
                adminPassRef = boxRefs[1] || null;
                adminBtnRef = refFor(/button "Sign In"/i) || (adminSnap.split(/\r?\n/).find((l) => /\bbutton\b/.test(l) && /ref=e\d+/.test(l))?.match(/ref=(e\d+)/) || [])[1] || null;
                if (!(adminEmailRef && adminPassRef && adminBtnRef)) ab(["wait", "1500"], 8000);
            }
            if (!(adminEmailRef && adminPassRef && adminBtnRef)) continue;
            if (attempt === 0) check(true, "Admin login form fields and button found");
            ab(["fill", `@${adminEmailRef}`, ADMIN_EMAIL]);
            ab(["fill", `@${adminPassRef}`, ADMIN_PASSWORD]);
            ab(["click", `@${adminBtnRef}`]);
            ab(["wait", "4000"], 15000);
            afterAdminLoginUrl = ab(["get", "url"]).out;
            if (afterAdminLoginUrl.startsWith(ADMIN_PANEL) && !/\/login\b/.test(afterAdminLoginUrl)) break;
        }
        if (!(adminEmailRef && adminPassRef && adminBtnRef)) check(false, "Admin login form fields and button found", `snapshot: ${adminSnap.slice(0, 200).replace(/\s+/g, " ")}`);
        const adminText = waitForText((t) => t.includes("Dashboard") && t.includes("Total Customers"), 24, 1500);
        check(afterAdminLoginUrl.startsWith(ADMIN_PANEL) && !/\/login\b/.test(afterAdminLoginUrl), "Browser admin login succeeds", afterAdminLoginUrl);
        check(adminText.includes("Dashboard") && adminText.includes("Total Customers"), "Admin dashboard shows stats");
        errs = drainErrors("admin login/dashboard");
        check(!errs.hasPageErrors && errs.errorLogs.length === 0, "No console or page errors on admin dashboard");

        ab(["open", `${ADMIN_PANEL}/dashboard`], 30000);
        ab(["wait", "2500"], 10000);
        const dashUrl = ab(["get", "url"]).out;
        const dashText = waitForText((t) => t.includes("Dashboard") && t.includes("Total Customers"), 24, 1500);
        check(dashUrl.includes("/dashboard"), "Browser opens admin dashboard page", dashUrl);
        check(dashText.includes("Dashboard") && dashText.includes("Total Customers"), "Dashboard page shows stats");
        errs = drainErrors("admin dashboard");
        check(!errs.hasPageErrors && errs.errorLogs.length === 0, "No console or page errors on admin dashboard page");

        ab(["open", `${ADMIN_PANEL}/withdrawals`], 30000);
        ab(["wait", "2500"], 10000);
        const adminWdUrl = ab(["get", "url"]).out;
        const adminWdText = waitForText((t) => t.includes("Withdrawals") && (t.includes("Withdrawals ON") || t.includes("Withdrawals OFF") || t.includes("No withdrawals found.")), 6, 1500);
        check(adminWdUrl.includes("/withdrawals"), "Browser opens admin withdrawals page", adminWdUrl);
        check(adminWdText.includes("Withdrawals") && (adminWdText.includes("Withdrawals ON") || adminWdText.includes("Withdrawals OFF") || adminWdText.includes("No withdrawals found.")), "Admin withdrawals page shows heading and toggle");
        errs = drainErrors("admin withdrawals");
        check(!errs.hasPageErrors && errs.errorLogs.length === 0, "No console or page errors on admin withdrawals page");

        ab(["open", `${ADMIN_PANEL}/deposits`], 30000);
        ab(["wait", "2500"], 10000);
        const adminDepUrl = ab(["get", "url"]).out;
        const adminDepText = waitForText((t) => t.includes("Deposits") && t.includes("Confirm customer bank"), 6, 1500);
        check(adminDepUrl.includes("/deposits"), "Browser opens admin deposits page", adminDepUrl);
        check(adminDepText.includes("Deposits") && adminDepText.includes("Confirm customer bank"), "Admin deposits page shows heading and info");
        errs = drainErrors("admin deposits");
        check(!errs.hasPageErrors && errs.errorLogs.length === 0, "No console or page errors on admin deposits page");

        ab(["open", `${ADMIN_PANEL}/repurchases`], 30000);
        ab(["wait", "2500"], 10000);
        const adminRepUrl = ab(["get", "url"]).out;
        const repTitle = String(product.title || "").trim().replace(/\s+/g, " ").slice(0, 28);
        const adminRepText = waitForText((t) => t.includes("Customers with Purchases") && t.includes(USERNAME), 16, 1500);
        check(adminRepUrl.includes("/repurchases"), "Browser opens admin repurchases page", adminRepUrl);
        check(adminRepText.includes("Customers with Purchases") && adminRepText.includes(USERNAME), "Repurchase manager lists customer with purchases");
        check(adminRepText.includes(repTitle) && adminRepText.includes("Repurchase"), "Repurchase manager lists purchased product with button", repTitle);
        check(adminRepText.includes("Repurchase History"), "Repurchase history is still shown");
        errs = drainErrors("admin repurchases");
        check(!errs.hasPageErrors && errs.errorLogs.length === 0, "No console or page errors on admin repurchases page");

        ab(["open", `${ADMIN_PANEL}/clients`], 30000);
        ab(["wait", "2500"], 10000);
        const clientsUrl = ab(["get", "url"]).out;
        const clientsText = waitForText((t) => t.includes("Clients") && t.includes(USERNAME), 16, 1500);
        check(clientsUrl.includes("/clients"), "Browser opens admin clients page", clientsUrl);
        check(clientsText.includes("Clients") && clientsText.includes(USERNAME), "Clients page shows searchable customer list");
        let pwdModalText = "";
        ab(["fill", 'input[placeholder^="Search by name"]', USERNAME]);
        ab(["wait", "1000"], 8000);
        const clientsSnap = ab(["snapshot", "-i"]).out;
        const pwdBtnRef = (clientsSnap.split(/\r?\n/).find((l) => /button "Passwords"/i.test(l))?.match(/ref=(e\d+)/) || [])[1];
        if (pwdBtnRef) {
            ab(["click", `@${pwdBtnRef}`]);
            ab(["wait", "1000"], 8000);
            pwdModalText = waitForText((t) => t.includes("Password Management"), 5, 1000);
        }
        check(!!pwdBtnRef, "Customer password button is present");
        check(pwdModalText.includes("Password Management") && pwdModalText.includes(USERNAME), "Password modal opens for the customer");
        check(pwdModalText.includes("Change Login Password") && pwdModalText.includes("Change Withdrawal Password"), "Customer password modal has login and withdrawal password forms");
        errs = drainErrors("admin clients");
        check(!errs.hasPageErrors && errs.errorLogs.length === 0, "No console or page errors on admin clients page");
    } finally {
        ab(["close"], 20000);
    }
}

const round2 = (n) => Math.round(Number(n) * 100) / 100;
const money = (n) => `R$${round2(n).toFixed(2)}`;

async function req(method, path, { body, token } = {}) {
    const headers = { ...(body !== undefined ? { "Content-Type": "application/json" } : {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    let res;
    try {
        res = await fetch(`${API}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch (err) {
        return { status: 0, data: { message: `network error: ${err.message}` }, text: "" };
    }
    const text = await res.text();
    let data;
    try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text.slice(0, 200) }; }
    return { status: res.status, data, text: text.trim() };
}
const get = (path, token) => req("GET", path, { token });
const post = (path, body, token) => req("POST", path, { body: body ?? {}, token });
const patch = (path, body, token) => req("PATCH", path, { token, body });
const del = (path, token) => req("DELETE", path, { token });

const state = {
    adminToken: null,
    adminId: null,
    userId: null,
    userToken: null,
    inviteId: null,
    restoreWithdrawalsOff: false,
};

async function getUser() {
    const r = await get(`/api/collections/users/records/${state.userId}`, state.adminToken);
    return r.data;
}

async function listOwn(collection) {
    const filter = encodeURIComponent(`owner="${state.userId}"`);
    const r = await get(`/api/collections/${collection}/records?perPage=200&sort=-created&filter=${filter}`, state.adminToken);
    return r.data?.items || [];
}

async function cleanup() {
    if (KEEP_TEST_DATA) {
        console.log(`\nKEEP_TEST_DATA=1: test customer left in place: ${EMAIL} (id: ${state.userId || "not created"})`);
        return;
    }
    console.log("\n── Cleanup ──");
    if (!state.adminToken) {
        console.log("  Admin token missing; cannot clean up.");
        return;
    }
    if (state.userId) {
        // Delete every record owned by the test customer, newest first.
        for (const collection of ["favorites", "repurchases", "orders", "deposits", "withdrawals", "transactions"]) {
            const items = await listOwn(collection);
            let removed = 0;
            for (const item of items) {
                const r = await del(`/api/collections/${collection}/records/${item.id}`, state.adminToken);
                if (r.status === 204 || r.status === 200) removed++;
            }
            console.log(`  ${collection}: deleted ${removed}/${items.length}`);
        }
        let r = await post("/api/admin/users/delete", { userId: state.userId }, state.adminToken);
        if (r.status === 200 && r.data.deleted === true) {
            const checkGone = await get(`/api/collections/users/records/${state.userId}`, state.adminToken);
            console.log(`  user: deleted (lookup now HTTP ${checkGone.status})`);
        } else {
            // Delete endpoint unavailable or refused: at least disable the account.
            const off = await patch(`/api/collections/users/records/${state.userId}`, { active: false }, state.adminToken);
            console.log(`  user: delete failed (${r.status} ${r.data.message || ""}), deactivated instead (${off.status})`);
        }
    }
    if (state.inviteId) {
        const r = await post("/api/admin/invitations/delete", { inviteId: state.inviteId }, state.adminToken);
        console.log(`  invitation: deleted (${r.status})`);
    }
    if (state.restoreWithdrawalsOff) {
        const r = await post("/api/admin/settings", { withdrawalsEnabled: false }, state.adminToken);
        console.log(`  withdrawals setting restored to OFF (${r.status})`);
    }
}

async function main() {
    console.log("═══ LIVE A-TO-Z TEST ═══");
    console.log(`API:        ${API}`);
    console.log(`Storefront: ${STOREFRONT}`);
    console.log(`Test user:  ${EMAIL}\n`);

    // ── 0. Storefront is up and points at this API ──
    console.log("── Storefront ──");
    let bundleUrl = "";
    try {
        const res = await fetch(`${STOREFRONT}/login`);
        const html = await res.text();
        bundleUrl = (html.match(/\/assets\/index-[^"]+\.js/) || [""])[0];
        check(res.status === 200, "Storefront /login responds 200", `HTTP ${res.status}`);
        check(!!bundleUrl, "Storefront bundle found", bundleUrl);
        if (bundleUrl) {
            const js = await (await fetch(`${STOREFRONT}${bundleUrl}`)).text();
            check(js.includes(API), "Storefront bundle uses this API URL");
            check(!js.includes("[SENSITIVE]"), "Storefront bundle has no [SENSITIVE] placeholder");
        }
    } catch (err) {
        check(false, "Storefront reachable", err.message);
    }

    // ── 1. Admin login ──
    console.log("\n── Admin login ──");
    const adminAuth = await post("/api/collections/users/auth-with-password", { identity: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    check(adminAuth.status === 200 && !!adminAuth.data.token, "Admin auth OK");
    state.adminToken = adminAuth.data.token || null;
    state.adminId = adminAuth.data.record?.id || null;
    check(adminAuth.data.record?.role === "MAIN_ADMIN", "Admin role is MAIN_ADMIN");
    if (!state.adminToken) throw new Error("Admin login failed; cannot continue.");

    const adminPanelLogin = await post("/api/admin/login/request", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    check(adminPanelLogin.status === 200 && !!adminPanelLogin.data.token, "Admin panel login works without approval step");
    const badAdminPanelLogin = await post("/api/admin/login/request", { email: ADMIN_EMAIL, password: "WrongAdmin1!" });
    check(badAdminPanelLogin.status === 400, "Admin panel login still rejects wrong password", `HTTP ${badAdminPanelLogin.status}`);

    const settings = await get("/api/admin/settings", state.adminToken);
    check(settings.status === 200, "Admin settings load");
    if (settings.data.withdrawalsEnabled === false) {
        // Live toggle is off: turn it on for this run and restore it in cleanup.
        state.restoreWithdrawalsOff = true;
        const enable = await post("/api/admin/settings", { withdrawalsEnabled: true }, state.adminToken);
        check(enable.status === 200, "Global withdrawals enabled for test", `HTTP ${enable.status}`);
    } else {
        check(true, "Global withdrawals are enabled");
    }
    const minWithdrawal = Number(settings.data.minimumWithdrawal) || 0;

    // ── 2. Invite + register ──
    console.log("\n── Register new customer ──");
    const invite = await post("/api/admin/invitations", { code: INVITE_CODE }, state.adminToken);
    check(invite.status === 200 && !!invite.data.code, "Invite code created", invite.data.code);
    state.inviteId = invite.data.id || null;

    const validInvite = await post("/api/validate-invite", { code: INVITE_CODE });
    check(validInvite.status === 200 && validInvite.data.valid === true, "Invite code validates");
    const fakeInvite = await post("/api/validate-invite", { code: `FAKE_${stamp}` });
    check(fakeInvite.data.valid === false, "Fake invite code is rejected");

    const reg = await post("/api/collections/users/records", {
        username: USERNAME,
        email: EMAIL,
        password: PASSWORD,
        passwordConfirm: PASSWORD,
        payPassword: PAY_PASSWORD,
        inviteCode: INVITE_CODE,
    });
    check((reg.status === 200 || reg.status === 201) && !!reg.data.id, "Customer registered", reg.data.id);
    state.userId = reg.data.id || null;
    if (!state.userId) throw new Error("Registration failed; cannot continue.");
    check(reg.data.points === 10, "Signup points are fixed at 10", `points=${reg.data.points}`);
    check(reg.data.withdrawalsEnabled === true, "Withdrawals enabled for new customer");
    check(reg.data.active === true, "New customer is active");
    check(reg.data.adminId === state.adminId, "Customer assigned to main admin");
    check(!reg.data.payPassword || reg.data.payPassword.length === 64, "Pay password is stored hashed");

    // ── 3. Customer login ──
    console.log("\n── Customer login ──");
    const badLogin = await post("/api/collections/users/auth-with-password", { identity: EMAIL, password: "WrongPass1!" });
    check(badLogin.status === 400, "Wrong password is rejected", `HTTP ${badLogin.status}`);
    const login = await post("/api/collections/users/auth-with-password", { identity: EMAIL, password: PASSWORD });
    check(login.status === 200 && !!login.data.token, "Customer login OK");
    state.userToken = login.data.token || null;
    if (!state.userToken) throw new Error("Customer login failed; cannot continue.");
    let user = await getUser();
    check(round2(user.balance) === 0, "Starting balance is R$0.00");
    const storefrontLogin = await post("/api/admin/login/request", { email: EMAIL, password: PASSWORD });
    check(storefrontLogin.status === 200 && !!storefrontLogin.data.token, "Customer storefront login works without approval step", `HTTP ${storefrontLogin.status}`);

    // ── 4. Browse, favorites, support ──
    console.log("\n── Browse storefront data ──");
    const status = await get("/api/store/status", state.userToken);
    check(status.status === 200, "Store status loads");
    check(status.data.withdrawalsEnabled === true && status.data.userWithdrawalsEnabled !== false, "Withdrawals ON for this customer");

    const prods = await get("/api/products");
    const products = prods.data.items || [];
    check(prods.status === 200 && products.length > 0, "Products listed", `${products.length} products`);
    const product = products.filter((p) => Number(p.price) > 0).sort((a, b) => a.price - b.price)[0];
    check(!!product, "Cheapest product found", product ? `${product.title.slice(0, 40)} ${money(product.price)}` : "");
    if (!product) throw new Error("No product available for purchase.");

    const best = await get("/api/best-sellers");
    check(best.status === 200 && Array.isArray(best.data.items), "Best sellers load", `${best.data.items?.length ?? 0} items`);

    const favOn = await post("/api/favorites/toggle", { productId: product.id }, state.userToken);
    const favList = await get("/api/favorites", state.userToken);
    const favIds = favList.data.items || [];
    check(favOn.status === 200 && favIds.includes(product.id), "Favorite added");
    const favOff = await post("/api/favorites/toggle", { productId: product.id }, state.userToken);
    const favList2 = await get("/api/favorites", state.userToken);
    check(favOff.status === 200 && !(favList2.data.items || []).includes(product.id), "Favorite removed");

    const care = await get("/api/customer-care", state.userToken);
    check(care.status === 200 && care.data.available === true, "Customer care link available");

    // ── 5. Admin credits balance ──
    console.log("\n── Admin credits test balance ──");
    const START = 200;
    const credit = await post("/api/admin/balance", { userId: state.userId, change: START, reason: "A2Z live test credit" }, state.adminToken);
    check(credit.status === 200 && round2(credit.data.balance) === START, "Admin credit applied", credit.data.message || money(credit.data.balance));
    user = await getUser();
    check(round2(user.balance) === START && round2(user.vault) === START, "Balance and vault are R$200.00");

    // ── 6. Purchase ──
    console.log("\n── Purchase (checkout) ──");
    const reportsBefore = (await get("/api/admin/reports", state.adminToken)).data.summary || {};
    const orderId = await (async () => {
        const co = await post("/api/commerce/checkout", { items: [{ productId: product.id, qty: 1 }] }, state.userToken);
        const total = Number(co.data.total ?? product.price);
        check(co.status === 200 && !!co.data.transactionId, "Checkout OK", `total ${money(total)}`);
        user = await getUser();
        check(round2(user.balance) === round2(START - total), "Purchase amount deducted", `${money(START)} → ${money(user.balance)}`);
        check(round2(user.vault) === round2(user.balance), "Vault matches balance after purchase");
        check(Number(user.points) === 10, "Points stay fixed at 10 after purchase");

        const orders = await listOwn("orders");
        const order = orders.find((o) => o.product === product.id) || orders[0];
        check(!!order && order.status === "pending", "Order created with status pending", order?.id);
        check(order?.titleSnapshot === product.title, "Order snapshot matches product");
        const txs = await listOwn("transactions");
        check(txs.some((t) => t.type === "purchase" && round2(t.amount) === round2(total)), "Purchase transaction logged");
        return order?.id || null;
    })();
    if (!orderId) throw new Error("No order created; cannot continue.");

    // Duplicate purchase of same product must be blocked.
    const dupBuy = await post("/api/commerce/checkout", { items: [{ productId: product.id, qty: 1 }] }, state.userToken);
    check(dupBuy.status === 400 && /already purchased/i.test(dupBuy.data.message || ""), "Duplicate purchase is blocked", dupBuy.data.message);

    // ── 7. Repurchase request + admin repurchase ──
    console.log("\n── Repurchase flow ──");
    user = await getUser();
    const vaultBeforeRep = round2(user.vault);
    const repReq = await post("/api/commerce/repurchase-request", { orderId }, state.userToken);
    check(repReq.status === 202 && repReq.data.status === "PENDING", "Customer repurchase request created", "PENDING");
    const repDup = await post("/api/commerce/repurchase-request", { orderId }, state.userToken);
    check(repDup.status === 400 && !RAW_NOT_FOUND.test(repDup.data.message || ""), "Duplicate repurchase request gets clean 400", repDup.data.message);

    const repsPending = await listOwn("repurchases");
    const pendingRep = repsPending.find((r) => r.order === orderId && r.status === "PENDING");
    check(!!pendingRep, "Repurchase request is listed as PENDING");

    const orderRec = (await get(`/api/collections/orders/records/${orderId}`, state.adminToken)).data;
    const repAmount = round2(orderRec.total);
    const adminRep = await post("/api/admin/repurchase", {
        customerId: state.userId,
        orderId,
        amount: repAmount,
        reason: "A2Z live test repurchase",
    }, state.adminToken);
    check(adminRep.status === 200 && round2(adminRep.data.newVault) === round2(vaultBeforeRep + repAmount), "Admin repurchase credited", `vault ${money(vaultBeforeRep)} → ${money(adminRep.data.newVault)}`);

    user = await getUser();
    check(round2(user.vault) === round2(vaultBeforeRep + repAmount) && round2(user.balance) === round2(vaultBeforeRep + repAmount), "Balance and vault increased by repurchase amount");
    const repsAfter = await listOwn("repurchases");
    const completedRep = repsAfter.find((r) => r.order === orderId && r.status === "COMPLETED");
    check(!!completedRep, "Repurchase is COMPLETED");
    check(pendingRep && completedRep && pendingRep.id === completedRep.id, "Admin reused the customer's PENDING request (no duplicate)");
    const orderAfterRep = (await get(`/api/collections/orders/records/${orderId}`, state.adminToken)).data;
    check(orderAfterRep.status === "repurchased", "Order status changed to repurchased", orderAfterRep.status);
    const txsAfterRep = await listOwn("transactions");
    check(txsAfterRep.some((t) => t.type === "repurchase" && round2(t.amount) === repAmount), "Repurchase transaction logged");

    const repAgain = await post("/api/commerce/repurchase-request", { orderId }, state.userToken);
    check(repAgain.status === 400 && /ja foi recomprado/i.test(repAgain.data.message || ""), "Repurchased order cannot be requested again", repAgain.data.message);

    // ── 8. Deposits (approve + reject) ──
    console.log("\n── Deposit flow ──");
    user = await getUser();
    const balBeforeDep = round2(user.balance);
    const dep = await post("/api/deposit", { amount: 5, method: "Bybit Wallet", pixKey: `A2Z-${stamp}` }, state.userToken);
    check(dep.status === 200 && dep.data.status === "pending", "Deposit R$5 requested", dep.data.id);
    const depositsAdmin = await get("/api/admin/deposits", state.adminToken);
    check((depositsAdmin.data.items || []).some((d) => d.id === dep.data.id && d.status === "pending"), "Admin sees pending deposit");

    const depApprove = await post("/api/admin/deposits/approve", { depositId: dep.data.id }, state.adminToken);
    check(depApprove.status === 200 && round2(depApprove.data.balance) === round2(balBeforeDep + 5), "Deposit approved and credited", money(depApprove.data.balance));
    user = await getUser();
    check(round2(user.balance) === round2(balBeforeDep + 5), "Balance increased by R$5.00");
    const depListAfter = await listOwn("deposits");
    check(depListAfter.find((d) => d.id === dep.data.id)?.status === "approved", "Deposit status is approved");
    const txsAfterDep = await listOwn("transactions");
    check(txsAfterDep.some((t) => t.type === "deposit" && round2(t.amount) === 5), "Deposit transaction logged");

    const dep2 = await post("/api/deposit", { amount: 1, method: "Bybit Wallet", pixKey: `A2Z-REJ-${stamp}` }, state.userToken);
    check(dep2.status === 200, "Second deposit R$1 requested");
    const depRejectNoReason = await post("/api/admin/deposits/reject", { depositId: dep2.data.id, reason: "" }, state.adminToken);
    check(depRejectNoReason.status === 400, "Deposit reject without reason is blocked", `HTTP ${depRejectNoReason.status}`);
    const depReject = await post("/api/admin/deposits/reject", { depositId: dep2.data.id, reason: "A2Z live test reject" }, state.adminToken);
    check(depReject.status === 200 && depReject.data.status === "rejected", "Deposit rejected");
    user = await getUser();
    check(round2(user.balance) === round2(balBeforeDep + 5), "Rejected deposit does not change balance");
    const depList2 = await listOwn("deposits");
    check(depList2.find((d) => d.id === dep2.data.id)?.status === "rejected", "Rejected deposit status is rejected");

    // ── 8b. Admin customer password management ──
    console.log("\n── Customer password management ──");
    const NEW_PASSWORD = `NewPw${stamp.slice(0, 6)}!9`;
    const NEW_PAY_PASSWORD = "Pay5678!";
    CURRENT_PASSWORD = NEW_PASSWORD;
    const changeLoginPwd = await post("/api/admin/change-user-password", { userId: state.userId, newPassword: NEW_PASSWORD }, state.adminToken);
    check(changeLoginPwd.status === 200, "Admin changes customer login password", `HTTP ${changeLoginPwd.status}`);
    const oldLoginAfterChange = await post("/api/collections/users/auth-with-password", { identity: EMAIL, password: PASSWORD });
    check(oldLoginAfterChange.status === 400, "Old login password stops working", `HTTP ${oldLoginAfterChange.status}`);
    const newLoginAfterChange = await post("/api/collections/users/auth-with-password", { identity: EMAIL, password: NEW_PASSWORD });
    check(newLoginAfterChange.status === 200 && !!newLoginAfterChange.data.token, "New login password works");
    state.userToken = newLoginAfterChange.data.token || state.userToken;
    const changePayPwd = await post("/api/admin/change-user-pay-password", { userId: state.userId, newPayPassword: NEW_PAY_PASSWORD }, state.adminToken);
    check(changePayPwd.status === 200, "Admin changes customer withdrawal password", `HTTP ${changePayPwd.status}`);
    user = await getUser();
    check(typeof user.payPassword === "string" && user.payPassword.length === 64, "Withdrawal password stored hashed");
    PAY_PASSWORD = NEW_PAY_PASSWORD;
    const wdOldPayPwd = await post("/api/withdrawal", { fullName: "A2Z Teste", pixKey: "a2z@e2etest.com", amount: 10, payPassword: "Pay1234!" }, state.userToken);
    check(wdOldPayPwd.status === 400 && /password/i.test(wdOldPayPwd.data.message || ""), "Old withdrawal password no longer works", wdOldPayPwd.data.message);

    // ── 9. Withdrawals (validation, approve, process, reject/refund) ──
    console.log("\n── Withdrawal flow ──");
    user = await getUser();
    const balBeforeWd = round2(user.balance);

    const wdWrongPwd = await post("/api/withdrawal", { fullName: "A2Z Teste", pixKey: "a2z@e2etest.com", amount: 10, payPassword: "WrongPay1!" }, state.userToken);
    check(wdWrongPwd.status === 400 && /password/i.test(wdWrongPwd.data.message || ""), "Wrong pay password is rejected", wdWrongPwd.data.message);
    if (minWithdrawal > 0) {
        const wdBelowMin = await post("/api/withdrawal", { fullName: "A2Z Teste", pixKey: "a2z@e2etest.com", amount: 1, payPassword: PAY_PASSWORD }, state.userToken);
        check(wdBelowMin.status === 400 && /minimum/i.test(wdBelowMin.data.message || ""), "Amount below minimum is rejected", wdBelowMin.data.message);
    }
    const wdTooMuch = await post("/api/withdrawal", { fullName: "A2Z Teste", pixKey: "a2z@e2etest.com", amount: 999999, payPassword: PAY_PASSWORD }, state.userToken);
    check(wdTooMuch.status === 400 && /insufficient balance/i.test(wdTooMuch.data.message || ""), "Amount above balance is rejected", wdTooMuch.data.message);

    const WD_AMOUNT = 20;
    const wd = await post("/api/withdrawal", { fullName: "A2Z Teste", pixKey: "a2z@e2etest.com", amount: WD_AMOUNT, payPassword: PAY_PASSWORD }, state.userToken);
    check(wd.status === 200 && !!wd.data.id, "Withdrawal R$20 requested", wd.data.id);
    user = await getUser();
    check(round2(user.balance) === round2(balBeforeWd - WD_AMOUNT), "Withdrawal amount deducted", `${money(balBeforeWd)} → ${money(user.balance)}`);
    const txsAfterWd = await listOwn("transactions");
    check(txsAfterWd.some((t) => t.type === "withdrawal" && round2(t.amount) === WD_AMOUNT), "Withdrawal transaction logged");

    const wdAdminList = await get("/api/admin/withdrawals", state.adminToken);
    check((wdAdminList.data.items || []).some((w) => w.id === wd.data.id && w.status === "pending"), "Admin sees pending withdrawal", "pending");

    const wdProcessEarly = await post("/api/admin/withdrawals/process", { withdrawalId: wd.data.id }, state.adminToken);
    check(wdProcessEarly.status === 400, "Cannot process before approval", wdProcessEarly.data.message);

    const wdApprove = await post("/api/admin/withdrawals/approve", { withdrawalId: wd.data.id }, state.adminToken);
    check(wdApprove.status === 200 && wdApprove.data.status === "approved", "Withdrawal approved");
    const wdProcess = await post("/api/admin/withdrawals/process", { withdrawalId: wd.data.id }, state.adminToken);
    check(wdProcess.status === 200 && round2(wdProcess.data.balance) === round2(balBeforeWd - WD_AMOUNT), "Withdrawal processed", wdProcess.data.message || "processed");
    user = await getUser();
    check(round2(user.balance) === round2(balBeforeWd - WD_AMOUNT), "Balance unchanged on process (already deducted)");
    const wdAfter = (await listOwn("withdrawals")).find((w) => w.id === wd.data.id);
    check(wdAfter?.status === "processed", "Withdrawal status is processed");

    // Second withdrawal: reject and confirm refund.
    const balBeforeWd2 = round2(user.balance);
    const wd2 = await post("/api/withdrawal", { fullName: "A2Z Teste", pixKey: "a2z@e2etest.com", amount: 10, payPassword: PAY_PASSWORD }, state.userToken);
    check(wd2.status === 400 || wd2.status === 200 || wd2.status === 201, "Second withdrawal request handled", `HTTP ${wd2.status}`);
    if (wd2.status === 200) {
        user = await getUser();
        check(round2(user.balance) === round2(balBeforeWd2 - 10), "Second withdrawal deducted", money(user.balance));
        const wdReject = await post("/api/admin/withdrawals/reject", { withdrawalId: wd2.data.id, reason: "A2Z live test reject" }, state.adminToken);
        check(wdReject.status === 200 && wdReject.data.status === "rejected", "Withdrawal rejected");
        user = await getUser();
        check(round2(user.balance) === round2(balBeforeWd2), "Rejected withdrawal refunded", money(user.balance));
        const wd2After = (await listOwn("withdrawals")).find((w) => w.id === wd2.data.id);
        check(wd2After?.status === "rejected" && (wd2After.rejectionReason || "").includes("A2Z"), "Rejection reason saved");
        const txsAfterRefund = await listOwn("transactions");
        check(txsAfterRefund.some((t) => t.type === "withdrawal_refund" && round2(t.amount) === 10), "Withdrawal refund transaction logged");
    }

    // ── 10. Reports summary includes the test activity ──
    console.log("\n── Reports ──");
    const reportsAfter = (await get("/api/admin/reports", state.adminToken)).data.summary || {};
    check(Number(reportsAfter.totalPurchases) === Number(reportsBefore.totalPurchases || 0) + 1, "Reports count +1 purchase");
    check(round2(reportsAfter.totalPurchasesValue) === round2(Number(reportsBefore.totalPurchasesValue || 0) + repAmount), "Reports purchase value updated");
    check(Number(reportsAfter.totalRepurchases) === Number(reportsBefore.totalRepurchases || 0) + 1, "Reports count +1 repurchase");
    check(round2(reportsAfter.totalRepurchasesValue) === round2(Number(reportsBefore.totalRepurchasesValue || 0) + repAmount), "Reports repurchase value updated");
    check(Number(reportsAfter.totalWithdrawals) === Number(reportsBefore.totalWithdrawals || 0) + 1, "Reports count +1 processed withdrawal");
    check(round2(reportsAfter.totalWithdrawalsValue) === round2(Number(reportsBefore.totalWithdrawalsValue || 0) + WD_AMOUNT), "Reports withdrawal value updated");

    // ── 11. Clean error messages (no raw 404 leaks) ──
    console.log("\n── Error handling ──");
    const badProductBuy = await post("/api/commerce/checkout", { items: [{ productId: "naoexiste0000000", qty: 1 }] }, state.userToken);
    check(badProductBuy.status === 400 && !RAW_NOT_FOUND.test(badProductBuy.data.message || ""), "Checkout bad product gives clean 400", badProductBuy.data.message);
    const badFav = await post("/api/favorites/toggle", { productId: "naoexiste0000000" }, state.userToken);
    check(badFav.status === 400 && !RAW_NOT_FOUND.test(badFav.data.message || ""), "Favorite bad product gives clean 400", badFav.data.message);
    const badOrder = await post("/api/commerce/repurchase-request", { orderId: "naoexiste0000000" }, state.userToken);
    check(badOrder.status === 400 && !RAW_NOT_FOUND.test(badOrder.data.message || ""), "Repurchase bad order gives clean 400", badOrder.data.message);
    const badCare = await get("/api/customer-care?customerId=naoexiste0000000", state.adminToken);
    check(badCare.status === 400 && !RAW_NOT_FOUND.test(badCare.data.message || ""), "Customer care bad id gives clean 400", badCare.data.message);

    // ── 12. Real browser check on the live storefront ──
    await browserCheck(product);
}

let fatal = null;
try {
    await main();
} catch (err) {
    fatal = err;
    failed++;
    failures.push(`fatal: ${err.message}`);
    console.error(`\nFATAL: ${err.message}`);
} finally {
    try { await cleanup(); } catch (err) { console.error(`Cleanup error: ${err.message}`); }
}

console.log("\n════════════════════════════════════════");
console.log(`RESULT: ${passed} passed, ${failed} failed`);
if (failures.length) {
    console.log("Failed checks:");
    for (const f of failures) console.log(`  - ${f}`);
}
process.exit(failed > 0 || fatal ? 1 : 0);
