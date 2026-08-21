/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const settings = app.findCollectionByNameOrId("store_settings");
        const withdrawals = app.findCollectionByNameOrId("withdrawals");

        settings.fields.add(
            new BoolField({ name: "withdrawalsEnabled" }),
            new NumberField({ name: "minimumWithdrawal" }),
            new NumberField({ name: "maximumWithdrawal" }),
        );
        const setting = app.findFirstRecordByData("store_settings", "storeName", "Shopee");
        if (setting) {
            setting.set("withdrawalsEnabled", true);
            setting.set("minimumWithdrawal", 0);
            setting.set("maximumWithdrawal", 0);
            app.save(setting);
        }
        withdrawals.fields.add(
            new TextField({ name: "rejectionReason", max: 500 }),
            new TextField({ name: "transactionId", max: 80 }),
        );
        app.save(settings);
        app.save(withdrawals);
    },
    (app) => {
        void app;
    },
);
