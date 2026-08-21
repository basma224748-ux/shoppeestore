/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const tx = app.findCollectionByNameOrId("transactions");

        const pvField = tx.fields.find((f) => f.name === "previousValue");
        if (pvField) {
            pvField.required = false;
            tx.fields.add(pvField);
        }
        const nvField = tx.fields.find((f) => f.name === "newValue");
        if (nvField) {
            nvField.required = false;
            tx.fields.add(nvField);
        }

        app.save(tx);
    },
    (app) => {
        const tx = app.findCollectionByNameOrId("transactions");
        const pvField = tx.fields.find((f) => f.name === "previousValue");
        if (pvField) {
            pvField.required = true;
            tx.fields.add(pvField);
        }
        const nvField = tx.fields.find((f) => f.name === "newValue");
        if (nvField) {
            nvField.required = true;
            tx.fields.add(nvField);
        }
        app.save(tx);
    },
);
