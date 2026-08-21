/// <reference path="../pb_data/types.d.ts" />

// ═══════════════════════════════════════════
// ROUTES
// ═══════════════════════════════════════════

// ─── Admin: Adjust customer balance ───
routerAdd("POST", "/api/admin/balance", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var userId = String(body.userId || "");
    var change = Number(body.change);
    var reason = String(body.reason || "").trim();
    var target = $app.findRecordById("users", userId);
    if (e.auth.getString("role") !== "MAIN_ADMIN" && target.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    if (target.getBool("isAdmin")) throw new BadRequestError("Cannot modify admin balances");
    var prev = target.getFloat("balance");
    var next = prev + change;
    if (!Number.isFinite(change) || change === 0 || next < 0) throw new BadRequestError("Invalid amount");
    var txId = $security.randomString(32);
    target.set("balance", next); $app.saveNoValidate(target);
    try {
        var tx = new Record($app.findCollectionByNameOrId("transactions"));
        tx.set("owner", userId); tx.set("admin", e.auth.id);
        tx.set("type", change > 0 ? "balance_increase" : "balance_decrease");
        tx.set("amount", Math.abs(change)); tx.set("previousValue", prev); tx.set("newValue", next);
        tx.set("reason", reason || "Balance adjusted by admin");
        tx.set("status", "complete"); tx.set("transactionId", txId);
        $app.saveNoValidate(tx);
    } catch(ex) { console.error("Balance tx failed:", String(ex)); }
    return e.json(200, { id: target.id, balance: next, previousBalance: prev, change: change, transactionId: txId });
});

// ─── Admin: Adjust customer points ───
routerAdd("POST", "/api/admin/points", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var userId = String(body.userId || "");
    var change = Number(body.change);
    var reason = String(body.reason || "").trim();
    var target = $app.findRecordById("users", userId);
    if (e.auth.getString("role") !== "MAIN_ADMIN" && target.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    if (target.getBool("isAdmin")) throw new BadRequestError("Cannot modify admin points");
    var prev = target.getFloat("points");
    var next = prev + change;
    if (!Number.isFinite(change) || change === 0 || next < 0) throw new BadRequestError("Invalid points change");
    var txId = $security.randomString(32);
    target.set("points", next); $app.saveNoValidate(target);
    try {
        var tx = new Record($app.findCollectionByNameOrId("transactions"));
        tx.set("owner", userId); tx.set("admin", e.auth.id);
        tx.set("type", change > 0 ? "points_increase" : "points_decrease");
        tx.set("amount", Math.abs(change)); tx.set("previousValue", prev); tx.set("newValue", next);
        tx.set("reason", reason || "Points adjusted by admin");
        tx.set("status", "complete"); tx.set("transactionId", txId);
        $app.saveNoValidate(tx);
    } catch(ex) { console.error("Points tx failed:", String(ex)); }
    return e.json(200, { id: target.id, points: next, previousPoints: prev, change: change, transactionId: txId });
});

// ─── Admin: Manage admin accounts ───
routerAdd("POST", "/api/admin/manage", function(e) {
    if (e.auth?.getString("role") !== "MAIN_ADMIN") throw new ForbiddenError("Main Admin access required");
    var body = e.requestInfo().body;
    var action = String(body.action || "");
    if (action === "create") {
        var email = String(body.email || "").trim().toLowerCase();
        var password = String(body.password || "");
        var username = String(body.username || "").trim();
        var telegram = String(body.telegram || "").trim();
        var customerCareLink = String(body.customerCareLink || "").trim();
        if (!email || !username || password.length < 8) throw new BadRequestError("Name, email, and 8-char password required");
        var result;
        $app.runInTransaction(function(txApp) {
            var admin = new Record(txApp.findCollectionByNameOrId("users"));
            admin.set("email", email); admin.set("password", password); admin.set("passwordConfirm", password);
            admin.set("verified", true); admin.set("username", username);
            admin.set("isAdmin", true); admin.set("role", "ADMIN"); admin.set("active", true);
            admin.set("balance", 0); admin.set("points", 0); admin.set("vault", 0);
            admin.set("telegram", telegram); admin.set("customerCareLink", customerCareLink);
            txApp.save(admin);
            var inv = new Record(txApp.findCollectionByNameOrId("invitations"));
            var code = "ADMIN" + $security.randomStringWithAlphabet(8, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
            inv.set("code", code); inv.set("used", false); inv.set("adminId", admin.id);
            txApp.save(inv);
            result = { id: admin.id, code: code };
        });
        return e.json(200, result);
    }
    if (action === "setActive") {
        var admin = $app.findRecordById("users", String(body.adminId || ""));
        if (admin.getString("role") !== "ADMIN") throw new BadRequestError("Only subordinate admins");
        admin.set("active", Boolean(body.active)); $app.save(admin);
        return e.json(200, { id: admin.id, active: admin.getBool("active") });
    }
    if (action === "resetPassword") {
        var admin = $app.findRecordById("users", String(body.adminId || ""));
        if (admin.getString("role") !== "ADMIN") throw new BadRequestError("Only subordinate admins");
        var pw = String(body.password || "");
        if (pw.length < 8) throw new BadRequestError("Password must be 8+ chars");
        admin.set("password", pw); admin.set("passwordConfirm", pw); $app.save(admin);
        return e.json(200, { id: admin.id, message: "Password reset" });
    }
    if (action === "updateTelegram") {
        var admin = $app.findRecordById("users", String(body.adminId || ""));
        if (admin.getString("role") !== "ADMIN") throw new BadRequestError("Only subordinate admins");
        admin.set("telegram", String(body.telegram || "").trim());
        admin.set("customerCareLink", String(body.customerCareLink || "").trim());
        $app.save(admin);
        return e.json(200, { id: admin.id });
    }
    throw new BadRequestError("Unsupported action");
});

// ─── Admin: Login request (2FA step 1) ───
routerAdd("POST", "/api/admin/login/request", function(e) {
    var body = e.requestInfo().body;
    var email = String(body.email || "").trim().toLowerCase();
    var password = String(body.password || "");
    var account;
    try { account = $app.findAuthRecordByEmail("users", email); } catch(ex) { throw new BadRequestError("Invalid credentials"); }
    if (!account || !account.validatePassword(password) || (account.getBool("isAdmin") && !account.getBool("active"))) {
        throw new BadRequestError("Invalid credentials");
    }
    if (!account.getBool("isAdmin") || account.getString("role") === "MAIN_ADMIN") {
        account.set("lastLogin", new Date().toISOString());
        $app.saveNoValidate(account);
        $apis.recordAuthResponse(e, account, "password");
        return;
    }
    var requestId = $security.randomString(32);
    var request = new Record($app.findCollectionByNameOrId("admin_login_requests"));
    request.set("admin", account.id); request.set("requestId", requestId);
    request.set("status", "PENDING"); request.set("attempts", 0);
    request.set("expiresAt", new Date(Date.now() + 5 * 60 * 1000).toISOString());
    request.set("device", String(e.requestInfo().headers["user-agent"] || ""));
    $app.save(request);
    return e.json(202, { status: "PENDING", requestId: requestId });
});

// ─── Admin: Login approve/reject ───
routerAdd("POST", "/api/admin/login/approve", function(e) {
    if (e.auth?.getString("role") !== "MAIN_ADMIN") throw new ForbiddenError("Main Admin required");
    var body = e.requestInfo().body;
    var request = $app.findFirstRecordByData("admin_login_requests", "requestId", String(body.requestId || ""));
    if (!request || request.getString("status") !== "PENDING") throw new BadRequestError("Request unavailable");
    if (body.approve === false) {
        request.set("status", "REJECTED"); $app.save(request);
        return e.json(200, { status: "REJECTED" });
    }
    var code = $security.randomStringWithAlphabet(8, "0123456789");
    request.set("codeHash", $security.sha256(code));
    request.set("status", "APPROVED");
    request.set("expiresAt", new Date(Date.now() + 5 * 60 * 1000).toISOString());
    request.set("attempts", 0); $app.save(request);
    return e.json(200, { status: "APPROVED", requestId: request.getString("requestId"), code: code });
});

// ─── Admin: Login verify (2FA step 2) ───
routerAdd("POST", "/api/admin/login/verify", function(e) {
    var body = e.requestInfo().body;
    var request = $app.findFirstRecordByData("admin_login_requests", "requestId", String(body.requestId || ""));
    if (!request || request.getString("status") !== "APPROVED") throw new BadRequestError("Request unavailable");
    if (Date.parse(request.getString("expiresAt")) <= Date.now() || request.getInt("attempts") >= 5) {
        request.set("status", "EXPIRED"); $app.save(request);
        throw new BadRequestError("Code expired");
    }
    var code = String(body.code || "").trim();
    if (!$security.sha256.equal(request.getString("codeHash"), $security.sha256(code))) {
        request.set("attempts", request.getInt("attempts") + 1); $app.save(request);
        throw new BadRequestError("Invalid code");
    }
    var admin = $app.findRecordById("users", request.getString("admin"));
    request.set("status", "USED"); $app.save(request);
    admin.set("lastLogin", new Date().toISOString()); $app.saveNoValidate(admin);
    $apis.recordAuthResponse(e, admin, "admin_2fa");
});

// ─── Admin: Create repurchase ───
routerAdd("POST", "/api/admin/repurchase", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var ownerId = String(body.customerId || "");
    var orderId = String(body.orderId || "");
    var amount = Number(body.amount);
    var reason = String(body.reason || "").trim();
    if (!ownerId || !orderId || !Number.isFinite(amount) || amount <= 0 || !reason) throw new BadRequestError("All fields required");
    var owner = $app.findRecordById("users", ownerId);
    var order = $app.findRecordById("orders", orderId);
    if (order.getString("owner") !== ownerId) throw new BadRequestError("Order mismatch");
    var rawVault = owner.get("vault");
    var pv = (typeof rawVault === "number" && isFinite(rawVault)) ? rawVault : 0;
    var rawPts = owner.get("points");
    var pvPts = (typeof rawPts === "number" && isFinite(rawPts)) ? rawPts : 0;
    var nv = pv + amount;
    var txId = $security.randomString(32);
    var repCol = $app.findCollectionByNameOrId("repurchases");
    var rep = new Record(repCol);
    rep.set("owner", ownerId);
    rep.set("admin", e.auth.id);
    rep.set("order", orderId);
    rep.set("amount", amount);
    rep.set("previousVault", pv);
    rep.set("newVault", nv);
    rep.set("status", "COMPLETED");
    rep.set("reason", reason);
    rep.set("transactionId", txId);
    $app.save(rep);

    owner.set("vault", nv);
    owner.set("points", pvPts + 10);
    $app.save(owner);

    var txCol = $app.findCollectionByNameOrId("transactions");
    var tx = new Record(txCol);
    tx.set("owner", ownerId);
    tx.set("admin", e.auth.id);
    tx.set("type", "repurchase");
    tx.set("amount", amount);
    tx.set("previousValue", pv);
    tx.set("newValue", nv);
    tx.set("reason", reason);
    tx.set("status", "complete");
    tx.set("transactionId", txId);
    $app.save(tx);

    return e.json(200, { transactionId: txId, previousVault: pv, newVault: nv });
});

// ─── Customer: Request repurchase ───
routerAdd("POST", "/api/commerce/repurchase-request", function(e) {
    if (!e.auth) throw new UnauthorizedError("Authentication required");
    var order = $app.findRecordById("orders", String(e.requestInfo().body.orderId || ""));
    if (order.getString("owner") !== e.auth.id) throw new ForbiddenError("Not your order");
    var owner = $app.findRecordById("users", e.auth.id);
    var adminId = owner.getString("adminId");
    if (!adminId) throw new BadRequestError("No administrator assigned");
    var existing = $app.findFirstRecordByFilter("repurchases", "order = {:order} && status = 'PENDING'", { order: order.id });
    if (existing) throw new BadRequestError("Repurchase request already exists");
    var rep = new Record($app.findCollectionByNameOrId("repurchases"));
    rep.set("owner", e.auth.id); rep.set("admin", adminId); rep.set("order", order.id);
    rep.set("amount", order.getFloat("total")); rep.set("previousVault", owner.getFloat("vault"));
    rep.set("newVault", owner.getFloat("vault")); rep.set("status", "PENDING");
    rep.set("reason", "Solicitada pelo cliente"); rep.set("transactionId", $security.randomString(32));
    $app.save(rep);
    return e.json(202, { status: "PENDING" });
});

// ─── Checkout ───
routerAdd("POST", "/api/commerce/checkout", function(e) {
    if (!e.auth) throw new UnauthorizedError("Authentication required");
    var body = e.requestInfo().body;
    var items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0 || items.length > 50) throw new BadRequestError("Invalid checkout items");
    var normalized = items.map(function(item) {
        var pid = String(item.productId || "");
        var qty = Number(item.qty);
        if (!pid || !Number.isInteger(qty) || qty < 1 || qty > 99) throw new BadRequestError("Invalid item");
        var product = $app.findRecordById("products", pid);
        if (!product.getBool("active")) throw new BadRequestError("Product unavailable");
        return { product: product, qty: qty, dbPrice: product.getFloat("price") };
    });
    var seen = {};
    var total = 0;
    for (var i = 0; i < normalized.length; i++) {
        if (seen[normalized[i].product.id]) throw new BadRequestError("Duplicate products");
        seen[normalized[i].product.id] = true;
        total += normalized[i].dbPrice * normalized[i].qty;
    }
    var user = $app.findRecordById("users", e.auth.id);
    if (user.getFloat("balance") < total) throw new BadRequestError("Insufficient balance");
    var txId = $security.randomString(32);
    var createdOrders = [];
    var prevBal = user.getFloat("balance");
    try {
        for (var i = 0; i < normalized.length; i++) {
            var pkey = e.auth.id + "_" + normalized[i].product.id;
            var dup = null;
            try { dup = $app.findFirstRecordByData("orders", "purchaseKey", pkey); } catch(ex) { /* noop */ }
            if (dup) throw new BadRequestError("Product already purchased");
            var order = new Record($app.findCollectionByNameOrId("orders"));
            order.set("owner", e.auth.id); order.set("product", normalized[i].product.id);
            order.set("titleSnapshot", normalized[i].product.getString("title"));
            order.set("imageSnapshot", normalized[i].product.getString("image"));
            order.set("qty", normalized[i].qty); order.set("total", normalized[i].dbPrice * normalized[i].qty);
            order.set("status", "pending"); order.set("purchaseKey", pkey); order.set("transactionId", txId);
            $app.saveNoValidate(order); createdOrders.push(order);
        }
        user.set("balance", prevBal - total); $app.saveNoValidate(user);
        var tx = new Record($app.findCollectionByNameOrId("transactions"));
        tx.set("owner", e.auth.id); tx.set("type", "purchase"); tx.set("amount", total);
        tx.set("previousValue", prevBal); tx.set("newValue", prevBal - total);
        tx.set("status", "complete"); tx.set("transactionId", txId);
        $app.saveNoValidate(tx);
    } catch(err) {
        for (var i = 0; i < createdOrders.length; i++) {
            try { $app.delete(createdOrders[i]); } catch(ex) { /* ignore */ }
        }
        throw new BadRequestError("Checkout failed: " + String(err.message || err));
    }
    return e.json(200, { transactionId: txId, total: total });
});

// ─── Public: Store status (for customers) ───
routerAdd("GET", "/api/store/status", function(e) {
    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    if (!setting) return e.json(200, { withdrawalsEnabled: true, minimumWithdrawal: 0, maximumWithdrawal: 0, supportLink: "" });
    return e.json(200, {
        withdrawalsEnabled: setting.getBool("withdrawalsEnabled"),
        minimumWithdrawal: Number(setting.getFloat("minimumWithdrawal")) || 0,
        maximumWithdrawal: Number(setting.getFloat("maximumWithdrawal")) || 0,
        supportLink: String(setting.getString("supportLink") || ""),
    });
});

// ─── Admin: Process approved withdrawal (deduct balance + create transaction) ───
routerAdd("POST", "/api/admin/withdrawals/process", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var withdrawalId = String(body.withdrawalId || "");
    if (!withdrawalId) throw new BadRequestError("Withdrawal ID required");
    var withdrawal = $app.findRecordById("withdrawals", withdrawalId);
    if (withdrawal.getString("status") !== "approved") throw new BadRequestError("Withdrawal must be approved before processing");
    var ownerId = withdrawal.getString("owner");
    var owner = $app.findRecordById("users", ownerId);
    if (e.auth.getString("role") !== "MAIN_ADMIN" && owner.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    var amount = withdrawal.getFloat("amount");
    var prevBal = owner.getFloat("balance");
    if (prevBal < amount) throw new BadRequestError("Customer has insufficient balance");
    var nextBal = prevBal - amount;
    var txId = $security.randomString(32);
    owner.set("balance", nextBal);
    $app.saveNoValidate(owner);
    withdrawal.set("status", "processed");
    $app.saveNoValidate(withdrawal);
    try {
        var tx = new Record($app.findCollectionByNameOrId("transactions"));
        tx.set("owner", ownerId);
        tx.set("admin", e.auth.id);
        tx.set("type", "withdrawal");
        tx.set("amount", amount);
        tx.set("previousValue", prevBal);
        tx.set("newValue", nextBal);
        tx.set("reason", "Withdrawal processed");
        tx.set("status", "complete");
        tx.set("transactionId", txId);
        $app.saveNoValidate(tx);
    } catch(ex) { console.error("Withdrawal tx failed:", String(ex)); }
    return e.json(200, { id: withdrawal.id, balance: nextBal, previousBalance: prevBal, change: -amount, transactionId: txId });
});

// ─── Customer Care ───
routerAdd("GET", "/api/customer-care", function(e) {
    if (!e.auth) throw new UnauthorizedError("Authentication required");
    var qi = e.requestInfo().query || {};
    var customerId = String(qi.customerId || e.auth.id);
    if (e.auth.id !== customerId && !e.auth.getBool("isAdmin")) throw new ForbiddenError("Access denied");
    var customer = $app.findRecordById("users", customerId);
    var adminId = customer.getString("adminId");
    var link = "";
    var adminName = "";
    if (adminId) {
        try {
            var admin = $app.findRecordById("users", adminId);
            link = admin.getString("customerCareLink") || admin.getString("telegram") || "";
            adminName = admin.getString("username") || "";
        } catch(ex) { /* admin not found */ }
    }
    if (!link) {
        try {
            var setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee");
            link = String(setting.getString("supportLink") || "");
        } catch(ex) { /* noop */ }
    }
    if (!link) return e.json(200, { available: false, message: "Customer Care is currently unavailable." });
    return e.json(200, { available: true, link: link, adminName: adminName || "Support Team" });
});

// ─── Settings: Get ───
routerAdd("GET", "/api/admin/settings", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    if (!setting) return e.json(200, {});
    return e.json(200, {
        storeName: setting.getString("storeName"), currency: setting.getString("currency"),
        walletEnabled: setting.getBool("walletEnabled"), supportLink: setting.getString("supportLink"),
        withdrawalsEnabled: setting.getBool("withdrawalsEnabled"),
        minimumWithdrawal: Number(setting.getFloat("minimumWithdrawal")) || 0,
        maximumWithdrawal: Number(setting.getFloat("maximumWithdrawal")) || 0,
        defaultPoints: Number(setting.getFloat("defaultPoints")) || 10,
        registrationEnabled: setting.getBool("registrationEnabled"),
        maintenanceMode: setting.getBool("maintenanceMode"),
        customerCareMessage: String(setting.getString("customerCareMessage") || ""),
    });
});

// ─── Settings: Update ───
routerAdd("POST", "/api/admin/settings", function(e) {
    if (e.auth?.getString("role") !== "MAIN_ADMIN") throw new ForbiddenError("Main Admin required");
    var body = e.requestInfo().body;
    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    if (!setting) throw new BadRequestError("Settings not found");
    if (body.hasOwnProperty("withdrawalsEnabled")) setting.set("withdrawalsEnabled", Boolean(body.withdrawalsEnabled));
    if (body.hasOwnProperty("minimumWithdrawal")) setting.set("minimumWithdrawal", Number(body.minimumWithdrawal) || 0);
    if (body.hasOwnProperty("maximumWithdrawal")) setting.set("maximumWithdrawal", Number(body.maximumWithdrawal) || 0);
    if (body.hasOwnProperty("defaultPoints")) setting.set("defaultPoints", Number(body.defaultPoints) || 10);
    if (body.hasOwnProperty("registrationEnabled")) setting.set("registrationEnabled", Boolean(body.registrationEnabled));
    if (body.hasOwnProperty("maintenanceMode")) setting.set("maintenanceMode", Boolean(body.maintenanceMode));
    if (body.hasOwnProperty("customerCareMessage")) setting.set("customerCareMessage", String(body.customerCareMessage || ""));
    if (body.hasOwnProperty("supportLink")) setting.set("supportLink", String(body.supportLink || ""));
    if (body.hasOwnProperty("walletEnabled")) setting.set("walletEnabled", Boolean(body.walletEnabled));
    $app.save(setting);
    return e.json(200, { message: "Settings updated" });
});

// ─── Reports ───
routerAdd("GET", "/api/admin/reports", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var isAdmin = e.auth.getString("role") === "MAIN_ADMIN";
    try {
        var orders = $app.findAllRecords("orders");
        var withdrawals = $app.findAllRecords("withdrawals");
        var repurchases = $app.findAllRecords("repurchases");
        var users = $app.findAllRecords("users");
        if (!isAdmin) {
            users = users.filter(function(u) { return u.getString("adminId") === e.auth.id; });
            var ids = new Set(users.map(function(u) { return u.id; }));
            orders = orders.filter(function(o) { return ids.has(o.getString("owner")); });
            withdrawals = withdrawals.filter(function(w) { return ids.has(w.getString("owner")); });
            repurchases = repurchases.filter(function(r) { return ids.has(r.getString("owner")); });
        }
        var customers = users.filter(function(u) { return !u.getBool("isAdmin"); });
        var admins = users.filter(function(u) { return u.getBool("isAdmin") && u.getString("role") !== "MAIN_ADMIN"; });
        var pw = withdrawals.filter(function(w) { return w.getString("status") === "pending"; });
        var aw = withdrawals.filter(function(w) { return w.getString("status") === "approved"; });
        var cr = repurchases.filter(function(r) { return r.getString("status") === "COMPLETED"; });
        var cpa = {};
        admins.forEach(function(a) {
            cpa[a.id] = { name: a.getString("username") || a.getString("email"),
                count: customers.filter(function(c) { return c.getString("adminId") === a.id; }).length };
        });
        return e.json(200, { summary: {
            totalCustomers: customers.length, activeCustomers: customers.filter(function(u) { return u.getBool("active"); }).length,
            totalAdmins: admins.length, totalPurchases: orders.length,
            totalPurchasesValue: orders.reduce(function(s, o) { return s + Number(o.getFloat("total") || 0); }, 0),
            totalWithdrawals: pw.length + aw.length,
            totalWithdrawalsValue: aw.reduce(function(s, w) { return s + Number(w.getFloat("amount") || 0); }, 0),
            pendingWithdrawals: pw.length, totalRepurchases: repurchases.length,
            totalRepurchasesValue: cr.reduce(function(s, r) { return s + Number(r.getFloat("amount") || 0); }, 0),
            totalBalance: customers.reduce(function(s, c) { return s + Number(c.getFloat("balance") || 0); }, 0),
            totalVault: customers.reduce(function(s, c) { return s + Number(c.getFloat("vault") || 0); }, 0),
        }, customersPerAdmin: cpa });
    } catch(ex) { throw new BadRequestError("Report failed: " + String(ex)); }
});

// ─── Export ───
routerAdd("GET", "/api/admin/export", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var qi = e.requestInfo().query || {};
    var type = String(qi.type || "");
    var isAdmin = e.auth.getString("role") === "MAIN_ADMIN";
    var rows = [];
    var filename = type;
    if (type === "customers") {
        var users = $app.findAllRecords("users");
        if (!isAdmin) users = users.filter(function(u) { return u.getString("adminId") === e.auth.id; });
        rows = users.filter(function(u) { return !u.getBool("isAdmin"); }).map(function(u) {
            return { id: u.id, username: u.getString("username"), email: u.getString("email"),
                balance: u.getFloat("balance"), vault: u.getFloat("vault"), points: u.getFloat("points"),
                active: u.getBool("active"), created: u.getString("created") };
        });
    } else if (type === "audit" && isAdmin) {
        rows = $app.findAllRecords("audit_logs").map(function(l) {
            return { id: l.id, admin: l.getString("admin"), action: l.getString("action"),
                target: l.getString("target"), reason: l.getString("reason"),
                result: l.getString("result"), transactionId: l.getString("transactionId"),
                created: l.getString("created") };
        });
    } else { throw new BadRequestError("Invalid export type"); }
    if (rows.length === 0) return e.json(200, { csv: "", filename: filename, count: 0 });
    var cols = Object.keys(rows[0]);
    var lines = [cols.join(",")];
    for (var i = 0; i < rows.length; i++) {
        var vals = [];
        for (var j = 0; j < cols.length; j++) vals.push(JSON.stringify(rows[i][cols[j]] != null ? rows[i][cols[j]] : ""));
        lines.push(vals.join(","));
    }
    return e.json(200, { csv: lines.join("\n"), filename: filename, count: rows.length });
});
