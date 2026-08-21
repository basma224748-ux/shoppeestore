/// <reference path="../pb_data/types.d.ts" />

// Add 'processed' to the withdrawals status select field.
// Handles both cases: field exists normally, or was left broken by a prior failed migration.
migrate(
    (app) => {
        const withdrawals = app.findCollectionByNameOrId("withdrawals");

        // Check if status field exists; if not, it was removed by the broken 1787000002
        try {
            withdrawals.fields.remove("status");
        } catch (e) {
            // field already removed, that's fine
        }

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

        try {
            withdrawals.fields.remove("status");
        } catch (e) {
            // ok
        }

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
