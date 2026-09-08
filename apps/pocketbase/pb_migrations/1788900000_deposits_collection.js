/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        // Idempotent: skip if a partially-applied earlier deploy already created it.
        let deposits = null;
        try { deposits = app.findCollectionByNameOrId("deposits"); } catch(e) { deposits = null; }
        if (deposits) { console.log("migrate 1788900000: deposits already exists, skipping"); return; }

        const users = app.findCollectionByNameOrId("users");

        deposits = new Collection({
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
        try { app.delete(app.findCollectionByNameOrId("deposits")); } catch (e) { void e; }
    },
);