/// <reference path="../pb_data/types.d.ts" />

// ═══════════════════════════════════════════
// Event hooks (collection-level middleware)
// ═══════════════════════════════════════════

const protectedCustomerFields = [
    "isAdmin", "balance", "points", "adminId", "inviteCode", "telegram", "vault", "role",
];

// Admin inactive check
onRecordAuthWithPasswordRequest(function(e) {
    if (e.record?.getBool("isAdmin") && !e.record.getBool("active")) {
        throw new ForbiddenError("This administrator account is inactive");
    }
    return e.next();
}, "users");

// Price history on product update — call e.next() first, then record history
onRecordUpdateRequest(function(e) {
    if (e.collection.name !== "products" || !e.auth?.getBool("isAdmin")) return e.next();
    var prevPrice = 0;
    try {
        var prev = $app.findRecordById("products", e.record.id);
        prevPrice = prev.getFloat("price");
    } catch(ex) { /* skip */ }
    var nextPrice = Number(e.requestInfo().body?.price);
    e.next();
    if (Number.isFinite(nextPrice) && nextPrice !== prevPrice && prevPrice > 0) {
        try {
            var history = new Record($app.findCollectionByNameOrId("price_history"));
            history.set("product", e.record.id);
            history.set("admin", e.auth.id);
            history.set("previousPrice", prevPrice);
            history.set("newPrice", nextPrice);
            history.set("reason", String(e.requestInfo().body?.priceChangeReason || ""));
            $app.save(history);
        } catch(hx) { /* price_history collection may not exist */ }
    }
}, "products");

// Customer registration validation
onRecordCreateRequest(function(e) {
    if (e.collection.name !== "users" || e.auth) return e.next();
    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    if (setting && !setting.getBool("registrationEnabled")) {
        throw new BadRequestError("Registration is currently disabled");
    }
    if (setting && setting.getBool("maintenanceMode")) {
        throw new BadRequestError("System is under maintenance.");
    }
    var body = e.requestInfo().body;
    var email = String(body.email || "").trim().toLowerCase();
    var username = String(body.username || "").trim();
    var existing = null;
    try { existing = $app.findFirstRecordByFilter("users", "email = {:email}", { email: email }); } catch(ex) { /* noop */ }
    if (existing) throw new BadRequestError("Este e-mail ja esta cadastrado.");
    existing = null;
    try { existing = $app.findFirstRecordByFilter("users", "username = {:username}", { username: username }); } catch(ex) { /* noop */ }
    if (existing) throw new BadRequestError("Este nome de usuario ja esta em uso.");
    var code = String(body.inviteCode || "").trim();
    if (!code) throw new BadRequestError("A valid invitation code is required");
    var invitation = $app.findFirstRecordByData("invitations", "code", code);
    if (!invitation || invitation.getBool("used")) throw new BadRequestError("Invalid invitation code");
    // Check invitation expiration (30-day default)
    var invExpires = invitation.getString("expiresAt");
    if (invExpires && Date.parse(invExpires) <= Date.now()) throw new BadRequestError("Invitation code has expired");
    var defaultPoints = setting ? Number(setting.getFloat("defaultPoints")) || 10 : 10;
    e.record.set("isAdmin", false);
    e.record.set("role", "CUSTOMER");
    e.record.set("active", true);
    e.record.set("balance", 0);
    e.record.set("points", defaultPoints);
    e.record.set("vault", 0);
    e.record.set("inviteCode", code);
    if (invitation.getString("adminId")) e.record.set("adminId", invitation.getString("adminId"));
    // Hash payment password before storing
    var rawPayPwd = String(body.payPassword || "");
    if (rawPayPwd) e.record.set("payPassword", $security.sha256(rawPayPwd));
    return e.next();
}, "users");

// Block direct balance/points mutation
onRecordUpdateRequest(function(e) {
    if (e.collection.name !== "users" || !e.auth?.getBool("isAdmin")) return e.next();
    var body = e.requestInfo().body;
    if (Object.prototype.hasOwnProperty.call(body, "balance") || Object.prototype.hasOwnProperty.call(body, "points")) {
        throw new ForbiddenError("Use the financial operation endpoint");
    }
    return e.next();
}, "users");

// Block customer from protected fields
onRecordUpdateRequest(function(e) {
    if (e.collection.name !== "users" || e.auth?.getBool("isAdmin")) return e.next();
    var body = e.requestInfo().body;
    for (var i = 0; i < protectedCustomerFields.length; i++) {
        if (Object.prototype.hasOwnProperty.call(body, protectedCustomerFields[i])) {
            throw new ForbiddenError("Protected fields cannot be changed by customers");
        }
    }
    return e.next();
}, "users");

// Withdrawal creation validation
onRecordCreateRequest(function(e) {
    if (e.collection.name !== "withdrawals") return e.next();
    if (!e.auth) throw new UnauthorizedError("Authentication required");
    var body = e.requestInfo().body;
    var amount = Number(body.amount);
    // 1. Validate payment password first
    var payPassword = String(body.payPassword || "");
    if (!payPassword) throw new BadRequestError("Payment password is required");
    var customer = $app.findRecordById("users", e.auth.id);
    var storedPwd = customer.getString("payPassword") || "";
    if (!storedPwd) throw new BadRequestError("Payment password not set. Please contact admin.");
    var inputHash = $security.sha256(payPassword);
    var pwdMatch = (inputHash === storedPwd);
    // Backward compat: if stored password is old plaintext (not 64-hex-char hash), compare directly and upgrade
    if (!pwdMatch && !/^[a-f0-9]{64}$/i.test(storedPwd) && payPassword === storedPwd) {
        pwdMatch = true;
        customer.set("payPassword", inputHash);
        $app.saveNoValidate(customer);
    }
    if (!pwdMatch) throw new BadRequestError("Invalid payment password");
    // 2. Check amount validity
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestError("Withdrawal amount is invalid");
    // 3. Check balance
    var balance = customer.getFloat("balance") || 0;
    if (amount > balance) throw new BadRequestError("Insufficient balance");
    // 4. Check store settings
    var setting = null;
    try { setting = $app.findFirstRecordByData("store_settings", "storeName", "Shopee"); } catch(ex) { /* noop */ }
    if (!setting?.getBool("withdrawalsEnabled")) throw new BadRequestError("Withdrawals are currently unavailable");
    var minimum = setting.getFloat("minimumWithdrawal");
    var maximum = setting.getFloat("maximumWithdrawal");
    if (minimum > 0 && amount < minimum) throw new BadRequestError("Amount below minimum");
    if (maximum > 0 && amount > maximum) throw new BadRequestError("Amount above maximum");
    e.record.set("owner", e.auth.id);
    e.record.set("amount", amount);
    e.record.set("status", "pending");
    e.record.set("transactionId", $security.randomString(32));
    e.record.set("rejectionReason", "");
    return e.next();
}, "withdrawals");

// Withdrawal rejection reason required
onRecordUpdateRequest(function(e) {
    if (e.collection.name !== "withdrawals" || !e.auth?.getBool("isAdmin")) return e.next();
    var body = e.requestInfo().body;
    if (body.status === "rejected" && !String(body.rejectionReason || "").trim()) {
        throw new BadRequestError("A rejection reason is required");
    }
    return e.next();
}, "withdrawals");

console.log("HOOKS_LOADED");
