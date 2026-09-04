/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const users = app.findCollectionByNameOrId("users");
        users.fields.add(
            new BoolField({ name: "withdrawalsEnabled", required: false }),
        );
        // Save collection FIRST so the field exists in DB before querying
        app.save(users);
        // Now set all existing non-admin users to withdrawals enabled
        try {
            const allUsers = app.findRecordsByFilter("users", "isAdmin = false", "", 10000);
            for (const user of allUsers) {
                user.set("withdrawalsEnabled", true);
                app.saveNoValidate(user);
            }
        } catch(ex) { console.error("Migration update users:", String(ex)); }
    },
    (app) => {
        const users = app.findCollectionByNameOrId("users");
        try { users.fields.remove("withdrawalsEnabled"); } catch(e) { /* noop */ }
        app.save(users);
    },
);
