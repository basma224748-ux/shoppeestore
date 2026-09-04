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
    target.set("balance", next); target.set("vault", next); $app.saveNoValidate(target);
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
            inv.set("expiresAt", new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString());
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
    owner.set("balance", nv);
    $app.saveNoValidate(owner);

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
    var txId = $security.randomString(32);
    var result = null;
    try {
        $app.runInTransaction(function(txApp) {
            var user = txApp.findRecordById("users", e.auth.id);
            var prevBal = user.getFloat("balance");
            if (prevBal < total) throw new BadRequestError("Insufficient balance");
            var createdOrders = [];
            try {
                for (var i = 0; i < normalized.length; i++) {
                    var pkey = e.auth.id + "_" + normalized[i].product.id;
                    var dup = null;
                    try { dup = txApp.findFirstRecordByData("orders", "purchaseKey", pkey); } catch(ex) { /* noop */ }
                    if (dup) throw new BadRequestError("Product already purchased");
                    var order = new Record(txApp.findCollectionByNameOrId("orders"));
                    order.set("owner", e.auth.id); order.set("product", normalized[i].product.id);
                    order.set("titleSnapshot", normalized[i].product.getString("title"));
                    order.set("imageSnapshot", normalized[i].product.getString("image"));
                    order.set("qty", normalized[i].qty); order.set("total", normalized[i].dbPrice * normalized[i].qty);
                    order.set("status", "pending"); order.set("purchaseKey", pkey); order.set("transactionId", txId);
                    txApp.saveNoValidate(order); createdOrders.push(order);
                }
                user.set("balance", prevBal - total); user.set("vault", prevBal - total); txApp.saveNoValidate(user);
                var tx = new Record(txApp.findCollectionByNameOrId("transactions"));
                tx.set("owner", e.auth.id); tx.set("type", "purchase"); tx.set("amount", total);
                tx.set("previousValue", prevBal); tx.set("newValue", prevBal - total);
                tx.set("status", "complete"); tx.set("transactionId", txId);
                txApp.saveNoValidate(tx);
            } catch(innerErr) {
                for (var j = 0; j < createdOrders.length; j++) {
                    try { txApp.delete(createdOrders[j]); } catch(ex) { /* ignore */ }
                }
                throw innerErr;
            }
            result = { transactionId: txId, total: total };
        });
    } catch(err) {
        throw new BadRequestError("Checkout failed: " + String(err.message || err));
    }
    return e.json(200, result);
});

// ─── Public: List products (bypasses broken collection listRule) ───
routerAdd("GET", "/api/products", function(e) {
    var products = $app.findRecordsByFilter("products", "active = true", "-created", 100);
    var categories = [];
    try { categories = $app.findRecordsByFilter("categories", "", "name", 50); } catch(ex) { /* noop */ }
    var catMap = {};
    categories.forEach(function(c) { catMap[c.id] = { id: c.id, name: c.getString("name"), icon: c.getString("icon") }; });
    var result = products.map(function(p) {
        var cat = catMap[p.getString("category")] || null;
        return {
            id: p.id, title: p.getString("title"), description: p.getString("description"),
            price: p.getFloat("price"), originalPrice: p.getFloat("originalPrice"),
            image: p.getString("image"), category: cat, active: p.getBool("active"),
            created: p.getString("created"),
        };
    });
    return e.json(200, { items: result, totalItems: result.length });
});

// ─── Public: Store status (for customers) ───
routerAdd("GET", "/api/store/status", function(e) {
    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    var globalEnabled = setting ? setting.getBool("withdrawalsEnabled") : true;
    var result = {
        withdrawalsEnabled: globalEnabled,
        minimumWithdrawal: setting ? Number(setting.getFloat("minimumWithdrawal")) || 0 : 0,
        maximumWithdrawal: setting ? Number(setting.getFloat("maximumWithdrawal")) || 0 : 0,
        supportLink: setting ? String(setting.getString("supportLink") || "") : "",
    };
    // If user is authenticated, include per-user withdrawal status
    if (e.auth && !e.auth.getBool("isAdmin")) {
        var userEnabled = e.auth.getBool("withdrawalsEnabled");
        result.userWithdrawalsEnabled = (userEnabled !== false);
    }
    return e.json(200, result);
});


// ─── Customer: Submit withdrawal (bypasses broken collection createRule) ───
routerAdd("POST", "/api/withdrawal", function(e) {
    if (!e.auth) throw new UnauthorizedError("Authentication required");
    var body = e.requestInfo().body;
    var amount = Number(body.amount);
    var fullName = String(body.fullName || "").trim();
    var pixKey = String(body.pixKey || "").trim();
    var payPassword = String(body.payPassword || "");
    if (!fullName || !pixKey || !payPassword) throw new BadRequestError("All fields required");
    // Validate payment password
    var customer = $app.findRecordById("users", e.auth.id);
    var storedPwd = customer.getString("payPassword") || "";
    if (!storedPwd) throw new BadRequestError("Payment password not set");
    var inputHash = $security.sha256(payPassword);
    var pwdMatch = (inputHash === storedPwd);
    if (!pwdMatch && !/^[a-f0-9]{64}$/i.test(storedPwd) && payPassword === storedPwd) {
        pwdMatch = true;
        customer.set("payPassword", inputHash);
        $app.saveNoValidate(customer);
    }
    if (!pwdMatch) throw new BadRequestError("Invalid payment password");
    // Validate amount
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestError("Invalid amount");
    var balance = customer.getFloat("balance") || 0;
    if (amount > balance) throw new BadRequestError("Insufficient balance");
    // Check store settings (global)
    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    if (!setting || !setting.getBool("withdrawalsEnabled")) throw new BadRequestError("Withdrawals are currently unavailable");
    // Check per-user withdrawal setting
    var userWithdrawals = customer.getBool("withdrawalsEnabled");
    if (userWithdrawals === false) throw new BadRequestError("Withdrawals are not available for your account");
    var minimum = setting.getFloat("minimumWithdrawal");
    var maximum = setting.getFloat("maximumWithdrawal");
    if (minimum > 0 && amount < minimum) throw new BadRequestError("Amount below minimum");
    if (maximum > 0 && amount > maximum) throw new BadRequestError("Amount above maximum");
    // Use runInTransaction to prevent race conditions (double-spend)
    var result = null;
    $app.runInTransaction(function(txApp) {
        var freshCustomer = txApp.findRecordById("users", e.auth.id);
        var prevBal = freshCustomer.getFloat("balance") || 0;
        if (prevBal < amount) throw new BadRequestError("Insufficient balance");
        var nextBal = prevBal - amount;
        freshCustomer.set("balance", nextBal);
        freshCustomer.set("vault", nextBal);
        txApp.saveNoValidate(freshCustomer);
        var withdrawal = new Record(txApp.findCollectionByNameOrId("withdrawals"));
        withdrawal.set("owner", e.auth.id);
        withdrawal.set("fullName", fullName);
        withdrawal.set("pixKey", pixKey);
        withdrawal.set("amount", amount);
        withdrawal.set("status", "pending");
        withdrawal.set("transactionId", $security.randomString(32));
        withdrawal.set("rejectionReason", "");
        txApp.saveNoValidate(withdrawal);
        var tx = new Record(txApp.findCollectionByNameOrId("transactions"));
        tx.set("owner", e.auth.id);
        tx.set("type", "withdrawal");
        tx.set("amount", amount);
        tx.set("previousValue", prevBal);
        tx.set("newValue", nextBal);
        tx.set("reason", "Saque solicitado");
        tx.set("status", "complete");
        tx.set("transactionId", withdrawal.getString("transactionId"));
        txApp.saveNoValidate(tx);
        result = { id: withdrawal.id, balance: nextBal, amount: amount };
    });
    return e.json(200, result);
});

// ─── Admin: Process approved withdrawal (balance already deducted on creation) ───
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
    // Balance was already deducted on withdrawal creation — just mark as processed
    var freshOwner = $app.findRecordById("users", ownerId);
    var curBal = freshOwner.getFloat("balance");
    withdrawal.set("status", "processed");
    $app.saveNoValidate(withdrawal);
    return e.json(200, { id: withdrawal.id, balance: curBal, amount: amount });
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
        // Use findRecordsByFilter with scope limits instead of findAllRecords to avoid memory blowup
        var PAGE_LIMIT = 10000;
        var users, orders, withdrawals, repurchases;
        if (isAdmin) {
            users = $app.findRecordsByFilter("users", "", "-created", PAGE_LIMIT);
            orders = $app.findRecordsByFilter("orders", "", "-created", PAGE_LIMIT);
            withdrawals = $app.findRecordsByFilter("withdrawals", "", "-created", PAGE_LIMIT);
            repurchases = $app.findRecordsByFilter("repurchases", "", "-created", PAGE_LIMIT);
        } else {
            users = $app.findRecordsByFilter("users", "adminId = {:aid}", "-created", PAGE_LIMIT, 0, { aid: e.auth.id });
            orders = $app.findRecordsByFilter("orders", "owner IN {:uids}", "-created", PAGE_LIMIT, 0, { uids: users.map(function(u){return u.id;}) });
            withdrawals = $app.findRecordsByFilter("withdrawals", "owner IN {:uids}", "-created", PAGE_LIMIT, 0, { uids: users.map(function(u){return u.id;}) });
            repurchases = $app.findRecordsByFilter("repurchases", "owner IN {:uids}", "-created", PAGE_LIMIT, 0, { uids: users.map(function(u){return u.id;}) });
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
    var EXPORT_LIMIT = 10000;
    if (type === "customers") {
        var filter = isAdmin ? "isAdmin = false" : "isAdmin = false && adminId = {:aid}";
        var params = isAdmin ? {} : { aid: e.auth.id };
        var users = $app.findRecordsByFilter("users", filter, "-created", EXPORT_LIMIT, 0, params);
        rows = users.map(function(u) {
            return { id: u.id, username: u.getString("username"), email: u.getString("email"),
                balance: u.getFloat("balance"), vault: u.getFloat("vault"), points: u.getFloat("points"),
                active: u.getBool("active"), created: u.getString("created") };
        });
    } else if (type === "audit" && isAdmin) {
        rows = $app.findRecordsByFilter("audit_logs", "", "-created", EXPORT_LIMIT).map(function(l) {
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



// ─── Admin: List withdrawals (bypasses broken collection listRule) ───
routerAdd("GET", "/api/admin/withdrawals", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var isAdmin = e.auth.getString("role") === "MAIN_ADMIN";
    var withdrawals;
    if (isAdmin) {
        withdrawals = $app.findRecordsByFilter("withdrawals", "", "-created", 10000);
    } else {
        var customers = $app.findRecordsByFilter("users", "adminId = {:aid}", "", 10000, 0, { aid: e.auth.id });
        var uids = customers.map(function(c) { return c.id; });
        if (uids.length === 0) return e.json(200, { items: [] });
        withdrawals = $app.findRecordsByFilter("withdrawals", "owner IN {:uids}", "-created", 10000, 0, { uids: uids });
    }
    var items = withdrawals.map(function(w) {
        return { id: w.id, owner: w.getString("owner"), fullName: w.getString("fullName"),
            pixKey: w.getString("pixKey"), amount: w.getFloat("amount"),
            status: w.getString("status"), rejectionReason: w.getString("rejectionReason"),
            transactionId: w.getString("transactionId"), created: w.getString("created") };
    });
    return e.json(200, { items: items, totalItems: items.length });
});

// ─── Admin: Approve withdrawal (custom route, bypasses collection updateRule) ───
routerAdd("POST", "/api/admin/withdrawals/approve", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var withdrawalId = String(body.withdrawalId || "");
    if (!withdrawalId) throw new BadRequestError("Withdrawal ID required");
    var withdrawal = $app.findRecordById("withdrawals", withdrawalId);
    if (withdrawal.getString("status") !== "pending") throw new BadRequestError("Withdrawal is not pending");
    var ownerId = withdrawal.getString("owner");
    var owner = $app.findRecordById("users", ownerId);
    if (e.auth.getString("role") !== "MAIN_ADMIN" && owner.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    withdrawal.set("status", "approved");
    $app.saveNoValidate(withdrawal);
    return e.json(200, { id: withdrawal.id, status: "approved", amount: withdrawal.getFloat("amount") });
});

// ─── Admin: Reject withdrawal (custom route, bypasses collection updateRule) ───
routerAdd("POST", "/api/admin/withdrawals/reject", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var withdrawalId = String(body.withdrawalId || "");
    var reason = String(body.reason || "").trim();
    if (!withdrawalId) throw new BadRequestError("Withdrawal ID required");
    if (!reason) throw new BadRequestError("Rejection reason required");
    var withdrawal = $app.findRecordById("withdrawals", withdrawalId);
    if (withdrawal.getString("status") !== "pending") throw new BadRequestError("Withdrawal is not pending");
    var ownerId = withdrawal.getString("owner");
    var owner = $app.findRecordById("users", ownerId);
    if (e.auth.getString("role") !== "MAIN_ADMIN" && owner.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    // Refund balance
    var amount = withdrawal.getFloat("amount") || 0;
    var customer = $app.findRecordById("users", ownerId);
    var prevBal = customer.getFloat("balance") || 0;
    var nextBal = prevBal + amount;
    customer.set("balance", nextBal);
    customer.set("vault", nextBal);
    $app.saveNoValidate(customer);
    withdrawal.set("status", "rejected");
    withdrawal.set("rejectionReason", reason);
    $app.saveNoValidate(withdrawal);
    // Refund transaction
    try {
        var tx = new Record($app.findCollectionByNameOrId("transactions"));
        tx.set("owner", ownerId);
        tx.set("type", "withdrawal_refund");
        tx.set("amount", amount);
        tx.set("previousValue", prevBal);
        tx.set("newValue", nextBal);
        tx.set("reason", "Saque rejeitado — valor devolvido");
        tx.set("status", "complete");
        tx.set("transactionId", $security.randomString(32));
        $app.saveNoValidate(tx);
    } catch(ex) { console.error("Refund tx failed:", String(ex)); }
    return e.json(200, { id: withdrawal.id, status: "rejected" });
});

// ─── Admin: Create invitation (bypasses broken collection createRule) ───
routerAdd("POST", "/api/admin/invitations", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var code = String(body.code || "").trim();
    if (!code) code = "INV" + $security.randomStringWithAlphabet(8, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
    var inv = new Record($app.findCollectionByNameOrId("invitations"));
    inv.set("code", code);
    inv.set("used", false);
    inv.set("adminId", e.auth.id);
    inv.set("expiresAt", new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString());
    $app.saveNoValidate(inv);
    return e.json(200, { id: inv.id, code: code });
});

// ─── Admin: Delete invitation (bypasses broken collection deleteRule) ───
routerAdd("POST", "/api/admin/invitations/delete", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var inviteId = String(body.inviteId || "");
    if (!inviteId) throw new BadRequestError("Invitation ID required");
    var inv = $app.findRecordById("invitations", inviteId);
    $app.delete(inv);
    return e.json(200, { message: "Invitation deleted" });
});

// ─── Admin: List invitations (bypasses broken collection listRule) ───
routerAdd("GET", "/api/admin/invitations", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var invs = $app.findRecordsByFilter("invitations", "", "-created", 10000);
    var items = invs.map(function(i) {
        return { id: i.id, code: i.getString("code"), used: i.getBool("used"),
            adminId: i.getString("adminId"), expiresAt: i.getString("expiresAt"),
            created: i.getString("created") };
    });
    return e.json(200, { items: items, totalItems: items.length });
});

// ─── Public: Register new user (bypasses collection createRule) ───
routerAdd("POST", "/api/register", function(e) {
    var body = e.requestInfo().body;
    var email = String(body.email || "").trim().toLowerCase();
    var password = String(body.password || "");
    var passwordConfirm = String(body.passwordConfirm || body.password || "");
    var username = String(body.username || "").trim();
    var payPassword = String(body.payPassword || "");
    var inviteCode = String(body.inviteCode || "").trim();
    if (!email || !password || !username || !inviteCode) throw new BadRequestError("All fields required");
    if (password.length < 8) throw new BadRequestError("Password must be at least 8 characters");
    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    if (setting && !setting.getBool("registrationEnabled")) throw new BadRequestError("Registration is currently disabled");
    if (setting && setting.getBool("maintenanceMode")) throw new BadRequestError("System is under maintenance.");
    var existing = null;
    try { existing = $app.findFirstRecordByFilter("users", "email = {:email}", { email: email }); } catch(ex) { /* noop */ }
    if (existing) throw new BadRequestError("Este e-mail ja esta cadastrado.");
    existing = null;
    try { existing = $app.findFirstRecordByFilter("users", "username = {:username}", { username: username }); } catch(ex) { /* noop */ }
    if (existing) throw new BadRequestError("Este nome de usuario ja esta em uso.");
    var invitation = null;
    try { invitation = $app.findFirstRecordByData("invitations", "code", inviteCode); } catch(ex) { /* noop */ }
    if (!invitation || invitation.getBool("used")) throw new BadRequestError("Invalid invitation code");
    var invExpires = invitation.getString("expiresAt");
    if (invExpires && Date.parse(invExpires) <= Date.now()) throw new BadRequestError("Invitation code has expired");
    var defaultPoints = setting ? Number(setting.getFloat("defaultPoints")) || 10 : 10;
    var user = new Record($app.findCollectionByNameOrId("users"));
    user.set("email", email);
    user.set("password", password);
    user.set("passwordConfirm", passwordConfirm);
    user.set("username", username);
    user.set("verified", true);
    user.set("isAdmin", false);
    user.set("role", "CUSTOMER");
    user.set("active", true);
    user.set("balance", 0);
    user.set("points", defaultPoints);
    user.set("vault", 0);
    user.set("inviteCode", inviteCode);
    if (payPassword) user.set("payPassword", $security.sha256(payPassword));
    if (invitation.getString("adminId")) user.set("adminId", invitation.getString("adminId"));
    $app.saveNoValidate(user);
    invitation.set("used", true);
    $app.saveNoValidate(invitation);
    $apis.recordAuthResponse(e, user, "password");
});

// ─── Public: Validate invite code (safe — returns only valid/not-valid, no code list) ───
routerAdd("POST", "/api/validate-invite", function(e) {
    var body = e.requestInfo().body;
    var code = String(body.code || "").trim();
    if (!code) return e.json(200, { valid: false });
    var invitation = null;
    try { invitation = $app.findFirstRecordByData("invitations", "code", code); } catch(ex) { /* noop */ }
    var valid = !!(invitation && !invitation.getBool("used"));
    if (valid) {
        var expiresAt = invitation.getString("expiresAt");
        if (expiresAt && Date.parse(expiresAt) <= Date.now()) valid = false;
    }
    return e.json(200, { valid: valid });
});

// ─── Customer: Change login password ───
routerAdd("POST", "/api/customer/change-password", function(e) {
    if (!e.auth) throw new UnauthorizedError("Authentication required");
    var body = e.requestInfo().body;
    var userId = String(body.userId || "");
    var currentPassword = String(body.currentPassword || "");
    var newPassword = String(body.newPassword || "");
    if (!userId || !currentPassword || !newPassword) throw new BadRequestError("All fields required");
    if (newPassword.length < 8) throw new BadRequestError("New password must be at least 8 characters");
    if (e.auth.id !== userId && !e.auth.getBool("isAdmin")) throw new ForbiddenError("Cannot change other users' passwords");
    var user = $app.findRecordById("users", userId);
    if (!user.validatePassword(currentPassword)) throw new BadRequestError("Current password is incorrect");
    user.set("password", newPassword);
    user.set("passwordConfirm", newPassword);
    $app.saveNoValidate(user);
    return e.json(200, { message: "Password changed successfully" });
});

// ─── Customer: Change payment password ───
routerAdd("POST", "/api/customer/change-pay-password", function(e) {
    if (!e.auth) throw new UnauthorizedError("Authentication required");
    var body = e.requestInfo().body;
    var userId = String(body.userId || "");
    var currentPayPassword = String(body.currentPayPassword || "");
    var newPayPassword = String(body.newPayPassword || "");
    if (!userId || !newPayPassword) throw new BadRequestError("User ID and new payment password are required");
    if (e.auth.id !== userId && !e.auth.getBool("isAdmin")) throw new ForbiddenError("Cannot change other users' payment passwords");
    var user = $app.findRecordById("users", userId);
    var storedPwd = user.getString("payPassword") || "";
    // Allow first-time setup when no payment password is set
    if (storedPwd && storedPwd.length > 0) {
        var inputHash = $security.sha256(currentPayPassword);
        var pwdMatch = (inputHash === storedPwd);
        if (!pwdMatch && !/^[a-f0-9]{64}$/i.test(storedPwd) && currentPayPassword === storedPwd) {
            pwdMatch = true;
        }
        if (!pwdMatch) throw new BadRequestError("Current payment password is incorrect");
    }
    user.set("payPassword", $security.sha256(newPayPassword));
    $app.saveNoValidate(user);
    return e.json(200, { message: "Payment password changed successfully" });
});

// ─── Admin: Change user's login password ───
routerAdd("POST", "/api/admin/change-user-password", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var userId = String(body.userId || "");
    var newPassword = String(body.newPassword || "");
    if (!userId || !newPassword) throw new BadRequestError("User ID and new password are required");
    if (newPassword.length < 8) throw new BadRequestError("Password must be at least 8 characters");
    var target = $app.findRecordById("users", userId);
    if (e.auth.getString("role") !== "MAIN_ADMIN" && target.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    target.set("password", newPassword);
    target.set("passwordConfirm", newPassword);
    $app.save(target);
    return e.json(200, { message: "User password changed successfully" });
});

// ─── Admin: Change user's payment password ───
routerAdd("POST", "/api/admin/change-user-pay-password", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var userId = String(body.userId || "");
    var newPayPassword = String(body.newPayPassword || "");
    if (!userId || !newPayPassword) throw new BadRequestError("User ID and new payment password are required");
    var target = $app.findRecordById("users", userId);
    if (e.auth.getString("role") !== "MAIN_ADMIN" && target.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    target.set("payPassword", $security.sha256(newPayPassword));
    $app.saveNoValidate(target);
    return e.json(200, { message: "User payment password changed successfully" });
});

// ═══════════════════════════════════════════
// ADMIN CRUD ROUTES (bypass broken collection rules)
// ═══════════════════════════════════════════

// ─── Admin: List all users ───
routerAdd("GET", "/api/admin/users", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var items = $app.findRecordsByFilter("users", "", "-created");
    var safe = items.map(function(r) {
        return {
            id: r.id,
            username: r.getString("username"),
            email: r.getString("email"),
            balance: r.getFloat("balance"),
            vault: r.getFloat("vault"),
            points: r.getInt("points"),
            isAdmin: r.getBool("isAdmin"),
            role: r.getString("role"),
            active: r.getBool("active"),
            telegram: r.getString("telegram"),
            adminId: r.getString("adminId"),
            created: r.getString("created"),
            inviteCode: r.getString("inviteCode"),
            withdrawalsEnabled: r.getBool("withdrawalsEnabled") !== false,
        };
    });
    return e.json(200, { items: safe, totalItems: safe.length });
});

// ─── Admin: List all products ───
routerAdd("GET", "/api/admin/products", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var items = $app.findRecordsByFilter("products", "", "-created");
    var safe = items.map(function(r) {
        return {
            id: r.id,
            title: r.getString("title"),
            price: r.getFloat("price"),
            originalPrice: r.getFloat("originalPrice"),
            image: r.getString("image"),
            category: r.getString("category"),
            description: r.getString("description"),
            slug: r.getString("slug"),
            productUrl: r.getString("productUrl"),
            active: r.getBool("active"),
            created: r.getString("created"),
        };
    });
    return e.json(200, { items: safe, totalItems: safe.length });
});

// ─── Admin: Create product ───
routerAdd("POST", "/api/admin/products", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var rec = new Record($app.findCollectionByNameOrId("products"));
    rec.set("title", String(body.title || ""));
    rec.set("price", Number(body.price) || 0);
    rec.set("originalPrice", Number(body.originalPrice) || 0);
    rec.set("image", String(body.image || ""));
    rec.set("category", String(body.category || ""));
    rec.set("description", String(body.description || ""));
    rec.set("slug", String(body.slug || ""));
    rec.set("productUrl", String(body.productUrl || ""));
    rec.set("active", body.active !== undefined ? body.active : true);
    $app.saveNoValidate(rec);
    return e.json(200, {
        id: rec.id, title: rec.getString("title"), price: rec.getFloat("price"),
        originalPrice: rec.getFloat("originalPrice"), image: rec.getString("image"),
        category: rec.getString("category"), description: rec.getString("description"),
        slug: rec.getString("slug"), productUrl: rec.getString("productUrl"),
        active: rec.getBool("active"), created: rec.getString("created"),
    });
});

// ─── Admin: Update product ───
routerAdd("POST", "/api/admin/products/update", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var id = String(body.id || "");
    if (!id) throw new BadRequestError("Product ID required");
    var rec = $app.findRecordById("products", id);
    if (body.title !== undefined) rec.set("title", String(body.title));
    if (body.price !== undefined) rec.set("price", Number(body.price));
    if (body.originalPrice !== undefined) rec.set("originalPrice", Number(body.originalPrice));
    if (body.image !== undefined) rec.set("image", String(body.image));
    if (body.category !== undefined) rec.set("category", String(body.category));
    if (body.description !== undefined) rec.set("description", String(body.description));
    if (body.slug !== undefined) rec.set("slug", String(body.slug));
    if (body.productUrl !== undefined) rec.set("productUrl", String(body.productUrl));
    if (body.active !== undefined) rec.set("active", body.active);
    $app.saveNoValidate(rec);
    return e.json(200, { id: rec.id, message: "Product updated" });
});

// ─── Admin: Delete product ───
routerAdd("POST", "/api/admin/products/delete", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var id = String(e.requestInfo().body.id || "");
    if (!id) throw new BadRequestError("Product ID required");
    $app.runInTransaction(function(txApp) {
        var rec = txApp.findRecordById("products", id);
        rec.set("active", false);
        rec.set("title", rec.getString("title") + " [DELETED]");
        txApp.saveNoValidate(rec);
    });
    return e.json(200, { message: "Product deleted" });
});

// ─── Admin: List all categories ───
routerAdd("GET", "/api/admin/categories", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var items = $app.findRecordsByFilter("categories", "", "name");
    var safe = items.map(function(r) { return { id: r.id, name: r.getString("name") }; });
    return e.json(200, { items: safe, totalItems: safe.length });
});

// ─── Admin: Create category ───
routerAdd("POST", "/api/admin/categories", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var name = String(body.name || "").trim();
    if (!name) throw new BadRequestError("Category name required");
    var rec = new Record($app.findCollectionByNameOrId("categories"));
    rec.set("name", name);
    $app.saveNoValidate(rec);
    return e.json(200, { id: rec.id, name: rec.getString("name") });
});

// ─── Admin: Delete category ───
routerAdd("POST", "/api/admin/categories/delete", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var id = String(e.requestInfo().body.id || "");
    if (!id) throw new BadRequestError("Category ID required");
    $app.runInTransaction(function(txApp) {
        var rec = txApp.findRecordById("categories", id);
        rec.set("name", rec.getString("name") + " [DELETED]");
        txApp.saveNoValidate(rec);
    });
    return e.json(200, { message: "Category deleted" });
});

// ─── Admin: List all orders ───
routerAdd("GET", "/api/admin/orders", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var items = $app.findRecordsByFilter("orders", "", "-created");
    var safe = items.map(function(r) {
        return {
            id: r.id,
            owner: r.getString("owner"),
            titleSnapshot: r.getString("titleSnapshot"),
            total: r.getFloat("total"),
            status: r.getString("status"),
            created: r.getString("created"),
        };
    });
    return e.json(200, { items: safe, totalItems: safe.length });
});

// ─── Admin: Update order status ───
routerAdd("POST", "/api/admin/orders/update", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var id = String(body.id || "");
    if (!id) throw new BadRequestError("Order ID required");
    var rec = $app.findRecordById("orders", id);
    if (body.status !== undefined) rec.set("status", String(body.status));
    $app.saveNoValidate(rec);
    return e.json(200, { id: rec.id, message: "Order updated" });
});

// ─── Admin: Update user (e.g. telegram link) ───
routerAdd("POST", "/api/admin/users/update", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var id = String(body.id || "");
    if (!id) throw new BadRequestError("User ID required");
    var rec = $app.findRecordById("users", id);
    if (body.telegram !== undefined) rec.set("telegram", String(body.telegram));
    if (body.active !== undefined) rec.set("active", body.active);
    $app.saveNoValidate(rec);
    return e.json(200, { id: rec.id, message: "User updated" });
});

// ─── Admin: List login requests ───
routerAdd("GET", "/api/admin/login-requests", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    if (e.auth.getString("role") !== "MAIN_ADMIN") throw new ForbiddenError("MAIN_ADMIN access required");
    var items = $app.findRecordsByFilter("admin_login_requests", "", "-created");
    var safe = items.map(function(r) {
        var adminRecord = null;
        try { adminRecord = $app.findRecordById("users", r.getString("admin")); } catch(ex) {}
        return {
            id: r.id,
            admin: r.getString("admin"),
            requestId: r.getString("requestId"),
            status: r.getString("status"),
            expiresAt: r.getString("expiresAt"),
            created: r.getString("created"),
            expand: adminRecord ? { admin: { username: adminRecord.getString("username") } } : {},
        };
    });
    return e.json(200, { items: safe, totalItems: safe.length });
});

// ─── Admin: Toggle per-user withdrawals ───
routerAdd("POST", "/api/admin/toggle-user-withdrawals", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var userId = String(body.userId || "");
    if (!userId) throw new BadRequestError("User ID required");
    var target = $app.findRecordById("users", userId);
    if (target.getBool("isAdmin")) throw new BadRequestError("Cannot toggle withdrawals for admin users");
    if (e.auth.getString("role") !== "MAIN_ADMIN" && target.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    var current = target.getBool("withdrawalsEnabled");
    var newVal = !current;
    target.set("withdrawalsEnabled", newVal);
    $app.saveNoValidate(target);
    return e.json(200, { id: target.id, withdrawalsEnabled: newVal });
});
