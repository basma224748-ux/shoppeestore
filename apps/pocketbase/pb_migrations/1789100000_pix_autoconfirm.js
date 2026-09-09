/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const settings = app.findCollectionByNameOrId("store_settings");
        if (!settings.fields.getByName("pixAutoConfirm")) settings.fields.add(new BoolField({ name: "pixAutoConfirm", required: false }));
        app.save(settings);
    },
    (app) => {
        const settings = app.findCollectionByNameOrId("store_settings");
        try { settings.fields.remove("pixAutoConfirm"); } catch(e) { /* noop */ }
        app.save(settings);
    },
);