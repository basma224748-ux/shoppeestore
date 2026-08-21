/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const products = app.findCollectionByNameOrId("products");
        const users = app.findCollectionByNameOrId("users");
        const priceHistory = new Collection({
            type: "base",
            name: "price_history",
            listRule: "@request.auth.isAdmin = true",
            viewRule: "@request.auth.isAdmin = true",
            createRule: "@request.auth.isAdmin = true",
            updateRule: "@request.auth.isAdmin = true",
            deleteRule: "@request.auth.isAdmin = true",
            fields: [
                { name: "product", type: "relation", required: true, maxSelect: 1, collectionId: products.id, cascadeDelete: false },
                { name: "admin", type: "relation", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: false },
                { name: "previousPrice", type: "number", required: true },
                { name: "newPrice", type: "number", required: true },
                { name: "reason", type: "text", max: 500 },
                { name: "created", type: "autodate", onCreate: true },
            ],
        });
        app.save(priceHistory);
    },
    (app) => {
        try {
            app.delete(app.findCollectionByNameOrId("price_history"));
        } catch (e) {
            void e;
        }
    },
);
