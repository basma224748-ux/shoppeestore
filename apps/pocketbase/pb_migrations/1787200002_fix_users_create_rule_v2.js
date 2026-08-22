/// <reference path="../pb_data/types.d.ts" />

// Fix users.createRule with a real PocketBase rule expression.
// Previous migration 1787200001 used "" which PB treats as empty = no access.
// This time use "@request.auth.id = ''" which allows unauthenticated creates.
migrate(
    (app) => {
        try {
            const users = app.findCollectionByNameOrId("users");
            users.createRule = "@request.auth.id = ''";
            app.save(users);
            console.log("Fixed users.createRule to: @request.auth.id = ''");
        } catch (e) {
            console.error("Failed to fix users createRule:", e);
        }

        try {
            const withdrawals = app.findCollectionByNameOrId("withdrawals");
            withdrawals.createRule = "@request.auth.id != ''";
            app.save(withdrawals);
            console.log("Fixed withdrawals.createRule to: @request.auth.id != ''");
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
    },
);
