/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const settings = app.findCollectionByNameOrId("store_settings");
        settings.fields.add(
            new NumberField({ name: "pointsPerReais" }),          // 1 point redeemed = R$N balance
            new NumberField({ name: "purchasePointsStep" }),      // 1 point per R$N spent
            new NumberField({ name: "referralBonusPoints" }),     // points granted per referred signup
        );
        const setting = app.findFirstRecordByData("store_settings", "storeName", "Shopee");
        if (setting) {
            setting.set("pointsPerReais", 1);
            setting.set("purchasePointsStep", 10);
            setting.set("referralBonusPoints", 20);
            app.save(setting);
        }
        app.save(settings);
    },
    (app) => {
        const settings = app.findCollectionByNameOrId("store_settings");
        try { settings.fields.remove("pointsPerReais"); } catch(e) { /* noop */ }
        try { settings.fields.remove("purchasePointsStep"); } catch(e) { /* noop */ }
        try { settings.fields.remove("referralBonusPoints"); } catch(e) { /* noop */ }
        app.save(settings);
    },
);