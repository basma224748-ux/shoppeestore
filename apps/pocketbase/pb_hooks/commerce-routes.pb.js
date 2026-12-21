/// <reference path="../pb_data/types.d.ts" />

// ═══════════════════════════════════════════
// ROUTES
// ═══════════════════════════════════════════

// Every customer starts with, and can never exceed, this many points.
// NOTE: PocketBase's JSVM drops hook-file top-level variables when a stored
// handler runs, so each handler below declares its own POINTS_CAP (a shared
// constant here would be "undefined" at request time).

// ─── Admin: Adjust customer balance ───
routerAdd("POST", "/api/admin/balance", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var userId = String(body.userId || "");
    var change = Number(body.change);
    var reason = String(body.reason || "").trim();
    var target = null;
    try { target = $app.findRecordById("users", userId); } catch(ex) { throw new BadRequestError("Customer not found"); }
    if (e.auth.getString("role") !== "MAIN_ADMIN" && target.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    if (target.getBool("isAdmin")) throw new BadRequestError("Cannot modify admin balances");
    var prev = target.getFloat("balance");
    var next = Math.round((prev + change) * 100) / 100;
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
    var POINTS_CAP = 10; // must live inside the handler (see note at the top)
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var userId = String(body.userId || "");
    var change = Number(body.change);
    var reason = String(body.reason || "").trim();
    var target = null;
    try { target = $app.findRecordById("users", userId); } catch(ex) { throw new BadRequestError("Customer not found"); }
    if (e.auth.getString("role") !== "MAIN_ADMIN" && target.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    if (target.getBool("isAdmin")) throw new BadRequestError("Cannot modify admin points");
    if (!Number.isFinite(change) || change === 0) throw new BadRequestError("Invalid points change");
    // Nobody may end up above the cap; admins may lower points freely.
    var prevPoints = Number(target.getFloat("points")) || 0;
    var nextPoints = prevPoints + change;
    if (nextPoints > POINTS_CAP) throw new BadRequestError("Points are capped at " + POINTS_CAP);
    if (nextPoints < 0) throw new BadRequestError("Points cannot go below 0");
    var pointsTxId = $security.randomString(32);
    target.set("points", nextPoints); $app.saveNoValidate(target);
    try {
        var ptx = new Record($app.findCollectionByNameOrId("transactions"));
        ptx.set("owner", userId); ptx.set("admin", e.auth.id);
        ptx.set("type", change > 0 ? "points_increase" : "points_decrease");
        ptx.set("amount", Math.abs(change));
        ptx.set("previousValue", prevPoints); ptx.set("newValue", nextPoints);
        ptx.set("reason", reason || (change < 0 ? "Points decreased by admin" : "Points adjusted by admin"));
        ptx.set("status", "complete"); ptx.set("transactionId", pointsTxId);
        $app.saveNoValidate(ptx);
    } catch(ex) { console.error("Points tx failed:", String(ex)); }
    return e.json(200, { id: target.id, points: nextPoints, previousPoints: prevPoints, change: change, transactionId: pointsTxId });
});

// ─── Admin: Manage admin accounts ───
routerAdd("POST", "/api/admin/manage", function(e) {
    if (e.auth?.getString("role") !== "MAIN_ADMIN") throw new ForbiddenError("Main Admin access required");
    var body = e.requestInfo().body;
    var action = String(body.action || "");
    if (action === "create") {
        var POINTS_CAP = 10; // must live inside the handler (see note at the top)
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
            admin.set("balance", 0); admin.set("points", POINTS_CAP); admin.set("vault", 0);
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
        var admin = null;
        try { admin = $app.findRecordById("users", String(body.adminId || "")); } catch(ex) { throw new BadRequestError("Admin not found"); }
        if (admin.getString("role") !== "ADMIN") throw new BadRequestError("Only subordinate admins");
        admin.set("active", Boolean(body.active)); $app.save(admin);
        return e.json(200, { id: admin.id, active: admin.getBool("active") });
    }
    if (action === "resetPassword") {
        var admin = null;
        try { admin = $app.findRecordById("users", String(body.adminId || "")); } catch(ex) { throw new BadRequestError("Admin not found"); }
        if (admin.getString("role") !== "ADMIN") throw new BadRequestError("Only subordinate admins");
        var pw = String(body.password || "");
        if (pw.length < 8) throw new BadRequestError("Password must be 8+ chars");
        admin.set("password", pw); admin.set("passwordConfirm", pw); $app.save(admin);
        return e.json(200, { id: admin.id, message: "Password reset" });
    }
    if (action === "updateTelegram") {
        var admin = null;
        try { admin = $app.findRecordById("users", String(body.adminId || "")); } catch(ex) { throw new BadRequestError("Admin not found"); }
        // Links may also be set on the MAIN_ADMIN account (its care link is the store fallback).
        if (!admin.getBool("isAdmin")) throw new BadRequestError("Only admin accounts have care links");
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
    var request = null;
    try { request = $app.findFirstRecordByData("admin_login_requests", "requestId", String(body.requestId || "")); } catch(ex) { throw new BadRequestError("Request unavailable"); }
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
    var request = null;
    try { request = $app.findFirstRecordByData("admin_login_requests", "requestId", String(body.requestId || "")); } catch(ex) { throw new BadRequestError("Request unavailable"); }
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
    var owner = null;
    try { owner = $app.findRecordById("users", ownerId); } catch(ex) { throw new BadRequestError("Customer not found"); }
    var order = null;
    try { order = $app.findRecordById("orders", orderId); } catch(ex) { throw new BadRequestError("Order not found"); }
    if (order.getString("owner") !== ownerId) throw new BadRequestError("Order mismatch");
    var rawVault = owner.get("vault");
    var pv = (typeof rawVault === "number" && isFinite(rawVault)) ? rawVault : 0;
    var nv = Math.round((pv + amount) * 100) / 100;
    var txId = $security.randomString(32);
    var repCol = $app.findCollectionByNameOrId("repurchases");
    // Reuse the customer's pending request for this order, if one exists.
    var rep = null;
    try { rep = $app.findFirstRecordByFilter("repurchases", "order = {:order} && status = 'PENDING'", { order: orderId }); } catch(ex) { /* none */ }
    if (!rep) {
        rep = new Record(repCol);
        rep.set("owner", ownerId);
        rep.set("order", orderId);
    }
    rep.set("admin", e.auth.id);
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

    order.set("status", "repurchased");
    $app.saveNoValidate(order);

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
    var order = null;
    try { order = $app.findRecordById("orders", String(e.requestInfo().body.orderId || "")); } catch(ex) { throw new BadRequestError("Pedido nao encontrado."); }
    if (order.getString("owner") !== e.auth.id) throw new ForbiddenError("Not your order");
    var owner = $app.findRecordById("users", e.auth.id);
    var adminId = owner.getString("adminId");
    if (!adminId) throw new BadRequestError("No administrator assigned");
    if (order.getString("status") === "repurchased") throw new BadRequestError("Este pedido ja foi recomprado.");
    var completed = null;
    try { completed = $app.findFirstRecordByFilter("repurchases", "order = {:order} && status = 'COMPLETED'", { order: order.id }); } catch(ex) { /* none */ }
    if (completed) throw new BadRequestError("Este pedido ja foi recomprado.");
    var pending = null;
    try { pending = $app.findFirstRecordByFilter("repurchases", "order = {:order} && status = 'PENDING'", { order: order.id }); } catch(ex) { /* none */ }
    if (pending) throw new BadRequestError("Solicitacao de recompra ja enviada.");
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
        var product = null;
        try { product = $app.findRecordById("products", pid); } catch(ex) { throw new BadRequestError("Product unavailable"); }
        if (!product.getBool("active")) throw new BadRequestError("Product unavailable");
        return { product: product, qty: qty, dbPrice: product.getFloat("price"), variation: String(item.variation || "") };
    });
    var seen = {};
    var total = 0;
    for (var i = 0; i < normalized.length; i++) {
        if (seen[normalized[i].product.id]) throw new BadRequestError("Duplicate products");
        seen[normalized[i].product.id] = true;
        total = Math.round((total + normalized[i].dbPrice * normalized[i].qty) * 100) / 100;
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
                    var variation = normalized[i].variation;
                    var pkey = e.auth.id + "_" + normalized[i].product.id + (variation ? "_" + variation : "");
                    var dup = null;
                    try { dup = txApp.findFirstRecordByData("orders", "purchaseKey", pkey); } catch(ex) { /* noop */ }
                    if (dup) throw new BadRequestError("Product already purchased");
                    var order = new Record(txApp.findCollectionByNameOrId("orders"));
                    order.set("owner", e.auth.id); order.set("product", normalized[i].product.id);
                    order.set("titleSnapshot", normalized[i].product.getString("title"));
                    order.set("imageSnapshot", normalized[i].product.getString("image"));
                    order.set("qty", normalized[i].qty); order.set("total", Math.round(normalized[i].dbPrice * normalized[i].qty * 100) / 100);
                    order.set("variation", variation);
                    order.set("status", "pending"); order.set("purchaseKey", pkey); order.set("transactionId", txId);
                    txApp.saveNoValidate(order); createdOrders.push(order);
                }
                var nextBal = Math.round((prevBal - total) * 100) / 100;
                user.set("balance", nextBal); user.set("vault", nextBal); txApp.saveNoValidate(user);
                var tx = new Record(txApp.findCollectionByNameOrId("transactions"));
                tx.set("owner", e.auth.id); tx.set("type", "purchase"); tx.set("amount", total);
                tx.set("previousValue", prevBal); tx.set("newValue", nextBal);
                tx.set("status", "complete"); tx.set("transactionId", txId);
                txApp.saveNoValidate(tx);

                // No purchase points: every account keeps the fixed points cap.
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
    var products = $app.findRecordsByFilter("products", "active = true", "created", 500);
    var sold = {};
    try {
        var orders = $app.findRecordsByFilter("orders", "", "", 10000);
        orders.forEach(function(o) {
            var pid = o.getString("product");
            if (!pid) return;
            var qty = Number(o.get("qty")) || 0;
            sold[pid] = (sold[pid] || 0) + (qty > 0 ? qty : 1);
        });
    } catch(ex) { /* noop */ }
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
            created: p.getString("created"), unitsSold: sold[p.id] || 0,
            rating: p.getFloat("rating"), reviewsCount: p.getInt("reviewsCount"),
        };
    });
    return e.json(200, { items: result, totalItems: result.length });
});

// ─── Customer: Favorites (like / wishlist) ───
routerAdd("GET", "/api/favorites", function(e) {
    if (!e.auth) throw new UnauthorizedError("Authentication required");
    var favs = $app.findRecordsByFilter("favorites", "owner = {:uid}", "-created", 10000, 0, { uid: e.auth.id });
    return e.json(200, { items: favs.map(function(f) { return f.getString("product"); }), totalItems: favs.length });
});

routerAdd("POST", "/api/favorites/toggle", function(e) {
    if (!e.auth) throw new UnauthorizedError("Authentication required");
    var body = e.requestInfo().body;
    var pid = String(body.productId || "");
    if (!pid) throw new BadRequestError("Product ID required");
    try { $app.findRecordById("products", pid); } catch(ex) { throw new BadRequestError("Product not found"); }
    var existing = null;
    try { existing = $app.findFirstRecordByFilter("favorites", "owner = {:uid} && product = {:pid}", { uid: e.auth.id, pid: pid }); } catch(ex) { /* noop */ }
    if (existing) {
        $app.delete(existing);
        return e.json(200, { liked: false, productId: pid });
    }
    var fav = new Record($app.findCollectionByNameOrId("favorites"));
    fav.set("owner", e.auth.id);
    fav.set("product", pid);
    $app.saveNoValidate(fav);
    return e.json(200, { liked: true, productId: pid });
});

// ─── Public: Best sellers (ranked by units sold) ───
routerAdd("GET", "/api/best-sellers", function(e) {
    var orders = $app.findRecordsByFilter("orders", "", "", 10000);
    var sold = {};
    orders.forEach(function(o) {
        var pid = o.getString("product");
        if (!pid) return;
        var qty = Number(o.get("qty")) || 0;
        sold[pid] = (sold[pid] || 0) + (qty > 0 ? qty : 1);
    });
    var products = $app.findRecordsByFilter("products", "active = true", "created", 500);
    var categories = [];
    try { categories = $app.findRecordsByFilter("categories", "", "name", 50); } catch(ex) { /* noop */ }
    var catMap = {};
    categories.forEach(function(c) { catMap[c.id] = { id: c.id, name: c.getString("name"), icon: c.getString("icon") }; });
    var result = products
        .filter(function(p) { return (sold[p.id] || 0) > 0; })
        .map(function(p) {
            var cat = catMap[p.getString("category")] || null;
            return {
                id: p.id, title: p.getString("title"), description: p.getString("description"),
                price: p.getFloat("price"), originalPrice: p.getFloat("originalPrice"),
                image: p.getString("image"), category: cat, active: p.getBool("active"),
                created: p.getString("created"), unitsSold: sold[p.id] || 0,
                rating: p.getFloat("rating"), reviewsCount: p.getInt("reviewsCount"),
            };
        })
        .sort(function(a, b) { return b.unitsSold - a.unitsSold; })
        .slice(0, 6);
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
        depositPixKey: setting ? String(setting.getString("depositPixKey") || "") : "",
        pointsPerReais: setting ? Number(setting.getFloat("pointsPerReais")) || 1 : 1,
        purchasePointsStep: setting ? Number(setting.getFloat("purchasePointsStep")) || 10 : 10,
    };
    if (e.auth && !e.auth.getBool("isAdmin")) {
        var userEnabled = e.auth.get("withdrawalsEnabled");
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
    // Check store settings
    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    if (!setting || !setting.getBool("withdrawalsEnabled")) throw new BadRequestError("Withdrawals are currently unavailable");
    // Check per-user withdrawal setting
    var userWithdrawals = customer.get("withdrawalsEnabled");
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
        var nextBal = Math.round((prevBal - amount) * 100) / 100;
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
    var withdrawal = null;
    try { withdrawal = $app.findRecordById("withdrawals", withdrawalId); } catch(ex) { throw new BadRequestError("Withdrawal not found"); }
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
    var customer = null;
    try { customer = $app.findRecordById("users", customerId); } catch(ex) { throw new BadRequestError("Customer not found"); }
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
        pointsPerReais: Number(setting.getFloat("pointsPerReais")) || 1,
        purchasePointsStep: Number(setting.getFloat("purchasePointsStep")) || 10,
        referralBonusPoints: Number(setting.getFloat("referralBonusPoints")) || 20,
        registrationEnabled: setting.getBool("registrationEnabled"),
        maintenanceMode: setting.getBool("maintenanceMode"),
        customerCareMessage: String(setting.getString("customerCareMessage") || ""),
        depositPixKey: String(setting.getString("depositPixKey") || ""),
        pixAutoConfirm: setting.getBool("pixAutoConfirm"),
        pixWebhookConfigured: !!($os.getenv("PIX_WEBHOOK_SECRET") || ""),
        pixAsaasConfigured: !!($os.getenv("PIX_ASAAS_API_KEY") || ""),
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
    if (body.hasOwnProperty("pointsPerReais")) setting.set("pointsPerReais", Number(body.pointsPerReais) > 0 ? Number(body.pointsPerReais) : 1);
    if (body.hasOwnProperty("purchasePointsStep")) setting.set("purchasePointsStep", Number(body.purchasePointsStep) > 0 ? Number(body.purchasePointsStep) : 10);
    if (body.hasOwnProperty("referralBonusPoints")) setting.set("referralBonusPoints", Number(body.referralBonusPoints) > 0 ? Number(body.referralBonusPoints) : 20);
    if (body.hasOwnProperty("registrationEnabled")) setting.set("registrationEnabled", Boolean(body.registrationEnabled));
    if (body.hasOwnProperty("maintenanceMode")) setting.set("maintenanceMode", Boolean(body.maintenanceMode));
    if (body.hasOwnProperty("customerCareMessage")) setting.set("customerCareMessage", String(body.customerCareMessage || ""));
    if (body.hasOwnProperty("supportLink")) setting.set("supportLink", String(body.supportLink || ""));
    if (body.hasOwnProperty("walletEnabled")) setting.set("walletEnabled", Boolean(body.walletEnabled));
    if (body.hasOwnProperty("depositPixKey")) setting.set("depositPixKey", String(body.depositPixKey || "").trim());
    if (body.hasOwnProperty("pixAutoConfirm")) setting.set("pixAutoConfirm", Boolean(body.pixAutoConfirm));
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
        var dw = withdrawals.filter(function(w) { return w.getString("status") === "processed"; });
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
            totalWithdrawals: aw.length + dw.length,
            totalWithdrawalsValue: aw.concat(dw).reduce(function(s, w) { return s + Number(w.getFloat("amount") || 0); }, 0),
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
    var withdrawal = null;
    try { withdrawal = $app.findRecordById("withdrawals", withdrawalId); } catch(ex) { throw new BadRequestError("Withdrawal not found"); }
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
    var withdrawal = null;
    try { withdrawal = $app.findRecordById("withdrawals", withdrawalId); } catch(ex) { throw new BadRequestError("Withdrawal not found"); }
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
    var nextBal = Math.round((prevBal + amount) * 100) / 100;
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

// ─── Customer: Submit deposit request (bank account / PIX in Brazil) ───
routerAdd("POST", "/api/deposit", function(e) {
    if (!e.auth) throw new UnauthorizedError("Authentication required");
    if (e.auth.getBool("isAdmin")) throw new ForbiddenError("Admins cannot deposit");
    var body = e.requestInfo().body;
    var amount = Number(body.amount);
    var method = String(body.method || "PIX").trim();
    var pixKey = String(body.pixKey || "").trim();
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestError("Invalid amount");
    if (amount > 100000) throw new BadRequestError("Amount above maximum");
    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    if (setting && setting.getBool("maintenanceMode")) throw new BadRequestError("System is under maintenance.");
    var deposit = new Record($app.findCollectionByNameOrId("deposits"));
    deposit.set("owner", e.auth.id);
    deposit.set("amount", amount);
    deposit.set("method", method);
    deposit.set("pixKey", pixKey);
    deposit.set("status", "pending");
    deposit.set("rejectionReason", "");
    $app.saveNoValidate(deposit);

    // If Asaas is configured (PIX_ASAAS_API_KEY + PIX_ASAAS_BASE_URL), create a
    // real PIX charge so the webhook can match exactly by payment id.
    var paymentId = "";
    var pixQrCode = "";
    var pixCopyPaste = "";
    var asaasKey = $os.getenv("PIX_ASAAS_API_KEY") || "";
    var asaasBase = $os.getenv("PIX_ASAAS_BASE_URL") || "";
    if (asaasKey && asaasBase) {
        try {
            // Find or create the Asaas customer keyed by our user id.
            var customerId = "";
            var search = $http.send({
                url: asaasBase + "/customers?externalReference=" + encodeURIComponent("shopee_" + e.auth.id) + "&limit=1",
                method: "GET",
                headers: { "access_token": asaasKey },
            });
            if (search.statusCode === 200 && search.json && search.json.data && search.json.data.length > 0) {
                customerId = search.json.data[0].id;
            } else {
                var created = $http.send({
                    url: asaasBase + "/customers",
                    method: "POST",
                    headers: { "access_token": asaasKey, "Content-Type": "application/json" },
                    body: JSON.stringify({
                        name: (e.auth.getString("username") || "Cliente").slice(0, 70),
                        email: e.auth.getString("email") || "",
                        externalReference: "shopee_" + e.auth.id,
                    }),
                });
                if (created.statusCode === 200 && created.json && created.json.id) customerId = created.json.id;
            }
            if (customerId) {
                var due = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
                var charge = $http.send({
                    url: asaasBase + "/payments",
                    method: "POST",
                    headers: { "access_token": asaasKey, "Content-Type": "application/json" },
                    body: JSON.stringify({
                        customer: customerId,
                        billingType: "PIX",
                        value: amount,
                        dueDate: due,
                        description: "Depósito Shopee " + deposit.id,
                        externalReference: deposit.id,
                    }),
                });
                if (charge.statusCode === 200 && charge.json && charge.json.id) {
                    paymentId = charge.json.id;
                    pixCopyPaste = String(charge.json.pixQrCode && charge.json.pixQrCode.payload || charge.json.pixCopyPaste || "");
                    pixQrCode = String(charge.json.pixQrCode && charge.json.pixQrCode.encodedImage || "");
                    deposit.set("paymentId", paymentId);
                    deposit.set("pixQrCode", pixQrCode);
                    deposit.set("pixCopyPaste", pixCopyPaste);
                    $app.saveNoValidate(deposit);
                }
            }
        } catch(ex) {
            console.error("Asaas charge creation failed:", String(ex));
        }
    }
    return e.json(200, { id: deposit.id, amount: amount, status: "pending", paymentId: paymentId, pixQrCode: pixQrCode, pixCopyPaste: pixCopyPaste });
});

// ─── Admin: List deposits (bypasses broken collection listRule) ───
routerAdd("GET", "/api/admin/deposits", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var isAdmin = e.auth.getString("role") === "MAIN_ADMIN";
    var deposits;
    if (isAdmin) {
        deposits = $app.findRecordsByFilter("deposits", "", "-created", 10000);
    } else {
        var customers = $app.findRecordsByFilter("users", "adminId = {:aid}", "", 10000, 0, { aid: e.auth.id });
        var uids = customers.map(function(c) { return c.id; });
        if (uids.length === 0) return e.json(200, { items: [] });
        deposits = $app.findRecordsByFilter("deposits", "owner IN {:uids}", "-created", 10000, 0, { uids: uids });
    }
    var items = deposits.map(function(d) {
        return { id: d.id, owner: d.getString("owner"), amount: d.getFloat("amount"),
            method: d.getString("method"), pixKey: d.getString("pixKey"),
            status: d.getString("status"), rejectionReason: d.getString("rejectionReason"),
            adminId: d.getString("adminId"), processedAt: d.getString("processedAt"),
            paymentId: d.getString("paymentId"),
            created: d.getString("created") };
    });
    return e.json(200, { items: items, totalItems: items.length });
});

// ─── Admin: Approve deposit → credit balance transactionally ───
routerAdd("POST", "/api/admin/deposits/approve", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var depositId = String(body.depositId || "");
    if (!depositId) throw new BadRequestError("Deposit ID required");
    var deposit = null;
    try { deposit = $app.findRecordById("deposits", depositId); } catch(ex) { throw new BadRequestError("Deposit not found"); }
    if (deposit.getString("status") !== "pending") throw new BadRequestError("Deposit is not pending");
    var ownerId = deposit.getString("owner");
    var owner = $app.findRecordById("users", ownerId);
    if (e.auth.getString("role") !== "MAIN_ADMIN" && owner.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    var amount = deposit.getFloat("amount") || 0;
    var result = null;
    $app.runInTransaction(function(txApp) {
        var freshOwner = txApp.findRecordById("users", ownerId);
        var prevBal = freshOwner.getFloat("balance") || 0;
        var nextBal = Math.round((prevBal + amount) * 100) / 100;
        freshOwner.set("balance", nextBal);
        freshOwner.set("vault", nextBal);
        txApp.saveNoValidate(freshOwner);
        var freshDeposit = txApp.findRecordById("deposits", depositId);
        freshDeposit.set("status", "approved");
        freshDeposit.set("adminId", e.auth.id);
        freshDeposit.set("processedAt", new Date().toISOString());
        txApp.saveNoValidate(freshDeposit);
        var tx = new Record(txApp.findCollectionByNameOrId("transactions"));
        tx.set("owner", ownerId);
        tx.set("type", "deposit");
        tx.set("amount", amount);
        tx.set("previousValue", prevBal);
        tx.set("newValue", nextBal);
        tx.set("reason", "Depósito aprovado");
        tx.set("status", "complete");
        tx.set("transactionId", $security.randomString(32));
        txApp.saveNoValidate(tx);
        result = { id: depositId, balance: nextBal, amount: amount };
    });
    return e.json(200, result);
});

// ─── Admin: Reject deposit (no balance change — nothing was credited yet) ───
routerAdd("POST", "/api/admin/deposits/reject", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var depositId = String(body.depositId || "");
    var reason = String(body.reason || "").trim();
    if (!depositId) throw new BadRequestError("Deposit ID required");
    if (!reason) throw new BadRequestError("Rejection reason required");
    var deposit = null;
    try { deposit = $app.findRecordById("deposits", depositId); } catch(ex) { throw new BadRequestError("Deposit not found"); }
    if (deposit.getString("status") !== "pending") throw new BadRequestError("Deposit is not pending");
    var ownerId = deposit.getString("owner");
    var owner = $app.findRecordById("users", ownerId);
    if (e.auth.getString("role") !== "MAIN_ADMIN" && owner.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    deposit.set("status", "rejected");
    deposit.set("rejectionReason", reason);
    deposit.set("adminId", e.auth.id);
    deposit.set("processedAt", new Date().toISOString());
    $app.saveNoValidate(deposit);
    return e.json(200, { id: deposit.id, status: "rejected" });
});

// ─── PIX webhook: auto-confirm deposits (Asaas / Mercado Pago style) ───
routerAdd("POST", "/api/pix/webhook", function(e) {
    var body = e.requestInfo().body || {};

    // Canonical JSON (recursively sorted keys). PocketBase does not reliably
    // expose the raw request body for JSON payloads (map key order varies), so
    // HMAC verification is done over this deterministic canonical form.
    function canonicalize(v) {
        if (Array.isArray(v)) return "[" + v.map(canonicalize).join(",") + "]";
        if (v && typeof v === "object") {
            var keys = Object.keys(v).sort();
            var parts = [];
            for (var i = 0; i < keys.length; i++) {
                parts.push(JSON.stringify(keys[i]) + ":" + canonicalize(v[keys[i]]));
            }
            return "{" + parts.join(",") + "}";
        }
        return JSON.stringify(v);
    }
    var canonical = canonicalize(body);

    // Signature verification: set PIX_WEBHOOK_SECRET env var to enforce.
    // Accepted: ?token=... query param, x-webhook-token header, the Asaas
    // auth token header (asaas-access-token), or x-asaas-signature /
    // x-hub-signature as HMAC-SHA256 hex of the canonical JSON.
    var secret = $os.getenv("PIX_WEBHOOK_SECRET") || "";
    if (secret) {
        var headers = e.requestInfo().headers || {};
        var q = e.requestInfo().query || {};
        var getHeader = function(name) {
            var target = name.toLowerCase().replace(/-/g, "_");
            for (var k in headers) {
                if (k.toLowerCase().replace(/-/g, "_") === target) {
                    var v = headers[k];
                    return Array.isArray(v) ? String(v[0] || "") : String(v || "");
                }
            }
            return "";
        };
        var ok = String(q.token || "") === secret || getHeader("x-webhook-token") === secret || getHeader("asaas-access-token") === secret;
        if (!ok) {
            var hmacHeader = getHeader("x-asaas-signature") || getHeader("x-hub-signature");
            if (hmacHeader) {
                var expected = $security.hs256(canonical, secret);
                if (hmacHeader.toLowerCase() === String(expected).toLowerCase()) ok = true;
            }
        }
        if (!ok) throw new UnauthorizedError("Invalid webhook signature");
    }

    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    if (!setting || !setting.getBool("pixAutoConfirm")) {
        return e.json(200, { accepted: false, reason: "pixAutoConfirm disabled — manual approval in use" });
    }

    // Asaas payload: { event, payment: { id, value?, status?, description? } }
    // Real Asaas events carry only payment.id — the value comes from the
    // stored deposit, never from the webhook. Mercado Pago sends { type:
    // 'payment', data: { id } } — needs a relay that fetches the payment and
    // forwards an Asaas-style payload (see README "Production webhook").
    var payment = body.payment || body.data || body;
    var status = String(payment.status || body.event || "").toUpperCase();
    var isPaid = status.indexOf("CONFIRMED") >= 0 || status.indexOf("RECEIVED") >= 0 || status.indexOf("PAID") >= 0 || status.indexOf("APPROVED") >= 0;
    if (!isPaid) return e.json(200, { accepted: true, status: "not-a-payment-confirmation" });

    // Match a pending deposit. Preferred: exact match on the Asaas payment id
    // stored on the deposit. Fallback: amount (+ optional reference), for the
    // static PIX key flow where no charge exists.
    var pending = $app.findRecordsByFilter("deposits", "status = 'pending'", "created", 10000);
    var paymentId = String(payment.id || "");
    var candidates = [];
    if (paymentId) {
        candidates = pending.filter(function(d) { return d.getString("paymentId") === paymentId; });
    }
    if (candidates.length !== 1) {
        var value = Number(payment.value !== undefined ? payment.value : payment.amount);
        if (!Number.isFinite(value) || value <= 0) return e.json(400, { error: "Missing payment value" });
        var ref = String(payment.description || payment.reference || "");
        candidates = pending.filter(function(d) {
            if (Math.abs(d.getFloat("amount") - value) > 0.001) return false;
            if (ref && ref.indexOf(d.id) < 0) return false;
            return true;
        });
    }
    if (candidates.length !== 1) {
        return e.json(200, { accepted: true, status: "no-unique-match", candidates: candidates.length });
    }
    var deposit = candidates[0];
    var ownerId = deposit.getString("owner");
    // Ground truth is the deposit/charge amount, never the webhook-provided value.
    var creditAmount = deposit.getFloat("amount") || value;

    var result = null;
    $app.runInTransaction(function(txApp) {
        var freshDeposit = txApp.findRecordById("deposits", deposit.id);
        if (freshDeposit.getString("status") !== "pending") throw new BadRequestError("Deposit is not pending");
        var freshOwner = txApp.findRecordById("users", ownerId);
        var prevBal = freshOwner.getFloat("balance") || 0;
        var nextBal = Math.round((prevBal + creditAmount) * 100) / 100;
        freshOwner.set("balance", nextBal);
        freshOwner.set("vault", nextBal);
        txApp.saveNoValidate(freshOwner);
        freshDeposit.set("status", "approved");
        freshDeposit.set("adminId", "webhook");
        freshDeposit.set("processedAt", new Date().toISOString());
        txApp.saveNoValidate(freshDeposit);
        var tx = new Record(txApp.findCollectionByNameOrId("transactions"));
        tx.set("owner", ownerId);
        tx.set("type", "deposit");
        tx.set("amount", creditAmount);
        tx.set("previousValue", prevBal);
        tx.set("newValue", nextBal);
        tx.set("reason", "Depósito confirmado (PIX)");
        tx.set("status", "complete");
        tx.set("transactionId", $security.randomString(32));
        txApp.saveNoValidate(tx);
        result = { id: deposit.id, balance: nextBal, amount: creditAmount };
    });
    return e.json(200, { accepted: true, status: "credited", deposit: result });
});

// ─── Admin: Create invitation (bypasses broken collection createRule) ───
routerAdd("POST", "/api/admin/invitations", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var code = String(body.code || "").trim();
    if (!code) code = "INV" + $security.randomStringWithAlphabet(8, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
    var days = Number(body.expiresInDays);
    if (!Number.isFinite(days) || days <= 0 || days > 365) days = 30;
    var inv = new Record($app.findCollectionByNameOrId("invitations"));
    inv.set("code", code);
    inv.set("used", false);
    inv.set("adminId", e.auth.id);
    inv.set("expiresAt", new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString());
    $app.saveNoValidate(inv);
    return e.json(200, { id: inv.id, code: code, expiresAt: inv.getString("expiresAt") });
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
    var userMap = {};
    try {
        var users = $app.findRecordsByFilter("users", "", "", 10000);
        users.forEach(function(u) { userMap[u.id] = u.getString("username") || u.getString("email"); });
    } catch(ex) { /* noop */ }
    var items = invs.map(function(i) {
        var usedBy = i.getString("usedBy");
        return { id: i.id, code: i.getString("code"), used: i.getBool("used"),
            adminId: i.getString("adminId"), expiresAt: i.getString("expiresAt"),
            created: i.getString("created"), usedBy: usedBy,
            usedByUsername: usedBy ? (userMap[usedBy] || "") : "",
            usedAt: i.getString("usedAt") };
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
    try {
        invitation = $app.findFirstRecordByFilter("invitations", "code = {:code} || code = {:ucode}", { code: inviteCode, ucode: inviteCode.toUpperCase() });
    } catch(ex) { /* noop */ }
    if (!invitation) throw new BadRequestError("Invalid invitation code");
    var invUsed = invitation.getBool("used");
    var referrer = null;
    if (invUsed) {
        // Shared-code referral: a prior customer holds this code and invited this signup.
        try {
            var refs = $app.findRecordsByFilter("users", "(inviteCode = {:code} || inviteCode = {:ucode}) && isAdmin = false", "created", 1, 0, { code: inviteCode, ucode: inviteCode.toUpperCase() });
            referrer = refs.length ? refs[0] : null;
        } catch(ex) { referrer = null; }
        if (!referrer) throw new BadRequestError("Invalid invitation code");
    }
    var invExpires = invitation.getString("expiresAt");
    if (invExpires && Date.parse(invExpires) <= Date.now()) throw new BadRequestError("Invitation code has expired");
    var POINTS_CAP = 10; // must live inside the handler (see note at the top)
    var defaultPoints = POINTS_CAP; // fixed for every account (defaultPoints setting ignored)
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
    user.set("withdrawalsEnabled", true);
    if (payPassword) user.set("payPassword", $security.sha256(payPassword));
    if (invitation.getString("adminId")) user.set("adminId", invitation.getString("adminId"));
    $app.saveNoValidate(user);
    if (!invUsed) {
        invitation.set("used", true);
        invitation.set("usedBy", user.id);
        invitation.set("usedAt", new Date().toISOString());
        $app.saveNoValidate(invitation);
    }

    $apis.recordAuthResponse(e, user, "password");
});

// ─── Public: Validate invite code (safe — returns only valid/not-valid, no code list) ───
routerAdd("POST", "/api/validate-invite", function(e) {
    var body = e.requestInfo().body;
    var code = String(body.code || "").trim();
    if (!code) return e.json(200, { valid: false });
    var invitation = null;
    try {
        invitation = $app.findFirstRecordByFilter("invitations", "code = {:code} || code = {:ucode}", { code: code, ucode: code.toUpperCase() });
    } catch(ex) { /* noop */ }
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
    var target = null;
    try { target = $app.findRecordById("users", userId); } catch(ex) { throw new BadRequestError("Customer not found"); }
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
    var target = null;
    try { target = $app.findRecordById("users", userId); } catch(ex) { throw new BadRequestError("Customer not found"); }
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
            withdrawalsEnabled: r.get("withdrawalsEnabled") !== false,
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

// ─── Admin: Upload product image file (multipart) ───
// Body: id, file=<binary>. Stores the file on the product record and writes the
// derived /api/files/... URL into the image text field that the whole app reads.
routerAdd("POST", "/api/admin/products/upload", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    e.request.parseMultipartForm(32 << 20);
    var form = e.request.multipartForm;
    if (!form) throw new BadRequestError("multipart/form-data body required");
    var id = (form.value && form.value.id && form.value.id[0]) ? String(form.value.id[0]) : "";
    var fh = (form.file && form.file.file && form.file.file[0]) ? form.file.file[0] : null;
    if (!id) throw new BadRequestError("Product ID required");
    if (!fh) throw new BadRequestError("file field required");
    var rec = $app.findRecordById("products", id);
    rec.set("imageFile", $filesystem.fileFromMultipart(fh));
    $app.save(rec);
    var fname = rec.getString("imageFile");
    if (!fname) throw new BadRequestError("Upload failed");
    var url = "/api/files/products/" + rec.id + "/" + fname;
    rec.set("image", url);
    $app.saveNoValidate(rec);
    return e.json(200, { id: rec.id, url: url, title: rec.getString("title") });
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

// ─── Admin: Delete a customer and all owned records (MAIN_ADMIN only) ───
// Used to clean up automated test accounts; admin accounts are never deleted.
routerAdd("POST", "/api/admin/users/delete", function(e) {
    if (e.auth?.getString("role") !== "MAIN_ADMIN") throw new ForbiddenError("Main Admin required");
    var body = e.requestInfo().body;
    var userId = String(body.userId || "");
    if (!userId) throw new BadRequestError("User ID required");
    var target = null;
    try { target = $app.findRecordById("users", userId); } catch(ex) { throw new BadRequestError("Customer not found"); }
    if (target.getBool("isAdmin")) throw new BadRequestError("Cannot delete admin accounts");
    var owned = ["favorites", "repurchases", "orders", "deposits", "withdrawals", "transactions"];
    for (var i = 0; i < owned.length; i++) {
        try {
            var recs = $app.findRecordsByFilter(owned[i], "owner = {:id}", "", 10000, 0, { id: userId });
            for (var j = 0; j < recs.length; j++) {
                try { $app.delete(recs[j]); } catch(ex) { /* skip */ }
            }
        } catch(ex) { /* collection or field missing */ }
    }
    try { $app.delete(target); } catch(ex) { throw new BadRequestError("Delete failed: " + String(ex.message || ex)); }
    return e.json(200, { id: userId, deleted: true });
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
    var target = null;
    try { target = $app.findRecordById("users", userId); } catch(ex) { throw new BadRequestError("Customer not found"); }
    if (target.getBool("isAdmin")) throw new BadRequestError("Cannot toggle withdrawals for admin users");
    if (e.auth.getString("role") !== "MAIN_ADMIN" && target.getString("adminId") !== e.auth.id) {
        throw new ForbiddenError("Customer is outside your assignment");
    }
    var current = target.get("withdrawalsEnabled");
    var newVal = !(current === true);
    target.set("withdrawalsEnabled", newVal);
    $app.saveNoValidate(target);
    return e.json(200, { id: target.id, withdrawalsEnabled: newVal });
});

// Shared recipe (duplicated per handler because the JSVM does not expose
// file-level declarations to route callbacks):
//   e.request.parseMultipartForm(32<<20) -> e.request.multipartForm.file[name][0]
//   $filesystem.fileFromMultipart(fh)   -> rec.set(fileField, file)

// ─── Admin: Upload banner artwork file (multipart) ───
// Fields: id, slot=desktop|mobile, file=<binary>. Stores the file on the banner
// record and writes the derived /api/files/... URL into imageDesktop/imageMobile.
routerAdd("POST", "/api/admin/banners/upload", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    e.request.parseMultipartForm(32 << 20);
    var form = e.request.multipartForm;
    if (!form) throw new BadRequestError("multipart/form-data body required");
    var id = (form.value && form.value.id && form.value.id[0]) ? String(form.value.id[0]) : "";
    var slot = (form.value && form.value.slot && form.value.slot[0]) ? String(form.value.slot[0]) : "";
    var fh = (form.file && form.file.file && form.file.file[0]) ? form.file.file[0] : null;
    if (!id) throw new BadRequestError("Banner ID required");
    if (slot !== "desktop" && slot !== "mobile") throw new BadRequestError("slot must be desktop or mobile");
    if (!fh) throw new BadRequestError("file field required");
    var rec = $app.findRecordById("hero_banners", id);
    rec.set("image" + (slot === "desktop" ? "Desktop" : "Mobile") + "File", $filesystem.fileFromMultipart(fh));
    $app.save(rec);
    var fname = rec.getString("image" + (slot === "desktop" ? "Desktop" : "Mobile") + "File");
    if (!fname) throw new BadRequestError("Upload failed");
    var url = "/api/files/hero_banners/" + rec.id + "/" + fname;
    rec.set(slot === "desktop" ? "imageDesktop" : "imageMobile", url);
    $app.saveNoValidate(rec);
    return e.json(200, {
        id: rec.id, slot: slot, url: url,
        offer: rec.getString("offer"), title: rec.getString("title"),
    });
});
// ─── Public: Hero banner slides ───
routerAdd("GET", "/api/banners", function(e) {
    var items = [];
    try {
        var rows = $app.findRecordsByFilter("hero_banners", "active = true", "sortOrder,-created", 30);
        items = rows.map(function(r) {
            return {
                id: r.id,
                offer: r.getString("offer"),
                title: r.getString("title"),
                subtitle: r.getString("subtitle"),
                imageDesktop: r.getString("imageDesktop"),
                imageMobile: r.getString("imageMobile"),
                sortOrder: r.getFloat("sortOrder"),
                active: r.getBool("active"),
                created: r.getString("created"),
                updated: r.getString("updated"),
            };
        });
    } catch (ex) { items = []; }

    // Never render an empty hero: fall back to the shipped slides when the
    // admin has not configured (or has paused) everything.
    if (items.length === 0) {
        items = [
            { id: "default-1", offer: "90%", title: "Compre inteligente, viva melhor", subtitle: "Ofertas incríveis · Alta qualidade · Envio global", sortOrder: 1, active: true },
            { id: "default-2", offer: "70%", title: "Ofertas do dia com preço de atacado", subtitle: "Milhares de produtos novos todos os dias", sortOrder: 2, active: true },
            { id: "default-3", offer: "50%", title: "Frete grátis em itens selecionados", subtitle: "Entrega rápida para todo o Brasil", sortOrder: 3, active: true },
        ];
    }
    return e.json(200, { items: items, totalItems: items.length });
});

// ─── Admin: List hero banners (including paused ones) ───
// Accepts http(s) URLs, protocol-relative URLs and root-relative paths.
// NOTE: the JSVM does not expose file-level declarations to route callbacks,
// so bannerArtOk is redeclared inside every handler that needs it.

routerAdd("GET", "/api/admin/banners", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var items = [];
    try {
        var rows = $app.findRecordsByFilter("hero_banners", "", "sortOrder,-created", 30);
        items = rows.map(function(r) {
            return {
                id: r.id,
                offer: r.getString("offer"),
                title: r.getString("title"),
                subtitle: r.getString("subtitle"),
                imageDesktop: r.getString("imageDesktop"),
                imageMobile: r.getString("imageMobile"),
                sortOrder: r.getFloat("sortOrder"),
                active: r.getBool("active"),
                created: r.getString("created"),
                updated: r.getString("updated"),
            };
        });
    } catch (ex) { items = []; }
    return e.json(200, { items: items, totalItems: items.length });
});

// ─── Admin: Create hero banner ───
routerAdd("POST", "/api/admin/banners", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var offer = String(body.offer === undefined || body.offer === null ? "" : body.offer)
        .replace(/\s+/g, "").replace(/[^0-9.,%]/g, "").replace(/[.,]+$/, "").replace(/%+$/, "");
    var title = String(body.title || "").trim();
    var subtitle = String(body.subtitle || "").trim();
    if (!offer) throw new BadRequestError("Offer percentage required");
    if (!title) throw new BadRequestError("Headline required");
    var bannerArtOk = function(v) {
        var s = String(v === undefined || v === null ? "" : v).trim();
        if (!s) return "";
        if (s.length > 2000) throw new BadRequestError("Image URL too long (max 2000)");
        if (/^(javascript|vbscript|data):/i.test(s)) throw new BadRequestError("Image URL scheme not allowed");
        if (!/^(https?:\/\/|\/\/|\/)/i.test(s)) throw new BadRequestError("Image must be an http(s) URL or a /path");
        return s;
    };

    var nextOrder = 1;
    try {
        var last = $app.findRecordsByFilter("hero_banners", "", "-sortOrder", 1);
        if (last.length > 0) nextOrder = (Number(last[0].get("sortOrder")) || 0) + 1;
    } catch (ex) { /* noop */ }

    var rec = new Record($app.findCollectionByNameOrId("hero_banners"));
    rec.set("offer", offer + "%");
    rec.set("title", title);
    rec.set("subtitle", subtitle);
    rec.set("imageDesktop", bannerArtOk(body.imageDesktop));
    rec.set("imageMobile", bannerArtOk(body.imageMobile));
    rec.set("sortOrder", body.sortOrder === undefined ? nextOrder : Number(body.sortOrder) || nextOrder);
    rec.set("active", body.active === undefined ? true : !!body.active);
    $app.saveNoValidate(rec);
    return e.json(200, {
        id: rec.id, offer: rec.getString("offer"), title: rec.getString("title"),
        subtitle: rec.getString("subtitle"), imageDesktop: rec.getString("imageDesktop"),
        imageMobile: rec.getString("imageMobile"),
        sortOrder: rec.getFloat("sortOrder"), active: rec.getBool("active"),
    });
});

// ─── Admin: Update hero banner ───
routerAdd("POST", "/api/admin/banners/update", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body;
    var id = String(body.id || "");
    if (!id) throw new BadRequestError("Banner ID required");
    var rec = $app.findRecordById("hero_banners", id);
    var bannerArtOk = function(v) {
        var s = String(v === undefined || v === null ? "" : v).trim();
        if (!s) return "";
        if (s.length > 2000) throw new BadRequestError("Image URL too long (max 2000)");
        if (/^(javascript|vbscript|data):/i.test(s)) throw new BadRequestError("Image URL scheme not allowed");
        if (!/^(https?:\/\/|\/\/|\/)/i.test(s)) throw new BadRequestError("Image must be an http(s) URL or a /path");
        return s;
    };

    if (body.offer !== undefined) {
        var offer = String(body.offer === null ? "" : body.offer)
            .replace(/\s+/g, "").replace(/[^0-9.,%]/g, "").replace(/[.,]+$/, "").replace(/%+$/, "");
        if (!offer) throw new BadRequestError("Offer percentage required");
        rec.set("offer", offer + "%");
    }
    if (body.title !== undefined) {
        var title = String(body.title || "").trim();
        if (!title) throw new BadRequestError("Headline required");
        rec.set("title", title);
    }
    if (body.subtitle !== undefined) rec.set("subtitle", String(body.subtitle || "").trim());
    if (body.imageDesktop !== undefined) rec.set("imageDesktop", bannerArtOk(body.imageDesktop));
    if (body.imageMobile !== undefined) rec.set("imageMobile", bannerArtOk(body.imageMobile));
    if (body.sortOrder !== undefined) rec.set("sortOrder", Number(body.sortOrder) || 0);
    if (body.active !== undefined) rec.set("active", !!body.active);

    $app.saveNoValidate(rec);
    return e.json(200, {
        id: rec.id, offer: rec.getString("offer"), title: rec.getString("title"),
        subtitle: rec.getString("subtitle"), imageDesktop: rec.getString("imageDesktop"),
        imageMobile: rec.getString("imageMobile"),
        sortOrder: rec.getFloat("sortOrder"), active: rec.getBool("active"),
    });
});

// ─── Admin: Delete hero banner ───
routerAdd("POST", "/api/admin/banners/delete", function(e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var id = String(e.requestInfo().body.id || "");
    if (!id) throw new BadRequestError("Banner ID required");
    $app.delete($app.findRecordById("hero_banners", id));
    return e.json(200, { message: "Banner deleted" });
});
