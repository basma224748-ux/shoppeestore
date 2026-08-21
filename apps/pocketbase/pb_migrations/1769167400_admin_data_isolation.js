/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const users = app.findCollectionByNameOrId("users");
        const orders = app.findCollectionByNameOrId("orders");
        const withdrawals = app.findCollectionByNameOrId("withdrawals");
        const transactions = app.findCollectionByNameOrId("transactions");

        const userScope = "@request.auth.role = 'MAIN_ADMIN' || @request.auth.id = id || (@request.auth.role = 'ADMIN' && @request.auth.id = adminId)";
        const ownerScope = "@request.auth.role = 'MAIN_ADMIN' || @request.auth.id = owner || (@request.auth.role = 'ADMIN' && @request.auth.id = owner.adminId)";

        users.listRule = `@request.auth.id != '' && (${userScope})`;
        users.viewRule = `@request.auth.id != '' && (${userScope})`;
        orders.listRule = `@request.auth.id != '' && (${ownerScope})`;
        orders.viewRule = `@request.auth.id != '' && (${ownerScope})`;
        withdrawals.listRule = `@request.auth.id != '' && (${ownerScope})`;
        withdrawals.viewRule = `@request.auth.id != '' && (${ownerScope})`;
        transactions.listRule = `@request.auth.id != '' && (${ownerScope})`;
        transactions.viewRule = `@request.auth.id != '' && (${ownerScope})`;

        app.save(users);
        app.save(orders);
        app.save(withdrawals);
        app.save(transactions);
    },
    (app) => {
        void app;
    },
);
