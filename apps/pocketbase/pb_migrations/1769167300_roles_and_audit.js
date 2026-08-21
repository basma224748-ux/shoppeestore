/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const users = app.findCollectionByNameOrId("users");
        users.fields.add(
            new SelectField({ name: "role", maxSelect: 1, values: ["MAIN_ADMIN", "ADMIN", "CUSTOMER"] }),
            new BoolField({ name: "active" }),
        );
        const mainAdmin = app.findFirstRecordByData("users", "email", "admin@shopmarket.com");
        if (mainAdmin) {
            mainAdmin.set("role", "MAIN_ADMIN");
            mainAdmin.set("active", true);
            app.save(mainAdmin);
        }
        app.save(users);

        const auditLogs = new Collection({
            type: "base",
            name: "audit_logs",
            listRule: "@request.auth.role = 'MAIN_ADMIN'",
            viewRule: "@request.auth.role = 'MAIN_ADMIN'",
            createRule: "@request.auth.role = 'MAIN_ADMIN'",
            updateRule: "@request.auth.role = 'MAIN_ADMIN'",
            deleteRule: "@request.auth.role = 'MAIN_ADMIN'",
            fields: [
                { name: "admin", type: "relation", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: false },
                { name: "action", type: "text", required: true, max: 100 },
                { name: "target", type: "text", max: 200 },
                { name: "previousValue", type: "json" },
                { name: "newValue", type: "json" },
                { name: "reason", type: "text", max: 500 },
                { name: "transactionId", type: "text", max: 80 },
                { name: "result", type: "text", max: 40 },
                { name: "created", type: "autodate", onCreate: true },
            ],
        });
        app.save(auditLogs);
    },
    (app) => {
        try {
            app.delete(app.findCollectionByNameOrId("audit_logs"));
        } catch (e) {
            void e;
        }
    },
);
