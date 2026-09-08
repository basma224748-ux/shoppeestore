/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        // Idempotent: skip if a partially-applied earlier deploy already created it.
        let favorites = null;
        try { favorites = app.findCollectionByNameOrId("favorites"); } catch(e) { favorites = null; }
        if (favorites) { console.log("migrate 1788600000: favorites already exists, skipping"); return; }

        const users = app.findCollectionByNameOrId("users");
        const products = app.findCollectionByNameOrId("products");
        favorites = new Collection({
            type: "base",
            name: "favorites",
            listRule: "@request.auth.id != '' && owner = @request.auth.id",
            viewRule: "@request.auth.id != '' && owner = @request.auth.id",
            createRule: null,
            updateRule: null,
            deleteRule: null,
            fields: [
                { name: "owner", type: "relation", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
                { name: "product", type: "relation", required: true, maxSelect: 1, collectionId: products.id, cascadeDelete: true },
                { name: "created", type: "autodate", onCreate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX idx_favorites_owner_product ON favorites (owner, product)"],
        });
        app.save(favorites);
    },
    (app) => {
        try { app.deleteCollection("favorites"); } catch(e) { /* noop */ }
    },
);