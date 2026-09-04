/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const users = app.findCollectionByNameOrId("users");
        users.fields.add(
            new BoolField({ name: "withdrawalsEnabled", required: false }),
        );
        // Default all existing users to withdrawals enabled
        const allUsers = app.findRecordsByFilter("users", "isAdmin = false && (withdrawalsEnabled = null || withdrawalsEnabled = '')", "", 10000);
        for (const user of allUsers) {
            user.set("withdrawalsEnabled", true);
            app.saveNoValidate(user);
        }
        app.save(users);
    },
    (app) => {
        // Rollback: remove field
        const users = app.findCollectionByNameOrId("users");
        try { users.fields.remove("withdrawalsEnabled"); } catch(e) { /* noop */ }
        app.save(users);
    },
);
