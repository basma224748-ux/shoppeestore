/// <reference path="../pb_data/types.d.ts" />
// product_reviews collection + rating/reviewsCount aggregates on products.
// Reviews are display-only (seeded by /api/admin/seed-reviews): no public
// create rule, so customers cannot write fake reviews themselves.
migrate((app) => {
    let reviews = null;
    try { reviews = app.findCollectionByNameOrId("product_reviews"); } catch (ex) { /* noop */ }
    if (!reviews) {
        const products = app.findCollectionByNameOrId("products");
        const collection = new Collection({
            name: "product_reviews",
            type: "base",
            listRule: "",
            viewRule: "",
            createRule: null,
            updateRule: null,
            deleteRule: null,
            fields: [
                { name: "product", type: "relation", required: true, collectionId: products.id, maxSelect: 1 },
                { name: "name", type: "text", required: true, max: 60 },
                { name: "rating", type: "number", required: true, min: 1, forceMax: true, max: 5, onlyInt: false },
                { name: "text", type: "text", required: true, max: 500 },
                { name: "verified", type: "bool" },
                { name: "created", type: "autodate", onCreate: true },
            ],
            indexes: [
                "CREATE UNIQUE INDEX idx_review_product_name ON product_reviews (product, name)",
                "CREATE INDEX idx_review_product_rating ON product_reviews (product, rating)",
            ],
        });
        app.save(collection);
    } else if (!reviews.fields.getByName("created")) {
        reviews.fields.add(new AutodateField({ name: "created", onCreate: true }));
        app.save(reviews);
    }

    const products = app.findCollectionByNameOrId("products");
    let changed = false;
    if (!products.fields.getByName("rating")) {
        products.fields.add(new NumberField({ name: "rating", min: 0, forceMax: true, max: 5 }));
        changed = true;
    }
    if (!products.fields.getByName("reviewsCount")) {
        products.fields.add(new NumberField({ name: "reviewsCount", min: 0 }));
        changed = true;
    }
    if (changed) app.save(products);
    console.log("migrate 1789900000: product_reviews + product rating fields ready");
}, (app) => {
    try { app.delete(app.findCollectionByNameOrId("product_reviews")); } catch (ex) { /* noop */ }
    try {
        const products = app.findCollectionByNameOrId("products");
        for (const name of ["rating", "reviewsCount"]) {
            const f = products.fields.getByName(name);
            if (f) products.fields.remove(f);
        }
        app.save(products);
    } catch (ex) { /* noop */ }
});
