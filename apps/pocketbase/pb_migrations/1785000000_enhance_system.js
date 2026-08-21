/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        // Add customerCareLink to users (for admins' Telegram links)
        const users = app.findCollectionByNameOrId("users");
        users.fields.add(
            new TextField({ name: "customerCareLink", max: 300 }),
            new DateField({ name: "lastLogin" }),
            new DateField({ name: "lastActivity" }),
        );
        app.save(users);

        // Enhance store_settings with new fields
        const settings = app.findCollectionByNameOrId("store_settings");
        settings.fields.add(
            new NumberField({ name: "defaultPoints" }),
            new BoolField({ name: "registrationEnabled" }),
            new BoolField({ name: "maintenanceMode" }),
            new TextField({ name: "customerCareMessage", max: 500 }),
        );
        app.save(settings);

        // Seed default values into the existing store_settings record
        const setting = app.findFirstRecordByData("store_settings", "storeName", "Shopee");
        if (setting) {
            if (setting.get("defaultPoints") == null) setting.set("defaultPoints", 10);
            if (setting.get("registrationEnabled") == null) setting.set("registrationEnabled", true);
            if (setting.get("maintenanceMode") == null) setting.set("maintenanceMode", false);
            if (setting.get("customerCareMessage") == null) setting.set("customerCareMessage", "");
            app.save(setting);
        }

        // Set MAIN_ADMIN customer care link as fallback
        const mainAdmin = app.findFirstRecordByData("users", "email", "admin@shopmarket.com");
        if (mainAdmin && !mainAdmin.getString("customerCareLink")) {
            mainAdmin.set("customerCareLink", "https://t.me/shopeesupport");
            app.save(mainAdmin);
        }
    },
    (app) => {
        void app;
    },
);
