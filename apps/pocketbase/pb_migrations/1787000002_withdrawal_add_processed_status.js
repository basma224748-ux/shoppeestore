/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const withdrawals = app.findCollectionByNameOrId("withdrawals");

        // Remove old status field and re-add with 'processed' included
        withdrawals.fields.remove("status");
        withdrawals.fields.add(
            new SelectField({
                name: "status",
                maxSelect: 1,
                values: ["pending", "approved", "rejected", "processed"],
            })
        );

        app.save(withdrawals);
    },
    (app) => {
        const withdrawals = app.findCollectionByNameOrId("withdrawals");

        withdrawals.fields.remove("status");
        withdrawals.fields.add(
            new SelectField({
                name: "status",
                maxSelect: 1,
                values: ["pending", "approved", "rejected"],
            })
        );

        app.save(withdrawals);
    },
);
