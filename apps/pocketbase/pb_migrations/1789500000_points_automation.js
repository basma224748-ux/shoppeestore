/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const settings = app.findCollectionByNameOrId("store_settings");
        if (!settings.fields.getByName("pointsPerReais")) settings.fields.add(new NumberField({ name: "pointsPerReais" }));   // 1 point redeemed = R$N balance
        if (!settings.fields.getByName("purchasePointsStep")) settings.fields.add(new NumberField({ name: "purchasePointsStep" })); // 1 point per R$N spent
        if (!settings.fields.getByName("referralBonusPoints")) settings.fields.add(new NumberField({ name: "referralBonusPoints" })); // points per referred signup
        app.save(settings);
        const setting = app.findFirstRecordByData("store_settings", "storeName", "Shopee");
        if (setting) {
            setting.set("pointsPerReais", setting.get("pointsPerReais") || 1);
            setting.set("purchasePointsStep", setting.get("purchasePointsStep") || 10);
            setting.set("referralBonusPoints", setting.get("referralBonusPoints") || 20);
            app.save(setting);
        }
    },
    (app) => {
        const settings = app.findCollectionByNameOrId("store_settings");
        try { settings.fields.remove("pointsPerReais"); } catch(e) { /* noop */ }
        try { settings.fields.remove("purchasePointsStep"); } catch(e) { /* noop */ }
        try { settings.fields.remove("referralBonusPoints"); } catch(e) { /* noop */ }
        app.save(settings);
    },
);