/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const withdrawals = app.findCollectionByNameOrId("withdrawals");
        const statusField = withdrawals.fields.findByName("status");
        if (statusField && !statusField.values.includes("processed")) {
            statusField.values.push("processed");
            app.save(withdrawals);
        }
    },
    (app) => {
        const withdrawals = app.findCollectionByNameOrId("withdrawals");
        const statusField = withdrawals.fields.findByName("status");
        if (statusField) {
            statusField.values = statusField.values.filter(v => v !== "processed");
            app.save(withdrawals);
        }
    },
);
