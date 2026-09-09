/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const products = app.findCollectionByNameOrId("products");
        if (!products.fields.getByName("variations")) products.fields.add(new TextField({ name: "variations", max: 1000, required: false }));
        if (!products.fields.getByName("imageFile")) products.fields.add(new FileField({
            name: "imageFile",
            maxSelect: 1,
            maxSize: 5242880,
            mimeTypes: ["image/png", "image/jpeg", "image/webp", "image/gif"],
        }));
        app.save(products);

        const orders = app.findCollectionByNameOrId("orders");
        if (!orders.fields.getByName("variation")) orders.fields.add(new TextField({ name: "variation", max: 200, required: false }));
        app.save(orders);
    },
    (app) => {
        const products = app.findCollectionByNameOrId("products");
        try { products.fields.remove("variations"); } catch(e) { /* noop */ }
        try { products.fields.remove("imageFile"); } catch(e) { /* noop */ }
        app.save(products);

        const orders = app.findCollectionByNameOrId("orders");
        try { orders.fields.remove("variation"); } catch(e) { /* noop */ }
        app.save(orders);
    },
);