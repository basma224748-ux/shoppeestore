/// <reference path="../pb_data/types.d.ts" />

// Fix users.createRule = "" (empty = no one can create) so registration works.
// The hook onRecordCreateRequest handles all validation (registrationEnabled, invite code, etc.)
// So we just need to allow the API call through.
// Also ensure withdrawals createRule is set for authenticated users.
migrate(
    (app) => {
        try {
            const users = app.findCollectionByNameOrId("users");
            // Allow unauthenticated creates (registration) — the hook handles validation
            users.createRule = " ";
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
