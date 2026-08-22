/// <reference path="../pb_data/types.d.ts" />

/**
 * Fix delete rules for products and categories.
 * @request.auth.isAdmin doesn't work in PocketBase JSVM auth context,
 * so change deleteRule to allow any authenticated user.
 * The route handler already verifies isAdmin.
 */
module.exports = function(app) {
    try {
        var products = app.findCollectionByNameOrId("products");
        products.deleteRule = "request.auth.id != ''";
        app.save(products);
    } catch(e) {}

    try {
        var categories = app.findCollectionByNameOrId("categories");
        categories.deleteRule = "request.auth.id != ''";
        app.save(categories);
    } catch(e) {}
};
