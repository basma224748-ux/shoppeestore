/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const users = app.findCollectionByNameOrId("users");
        const invitations = app.findCollectionByNameOrId("invitations");
        const products = app.findCollectionByNameOrId("products");
        const orders = app.findCollectionByNameOrId("orders");

        users.fields.add(
            new RelationField({ name: "adminId", collectionId: users.id, maxSelect: 1, cascadeDelete: false }),
        );
        invitations.fields.add(
            new RelationField({ name: "adminId", collectionId: users.id, maxSelect: 1, cascadeDelete: false }),
        );
        products.fields.add(
            new TextField({ name: "sku", max: 80 }),
            new TextField({ name: "slug", max: 180 }),
            new TextField({ name: "productUrl", max: 500 }),
        );
        orders.fields.add(
            new TextField({ name: "purchaseKey", max: 200 }),
            new TextField({ name: "transactionId", max: 80 }),
        );
        orders.createRule = "@request.auth.isAdmin = true";
        orders.updateRule = "@request.auth.isAdmin = true";
        orders.indexes = [
            "CREATE UNIQUE INDEX idx_orders_purchase_key ON orders (purchaseKey)",
        ];

        const transactions = new Collection({
            type: "base",
            name: "transactions",
            listRule: "@request.auth.id != '' && (@request.auth.isAdmin = true || @request.auth.id = owner)",
            viewRule: "@request.auth.id != '' && (@request.auth.isAdmin = true || @request.auth.id = owner)",
            createRule: "@request.auth.isAdmin = true",
            updateRule: "@request.auth.isAdmin = true",
            deleteRule: "@request.auth.isAdmin = true",
            fields: [
                { name: "owner", type: "relation", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
                { name: "admin", type: "relation", maxSelect: 1, collectionId: users.id, cascadeDelete: false },
                { name: "type", type: "text", required: true, max: 60 },
                { name: "amount", type: "number" },
                { name: "previousValue", type: "number" },
                { name: "newValue", type: "number" },
                { name: "reason", type: "text", max: 500 },
                { name: "status", type: "text", max: 40 },
                { name: "transactionId", type: "text", required: true, max: 80 },
                { name: "created", type: "autodate", onCreate: true },
            ],
            indexes: [
                "CREATE UNIQUE INDEX idx_transactions_transaction_id ON transactions (transactionId)",
            ],
        });
        app.save(users);
        app.save(invitations);
        app.save(products);
        app.save(orders);
        app.save(transactions);
    },
    (app) => {
        try {
            app.delete(app.findCollectionByNameOrId("transactions"));
        } catch (e) {
            void e;
        }
    },
);
