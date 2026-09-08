/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const settings = app.findCollectionByNameOrId("store_settings");
        if (!settings.fields.getByName("depositPixKey")) settings.fields.add(new TextField({ name: "depositPixKey", max: 200, required: false }));
        app.save(settings);
    },
    (app) => {
        const settings = app.findCollectionByNameOrId("store_settings");
        try { settings.fields.remove("depositPixKey"); } catch(e) { /* noop */ }
        app.save(settings);
    },
);