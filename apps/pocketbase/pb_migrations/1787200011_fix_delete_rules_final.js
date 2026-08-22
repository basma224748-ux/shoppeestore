/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        try {
            const products = app.findCollectionByNameOrId("products");
            products.deleteRule = "@request.auth.id != ''";
            app.save(products);
        } catch(e) {}

        try {
            const categories = app.findCollectionByNameOrId("categories");
            categories.deleteRule = "@request.auth.id != ''";
            app.save(categories);
        } catch(e) {}
    },
    (app) => {
        void app;
    },
);
