/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const users = app.findCollectionByNameOrId("users");
        const orders = app.findCollectionByNameOrId("orders");
        users.fields.add(new NumberField({ name: "vault" }));
        app.save(users);

        const repurchases = new Collection({
            type: "base",
            name: "repurchases",
            listRule: "@request.auth.id != '' && (@request.auth.role = 'MAIN_ADMIN' || @request.auth.id = owner || (@request.auth.role = 'ADMIN' && @request.auth.id = owner.adminId))",
            viewRule: "@request.auth.id != '' && (@request.auth.role = 'MAIN_ADMIN' || @request.auth.id = owner || (@request.auth.role = 'ADMIN' && @request.auth.id = owner.adminId))",
            createRule: "@request.auth.role = 'MAIN_ADMIN' || @request.auth.role = 'ADMIN'",
            updateRule: "@request.auth.role = 'MAIN_ADMIN' || @request.auth.role = 'ADMIN'",
            deleteRule: "@request.auth.role = 'MAIN_ADMIN'",
            fields: [
                { name: "owner", type: "relation", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
                { name: "admin", type: "relation", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: false },
                { name: "order", type: "relation", required: true, maxSelect: 1, collectionId: orders.id, cascadeDelete: false },
                { name: "amount", type: "number", required: true },
                { name: "previousVault", type: "number", required: true },
                { name: "newVault", type: "number", required: true },
                { name: "status", type: "select", maxSelect: 1, values: ["PENDING", "COMPLETED", "REJECTED"] },
                { name: "reason", type: "text", max: 500 },
                { name: "transactionId", type: "text", required: true, max: 80 },
                { name: "created", type: "autodate", onCreate: true },
            ],
            indexes: [
                "CREATE UNIQUE INDEX idx_repurchases_transaction_id ON repurchases (transactionId)",
            ],
        });
        app.save(repurchases);
    },
    (app) => {
        try {
            app.delete(app.findCollectionByNameOrId("repurchases"));
        } catch (e) {
            void e;
        }
    },
);
