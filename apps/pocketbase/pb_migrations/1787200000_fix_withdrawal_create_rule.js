migrate(
    (app) => {
        const withdrawals = app.findCollectionByNameOrId("withdrawals");
        withdrawals.createRule = "@request.auth.id != ''";
        app.save(withdrawals);
    },
    (app) => {
        void app;
    },
);
