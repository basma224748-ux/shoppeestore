/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const repurchases = app.findCollectionByNameOrId("repurchases");

        // Make previousVault and newVault not required (0 is a valid value)
        const pvField = repurchases.fields.find((f) => f.name === "previousVault");
        if (pvField) {
            pvField.required = false;
            repurchases.fields.add(pvField);
        }
        const nvField = repurchases.fields.find((f) => f.name === "newVault");
        if (nvField) {
            nvField.required = false;
            repurchases.fields.add(nvField);
        }

        app.save(repurchases);
    },
    (app) => {
        // Revert: make fields required again
        const repurchases = app.findCollectionByNameOrId("repurchases");
        const pvField = repurchases.fields.find((f) => f.name === "previousVault");
        if (pvField) {
            pvField.required = true;
            repurchases.fields.add(pvField);
        }
        const nvField = repurchases.fields.find((f) => f.name === "newVault");
        if (nvField) {
            nvField.required = true;
            repurchases.fields.add(nvField);
        }
        app.save(repurchases);
    },
);
