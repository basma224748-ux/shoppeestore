/// <reference path="../pb_data/types.d.ts" />

// Fix users.createRule: original was "" (empty = no one can create, blocking registration).
// The onRecordCreateRequest hook handles all validation (registrationEnabled, invite code, etc.)
// so we just need to allow the API call through.
// Also re-assert withdrawals createRule for authenticated users.
migrate(
    (app) => {
        try {
            const users = app.findCollectionByNameOrId("users");
            // Allow unauthenticated creates (registration) — the hook handles validation
            users.createRule = "@request.auth.id = ''";
            app.save(users);
        } catch (e) {
            console.error("Failed to fix users createRule:", e);
        }

        try {
            const withdrawals = app.findCollectionByNameOrId("withdrawals");
            withdrawals.createRule = "@request.auth.id != ''";
            app.save(withdrawals);
        } catch (e) {
            console.error("Failed to fix withdrawals createRule:", e);
        }
    },
    (app) => {
        try {
            const users = app.findCollectionByNameOrId("users");
            users.createRule = "";
            app.save(users);
        } catch (e) { void e; }
        try {
            const withdrawals = app.findCollectionByNameOrId("withdrawals");
            withdrawals.createRule = "@request.auth.id != ''";
            app.save(withdrawals);
        } catch (e) { void e; }
    },
);
