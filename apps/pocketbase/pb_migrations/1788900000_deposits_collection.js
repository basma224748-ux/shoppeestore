/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const users = app.findCollectionByNameOrId("users");

        const deposits = new Collection({
            type: "base",
            name: "deposits",
            listRule: "@request.auth.id != '' && (@request.auth.id = owner || @request.auth.isAdmin = true)",
            viewRule: "@request.auth.id != '' && (@request.auth.id = owner || @request.auth.isAdmin = true)",
            createRule: "@request.auth.id != ''",
            updateRule: "@request.auth.isAdmin = true",
            deleteRule: "@request.auth.isAdmin = true",
            fields: [
                { name: "owner", type: "relation", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
                { name: "amount", type: "number", required: true },
                { name: "method", type: "text", max: 60 },
                { name: "pixKey", type: "text", max: 200 },
                { name: "status", type: "select", maxSelect: 1, values: ["pending", "approved", "rejected"] },
                { name: "rejectionReason", type: "text", max: 300 },
                { name: "adminId", type: "text", max: 100 },
                { name: "processedAt", type: "text", max: 50 },
                { name: "created", type: "autodate", onCreate: true },
            ],
        });
        app.save(deposits);
    },
    (app) => {
        try {
            app.delete(app.findCollectionByNameOrId("deposits"));
        } catch (e) {
            void e;
        }
    },
);