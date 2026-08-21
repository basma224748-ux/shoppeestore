/// <reference path="../pb_data/types.d.ts" />

// This migration's original version used findByName which crashed PB.
// It is recorded as pending in the DB. This working version lets PB
// finally succeed and unblock startup.
migrate(
    (app) => {
        const withdrawals = app.findCollectionByNameOrId("withdrawals");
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
